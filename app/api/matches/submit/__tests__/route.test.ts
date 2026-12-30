/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

jest.mock('@/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    event: {
      findUnique: jest.fn(),
    },
    registration: {
      findMany: jest.fn(),
    },
    matchResponse: {
      upsert: jest.fn((args) => args),
    },
    $transaction: jest.fn((ops) => Promise.resolve(ops)),
  },
}));

describe('POST /api/matches/submit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 401 if unauthenticated', async () => {
    (auth as jest.Mock).mockResolvedValue(null);
    const req = new NextRequest('http://localhost:3000/api/matches/submit', {
      method: 'POST',
      body: JSON.stringify({ eventId: 'evt-1', responses: [] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('returns 403 if user is suspended', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u1', role: 'REGISTRANT', suspended: true } });
    const req = new NextRequest('http://localhost:3000/api/matches/submit', {
      method: 'POST',
      body: JSON.stringify({ eventId: 'evt-1', responses: [] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it('returns 400 if event is not CLOSED', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u1', role: 'REGISTRANT' } });
    (prisma.event.findUnique as jest.Mock).mockResolvedValue({ id: 'evt-1', status: 'UPCOMING' });

    const req = new NextRequest('http://localhost:3000/api/matches/submit', {
      method: 'POST',
      body: JSON.stringify({
        eventId: 'evt-1',
        responses: [{ targetUserId: 'u2', platonic: true, fwb: false, monogamous: false, nonmonogamous: false }],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('returns 403 if caller is not registered for the event', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u-outsider', role: 'REGISTRANT' } });
    (prisma.event.findUnique as jest.Mock).mockResolvedValue({ id: 'evt-1', status: 'CLOSED' });
    (prisma.registration.findMany as jest.Mock).mockResolvedValue([
      { userId: 'u1', user: { suspended: false } },
      { userId: 'u2', user: { suspended: false } },
    ]);

    const req = new NextRequest('http://localhost:3000/api/matches/submit', {
      method: 'POST',
      body: JSON.stringify({
        eventId: 'evt-1',
        responses: [{ targetUserId: 'u2', platonic: true, fwb: false, monogamous: false, nonmonogamous: false }],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it('returns 400 if targeting self or an unregistered participant', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u1', role: 'REGISTRANT' } });
    (prisma.event.findUnique as jest.Mock).mockResolvedValue({ id: 'evt-1', status: 'CLOSED' });
    (prisma.registration.findMany as jest.Mock).mockResolvedValue([
      { userId: 'u1', user: { suspended: false } },
      { userId: 'u2', user: { suspended: false } },
    ]);

    const selfReq = new NextRequest('http://localhost:3000/api/matches/submit', {
      method: 'POST',
      body: JSON.stringify({
        eventId: 'evt-1',
        responses: [{ targetUserId: 'u1', platonic: true, fwb: false, monogamous: false, nonmonogamous: false }],
      }),
    });
    expect((await POST(selfReq)).status).toBe(400);

    const unknownTargetReq = new NextRequest('http://localhost:3000/api/matches/submit', {
      method: 'POST',
      body: JSON.stringify({
        eventId: 'evt-1',
        responses: [{ targetUserId: 'u999', platonic: true, fwb: false, monogamous: false, nonmonogamous: false }],
      }),
    });
    expect((await POST(unknownTargetReq)).status).toBe(400);
  });

  it('atomically upserts valid batch responses inside a transaction', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u1', role: 'REGISTRANT' } });
    (prisma.event.findUnique as jest.Mock).mockResolvedValue({ id: 'evt-1', status: 'CLOSED' });
    (prisma.registration.findMany as jest.Mock).mockResolvedValue([
      { userId: 'u1', user: { suspended: false } },
      { userId: 'u2', user: { suspended: false } },
      { userId: 'u3', user: { suspended: false } },
    ]);

    const req = new NextRequest('http://localhost:3000/api/matches/submit', {
      method: 'POST',
      body: JSON.stringify({
        eventId: 'evt-1',
        responses: [
          { targetUserId: 'u2', platonic: true, fwb: false, monogamous: false, nonmonogamous: true },
          { targetUserId: 'u3', platonic: false, fwb: true, monogamous: false, nonmonogamous: false },
        ],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(prisma.matchResponse.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const json = await res.json();
    expect(json.responses).toHaveLength(2);
  });
});
