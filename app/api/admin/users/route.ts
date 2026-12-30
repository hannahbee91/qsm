import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import bcrypt from "bcryptjs";
import { validatePasswordRequirements } from "@/lib/password-utils";
import { ADMIN_USER_SELECT } from "@/lib/user-select";

export async function GET() {
  const session = await auth();
  if (!session || session.user?.suspended || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const users = await prisma.user.findMany({
      orderBy: { name: "asc" },
      select: {
        ...ADMIN_USER_SELECT,
        _count: { select: { registrations: true } },
      },
    });

    return NextResponse.json(users);
  } catch (error) {
    console.error("Error fetching users:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user?.suspended || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { name, email, password } = await req.json();
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const trimmedName = typeof name === "string" ? name.trim() : "";

    if (!normalizedEmail || !password || !trimmedName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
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
        role: "ADMIN",
      },
      select: { id: true, email: true },
    });

    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error("Admin creation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
