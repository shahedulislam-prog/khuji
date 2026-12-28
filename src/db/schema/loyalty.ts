import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businesses, organizations } from "./directory";
import { users } from "./auth";

/**
 * Branded merchant loyalty card program (stamp, points, or tier).
 */
export const loyaltyPrograms = pgTable(
  "loyalty_programs",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    cardType: text("card_type").notNull().default("stamp"), // stamp | points | tier
    stampsRequired: integer("stamps_required").notNull().default(6),
    pointsPer100Bdt: integer("points_per_100_bdt").notNull().default(10),
    rewardTitle: text("reward_title").notNull(),
    accentColor: text("accent_color").notNull().default("#D0E870"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_loyalty_programs_org").on(t.organizationId)]
);

/**
 * Consumer loyalty card instance inside their unified KHUJI wallet.
 */
export const loyaltyCards = pgTable(
  "loyalty_cards",
  {
    id: uuid("id").primaryKey(),
    programId: uuid("program_id")
      .notNull()
      .references(() => loyaltyPrograms.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cardCode: text("card_code").notNull().unique(),
    stampsBalance: integer("stamps_balance").notNull().default(0),
    pointsBalance: integer("points_balance").notNull().default(0),
    lifetimeVisits: integer("lifetime_visits").notNull().default(0),
    lifetimeSpendBdt: integer("lifetime_spend_bdt").notNull().default(0),
    rewardsRedeemed: integer("rewards_redeemed").notNull().default(0),
    tier: text("tier").notNull().default("member"), // member | silver | gold
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_loyalty_card_program_user").on(t.programId, t.userId),
    index("idx_loyalty_cards_org").on(t.organizationId),
    index("idx_loyalty_cards_user").on(t.userId),
  ]
);

/**
 * Immutable ledger of every stamp/point earn and reward redemption.
 */
export const loyaltyTransactions = pgTable(
  "loyalty_transactions",
  {
    id: uuid("id").primaryKey(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => loyaltyCards.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, {
      onDelete: "set null",
    }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    txType: text("tx_type").notNull(), // earn | redeem
    stampsDelta: integer("stamps_delta").notNull().default(0),
    pointsDelta: integer("points_delta").notNull().default(0),
    spendBdt: integer("spend_bdt").notNull().default(0),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_loyalty_tx_card").on(t.cardId, t.createdAt),
    index("idx_loyalty_tx_org").on(t.organizationId, t.createdAt),
  ]
);

/**
 * Merchant offers, deals, and retention campaigns shown on consumer feeds.
 */
export const merchantOffers = pgTable(
  "merchant_offers",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    badgeLabel: text("badge_label").notNull().default("PERK"),
    offerType: text("offer_type").notNull().default("discount"), // discount | b1g1 | loyalty_reward | return_visit
    promoCode: text("promo_code"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    redemptionCount: integer("redemption_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_merchant_offers_org").on(t.organizationId),
    index("idx_merchant_offers_active").on(t.isActive, t.createdAt),
  ]
);
