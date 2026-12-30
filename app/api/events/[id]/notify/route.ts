import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { transporter } from "@/lib/email";
import { generateICS } from "@/lib/calendar";
import { inviteEmail, cancellationEmail, feedbackFormEmail } from "@/lib/email-templates";
import { getBaseUrl } from "@/lib/config";
import { sanitizeHeaderValue } from "@/lib/html";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session || session.user?.suspended || session.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const resolvedParams = await params;
  const { id } = resolvedParams;

  const { type } = await req.json(); // "INVITE", "CANCEL", "FORM"

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      registrations: {
        include: { user: true },
      },
    },
  });

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const activeRegistrations = event.registrations.filter((reg) => !reg.user.suspended);
  const emails = activeRegistrations
    .map((reg) => reg.user.email)
    .filter((email): email is string => !!email);

  if (emails.length === 0) {
    return NextResponse.json({ message: "No registered users to email" });
  }

  try {
    if (type === "INVITE") {
      const icsData = generateICS(event);
      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: process.env.EMAIL_FROM,
        bcc: emails,
        subject: sanitizeHeaderValue(`Your Invite: ${event.title}`),
        html: inviteEmail(event),
        icalEvent: {
          filename: "invite.ics",
          method: "request",
          content: icsData,
        },
      });
      return NextResponse.json({ message: "Emails sent successfully", sent: emails.length, failed: 0 });
    } else if (type === "CANCEL") {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: process.env.EMAIL_FROM,
        bcc: emails,
        subject: sanitizeHeaderValue(`Cancelled: ${event.title}`),
        html: cancellationEmail(event),
      });
      return NextResponse.json({ message: "Emails sent successfully", sent: emails.length, failed: 0 });
    } else if (type === "FORM") {
      const baseUrl = getBaseUrl();
      const linkUrl = `${baseUrl}/event/${event.id}/feedback`;
      const html = feedbackFormEmail(event, linkUrl);
      const subject = sanitizeHeaderValue(`Feedback Form: ${event.title}`);

      const results = await Promise.allSettled(
        emails.map((email) =>
          transporter.sendMail({
            from: process.env.EMAIL_FROM,
            to: email,
            subject,
            html,
          })
        )
      );

      const sent = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.length - sent;

      if (sent === 0 && failed > 0) {
        return NextResponse.json(
          { error: "Failed to send emails", sent, failed },
          { status: 500 }
        );
      }

      return NextResponse.json({
        message:
          failed > 0
            ? `Emails sent with ${failed} failure(s)`
            : "Emails sent successfully",
        sent,
        failed,
      });
    } else {
      return NextResponse.json({ error: "Invalid email type expected 'INVITE', 'CANCEL' or 'FORM'" }, { status: 400 });
    }
  } catch (error) {
    console.error("Email error:", error);
    return NextResponse.json({ error: "Failed to send emails" }, { status: 500 });
  }
}
