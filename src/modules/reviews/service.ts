import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, getTxDb } from "@/db";
import {
  auditLogs,
  businesses,
  engagementTickets,
  idempotencyKeys,
  reviewMedia,
  reviews,
  reviewVerifications,
} from "@/db/schema";
import { flags } from "@/lib/flags";
import { computeProofHmac, hashRequestPayload } from "@/lib/privacy";
import { uuidv7 } from "@/lib/uuidv7";
import { detectReviewLanguage } from "@/modules/directory/normalize-bn";
import {
  isProofTypeAllowedForVertical,
  validateSubRatingsForVertical,
} from "@/lib/verticals";
import {
  assertUserOwnsMediaKey,
  promoteReceiptProofToPermanentPrefix,
} from "@/modules/media/service";
import { consumeQrBillToken } from "./qr-tokens";

export const SubmitReviewSchema = z.object({
  businessId: z.string().uuid(),
  overallRating: z.number().int().min(1).max(5),
  subRatings: z.record(z.string(), z.number().int().min(1).max(5)).optional().default({}),
  bodyText: z.string().trim().max(2000).optional().default(""),
  mediaKeys: z.array(z.string().min(5).max(300)).max(4).optional().default([]),
  proof: z
    .object({
      proofType: z.enum(["qr_bill", "receipt_photo", "bkash_trx", "nagad_trx"]),
      proofReferenceId: z.string().min(4).max(128),
      privateR2Key: z.string().min(5).max(300).optional(),
    })
    .optional(),
});

export type SubmitReviewInput = z.infer<typeof SubmitReviewSchema>;

export class ReviewServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ReviewServiceError";
  }
}

const adminReviewSelection = {
  id: reviews.id,
  businessId: reviews.businessId,
  overallRating: reviews.overallRating,
  bodyText: reviews.bodyText,
  authorDisplaySnapshot: reviews.authorDisplaySnapshot,
  verificationTier: reviews.verificationTier,
  status: reviews.status,
  createdAt: reviews.createdAt,
  businessNameEn: businesses.nameEn,
  businessSlug: businesses.slug,
  proofType: reviewVerifications.proofType,
  privateR2Key: reviewVerifications.privateR2Key,
};

const adminReviewStatuses = [
  "pending_moderation",
  "quarantined_fraud",
  "under_legal_review",
] as const;

export async function listAdminFlaggedReviews(limit = 50) {
  const safeLimit = Math.min(Math.max(Math.floor(Number.isFinite(limit) ? limit : 50), 1), 200);
  return db
    .select(adminReviewSelection)
    .from(reviews)
    .innerJoin(businesses, eq(reviews.businessId, businesses.id))
    .leftJoin(reviewVerifications, eq(reviews.id, reviewVerifications.reviewId))
    .where(inArray(reviews.status, [...adminReviewStatuses]))
    .orderBy(desc(reviews.createdAt))
    .limit(safeLimit);
}

export async function getAdminReviewById(reviewId: string) {
  const [review] = await db
    .select(adminReviewSelection)
    .from(reviews)
    .innerJoin(businesses, eq(reviews.businessId, businesses.id))
    .leftJoin(reviewVerifications, eq(reviews.id, reviewVerifications.reviewId))
    .where(eq(reviews.id, reviewId))
    .limit(1);
  return review ?? null;
}

function mapProofToVerificationTier(proofType?: string) {
  switch (proofType) {
    case "qr_bill":
      return "qr_bill" as const;
    case "receipt_photo":
      return "receipt_ocr" as const;
    case "bkash_trx":
    case "nagad_trx":
      return "trx_verified" as const;
    default:
      return "unverified" as const;
  }
}

/**
 * Flow B: Idempotent, Transactional Review Write with:
 * - Zero-DB read-only kill switch check
 * - 30-second stale-lock idempotency recovery
 * - Merge pointer following to canonical business root
 * - Anti-extortion state enforcement (frozen_under_spike / verified_only)
 * - Velocity spam trigger (>5 unverified 1-star reviews in 60 min -> pending_moderation)
 * - Peppered HMAC-SHA256 proof deduplication (zero raw TrxID storage)
 * - Synchronous rating counter updates (~2ms inside same ACID transaction)
 * - Auto closed-loop recovery ticket creation for low ratings (<=2 stars) on claimed orgs
 */
