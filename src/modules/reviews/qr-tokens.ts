import crypto from "crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, getTxDb } from "@/db";
import { businesses, engagementTickets, qrBillTokens } from "@/db/schema";
import { computeProofHmac } from "@/lib/privacy";
import { withTenantScope } from "@/lib/tenant";
import { uuidv7 } from "@/lib/uuidv7";

export const IssueQrTokenSchema = z.object({
  businessId: z.string().uuid(),
  label: z.string().trim().max(80).optional().default("Counter QR"),
  maxUses: z.number().int().min(1).max(500).optional().default(100),
  ttlHours: z.number().int().min(1).max(720).optional().default(168), // default 7 days
});

export const PrivateQrFeedbackSchema = z.object({
  businessId: z.string().uuid(),
  qrToken: z.string().min(16).max(200),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(4).max(1500),
});

/**
 * Generates a tamper-evident counter QR token payload: `kjqr.<tokenId>.<random16>.<sig16>`.
 * Only the peppered HMAC digest is stored in PostgreSQL — never the raw token.
 */
export function mintSignedQrToken(tokenId: string, businessId: string): {
  rawToken: string;
  tokenHmac: string;
} {
  const nonce = crypto.randomBytes(12).toString("base64url");
  const sig = computeProofHmac(`qr_sig:${businessId}`, `${tokenId}:${nonce}`).slice(0, 24);
  const rawToken = `kjqr.${tokenId}.${nonce}.${sig}`;
  const tokenHmac = computeProofHmac("qr_bill_token", rawToken);
  return { rawToken, tokenHmac };
}

export function verifyQrTokenFormat(rawToken: string, businessId: string): boolean {
  const parts = rawToken.trim().split(".");
  if (parts.length !== 4 || parts[0] !== "kjqr") return false;
  const [, tokenId, nonce, providedSig] = parts;
  if (!tokenId || !nonce || !providedSig) return false;

  const expectedSig = computeProofHmac(`qr_sig:${businessId}`, `${tokenId}:${nonce}`).slice(0, 24);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Tenant-scoped issuance of printable table/counter QR funnel tokens (/f/{slug}?t=...).
 */
export async function issueMerchantQrToken(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  input: z.infer<typeof IssueQrTokenSchema>;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    const [biz] = await db
      .select({ id: businesses.id, slug: businesses.slug })
      .from(businesses)
      .where(tenant.scope(businesses.organizationId, eq(businesses.id, params.input.businessId)))
      .limit(1);

    if (!biz) {
      throw new Error("Business not found in your organization.");
    }

    const tokenId = uuidv7();
    const { rawToken, tokenHmac } = mintSignedQrToken(tokenId, biz.id);
    const expiresAt = new Date(Date.now() + params.input.ttlHours * 60 * 60 * 1000);

    await db.insert(qrBillTokens).values({
      id: tokenId,
      businessId: biz.id,
      organizationId: tenant.organizationId,
      tokenHmac,
      label: params.input.label,
      maxUses: params.input.maxUses,
      useCount: 0,
      expiresAt,
    });

    return {
      tokenId,
      businessId: biz.id,
      funnelUrl: `/f/${biz.slug}?t=${encodeURIComponent(rawToken)}`,
      rawToken,
      expiresAt: expiresAt.toISOString(),
      maxUses: params.input.maxUses,
    };
  });
}

/**
 * Validates and atomically increments use_count on a counter QR bill token.
 */
export async function consumeQrBillToken(businessId: string, rawToken: string) {
  if (!verifyQrTokenFormat(rawToken, businessId)) {
    return { valid: false as const, reason: "Invalid QR token signature." };
  }

  const tokenHmac = computeProofHmac("qr_bill_token", rawToken);
  const res = await db.execute(sql`
    UPDATE qr_bill_tokens
    SET use_count = use_count + 1
    WHERE business_id = ${businessId}::uuid
      AND token_hmac = ${tokenHmac}
      AND revoked_at IS NULL
      AND expires_at > NOW()
      AND use_count < max_uses
    RETURNING id, organization_id, label
  `);

  const row = res.rows[0] as { id: string; organization_id: string; label: string | null } | undefined;
  if (!row) {
    return { valid: false as const, reason: "QR token is expired, revoked, or exhausted." };
  }

  return { valid: true as const, tokenId: row.id, organizationId: row.organization_id, label: row.label };
}

/**
 * Closed-loop private recovery feedback from counter QR scans.
 * Strictly neutral: consumers ALWAYS also see the public review button — this never gates or hides public reviews.
 */
export async function submitPrivateQrFeedback(input: z.infer<typeof PrivateQrFeedbackSchema>) {
  const consumed = await consumeQrBillToken(input.businessId, input.qrToken);
  if (!consumed.valid) {
    throw new Error(consumed.reason);
  }

  const ticketId = uuidv7();
  await db.insert(engagementTickets).values({
    id: ticketId,
    organizationId: consumed.organizationId,
    businessId: input.businessId,
    reviewId: null,
    channel: "qr_private",
    status: "open",
    merchantReplyText: null,
  });

  return {
    ticketId,
    channel: "qr_private" as const,
    messageReceived: true,
  };
}

/**
 * Cron maintenance: removes expired/revoked QR bill tokens older than 30 days.
 */
export async function purgeExpiredQrTokens(): Promise<number> {
  const res = await db.execute(sql`
    DELETE FROM qr_bill_tokens
    WHERE expires_at < NOW() - INTERVAL '30 days'
    RETURNING id
  `);
  return res.rows.length;
}
