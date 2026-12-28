import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, getTxDb } from "@/db";
import {
  auditLogs,
  businessAliases,
  businesses,
  reviews,
} from "@/db/schema";
import { computeBayesianScore } from "@/lib/bayesian";
import {
  isLocalDemoMode,
  localGetBusinessBySlug,
  localSearchBusinesses,
} from "@/lib/local-store";
import { uuidv7 } from "@/lib/uuidv7";
import {
  normalizeBnText,
  toCanonicalSlug,
  transliterateBnToLatin,
} from "./normalize-bn";

export interface SearchBusinessesInput {
  query?: string;
  areaSlug?: string;
  categorySlug?: string;
  lat?: number;
  lng?: number;
  limit?: number;
}

export interface BusinessSearchCard {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string | null;
  categorySlug: string;
  areaSlug: string;
  addressEn: string | null;
  addressBn: string | null;
  isOnlineOnly: boolean;
  lat: number | null;
  lng: number | null;
  distanceMeters: number | null;
  ratingAvg: number;
  ratingCount: number;
  verifiedRatingCount: number;
  bayesianScore: number;
  reviewSubmissionState: string;
  googleMapsUrl: string | null;
}

/**
 * Rounds coordinates to 3 decimal places (~111m bucket) so nearby Dhaka users share Edge cache hits.
 */
export function roundCoordBucket(val: number): number {
  return Math.round(val * 1000) / 1000;
}

/**
 * Flow A: PostGIS ST_DWithin auto-widening (2 km -> 5 km -> 15 km) + pg_trgm Banglish search
 * + verified-weighted Bayesian reranking.
 */
export async function searchBusinesses(
  input: SearchBusinessesInput
): Promise<{
  radiusUsedMeters: number | null;
  items: BusinessSearchCard[];
}> {
  if (isLocalDemoMode()) {
    return localSearchBusinesses(input);
  }
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const normalizedQuery = input.query ? normalizeBnText(input.query) : "";
  const hasGeo = typeof input.lat === "number" && typeof input.lng === "number";

  const radii = hasGeo ? [2000, 5000, 15000] : [null];
  let rows: Array<{
    id: string;
    slug: string;
    name_en: string;
    name_bn: string | null;
    category_slug: string;
    area_slug: string;
    address_en: string | null;
    address_bn: string | null;
    is_online_only: boolean;
    lat: number | null;
    lng: number | null;
    distance_m: number | null;
    rating_sum: number;
    rating_count: number;
    verified_rating_sum: number;
    verified_rating_count: number;
    review_submission_state: string;
    text_sim: number;
  }> = [];
  let radiusUsed: number | null = null;

  for (const radius of radii) {
    radiusUsed = radius;
    const conditions = [sql`b.status = 'active'`];

    if (input.areaSlug) {
      conditions.push(sql`b.area_slug = ${input.areaSlug.toLowerCase()}`);
    }
    if (input.categorySlug) {
      conditions.push(sql`b.category_slug = ${input.categorySlug.toLowerCase()}`);
    }
    if (normalizedQuery) {
      conditions.push(
        sql`(b.search_normalized % ${normalizedQuery} OR b.search_normalized ILIKE ${`%${normalizedQuery}%`})`
      );
    }
    if (hasGeo && radius !== null) {
      conditions.push(
        sql`(b.is_online_only = true OR ST_DWithin(b.location, ST_SetSRID(ST_MakePoint(${input.lng}, ${input.lat}), 4326)::geography, ${radius}))`
      );
    }

    const whereClause = sql.join(conditions, sql` AND `);
    const distExpr = hasGeo
      ? sql`ST_Distance(b.location, ST_SetSRID(ST_MakePoint(${input.lng}, ${input.lat}), 4326)::geography)`
      : sql`NULL::double precision`;
    const simExpr = normalizedQuery
      ? sql`similarity(b.search_normalized, ${normalizedQuery})`
      : sql`0::real`;

    const result = await db.execute(sql`
      SELECT
        b.id,
        b.slug,
        b.name_en,
        b.name_bn,
        b.category_slug,
        b.area_slug,
        b.address_en,
        b.address_bn,
        b.is_online_only,
        ST_Y(b.location::geometry) AS lat,
        ST_X(b.location::geometry) AS lng,
        ${distExpr} AS distance_m,
        b.rating_sum,
        b.rating_count,
        b.verified_rating_sum,
        b.verified_rating_count,
        b.review_submission_state,
        ${simExpr} AS text_sim
      FROM businesses b
      WHERE ${whereClause}
      ORDER BY ${simExpr} DESC, b.verified_rating_count DESC, b.rating_count DESC
      LIMIT ${limit * 2}
    `);

    rows = result.rows as typeof rows;
    if (rows.length >= 10 || radius === 15000 || radius === null) {
      break;
    }
  }

  const items: BusinessSearchCard[] = rows
    .map((r) => {
      const bayesianScore = computeBayesianScore({
        ratingSum: Number(r.rating_sum),
        ratingCount: Number(r.rating_count),
        verifiedRatingSum: Number(r.verified_rating_sum),
        verifiedRatingCount: Number(r.verified_rating_count),
      });
      const ratingAvg =
        r.rating_count > 0 ? Number((r.rating_sum / r.rating_count).toFixed(2)) : 0;
      const lat = r.lat !== null ? Number(r.lat) : null;
      const lng = r.lng !== null ? Number(r.lng) : null;

      return {
        id: r.id,
        slug: r.slug,
        nameEn: r.name_en,
        nameBn: r.name_bn,
        categorySlug: r.category_slug,
        areaSlug: r.area_slug,
        addressEn: r.address_en,
        addressBn: r.address_bn,
        isOnlineOnly: Boolean(r.is_online_only),
        lat,
        lng,
        distanceMeters: r.distance_m !== null ? Math.round(Number(r.distance_m)) : null,
        ratingAvg,
        ratingCount: Number(r.rating_count),
        verifiedRatingCount: Number(r.verified_rating_count),
        bayesianScore,
        reviewSubmissionState: r.review_submission_state,
        googleMapsUrl:
          lat !== null && lng !== null
            ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
            : null,
      };
    })
    .sort((a, b) => b.bayesianScore - a.bayesianScore)
    .slice(0, limit);

  return { radiusUsedMeters: radiusUsed, items };
}

