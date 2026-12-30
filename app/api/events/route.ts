import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getBaseUrl } from "@/lib/config";
import { sanitizeHeaderValue } from "@/lib/html";
import type { EventStatus } from "@prisma/client";

const VALID_EVENT_STATUSES: readonly EventStatus[] = ["UPCOMING", "CANCELLED", "CLOSED"];

export async function GET() {
  const session = await auth();

  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.suspended) {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  // Admins see all events, Registrants see upcoming events and events they are registered for
  const isAdmin = session.user.role === "ADMIN";

  if (isAdmin) {
    const events = await prisma.event.findMany({
      orderBy: { date: "asc" },
      include: {
        _count: { select: { registrations: true } }, // Don't rely on _count for matchResponses anymore
      },
    });

    // Group by eventId and sourceUserId to find the number of unique responders
    const uniqueRespondersCounts = await prisma.matchResponse.groupBy({
      by: ["eventId", "sourceUserId"],
    });

    // Count how many sourceUserIds exist for each eventId
    const countMap: Record<string, number> = {};
    for (const res of uniqueRespondersCounts) {
      countMap[res.eventId] = (countMap[res.eventId] || 0) + 1;
    }

    const eventsWithUniqueCounts = events.map((event) => ({
      ...event,
      uniqueMatchResponses: countMap[event.id] || 0,
    }));

    return NextResponse.json(eventsWithUniqueCounts);
  } else {
    // Registrants can see UPCOMING events and events they registered for
    const events = await prisma.event.findMany({
      where: {
        OR: [
          { status: "UPCOMING" },
          { registrations: { some: { userId: session.user.id } } },
        ],
      },
      orderBy: { date: "asc" },
      include: {
        registrations: { where: { userId: session.user.id } },
      },
    });
    return NextResponse.json(events);
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user?.suspended || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { title, date, address } = await req.json();

    if (!title || typeof title !== "string" || !title.trim() || !date) {
      return NextResponse.json({ error: "Title and Date are required" }, { status: 400 });
    }

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const event = await prisma.event.create({
      data: {
        title: title.trim(),
        date: parsedDate,
        address: typeof address === "string" && address.trim() ? address.trim() : null,
      },
    });

    // Auto-notify all non-suspended registrants about the new event
    try {
      const { transporter } = await import("@/lib/email");
      const { newEventAnnouncementEmail } = await import("@/lib/email-templates");
      const baseUrl = getBaseUrl();

      const registrants = await prisma.user.findMany({
        where: { role: "REGISTRANT", suspended: false, notifyNewEvents: true, email: { not: null } },
        select: { email: true },
      });

      const linkUrl = `${baseUrl}/registrant`;
      const html = newEventAnnouncementEmail(event, linkUrl);
      const subject = sanitizeHeaderValue(`New Event: ${event.title}`);

      const results = await Promise.allSettled(
        registrants
          .filter((u): u is { email: string } => Boolean(u.email))
          .map((user) =>
            transporter.sendMail({
              from: process.env.EMAIL_FROM,
              to: user.email,
              subject,
              html,
            })
          )
      );

      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length > 0) {
        console.error(`Failed to send ${failed.length} new event notification email(s)`);
      }
    } catch (emailError) {
      console.error("Failed to send new event notifications:", emailError);
      // Don't fail the event creation if emails fail
    }

    return NextResponse.json(event, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create event" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session || session.user?.suspended || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { id, title, date, status, address } = await req.json();

    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Event ID is required" }, { status: 400 });
    }

    const dataToUpdate: {
      title?: string;
      date?: Date;
      status?: EventStatus;
      address?: string | null;
    } = {};

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
      }
      dataToUpdate.title = title.trim();
    }
    if (date !== undefined) {
      const parsedDate = new Date(date);
      if (isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid date" }, { status: 400 });
      }
      dataToUpdate.date = parsedDate;
    }
    if (status !== undefined) {
      if (!VALID_EVENT_STATUSES.includes(status)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }
      dataToUpdate.status = status;
    }
    if (address !== undefined) {
      dataToUpdate.address = typeof address === "string" && address.trim() ? address.trim() : null;
    }

    const event = await prisma.event.update({
      where: { id },
      data: dataToUpdate,
    });

    return NextResponse.json(event);
  } catch {
    return NextResponse.json({ error: "Failed to update event" }, { status: 500 });
  }
}