export async function submitReviewTransactional(params: {
  userId: string;
  authorDisplayName: string;
  idempotencyKey: string;
  input: SubmitReviewInput;
}) {
  if (flags.reviewsReadOnly) {
    throw new ReviewServiceError(
      503,
      "REVIEWS_READ_ONLY",
      "Review submissions are temporarily paused for maintenance."
    );
  }

  const routeKey = "POST:/api/reviews";
  const requestHash = hashRequestPayload(params.input);
  const txDb = getTxDb();

  // Step 1: Acquire or inspect idempotency lock outside main transaction so stale locks recover in 30s
  const lockResult = await db.execute(sql`
    INSERT INTO idempotency_keys (user_id, route, key, request_hash, status, locked_until, expires_at)
    VALUES (
      ${params.userId}::uuid,
      ${routeKey},
      ${params.idempotencyKey},
      ${requestHash},
      'processing',
      NOW() + INTERVAL '30 seconds',
      NOW() + INTERVAL '24 hours'
    )
    ON CONFLICT (user_id, route, key) DO UPDATE
      SET locked_until = NOW() + INTERVAL '30 seconds'
      WHERE idempotency_keys.status = 'processing'
        AND idempotency_keys.locked_until < NOW()
        AND idempotency_keys.request_hash = ${requestHash}
    RETURNING status, request_hash, response_json
  `);

  if (lockResult.rows.length === 0) {
    // Existing active or completed key — inspect it
    const [existing] = await db
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.userId, params.userId),
          eq(idempotencyKeys.route, routeKey),
          eq(idempotencyKeys.key, params.idempotencyKey)
        )
      )
      .limit(1);

    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new ReviewServiceError(
          422,
          "IDEMPOTENCY_PAYLOAD_MISMATCH",
          "Idempotency-Key was already used with a different request payload."
        );
      }
      if (existing.status === "completed" && existing.responseJson) {
        return { replayed: true, data: existing.responseJson as Record<string, unknown> };
      }
      throw new ReviewServiceError(
        409,
        "REQUEST_IN_PROGRESS",
        "An identical review submission is currently processing. Please retry shortly."
      );
    }
  }

  try {
    const result = await txDb.transaction(async (tx) => {
      // 1. Follow merge pointer (up to 3 hops) and lock canonical business row
      let targetBizId = params.input.businessId;
      let bizRow: {
        id: string;
        slug: string;
        category_slug: string;
        organization_id: string | null;
        status: string;
        merged_into_business_id: string | null;
        review_submission_state: string;
      } | null = null;

      for (let hop = 0; hop < 3; hop++) {
        const res = await tx.execute(sql`
          SELECT id, slug, category_slug, organization_id, status, merged_into_business_id, review_submission_state
          FROM businesses
          WHERE id = ${targetBizId}::uuid
          FOR UPDATE
        `);
        const row = res.rows[0] as unknown as
          | {
              id: string;
              slug: string;
              category_slug: string;
              organization_id: string | null;
              status: string;
              merged_into_business_id: string | null;
              review_submission_state: string;
            }
          | undefined;
        if (!row) {
          throw new ReviewServiceError(404, "BUSINESS_NOT_FOUND", "Business listing not found.");
        }
        if (row.status === "merged" && row.merged_into_business_id) {
          targetBizId = row.merged_into_business_id;
          continue;
        }
        bizRow = row;
        break;
      }

      if (!bizRow || bizRow.status !== "active") {
        throw new ReviewServiceError(
          400,
          "BUSINESS_NOT_ACTIVE",
          "This business is not accepting reviews."
        );
      }

      const invalidSubRatings = validateSubRatingsForVertical(
        bizRow.category_slug,
        params.input.subRatings
      );
      if (invalidSubRatings.length > 0) {
        throw new ReviewServiceError(
          400,
          "INVALID_SUB_RATINGS",
          `Unsupported sub-rating keys for ${bizRow.category_slug}: ${invalidSubRatings.join(", ")}.`
        );
      }

      if (
        params.input.proof &&
        !isProofTypeAllowedForVertical(bizRow.category_slug, params.input.proof.proofType)
      ) {
        throw new ReviewServiceError(
          400,
          "INVALID_PROOF_TYPE",
          `Proof type ${params.input.proof.proofType} is not allowed for ${bizRow.category_slug}.`
        );
      }

      const verificationTier = mapProofToVerificationTier(params.input.proof?.proofType);
      const isVerified = verificationTier !== "unverified";

      // Anti-extortion submission state enforcement
      if (bizRow.review_submission_state === "frozen_under_spike") {
        throw new ReviewServiceError(
          423,
          "REVIEWS_FROZEN_UNDER_SPIKE",
          "Review submissions are temporarily paused due to unusual activity."
        );
      }
      if (bizRow.review_submission_state === "verified_only" && !isVerified) {
        throw new ReviewServiceError(
          403,
          "VERIFIED_PROOF_REQUIRED",
          "This listing currently requires a QR bill, receipt, or bKash/Nagad TrxID proof."
        );
      }

      // 2. Velocity spam trigger: >5 unverified 1-star reviews on this business in 60 minutes
      let initialStatus: "published" | "pending_moderation" = "published";
      if (!isVerified && params.input.overallRating === 1) {
        const spikeCheck = await tx.execute(sql`
          SELECT COUNT(*)::int AS cnt
          FROM reviews
          WHERE business_id = ${bizRow.id}::uuid
            AND overall_rating = 1
            AND verification_tier = 'unverified'
            AND created_at >= NOW() - INTERVAL '60 minutes'
        `);
        const count = Number((spikeCheck.rows[0] as { cnt: number } | undefined)?.cnt ?? 0);
        if (count >= 5) {
          initialStatus = "pending_moderation";
        }
      }

      // 3. Insert review + optional media + optional peppered HMAC proof
      const reviewId = uuidv7();
      const detectedLang = detectReviewLanguage(params.input.bodyText);

      await tx.insert(reviews).values({
        id: reviewId,
        businessId: bizRow.id,
        userId: params.userId,
        authorDisplaySnapshot: params.authorDisplayName,
        overallRating: params.input.overallRating,
        subRatingsJsonb: params.input.subRatings,
        bodyText: params.input.bodyText || null,
        detectedLanguage: detectedLang,
        verificationTier,
        status: initialStatus,
      });

      if (params.input.mediaKeys.length > 0) {
        for (const r2Key of params.input.mediaKeys) {
          assertUserOwnsMediaKey(params.userId, r2Key, "reviews");
        }
        await tx.insert(reviewMedia).values(
          params.input.mediaKeys.map((r2Key) => ({
            id: uuidv7(),
            reviewId,
            r2Key,
            moderationStatus: "approved",
          }))
        );
      }

      if (params.input.proof) {
        // If QR bill proof, validate cryptographic counter token & consume 1 use
        if (params.input.proof.proofType === "qr_bill") {
          const qrCheck = await consumeQrBillToken(bizRow.id, params.input.proof.proofReferenceId);
          if (!qrCheck.valid) {
            throw new ReviewServiceError(400, "INVALID_QR_BILL_TOKEN", qrCheck.reason);
          }
        }

        let promotedPrivateKey: string | null = null;
        if (params.input.proof.privateR2Key) {
          promotedPrivateKey = await promoteReceiptProofToPermanentPrefix(
            params.userId,
            params.input.proof.privateR2Key,
            "receipt_proof"
          );
        }

        const proofHmac = computeProofHmac(
          params.input.proof.proofType,
          params.input.proof.proofReferenceId
        );
        await tx.insert(reviewVerifications).values({
          id: uuidv7(),
          reviewId,
          proofType: params.input.proof.proofType,
          proofHmac,
          privateR2Key: promotedPrivateKey,
        });
      }

      // 4. Synchronous denormalized counter update inside transaction (~2ms; zero dropped jobs)
      if (initialStatus === "published") {
        const verifiedInc = isVerified ? 1 : 0;
        const verifiedSumInc = isVerified ? params.input.overallRating : 0;
        await tx.execute(sql`
          UPDATE businesses
          SET
            rating_sum = rating_sum + ${params.input.overallRating},
            rating_count = rating_count + 1,
            verified_rating_sum = verified_rating_sum + ${verifiedSumInc},
            verified_rating_count = verified_rating_count + ${verifiedInc},
            updated_at = NOW()
          WHERE id = ${bizRow.id}::uuid
        `);
      }

      // Auto-open closed-loop recovery ticket for claimed merchants on low ratings (<= 2 stars)
      if (bizRow.organization_id && params.input.overallRating <= 2) {
        await tx.insert(engagementTickets).values({
          id: uuidv7(),
          organizationId: bizRow.organization_id,
          businessId: bizRow.id,
          reviewId,
          channel: "public_review",
          status: "open",
        });
      }

      const responsePayload = {
        reviewId,
        businessId: bizRow.id,
        businessSlug: bizRow.slug,
        status: initialStatus,
        verificationTier,
      };

      // 5. Mark idempotency key completed
      await tx
        .update(idempotencyKeys)
        .set({ status: "completed", responseJson: responsePayload })
        .where(
          and(
            eq(idempotencyKeys.userId, params.userId),
            eq(idempotencyKeys.route, routeKey),
            eq(idempotencyKeys.key, params.idempotencyKey)
          )
        );

      return { replayed: false, data: responsePayload };
    });

    return result;
  } catch (err: unknown) {
    // Delete idempotency lock on unexpected 5xx / unique constraint failures so user can retry cleanly
    await db
      .delete(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.userId, params.userId),
          eq(idempotencyKeys.route, routeKey),
          eq(idempotencyKeys.key, params.idempotencyKey)
        )
      )
      .catch(() => {});

    if (err instanceof ReviewServiceError) throw err;

    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      const detail = String((err as { detail?: string })?.detail ?? "");
      if (detail.includes("proof_hmac")) {
        throw new ReviewServiceError(
          409,
          "DUPLICATE_PROOF",
          "This receipt, QR bill, or TrxID has already been used to verify a review."
        );
      }
      throw new ReviewServiceError(
        409,
        "DUPLICATE_REVIEW",
        "You already have an active review for this business."
      );
    }
    throw err;
  }
}