/**
 * Resolves a canonical business profile by slug, checking business_aliases for 302/301 redirects.
 */
export async function getBusinessBySlug(slug: string) {
  if (isLocalDemoMode()) {
    return localGetBusinessBySlug(slug);
  }
  const cleanSlug = slug.trim().toLowerCase();

  const [biz] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.slug, cleanSlug))
    .limit(1);

  if (biz && biz.status === "active") {
    const publishedReviews = await db
      .select()
      .from(reviews)
      .where(and(eq(reviews.businessId, biz.id), eq(reviews.status, "published")))
      .orderBy(desc(reviews.createdAt))
      .limit(30);

    return {
      kind: "found" as const,
      business: biz,
      bayesianScore: computeBayesianScore({
        ratingSum: biz.ratingSum,
        ratingCount: biz.ratingCount,
        verifiedRatingSum: biz.verifiedRatingSum,
        verifiedRatingCount: biz.verifiedRatingCount,
      }),
      reviews: publishedReviews,
    };
  }

  // Check alias table (e.g., merged business or renamed slug)
  const [alias] = await db
    .select({
      redirectMode: businessAliases.redirectMode,
      targetSlug: businesses.slug,
    })
    .from(businessAliases)
    .innerJoin(businesses, eq(businessAliases.businessId, businesses.id))
    .where(eq(businessAliases.slug, cleanSlug))
    .limit(1);

  if (alias) {
    return {
      kind: "redirect" as const,
      redirectMode: alias.redirectMode as "302" | "301",
      targetSlug: alias.targetSlug,
    };
  }

  return { kind: "not_found" as const };
}

/**
 * Creates a new business listing with single-source search_normalized generation.
 */
