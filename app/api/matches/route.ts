import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { transporter } from "@/lib/email";
import { matchResultsEmail } from "@/lib/email-templates";
import { sanitizeHeaderValue } from "@/lib/html";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user?.suspended || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { eventId } = await req.json();

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      registrations: { include: { user: true } },
      matchResponses: true,
    },
  });

  if (!event || event.status !== "CLOSED") {
    return NextResponse.json({ error: "Event not found or not closed" }, { status: 400 });
  }

  const participants = event.registrations
    .map((r) => r.user)
    .filter((u) => !u.suspended);
  const responses = event.matchResponses;

  const matchResults: Record<string, { name: string; pronouns: string; categories: string[]; contact: string }[]> = {};

  participants.forEach((p) => {
    matchResults[p.id] = [];
  });

  for (let i = 0; i < participants.length; i++) {
    for (let j = i + 1; j < participants.length; j++) {
      const p1 = participants[i];
      const p2 = participants[j];

      const p1ToP2 = responses.find((r) => r.sourceUserId === p1.id && r.targetUserId === p2.id);
      const p2ToP1 = responses.find((r) => r.sourceUserId === p2.id && r.targetUserId === p1.id);

      if (p1ToP2 && p2ToP1) {
        const mutualCategories: string[] = [];
        if (p1ToP2.platonic && p2ToP1.platonic) mutualCategories.push("Platonic Friendship");
        if (p1ToP2.fwb && p2ToP1.fwb) mutualCategories.push("Friends with Benefits");
        if (p1ToP2.monogamous && p2ToP1.monogamous) mutualCategories.push("Monogamous Dating");
        if (p1ToP2.nonmonogamous && p2ToP1.nonmonogamous) mutualCategories.push("Poly Dating");

        if (mutualCategories.length > 0) {
          const p1ContactInfo = [
            p1.discord && `Discord: ${p1.discord}`,
            p1.instagram && `Instagram: ${p1.instagram}`,
            p1.phoneNumber && `Phone: ${p1.phoneNumber}`,
            p1.contactEmail && `Email: ${p1.contactEmail}`,
          ]
            .filter(Boolean)
            .join(" · ");

          const p2ContactInfo = [
            p2.discord && `Discord: ${p2.discord}`,
            p2.instagram && `Instagram: ${p2.instagram}`,
            p2.phoneNumber && `Phone: ${p2.phoneNumber}`,
            p2.contactEmail && `Email: ${p2.contactEmail}`,
          ]
            .filter(Boolean)
            .join(" · ");

          matchResults[p1.id].push({
            name: p2.name || "Unknown",
            pronouns: p2.pronouns || "Ask",
            categories: mutualCategories,
            contact: p2ContactInfo || "No contact info provided",
          });

          matchResults[p2.id].push({
            name: p1.name || "Unknown",
            pronouns: p1.pronouns || "Ask",
            categories: mutualCategories,
            contact: p1ContactInfo || "No contact info provided",
          });
        }
      }
    }
  }

  const emailable = participants.filter((p): p is typeof p & { email: string } => Boolean(p.email));
  if (emailable.length === 0) {
    return NextResponse.json({ message: "No registered users to email", sent: 0, failed: 0 });
  }

  const subject = sanitizeHeaderValue(`Your Matches for ${event.title}`);
  const results = await Promise.allSettled(
    emailable.map((p) =>
      transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: p.email,
        subject,
        html: matchResultsEmail(event, matchResults[p.id]),
      })
    )
  );

  const sent = results.filter((r) => r.status === "fulfilled").length;
  const failed = results.length - sent;

  if (failed > 0) {
    console.error(`Match email errors: ${failed} of ${results.length} failed`);
  }

  if (sent === 0 && failed > 0) {
    return NextResponse.json(
      { error: "Failed to send match emails", sent, failed },
      { status: 500 }
    );
  }

  return NextResponse.json({
    message:
      failed > 0
        ? `Match emails sent with ${failed} failure(s)`
        : "Match emails sent successfully",
    sent,
    failed,
  });
}
