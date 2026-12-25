import { NextRequest, NextResponse } from "next/server";
import { promoteMatureAliasesTo301 } from "@/modules/directory/service";
import { purgeExpiredOpsRecords } from "@/modules/reviews/service";
import { purgeExpiredQrTokens } from "@/modules/reviews/qr-tokens";
import { runNightlyMetricsRollup } from "@/modules/analytics/rollup";

/**
 * Daily Maintenance & BI Reconciliation Cron (runs once daily at 02:00 Asia/Dhaka):
 * 1. Purges expired idempotency_keys (>24h) and old audit_logs (>180d)
 * 2. Promotes 7-day-old 302 business_aliases to permanent 301 redirects
 * 3. Purges expired counter qr_bill_tokens (>30d past expiry)
 * 4. Rolls up Asia/Dhaka daily_business_metrics for low-CU B2B analytics
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const expected = process.env.CRON_SECRET;

  if (!expected || authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [ops, promotedAliases, purgedQrTokens, rollup] = await Promise.all([
    purgeExpiredOpsRecords(),
    promoteMatureAliasesTo301(),
    purgeExpiredQrTokens(),
    runNightlyMetricsRollup(2),
  ]);

  return NextResponse.json({
    ok: true,
    ...ops,
    promotedAliasesTo301: promotedAliases,
    purgedQrTokens,
    dailyMetricRowsUpserted: rollup.rowsUpserted,
    ranAt: new Date().toISOString(),
  });
}
