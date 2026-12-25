import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { getMerchantDailyTrend, getMerchantOverview } from "@/modules/analytics/service";
import { TenantScopeError } from "@/lib/tenant";

/**
 * B2B Merchant BI Overview & 30-day Trend.
 * Strictly scoped to sessionUser.organizationId via withTenantScope — ignores all client org params.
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
    const [overview, trend] = await Promise.all([
      getMerchantOverview(sessionUser.organizationId, sessionUser.id),
      getMerchantDailyTrend(sessionUser.organizationId, sessionUser.id),
    ]);
    return NextResponse.json({ ...overview, dailyTrend: trend });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to load merchant analytics." }, { status: 500 });
  }
}
