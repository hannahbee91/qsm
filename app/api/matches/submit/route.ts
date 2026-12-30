import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

interface MatchResponseInput {
  targetUserId: string;
  platonic: boolean;
  fwb: boolean;
  monogamous: boolean;
  nonmonogamous: boolean;
}

function isValidMatchItem(item: unknown): item is MatchResponseInput {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.targetUserId === "string" &&
    candidate.targetUserId.length > 0 &&
    typeof candidate.platonic === "boolean" &&
    typeof candidate.fwb === "boolean" &&
    typeof candidate.monogamous === "boolean" &&
    typeof candidate.nonmonogamous === "boolean"
  );
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.suspended) {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { eventId } = body ?? {};

    if (!eventId || typeof eventId !== "string") {
      return NextResponse.json({ error: "Event ID is required" }, { status: 400 });
    }

    const rawItems: unknown[] = Array.isArray(body?.responses)
      ? body.responses
      : body?.targetUserId !== undefined
        ? [
            {
              targetUserId: body.targetUserId,
              platonic: body.platonic,
              fwb: body.fwb,
              monogamous: body.monogamous,
              nonmonogamous: body.nonmonogamous,
            },
          ]
        : [];

    if (rawItems.length === 0 || !rawItems.every(isValidMatchItem)) {
      return NextResponse.json({ error: "Invalid match response payload" }, { status: 400 });
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, status: true },
    });

    if (!event || event.status !== "CLOSED") {
      return NextResponse.json({ error: "Event not found or not closed" }, { status: 400 });
    }

    const registrations = await prisma.registration.findMany({
      where: { eventId },
      select: {
        userId: true,
        user: { select: { suspended: true } },
      },
    });

    const registeredUserIds = new Set(registrations.map((r) => r.userId));
    if (!registeredUserIds.has(session.user.id)) {
      return NextResponse.json({ error: "You are not registered for this event" }, { status: 403 });
    }

    const validTargetUserIds = new Set(
      registrations
        .filter((r) => r.userId !== session.user.id && !r.user.suspended)
        .map((r) => r.userId)
    );

    const items = rawItems as MatchResponseInput[];
    for (const item of items) {
      if (item.targetUserId === session.user.id) {
        return NextResponse.json({ error: "Cannot submit match feedback for yourself" }, { status: 400 });
      }
      if (!validTargetUserIds.has(item.targetUserId)) {
        return NextResponse.json({ error: "Invalid target participant for this event" }, { status: 400 });
      }
    }

    const saved = await prisma.$transaction(
      items.map((item) =>
        prisma.matchResponse.upsert({
          where: {
            sourceUserId_targetUserId_eventId: {
              sourceUserId: session.user.id,
              targetUserId: item.targetUserId,
              eventId,
            },
          },
          update: {
            platonic: item.platonic,
            fwb: item.fwb,
            monogamous: item.monogamous,
            nonmonogamous: item.nonmonogamous,
          },
          create: {
            sourceUserId: session.user.id,
            targetUserId: item.targetUserId,
            eventId,
            platonic: item.platonic,
            fwb: item.fwb,
            monogamous: item.monogamous,
            nonmonogamous: item.nonmonogamous,
          },
        })
      )
    );

    return NextResponse.json(Array.isArray(body?.responses) ? { responses: saved } : saved[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to submit response" }, { status: 500 });
  }
}
