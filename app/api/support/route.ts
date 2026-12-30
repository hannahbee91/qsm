import { NextRequest, NextResponse } from "next/server";
import { transporter } from "@/lib/email";
import { escapeHtml, sanitizeHeaderValue } from "@/lib/html";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`support:${ip}`, 5, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many support requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    const body = await req.json();
    const { name, email, message, website } = body ?? {};

    // Honeypot field: silently pretend success for bots
    if (typeof website === "string" && website.trim().length > 0) {
      return NextResponse.json({ success: true });
    }

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof message !== "string"
    ) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName || !trimmedEmail || !trimmedMessage) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (trimmedName.length > 100) {
      return NextResponse.json({ error: "Name must be 100 characters or fewer." }, { status: 400 });
    }

    if (trimmedEmail.length > 254 || !EMAIL_PATTERN.test(trimmedEmail)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    if (trimmedMessage.length > 5000) {
      return NextResponse.json({ error: "Message must be 5000 characters or fewer." }, { status: 400 });
    }

    const supportEmail = process.env.SUPPORT_EMAIL;

    if (!supportEmail) {
      console.error("SUPPORT_EMAIL is not defined in the environment variables.");
      return NextResponse.json({ error: "Support email is not configured." }, { status: 500 });
    }

    const safeName = escapeHtml(trimmedName);
    const safeEmail = escapeHtml(trimmedEmail);
    const safeMessage = escapeHtml(trimmedMessage);
    const headerName = sanitizeHeaderValue(trimmedName);
    const headerEmail = sanitizeHeaderValue(trimmedEmail);

    await transporter.sendMail({
      from: process.env.EMAIL_FROM || '"QSM Support Form" <noreply@example.com>',
      to: supportEmail,
      replyTo: headerEmail,
      subject: `[Support Request] from ${headerName}`,
      text: `Name: ${trimmedName}\nEmail: ${trimmedEmail}\n\nMessage:\n${trimmedMessage}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
          <h2 style="color: #333; margin-top: 0; padding-bottom: 10px; border-bottom: 1px solid #eee;">New Support Request</h2>
          <div style="margin-bottom: 16px;">
            <p style="margin: 0; color: #555;"><strong>Name:</strong> ${safeName}</p>
            <p style="margin: 4px 0 0 0; color: #555;"><strong>Email:</strong> <a href="mailto:${safeEmail}" style="color: #A66CFF;">${safeEmail}</a></p>
          </div>
          <div style="background-color: #f9f9f9; padding: 16px; border-radius: 6px;">
            <p style="margin: 0; color: #666; font-size: 0.9em; text-transform: uppercase;"><strong>Message:</strong></p>
            <p style="white-space: pre-wrap; margin: 8px 0 0 0; color: #333; font-size: 1.05em; line-height: 1.5;">${safeMessage}</p>
          </div>
        </div>
      `,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Support form error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
