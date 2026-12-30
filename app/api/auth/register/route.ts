import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { validatePasswordRequirements } from "@/lib/password-utils";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    const {
      name,
      email,
      password,
      age,
      pronouns,
      isOver18,
      contactEmail,
      phoneNumber,
      instagram,
      discord,
    } = await req.json();

    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const trimmedName = typeof name === "string" ? name.trim() : "";

    if (!normalizedEmail || !password || !trimmedName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const parsedAge = Number(age);
    if (!isOver18 || !Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      return NextResponse.json({ error: "You must be at least 18 years old to register" }, { status: 400 });
    }

    const hasContactMethod = contactEmail || phoneNumber || instagram || discord;
    if (!hasContactMethod) {
      return NextResponse.json({ error: "Please provide at least one contact method" }, { status: 400 });
    }

    const passwordValidation = validatePasswordRequirements(password);
    if (!passwordValidation.isValid) {
      return NextResponse.json({ error: "Password does not meet requirements" }, { status: 400 });
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json({ error: "User already exists" }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: trimmedName,
        email: normalizedEmail,
        password: hashedPassword,
        role: "REGISTRANT",
        age: parsedAge,
        pronouns,
        contactEmail,
        phoneNumber,
        instagram,
        discord,
      },
      select: { id: true, email: true },
    });

    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
