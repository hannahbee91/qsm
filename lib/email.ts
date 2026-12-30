import nodemailer from 'nodemailer';

const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
const allowSelfSigned = process.env.SMTP_ALLOW_SELF_SIGNED === 'true';

export const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: smtpPort,
  secure: smtpPort === 465, // true for implicit TLS (port 465), false for STARTTLS (port 587)
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  ...(allowSelfSigned ? { tls: { rejectUnauthorized: false } } : {}),
});