export async function createBusiness(input: {
  nameEn: string;
  nameBn?: string | null;
  categorySlug: string;
  areaSlug: string;
  addressEn?: string | null;
  addressBn?: string | null;
  isOnlineOnly?: boolean;
  lat?: number | null;
  lng?: number | null;
  sourceProvider?: "osm" | "overture" | "barikoi" | "merchant" | "user";
  geocodedBy?: "osm" | "barikoi" | "manual";
}) {
  const id = uuidv7();
  const slug = `${toCanonicalSlug(input.nameEn, input.areaSlug)}-${id.slice(-4)}`;
  const searchNormalized = normalizeBnText(
    [input.nameEn, input.nameBn ?? "", input.areaSlug, input.categorySlug, input.addressEn ?? ""].join(" ")
  );

  const [created] = await db
    .insert(businesses)
    .values({
      id,
      slug,
      nameEn: input.nameEn.trim(),
      nameBn: input.nameBn?.trim() || null,
      categorySlug: input.categorySlug.trim().toLowerCase(),
      areaSlug: input.areaSlug.trim().toLowerCase(),
      addressEn: input.addressEn?.trim() || null,
      addressBn: input.addressBn?.trim() || null,
      isOnlineOnly: Boolean(input.isOnlineOnly),
      location:
        typeof input.lat === "number" && typeof input.lng === "number"
          ? { lat: input.lat, lng: input.lng }
          : null,
      searchNormalized,
      sourceProvider: input.sourceProvider ?? "user",
      geocodedBy: input.geocodedBy ?? "manual",
    })
    .returning();

  return created!;
}

/**
 * Flow D (Part 1): Entity Resolution Candidate Detection (Never Auto-Merge).
 * Searches active businesses within 120m using stop-word-stripped normalized + Latin transliteration.
 */
export async function findDuplicateCandidates(input: {
  nameEn: string;
  nameBn?: string;
  lat: number;
  lng: number;
}) {
  const targetLatin = transliterateBnToLatin(`${input.nameEn} ${input.nameBn ?? ""}`);

  const result = await db.execute(sql`
    SELECT
      id, slug, name_en, name_bn, area_slug, address_en,
      ST_Distance(
        location,
        ST_SetSRID(ST_MakePoint(${input.lng}, ${input.lat}), 4326)::geography
      ) AS distance_m
    FROM businesses
    WHERE status = 'active'
      AND location IS NOT NULL
      AND ST_DWithin(
        location,
        ST_SetSRID(ST_MakePoint(${input.lng}, ${input.lat}), 4326)::geography,
        120
      )
    ORDER BY distance_m ASC
    LIMIT 10
  `);

  const rows = result.rows as Array<{
    id: string;
    slug: string;
    name_en: string;
    name_bn: string | null;
    area_slug: string;
    address_en: string | null;
    distance_m: number;
  }>;

  return rows.map((row) => {
    const candidateLatin = transliterateBnToLatin(`${row.name_en} ${row.name_bn ?? ""}`);
    const targetWords = new Set(targetLatin.split(" ").filter(Boolean));
    const candWords = new Set(candidateLatin.split(" ").filter(Boolean));
    let overlap = 0;
    for (const w of targetWords) {
      if (candWords.has(w)) overlap += 1;
    }
    const jaccard =
      targetWords.size + candWords.size - overlap > 0
        ? overlap / (targetWords.size + candWords.size - overlap)
        : 0;

    return {
      id: row.id,
      slug: row.slug,
      nameEn: row.name_en,
      nameBn: row.name_bn,
      areaSlug: row.area_slug,
      addressEn: row.address_en,
      distanceMeters: Math.round(Number(row.distance_m)),
      crossScriptScore: Number(jaccard.toFixed(3)),
    };
  });
}

/**
 * Flow D (Part 2): Atomic Business Merge Transaction (sourceId A -> targetId B).
 * 1. Lock both rows in deterministic UUID order (ORDER BY id FOR UPDATE) to prevent deadlocks.
 * 2. Compress any prior merge chains pointing to A directly to canonical root B.
 * 3. Re-parent reviews safely: mark older duplicate per user_id as superseded_by_merge before UPDATE.
 * 4. Recompute B's rating counters from published reviews.
 * 5. Mark A status='merged', merged_into_business_id=B, and insert A.slug into business_aliases (302).
 * 6. Write zero-PII audit_logs entry.
 */
