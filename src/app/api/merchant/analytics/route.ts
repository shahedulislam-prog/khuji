import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { getMerchantDailyTrend, getMerchantOverview } from "@/modules/analytics/service";
import { getRolledUpOrgMetrics } from "@/modules/analytics/rollup";
import { TenantScopeError } from "@/lib/tenant";

/**
 * B2B Merchant BI Overview & 30-day Trend.
 * Prefers pre-aggregated daily_business_metrics (nightly rollup) to preserve Neon Free CU-hours,
 * falling back to live SQL aggregation only if the rollup table has not been populated yet.
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (sessionUser.role !== "merchant" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  try {
    const [overview, rolledUpTrend] = await Promise.all([
      getMerchantOverview(sessionUser.organizationId, sessionUser.id),
      getRolledUpOrgMetrics(sessionUser.organizationId, sessionUser.id, 30),
    ]);

    const dailyTrend =
      rolledUpTrend.length > 0
        ? rolledUpTrend
        : await getMerchantDailyTrend(sessionUser.organizationId, sessionUser.id);

    return NextResponse.json({
      ...overview,
      trendSource: rolledUpTrend.length > 0 ? "nightly_rollup" : "live_sql",
      dailyTrend,
    });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to load merchant analytics." }, { status: 500 });
  }
}