/**
 * Incident Runbook #3 (1-click Anti-Extortion Defense) & #4 (Legal Takedown).
 * Strict Neutrality rule: Paying merchants CANNOT invoke this; Admin-only with zero-PII audit trail.
 */
export async function setBusinessSubmissionState(params: {
  businessId: string;
  state: "open" | "verified_only" | "frozen_under_spike";
  actorUserId: string;
}) {
  const [updated] = await db
    .update(businesses)
    .set({ reviewSubmissionState: params.state, updatedAt: new Date() })
    .where(eq(businesses.id, params.businessId))
    .returning({ id: businesses.id, slug: businesses.slug, reviewSubmissionState: businesses.reviewSubmissionState });

  if (!updated) {
    throw new ReviewServiceError(404, "BUSINESS_NOT_FOUND", "Business not found.");
  }

  await db.insert(auditLogs).values({
    id: uuidv7(),
    actorUserId: params.actorUserId,
    action: "business.submission_state_changed",
    entityType: "business",
    entityId: params.businessId,
    diffKeysJsonb: { reviewSubmissionState: params.state },
  });

  return updated;
}

/**
 * Moves a review to quarantined_fraud or under_legal_review (never hard-deletes evidentiary records)
 * and synchronously recalculates the parent business's rating counters.
 */
