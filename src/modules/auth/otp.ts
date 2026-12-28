import crypto from "crypto";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db, getTxDb } from "@/db";
import { auditLogs, sessions, users, verifications } from "@/db/schema";
import { computeProofHmac, hashIpAddress } from "@/lib/privacy";
import {
  isLocalDemoMode,
  localCreateSessionForUser,
  readLocalStore,
  writeLocalStore,
} from "@/lib/local-store";
import { checkEmailOtpLimit } from "@/lib/rate-limit";
import { uuidv7 } from "@/lib/uuidv7";
import { sendEmailOtp } from "@/modules/notifications/service";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OTP_ATTEMPTS = 5;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export class AuthOtpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "AuthOtpError";
  }
}

export function generateSixDigitOtp(): string {
  // Cryptographically uniform 6-digit numeric code (100000..999999)
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(email: string, otp: string): string {
  return computeProofHmac(`email_otp:${email.trim().toLowerCase()}`, otp.trim());
}

/**
 * Issues a hashed 6-digit Email OTP while protecting Resend Free's 100/day hard cliff:
 * - Enforces 3 requests/hour per hashed IP AND 1 request/2 minutes per email BEFORE touching Resend.
 * - Stores only HMAC-SHA256(email + otp, SERVER_PEPPER) in verifications table.
 */
export async function requestEmailOtp(params: {
  email: string;
  clientIp: string;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const ipHash = hashIpAddress(params.clientIp);

  const throttle = checkEmailOtpLimit(ipHash, normalizedEmail);
  if (!throttle.allowed) {
    throw new AuthOtpError(
      429,
      "OTP_RATE_LIMITED",
      "Too many sign-in code requests. Please wait before trying again.",
      throttle.retryAfterSeconds
    );
  }

  const code = generateSixDigitOtp();
  const hashed = hashOtpCode(normalizedEmail, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  if (isLocalDemoMode()) {
    const store = readLocalStore();
    store.otps = store.otps.filter((o) => o.identifier !== `otp:${normalizedEmail}`);
    store.otps.push({
      identifier: `otp:${normalizedEmail}`,
      value: hashed,
      expiresAt: expiresAt.toISOString(),
      attempts: 0,
    });
    writeLocalStore(store);
    return {
      sent: true,
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      provider: "dev_local" as const,
      devOtpCode: code,
    };
  }

  // Clean prior unverified codes for this email so only latest code is active
  await db.delete(verifications).where(eq(verifications.identifier, `otp:${normalizedEmail}`));

  await db.insert(verifications).values({
    id: uuidv7(),
    identifier: `otp:${normalizedEmail}`,
    value: hashed,
    expiresAt,
    attempts: 0,
  });

  const delivery = await sendEmailOtp(normalizedEmail, code);
  return {
    sent: true,
    expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    provider: delivery.provider,
  };
}

/**
 * Verifies a 6-digit Email OTP using constant-time digest comparison with max-5 attempt lockout.
 * Upserts the user record and mints a Better Auth compatible session row atomically.
 */
export async function verifyEmailOtpAndCreateSession(params: {
  email: string;
  code: string;
  displayName?: string;
  clientIp: string;
  userAgent?: string;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const identifier = `otp:${normalizedEmail}`;

  if (isLocalDemoMode()) {
    const store = readLocalStore();
    const record = store.otps.find(
      (o) => o.identifier === identifier && new Date(o.expiresAt).getTime() > Date.now()
    );
    if (!record) {
      throw new AuthOtpError(400, "OTP_EXPIRED", "Verification code is invalid or expired.");
    }
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      store.otps = store.otps.filter((o) => o.identifier !== identifier);
      writeLocalStore(store);
      throw new AuthOtpError(429, "OTP_LOCKED", "Maximum verification attempts exceeded.");
    }
    const expectedBuf = Buffer.from(record.value, "hex");
    const actualBuf = Buffer.from(hashOtpCode(normalizedEmail, params.code), "hex");
    const matched =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    if (!matched) {
      record.attempts += 1;
      writeLocalStore(store);
      throw new AuthOtpError(401, "OTP_INVALID", "Incorrect verification code.");
    }
    store.otps = store.otps.filter((o) => o.identifier !== identifier);
    let user = store.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user) {
      user = {
        id: uuidv7(),
        email: normalizedEmail,
        displayName: params.displayName?.trim() || normalizedEmail.split("@")[0] || "Dhaka Reviewer",
        role: "consumer",
        organizationId: null,
      };
      store.users.push(user);
    }
    writeLocalStore(store);
    const { sessionToken, expiresAt } = localCreateSessionForUser(user);
    return { user, sessionToken, expiresAt };
  }

  const txDb = getTxDb();

  return txDb.transaction(async (tx) => {
    const [record] = await tx
      .select()
      .from(verifications)
      .where(and(eq(verifications.identifier, identifier), gt(verifications.expiresAt, new Date())))
      .orderBy(desc(verifications.createdAt))
      .limit(1);

    if (!record) {
      throw new AuthOtpError(400, "OTP_EXPIRED", "Verification code is invalid or expired.");
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await tx.delete(verifications).where(eq(verifications.id, record.id));
      throw new AuthOtpError(
        429,
        "OTP_LOCKED",
        "Maximum verification attempts exceeded. Please request a new code."
      );
    }

    const expectedBuf = Buffer.from(record.value, "hex");
    const actualBuf = Buffer.from(hashOtpCode(normalizedEmail, params.code), "hex");
    const matched =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!matched) {
      await tx
        .update(verifications)
        .set({ attempts: sql`${verifications.attempts} + 1`, updatedAt: new Date() })
        .where(eq(verifications.id, record.id));
      throw new AuthOtpError(401, "OTP_INVALID", "Incorrect verification code.");
    }

    // Consume OTP immediately (single-use)
    await tx.delete(verifications).where(eq(verifications.id, record.id));

    // Upsert consumer account
    const [existingUser] = await tx
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    let userId: string;
    let role = "consumer";
    let displayName = params.displayName?.trim() || normalizedEmail.split("@")[0] || "Dhaka Reviewer";

    if (existingUser) {
      userId = existingUser.id;
      role = existingUser.role;
      displayName = existingUser.displayName;
      await tx
        .update(users)
        .set({ emailVerified: true, updatedAt: new Date() })
        .where(eq(users.id, userId));
    } else {
      userId = uuidv7();
      await tx.insert(users).values({
        id: userId,
        email: normalizedEmail,
        emailVerified: true,
        displayName,
        role: "consumer",
      });
    }

    // Mint cryptographically random session token
    const sessionToken = crypto.randomBytes(32).toString("base64url");
    const sessionId = uuidv7();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await tx.insert(sessions).values({
      id: sessionId,
      userId,
      token: sessionToken,
      expiresAt,
      ipAddress: hashIpAddress(params.clientIp),
      userAgent: (params.userAgent ?? "").slice(0, 240),
    });

    return {
      user: { id: userId, email: normalizedEmail, displayName, role },
      sessionToken,
      expiresAt,
    };
  });
}

/**
 * Audited PDPA 2026 Account Erasure:
 * Deletes user + cascades sessions/accounts/consents while preserving anonymized review ratings
 * via ON DELETE SET NULL on reviews.user_id, and logs a zero-PII erasure record.
 */
export async function executePdpaAccountErasure(userId: string) {
  const txDb = getTxDb();

  return txDb.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(users)
      .where(eq(users.id, userId))
      .returning({ id: users.id });

    if (!deleted) {
      throw new AuthOtpError(404, "USER_NOT_FOUND", "Account not found.");
    }

    await tx.insert(auditLogs).values({
      id: uuidv7(),
      actorUserId: null,
      action: "user.pdpa_erasure_completed",
      entityType: "user",
      entityId: userId,
      diffKeysJsonb: { erased: true, reviewsRetainedAnonymized: true },
    });

    return { erased: true, userId };
  });
}
