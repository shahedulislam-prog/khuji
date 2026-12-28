import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { businesses, engagementTickets, reviews } from "@/db/schema";
import { withTenantScope } from "@/lib/tenant";
import { isLocalDemoMode, readLocalStore, writeLocalStore } from "@/lib/local-store";

/**
 * Flow E: Multi-Tenant B2B Merchant BI Queries.
 * Every query is strictly enclosed inside withTenantScope(sessionOrgId, actorUserId).
 * Org A can NEVER read or mutate Org B's branches, ratings, or engagement tickets.
 */
export async function getMerchantOverview(sessionOrgId: string | null, actorUserId: string) {
  return withTenantScope(sessionOrgId, actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      const orgBranches = store.businesses.filter((b) => b.organizationId === tenant.organizationId);
      const totalReviews = orgBranches.reduce((acc, b) => acc + b.ratingCount, 0);
      const totalRatingSum = orgBranches.reduce((acc, b) => acc + b.ratingSum, 0);
      const totalVerified = orgBranches.reduce((acc, b) => acc + b.verifiedRatingCount, 0);
      const orgTickets = (store.tickets ?? []).filter(
        (t) => t.organizationId === tenant.organizationId
      );
      return {
        organizationId: tenant.organizationId,
        summary: {
          branchCount: orgBranches.length,
          totalReviews,
          averageRating: totalReviews > 0 ? Number((totalRatingSum / totalReviews).toFixed(2)) : 0,
          verifiedSharePct: totalReviews > 0 ? Math.round((totalVerified / totalReviews) * 100) : 0,
          openRecoveryTickets: orgTickets.filter((t) => t.status === "open").length,
        },
        branches: orgBranches.map((b) => ({
          ...b,
          averageRating: b.ratingCount > 0 ? Number((b.ratingSum / b.ratingCount).toFixed(2)) : 0,
          qrFunnelPath: `/f/${b.slug}`,
        })),
        tickets: orgTickets,
      };
    }
    const orgBranches = await db
      .select({
        id: businesses.id,
        slug: businesses.slug,
        nameEn: businesses.nameEn,
        areaSlug: businesses.areaSlug,
        ratingSum: businesses.ratingSum,
        ratingCount: businesses.ratingCount,
        verifiedRatingSum: businesses.verifiedRatingSum,
        verifiedRatingCount: businesses.verifiedRatingCount,
        reviewSubmissionState: businesses.reviewSubmissionState,
      })
      .from(businesses)
      .where(tenant.scope(businesses.organizationId, eq(businesses.status, "active")));

    const openTickets = await db
      .select()
      .from(engagementTickets)
      .where(tenant.scope(engagementTickets.organizationId))
      .orderBy(desc(engagementTickets.createdAt))
      .limit(50);

    const totalReviews = orgBranches.reduce((acc, b) => acc + b.ratingCount, 0);
    const totalRatingSum = orgBranches.reduce((acc, b) => acc + b.ratingSum, 0);
    const totalVerified = orgBranches.reduce((acc, b) => acc + b.verifiedRatingCount, 0);

    return {
      organizationId: tenant.organizationId,
      summary: {
        branchCount: orgBranches.length,
        totalReviews,
        averageRating: totalReviews > 0 ? Number((totalRatingSum / totalReviews).toFixed(2)) : 0,
        verifiedSharePct: totalReviews > 0 ? Math.round((totalVerified / totalReviews) * 100) : 0,
        openRecoveryTickets: openTickets.filter((t) => t.status === "open").length,
      },
      branches: orgBranches.map((b) => ({
        ...b,
        averageRating: b.ratingCount > 0 ? Number((b.ratingSum / b.ratingCount).toFixed(2)) : 0,
        qrFunnelPath: `/f/${b.slug}`,
      })),
      tickets: openTickets,
    };
  });
}

/**
 * Closed-loop merchant reply to an engagement ticket.
 * Enforces tenant ownership strictly via withTenantScope — cross-tenant ticket IDs return null.
 */
export async function replyToEngagementTicket(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  ticketId: string;
  replyText: string;
  markResolved?: boolean;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      const ticket = (store.tickets ?? []).find(
        (t) => t.id === params.ticketId && t.organizationId === tenant.organizationId
      );
      if (!ticket) {
        throw new Error("Ticket not found in your organization.");
      }
      ticket.merchantReplyText = params.replyText.trim();
      ticket.status = params.markResolved ? "resolved" : "replied";
      writeLocalStore(store);
      return ticket;
    }
    const newStatus = params.markResolved ? "resolved" : "replied";
    const [updated] = await db
      .update(engagementTickets)
      .set({
        merchantReplyText: params.replyText.trim(),
        status: newStatus,
        resolvedAt: params.markResolved ? new Date() : null,
      })
      .where(
        tenant.scope(
          engagementTickets.organizationId,
          eq(engagementTickets.id, params.ticketId)
        )
      )
      .returning();

    if (!updated) {
      throw new Error("Ticket not found in your organization.");
    }
    return updated;
  });
}

/**
 * Scoped 30-day daily sentiment/rating rollup for Recharts B2B BI dashboard.
 */
export async function getMerchantDailyTrend(sessionOrgId: string | null, actorUserId: string) {
  return withTenantScope(sessionOrgId, actorUserId, async (tenant) => {
    if (isLocalDemoMode()) {
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
        days.push({
          day: d,
          review_count: 3 + (i % 4),
          avg_rating: "4.80",
          verified_count: 2 + (i % 3),
        });
      }
      return days;
    }
    const res = await db.execute(sql`
      SELECT
        TO_CHAR(DATE_TRUNC('day', r.created_at AT TIME ZONE 'Asia/Dhaka'), 'YYYY-MM-DD') AS day,
        COUNT(*)::int AS review_count,
        ROUND(AVG(r.overall_rating)::numeric, 2) AS avg_rating,
        COUNT(*) FILTER (WHERE r.verification_tier <> 'unverified')::int AS verified_count
      FROM reviews r
      INNER JOIN businesses b ON b.id = r.business_id
      WHERE b.organization_id = ${tenant.organizationId}::uuid
        AND r.status = 'published'
        AND r.created_at >= NOW() - INTERVAL '30 days'
      GROUP BY 1
      ORDER BY 1 ASC
    `);
    return res.rows as Array<{
      day: string;
      review_count: number;
      avg_rating: string;
      verified_count: number;
    }>;
  });
}