export async function moderateReviewStatus(params: {
  reviewId: string;
  newStatus: "published" | "quarantined_fraud" | "under_legal_review";
  actorUserId: string;
}) {
  const txDb = getTxDb();

  return txDb.transaction(async (tx) => {
    const [rev] = await tx
      .update(reviews)
      .set({ status: params.newStatus, updatedAt: new Date() })
      .where(eq(reviews.id, params.reviewId))
      .returning({ id: reviews.id, businessId: reviews.businessId, status: reviews.status });

    if (!rev) {
      throw new ReviewServiceError(404, "REVIEW_NOT_FOUND", "Review not found.");
    }

    await tx.execute(sql`
      UPDATE businesses b
      SET
        rating_sum = COALESCE(agg.r_sum, 0),
        rating_count = COALESCE(agg.r_cnt, 0),
        verified_rating_sum = COALESCE(agg.vr_sum, 0),
        verified_rating_count = COALESCE(agg.vr_cnt, 0),
        updated_at = NOW()
      FROM (
        SELECT
          SUM(overall_rating) AS r_sum,
          COUNT(*) AS r_cnt,
          SUM(CASE WHEN verification_tier <> 'unverified' THEN overall_rating ELSE 0 END) AS vr_sum,
          COUNT(*) FILTER (WHERE verification_tier <> 'unverified') AS vr_cnt
        FROM reviews
        WHERE business_id = ${rev.businessId}::uuid
          AND status = 'published'
      ) agg
      WHERE b.id = ${rev.businessId}::uuid
    `);

    await tx.insert(auditLogs).values({
      id: uuidv7(),
      actorUserId: params.actorUserId,
      action: "review.status_moderated",
      entityType: "review",
      entityId: rev.id,
      diffKeysJsonb: { status: params.newStatus, businessId: rev.businessId },
    });

    return rev;
  });
}

/**
 * Cron maintenance: cleans up expired idempotency keys (>24h) and old audit logs (>180d).
 */
export async function purgeExpiredOpsRecords() {
  const idem = await db.execute(sql`
    DELETE FROM idempotency_keys WHERE expires_at < NOW() RETURNING key
  `);
  const logs = await db.execute(sql`
    DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '180 days' RETURNING id
  `);
  return { expiredKeysRemoved: idem.rows.length, prunedAuditLogs: logs.rows.length };
}
