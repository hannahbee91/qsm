/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { transporter } from '@/lib/email';
import { resetRateLimitStore } from '@/lib/rate-limit';

jest.mock('@/lib/email', () => ({
  transporter: {
    sendMail: jest.fn(),
  },
}));

describe('POST /api/support', () => {
  const originalSupportEmail = process.env.SUPPORT_EMAIL;

  beforeEach(() => {
    jest.clearAllMocks();
    resetRateLimitStore();
    process.env.SUPPORT_EMAIL = 'support@example.com';
    (transporter.sendMail as jest.Mock).mockResolvedValue({});
  });

  afterAll(() => {
    process.env.SUPPORT_EMAIL = originalSupportEmail;
  });

  it('escapes HTML and sanitizes header values using the shared transporter', async () => {
    const req = new NextRequest('http://localhost:3000/api/support', {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.1' },
      body: JSON.stringify({
        name: 'Alice\r\nBcc: spam@evil.com',
        email: 'alice@example.com',
        message: '<script>alert("xss")</script>',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(transporter.sendMail).toHaveBeenCalledTimes(1);

    const mail = (transporter.sendMail as jest.Mock).mock.calls[0][0];
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('silently ignores bot submissions that fill the honeypot field', async () => {
    const req = new NextRequest('http://localhost:3000/api/support', {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.2' },
      body: JSON.stringify({
        name: 'Bot',
        email: 'bot@example.com',
        message: 'Buy stuff',
        website: 'https://spam.example.com',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(transporter.sendMail).not.toHaveBeenCalled();
  });

  it('returns 429 when rate limit is exceeded', async () => {
    const makeReq = () =>
      new NextRequest('http://localhost:3000/api/support', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.3' },
        body: JSON.stringify({
          name: 'Alice',
          email: 'alice@example.com',
          message: 'Help please',
        }),
      });

    for (let i = 0; i < 5; i++) {
      expect((await POST(makeReq())).status).toBe(200);
    }
    expect((await POST(makeReq())).status).toBe(429);
  });
});
