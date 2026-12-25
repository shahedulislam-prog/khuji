/**
 * Sliding-window rate limiter.
 * Stage 1 uses in-process memory (zero DB wakes, protects Neon CU-hours and Resend 100/day cap).
 * Stage 2 swaps the backing store to Upstash Redis or local VPS Redis behind this exact interface.
 */

interface BucketEntry {
  timestamps: number[];
}

const memoryStore = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now()
): RateLimitResult {
  const cutoff = nowMs - windowMs;
  const entry = memoryStore.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    memoryStore.set(key, entry);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  entry.timestamps.push(nowMs);
  memoryStore.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/** Enforces Resend Free protection: 3 OTP/hr per IP and 1 OTP per 2 min per email. */
export function checkEmailOtpLimit(ipHash: string, email: string): RateLimitResult {
  const ipKey = `otp:ip:${ipHash}`;
  const emailKey = `otp:email:${email.trim().toLowerCase()}`;
  const now = Date.now();
  const ipWindow = 60 * 60 * 1000;
  const emailWindow = 2 * 60 * 1000;
  const hasCapacity = (key: string, maxRequests: number, windowMs: number) =>
    (memoryStore.get(key)?.timestamps.filter((timestamp) => timestamp > now - windowMs).length ?? 0) <
    maxRequests;

  if (!hasCapacity(ipKey, 3, ipWindow)) {
    return checkRateLimit(ipKey, 3, ipWindow, now);
  }
  if (!hasCapacity(emailKey, 1, emailWindow)) {
    return checkRateLimit(emailKey, 1, emailWindow, now);
  }

  checkRateLimit(ipKey, 3, ipWindow, now);
  return checkRateLimit(emailKey, 1, emailWindow, now);
}

/** Enforces per-user daily media upload cap (default 15 uploads/24h) to protect R2 Class A writes. */
export function checkDailyUploadLimit(userId: string, maxPerDay = 15): RateLimitResult {
  return checkRateLimit(`upload:user:${userId}`, maxPerDay, 24 * 60 * 60 * 1000);
}
