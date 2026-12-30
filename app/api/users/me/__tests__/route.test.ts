/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { GET, PATCH } from '../route';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { USER_SELF_SELECT } from '@/lib/user-select';

jest.mock('@/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

describe('/api/users/me', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET selects only safe user fields and never returns password hash', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u1', role: 'REGISTRANT' } });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'u1', name: 'Alice' });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u1' },
      select: USER_SELF_SELECT,
    });
    expect('password' in USER_SELF_SELECT).toBe(false);
  });

  it('GET and PATCH return 403 for suspended users', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u1', role: 'REGISTRANT', suspended: true } });

    expect((await GET()).status).toBe(403);
    const req = new NextRequest('http://localhost:3000/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'New Name' }),
    });
    expect((await PATCH(req)).status).toBe(403);
  });

  it('PATCH uses USER_SELF_SELECT and rejects invalid age', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u1', role: 'REGISTRANT' } });

    const badAgeReq = new NextRequest('http://localhost:3000/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ age: 15 }),
    });
    expect((await PATCH(badAgeReq)).status).toBe(400);

    (prisma.user.update as jest.Mock).mockResolvedValue({ id: 'u1', name: 'Alice', age: 28 });
    const goodReq = new NextRequest('http://localhost:3000/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Alice', age: '28', notifyNewEvents: false }),
    });
    const res = await PATCH(goodReq);
    expect(res.status).toBe(200);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { name: 'Alice', age: 28, notifyNewEvents: false },
      select: USER_SELF_SELECT,
    });
  });
});
