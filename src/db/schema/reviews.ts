import {
  pgTable,
  uuid,
  text,
  smallint,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { businesses, organizations } from "./directory";
import { users } from "./auth";

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey(), // UUIDv7
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    // ON DELETE SET NULL enables PDPA 2026 account erasure while preserving anonymized rating math
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    authorDisplaySnapshot: text("author_display_snapshot").notNull(),
    overallRating: smallint("overall_rating").notNull(),
    subRatingsJsonb: jsonb("sub_ratings_jsonb")
      .$type<Record<string, number>>()
      .notNull()
      .default({}),
    bodyText: text("body_text"),
    detectedLanguage: text("detected_language").default("en"), // bn | en | banglish
    verificationTier: text("verification_tier").notNull().default("unverified"), // unverified | qr_bill | receipt_ocr | trx_verified
    status: text("status").notNull().default("published"), // published | pending_moderation | quarantined_fraud | under_legal_review | superseded_by_merge
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_reviews_business_status").on(t.businessId, t.status, t.createdAt),
    index("idx_reviews_user").on(t.userId),
  ]
);

export const reviewMedia = pgTable(
  "review_media",
  {
    id: uuid("id").primaryKey(),
    reviewId: uuid("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    blurhash: text("blurhash"),
    moderationStatus: text("moderation_status").notNull().default("approved"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_review_media_review").on(t.reviewId)]
);

export const reviewVerifications = pgTable("review_verifications", {
  id: uuid("id").primaryKey(),
  reviewId: uuid("review_id")
    .notNull()
    .unique()
    .references(() => reviews.id, { onDelete: "cascade" }),
  proofType: text("proof_type").notNull(), // qr_bill | receipt_photo | bkash_trx | nagad_trx
  // HMAC-SHA256(normalized_trx_id, SERVER_PEPPER): deduplicates without storing raw financial IDs
  proofHmac: text("proof_hmac").notNull().unique(),
  privateR2Key: text("private_r2_key"), // Auto-purged at 14 days via R2 lifecycle rule
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
});

export const businessClaims = pgTable(
  "business_claims",
  {
    id: uuid("id").primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    claimantUserId: uuid("claimant_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    proofType: text("proof_type").notNull(), // trade_license | storefront_sign_photo | phone_callback (NO NID)
    privateR2Key: text("private_r2_key"),
    status: text("status").notNull().default("pending"), // pending | under_review | approved | rejected | revoked
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_claims_org").on(t.organizationId, t.status),
    index("idx_claims_biz").on(t.businessId, t.status),
  ]
);

export const engagementTickets = pgTable(
  "engagement_tickets",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    reviewId: uuid("review_id").references(() => reviews.id, { onDelete: "set null" }),
    channel: text("channel").notNull().default("public_review"), // public_review | qr_private
    status: text("status").notNull().default("open"), // open | replied | resolved
    merchantReplyText: text("merchant_reply_text"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    index("idx_tickets_org_status").on(t.organizationId, t.status, t.createdAt),
    index("idx_tickets_biz").on(t.businessId),
  ]
);
