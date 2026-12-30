import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { USER_SELF_SELECT } from "@/lib/user-select";

export async function GET() {
  const session = await auth();
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.suspended) {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: USER_SELF_SELECT,
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json(user);
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.suspended) {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  try {
    const data = await req.json();
    const updateData: Record<string, unknown> = {};

    const stringFields = ["name", "pronouns", "discord", "instagram", "phoneNumber", "contactEmail"] as const;
    for (const field of stringFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    if (data.age !== undefined) {
      if (data.age === null || data.age === "") {
        updateData.age = null;
      } else {
        const parsedAge = Number(data.age);
        if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
          return NextResponse.json({ error: "Age must be a whole number between 18 and 120" }, { status: 400 });
        }
        updateData.age = parsedAge;
      }
    }

    if (data.notifyNewEvents !== undefined) {
      updateData.notifyNewEvents = Boolean(data.notifyNewEvents);
    }

    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data: updateData,
      select: USER_SELF_SELECT,
    });

    return NextResponse.json(updatedUser);
  } catch {
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
