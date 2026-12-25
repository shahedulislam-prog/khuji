import {
  pgTable,
  uuid,
  text,
  integer,
  smallint,
  date,
  jsonb,
  timestamp,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import { businesses, organizations } from "./directory";
import { users } from "./auth";

export const pairwisePreferences = pgTable(
  "pairwise_preferences",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categorySlug: text("category_slug").notNull(),
    winnerBusinessId: uuid("winner_business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    loserBusinessId: uuid("loser_business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    eloDelta: smallint("elo_delta").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_pairwise_winner").on(t.winnerBusinessId),
    index("idx_pairwise_loser").on(t.loserBusinessId),
  ]
);

export const qrBillTokens = pgTable(
  "qr_bill_tokens",
  {
    id: uuid("id").primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    tokenHmac: text("token_hmac").notNull().unique(),
    label: text("label"),
    maxUses: integer("max_uses").notNull().default(1),
    useCount: integer("use_count").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_qr_tokens_biz").on(t.businessId, t.expiresAt),
    index("idx_qr_tokens_org").on(t.organizationId),
  ]
);

export const dailyBusinessMetrics = pgTable(
  "daily_business_metrics",
  {
    metricDate: date("metric_date").notNull(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    reviewCount: integer("review_count").notNull().default(0),
    verifiedReviewCount: integer("verified_review_count").notNull().default(0),
    ratingSum: integer("rating_sum").notNull().default(0),
    verifiedRatingSum: integer("verified_rating_sum").notNull().default(0),
    lowRatingCount: integer("low_rating_count").notNull().default(0),
    ticketsOpened: integer("tickets_opened").notNull().default(0),
    ticketsResolved: integer("tickets_resolved").notNull().default(0),
    subRatingsAvgJsonb: jsonb("sub_ratings_avg_jsonb")
      .$type<Record<string, number>>()
      .notNull()
      .default({}),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.metricDate, t.businessId] }),
    index("idx_daily_metrics_org_date").on(t.organizationId, t.metricDate),
  ]
);
