import type { NextRequest } from "next/server";

interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

const store = new Map<string, RateLimitEntry>();
let lastPrunedAt = Date.now();
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;

function pruneExpired(now: number, maxWindowMs: number): void {
  if (now - lastPrunedAt < PRUNE_INTERVAL_MS && store.size < 1000) {
    return;
  }
  lastPrunedAt = now;
  const cutoff = now - maxWindowMs;
  for (const [key, entry] of store.entries()) {
    const active = entry.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      store.delete(key);
    } else {
      entry.timestamps = active;
    }
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  pruneExpired(now, windowMs);

  const windowStart = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [] };
  const recent = entry.timestamps.filter((ts) => ts > windowStart);

  if (recent.length >= limit) {
    entry.timestamps = recent;
    store.set(key, entry);
    const oldestInWindow = recent[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestInWindow + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  entry.timestamps = recent;
  store.set(key, entry);
  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function resetRateLimitStore(): void {
  store.clear();
  lastPrunedAt = Date.now();
}