export async function mergeBusinesses(
  sourceId: string,
  targetId: string,
  actorUserId: string
) {
  if (sourceId === targetId) {
    throw new Error("Cannot merge a business into itself.");
  }

  const txDb = getTxDb();

  return txDb.transaction(async (tx) => {
    // 1. Deterministic lock order prevents deadlocks
    const orderedIds = [sourceId, targetId].sort();
    const locked = await tx.execute(sql`
      SELECT id, slug, status, merged_into_business_id
      FROM businesses
      WHERE id IN (${orderedIds[0]}::uuid, ${orderedIds[1]}::uuid)
      ORDER BY id ASC
      FOR UPDATE
    `);

    const rows = locked.rows as Array<{
      id: string;
      slug: string;
      status: string;
      merged_into_business_id: string | null;
    }>;

    const source = rows.find((r) => r.id === sourceId);
    const target = rows.find((r) => r.id === targetId);

    if (!source || !target) {
      throw new Error("Both source and target businesses must exist.");
    }
    if (target.status !== "active") {
      throw new Error("Target canonical business must be active.");
    }
    if (source.status === "merged") {
      throw new Error("Source business is already merged.");
    }

    // 2. Compress prior merge chains pointing to A -> B
    await tx
      .update(businesses)
      .set({ mergedIntoBusinessId: targetId, updatedAt: new Date() })
      .where(eq(businesses.mergedIntoBusinessId, sourceId));

    // Update any existing aliases pointing to A -> B
    await tx
      .update(businessAliases)
      .set({ businessId: targetId })
      .where(eq(businessAliases.businessId, sourceId));

    // 3. Re-parent reviews without violating uq_active_review_per_user
    await tx.execute(sql`
      UPDATE reviews r_src
      SET status = 'superseded_by_merge', updated_at = NOW()
      WHERE r_src.business_id = ${sourceId}::uuid
        AND r_src.user_id IS NOT NULL
        AND r_src.status IN ('published', 'pending_moderation')
        AND EXISTS (
          SELECT 1 FROM reviews r_tgt
          WHERE r_tgt.business_id = ${targetId}::uuid
            AND r_tgt.user_id = r_src.user_id
            AND r_tgt.status IN ('published', 'pending_moderation')
        )
    `);

    await tx
      .update(reviews)
      .set({ businessId: targetId, updatedAt: new Date() })
      .where(eq(reviews.businessId, sourceId));

    // 4. Recompute target B's exact denormalized rating counters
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
        WHERE business_id = ${targetId}::uuid
          AND status = 'published'
      ) agg
      WHERE b.id = ${targetId}::uuid
    `);

    // 5. Mark source A as merged & insert 7-day 302 redirect alias
    await tx
      .update(businesses)
      .set({
        status: "merged",
        mergedIntoBusinessId: targetId,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, sourceId));

    await tx
      .insert(businessAliases)
      .values({
        slug: source.slug,
        businessId: targetId,
        redirectMode: "302",
      })
      .onConflictDoUpdate({
        target: businessAliases.slug,
        set: { businessId: targetId, redirectMode: "302", promotedTo301At: null },
      });

    // 6. Zero-PII Audit Log
    await tx.insert(auditLogs).values({
      id: uuidv7(),
      actorUserId,
      action: "business.merge",
      entityType: "business",
      entityId: targetId,
      diffKeysJsonb: { sourceBusinessId: sourceId, targetBusinessId: targetId, aliasCreated: source.slug },
    });

    return { mergedSourceId: sourceId, canonicalTargetId: targetId, targetSlug: target.slug };
  });
}

/**
 * Cron maintenance: Promotes 302 aliases older than 7 days to permanent 301 redirects.
 */
export async function promoteMatureAliasesTo301(): Promise<number> {
  const res = await db.execute(sql`
    UPDATE business_aliases
    SET redirect_mode = '301', promoted_to_301_at = NOW()
    WHERE redirect_mode = '302'
      AND created_at <= NOW() - INTERVAL '7 days'
    RETURNING slug
  `);
  return res.rows.length;
}
