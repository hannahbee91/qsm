/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { prisma } from '@/lib/prisma';
import { transporter } from '@/lib/email';
import { resetRateLimitStore } from '@/lib/rate-limit';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findFirst: jest.fn(),
    },
    verificationToken: {
      create: jest.fn(),
    },
  },
}));

jest.mock('@/lib/email', () => ({
  transporter: {
    sendMail: jest.fn(),
  },
}));

describe('POST /api/auth/forgot-password', () => {
  const originalNextAuthUrl = process.env.NEXTAUTH_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    resetRateLimitStore();
    process.env.NEXTAUTH_URL = 'https://qsm.example.com';
  });

  afterAll(() => {
    process.env.NEXTAUTH_URL = originalNextAuthUrl;
  });

  it('ignores spoofed Origin/Host headers and uses configured NEXTAUTH_URL', async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: 'u1',
      email: 'alice@example.com',
    });
    (prisma.verificationToken.create as jest.Mock).mockResolvedValue({});
    (transporter.sendMail as jest.Mock).mockResolvedValue({});

    const req = new NextRequest('http://evil.example.com/api/auth/forgot-password', {
      method: 'POST',
      headers: {
        origin: 'https://evil.example.com',
        host: 'evil.example.com',
        'x-forwarded-for': '203.0.113.10',
      },
      body: JSON.stringify({ email: '  Alice@Example.com  ' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: 'alice@example.com', mode: 'insensitive' } },
      select: { id: true, email: true },
    });

    expect(transporter.sendMail).toHaveBeenCalledTimes(1);
    const mailArgs = (transporter.sendMail as jest.Mock).mock.calls[0][0];
    expect(mailArgs.to).toBe('alice@example.com');
    expect(mailArgs.html).toContain('https://qsm.example.com/auth/reset-password?token=');
    expect(mailArgs.html).not.toContain('evil.example.com');
  });

  it('rate limits repeated requests from the same IP', async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

    const makeReq = () =>
      new NextRequest('http://localhost:3000/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.99' },
        body: JSON.stringify({ email: 'nobody@example.com' }),
      });

    for (let i = 0; i < 5; i++) {
      expect((await POST(makeReq())).status).toBe(200);
    }
    const blocked = await POST(makeReq());
    expect(blocked.status).toBe(429);
  });
});
