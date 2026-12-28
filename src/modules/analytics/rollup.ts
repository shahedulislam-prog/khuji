import { sql } from "drizzle-orm";
import { db } from "@/db";
import { withTenantScope } from "@/lib/tenant";
import { isLocalDemoMode } from "@/lib/local-store";

/**
 * Stage 1 Lightweight BI Nightly Rollup (runs inside daily /api/cron/reconcile).
 * Aggregates reviews & recovery tickets by Asia/Dhaka date into daily_business_metrics
 * so B2B dashboard loads read compact pre-rolled rows instead of scanning raw reviews.
 */
export async function runNightlyMetricsRollup(lookbackDays = 2): Promise<{ rowsUpserted: number }> {
  const safeDays = Math.min(Math.max(lookbackDays, 1), 30);

  const res = await db.execute(sql`
    WITH review_agg AS (
      SELECT
        (r.created_at AT TIME ZONE 'Asia/Dhaka')::date AS metric_date,
        r.business_id,
        b.organization_id,
        COUNT(*)::int AS review_count,
        COUNT(*) FILTER (WHERE r.verification_tier <> 'unverified')::int AS verified_review_count,
        COALESCE(SUM(r.overall_rating), 0)::int AS rating_sum,
        COALESCE(SUM(CASE WHEN r.verification_tier <> 'unverified' THEN r.overall_rating ELSE 0 END), 0)::int AS verified_rating_sum,
        COUNT(*) FILTER (WHERE r.overall_rating <= 2)::int AS low_rating_count
      FROM reviews r
      INNER JOIN businesses b ON b.id = r.business_id
      WHERE r.status = 'published'
        AND r.created_at >= NOW() - (${safeDays}::int * INTERVAL '1 day')
      GROUP BY 1, 2, 3
    ),
    ticket_agg AS (
      SELECT
        (t.created_at AT TIME ZONE 'Asia/Dhaka')::date AS metric_date,
        t.business_id,
        t.organization_id,
        COUNT(*)::int AS tickets_opened,
        COUNT(*) FILTER (WHERE t.status = 'resolved')::int AS tickets_resolved
      FROM engagement_tickets t
      WHERE t.created_at >= NOW() - (${safeDays}::int * INTERVAL '1 day')
      GROUP BY 1, 2, 3
    ),
    combined AS (
      SELECT
        COALESCE(r.metric_date, t.metric_date) AS metric_date,
        COALESCE(r.business_id, t.business_id) AS business_id,
        COALESCE(r.organization_id, t.organization_id) AS organization_id,
        COALESCE(r.review_count, 0) AS review_count,
        COALESCE(r.verified_review_count, 0) AS verified_review_count,
        COALESCE(r.rating_sum, 0) AS rating_sum,
        COALESCE(r.verified_rating_sum, 0) AS verified_rating_sum,
        COALESCE(r.low_rating_count, 0) AS low_rating_count,
        COALESCE(t.tickets_opened, 0) AS tickets_opened,
        COALESCE(t.tickets_resolved, 0) AS tickets_resolved
      FROM review_agg r
      FULL OUTER JOIN ticket_agg t
        ON r.metric_date = t.metric_date AND r.business_id = t.business_id
    )
    INSERT INTO daily_business_metrics (
      metric_date, business_id, organization_id,
      review_count, verified_review_count, rating_sum, verified_rating_sum,
      low_rating_count, tickets_opened, tickets_resolved, updated_at
    )
    SELECT
      metric_date, business_id, organization_id,
      review_count, verified_review_count, rating_sum, verified_rating_sum,
      low_rating_count, tickets_opened, tickets_resolved, NOW()
    FROM combined
    ON CONFLICT (metric_date, business_id) DO UPDATE SET
      organization_id = EXCLUDED.organization_id,
      review_count = EXCLUDED.review_count,
      verified_review_count = EXCLUDED.verified_review_count,
      rating_sum = EXCLUDED.rating_sum,
      verified_rating_sum = EXCLUDED.verified_rating_sum,
      low_rating_count = EXCLUDED.low_rating_count,
      tickets_opened = EXCLUDED.tickets_opened,
      tickets_resolved = EXCLUDED.tickets_resolved,
      updated_at = NOW()
    RETURNING metric_date
  `);

  return { rowsUpserted: res.rows.length };
}

/**
 * Reads 30-day rolled-up BI metrics strictly scoped to the merchant's server session orgId.
 */
export async function getRolledUpOrgMetrics(sessionOrgId: string | null, actorUserId: string, days = 30) {
  if (isLocalDemoMode()) return [];
  const safeDays = Math.min(Math.max(days, 7), 90);
  return withTenantScope(sessionOrgId, actorUserId, async (tenant) => {
    const res = await db.execute(sql`
      SELECT
        TO_CHAR(metric_date, 'YYYY-MM-DD') AS day,
        SUM(review_count)::int AS review_count,
        SUM(verified_review_count)::int AS verified_count,
        CASE WHEN SUM(review_count) > 0
          THEN ROUND(SUM(rating_sum)::numeric / SUM(review_count), 2)
          ELSE 0 END AS avg_rating,
        SUM(low_rating_count)::int AS low_rating_count,
        SUM(tickets_opened)::int AS tickets_opened,
        SUM(tickets_resolved)::int AS tickets_resolved
      FROM daily_business_metrics
      WHERE organization_id = ${tenant.organizationId}::uuid
        AND metric_date >= ((NOW() AT TIME ZONE 'Asia/Dhaka')::date - ${safeDays}::int)
      GROUP BY metric_date
      ORDER BY metric_date ASC
    `);

    return res.rows as Array<{
      day: string;
      review_count: number;
      verified_count: number;
      avg_rating: string;
      low_rating_count: number;
      tickets_opened: number;
      tickets_resolved: number;
    }>;
  });
}
