import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { ADMIN_USER_SELECT } from "@/lib/user-select";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user?.suspended || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  if (id === session.user.id) {
    return NextResponse.json({ error: "You cannot suspend your own account." }, { status: 400 });
  }
  const { suspended } = await req.json();

  try {
    const user = await prisma.user.update({
      where: { id },
      data: { suspended: !!suspended },
      select: ADMIN_USER_SELECT,
    });

    return NextResponse.json(user);
  } catch {
    return NextResponse.json({ error: "Failed to update user suspension status" }, { status: 500 });
  }
}
