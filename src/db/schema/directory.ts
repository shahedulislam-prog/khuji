import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  jsonb,
  date,
  timestamp,
  customType,
  index,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

// PostGIS GEOGRAPHY(Point, 4326) custom column type
export const geographyPoint = customType<{
  data: { lat: number; lng: number } | null;
  driverData: string | null;
}>({
  dataType() {
    return "geography(Point, 4326)";
  },
  toDriver(value) {
    if (!value) return null;
    return `SRID=4326;POINT(${value.lng} ${value.lat})`;
  },
  fromDriver(value) {
    if (!value) return null;
    const match = /POINT\(([-\d.]+)\s+([-\d.]+)\)/.exec(value);
    if (!match) return null;
    return { lng: Number(match[1]), lat: Number(match[2]) };
  },
});

// PostgreSQL INT4RANGE for non-overlapping weekly Asia/Dhaka business hour intervals (0..10080)
export const int4range = customType<{ data: string; driverData: string }>({
  dataType() {
    return "int4range";
  },
});

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey(), // UUIDv7
  brandName: text("brand_name").notNull(),
  tradeLicenseNo: text("trade_license_no"),
  subscriptionTier: text("subscription_tier").notNull().default("free"), // free | pro | enterprise
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const businesses = pgTable(
  "businesses",
  {
    id: uuid("id").primaryKey(), // UUIDv7
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    slug: text("slug").notNull().unique(),
    nameEn: text("name_en").notNull(),
    nameBn: text("name_bn"),
    categorySlug: text("category_slug").notNull(),
    areaSlug: text("area_slug").notNull(),
    addressEn: text("address_en"),
    addressBn: text("address_bn"),
    isOnlineOnly: boolean("is_online_only").notNull().default(false),
    location: geographyPoint("location"),
    searchNormalized: text("search_normalized").notNull(),
    // Provenance & licensing safety (ODbL / non-commercial Barikoi isolation)
    sourceProvider: text("source_provider").notNull().default("user"),
    sourceExternalId: text("source_external_id"),
    geocodedBy: text("geocoded_by").default("manual"),
    // Merge, State & Anti-Extortion Controls
    status: text("status").notNull().default("active"), // active | merged | suspended | closed
    mergedIntoBusinessId: uuid("merged_into_business_id").references(
      (): AnyPgColumn => businesses.id,
      { onDelete: "set null" }
    ),
    reviewSubmissionState: text("review_submission_state").notNull().default("open"), // open | verified_only | frozen_under_spike
    // Denormalized synchronous counters updated inside review transaction (~2ms)
    ratingSum: integer("rating_sum").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    verifiedRatingSum: integer("verified_rating_sum").notNull().default(0),
    verifiedRatingCount: integer("verified_rating_count").notNull().default(0),
    pairwiseElo: integer("pairwise_elo").notNull().default(1500),
    pairwiseMatches: integer("pairwise_matches").notNull().default(0),
    attributesJsonb: jsonb("attributes_jsonb").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_businesses_area_cat").on(t.areaSlug, t.categorySlug, t.status),
    index("idx_businesses_org").on(t.organizationId),
  ]
);

export const businessAliases = pgTable(
  "business_aliases",
  {
    slug: text("slug").primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    redirectMode: text("redirect_mode").notNull().default("302"), // 302 held 7 days before 301
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    promotedTo301At: timestamp("promoted_to_301_at", { withTimezone: true }),
  },
  (t) => [index("idx_business_aliases_biz").on(t.businessId)]
);

export const businessHours = pgTable(
  "business_hours",
  {
    id: uuid("id").primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    intervalRange: int4range("interval_range").notNull(),
  },
  (t) => [index("idx_business_hours_biz").on(t.businessId)]
);

export const specialCalendarEvents = pgTable("special_calendar_events", {
  eventKey: text("event_key").primaryKey(), // e.g., ramadan_2027, eid_ul_fitr_2027
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
});

export const businessHourOverrides = pgTable(
  "business_hour_overrides",
  {
    id: uuid("id").primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    eventKey: text("event_key").references(() => specialCalendarEvents.eventKey, {
      onDelete: "set null",
    }),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    isClosed: boolean("is_closed").notNull().default(false),
    shiftsJsonb: jsonb("shifts_jsonb")
      .$type<Array<{ open: string; close: string }>>()
      .notNull()
      .default([]),
  },
  (t) => [index("idx_hour_overrides_biz").on(t.businessId, t.startDate, t.endDate)]
);
