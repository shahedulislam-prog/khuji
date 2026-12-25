import { NextRequest, NextResponse } from "next/server";
import { promoteMatureAliasesTo301 } from "@/modules/directory/service";
import { purgeExpiredOpsRecords } from "@/modules/reviews/service";

/**
 * Daily Maintenance Cron (Vercel Hobby daily cron or Stage 2 VPS cron).
 * - Purges expired idempotency_keys (>24h)
 * - Prunes audit_logs (>180d)
 * - Promotes 7-day-old 302 business_aliases to permanent 301 redirects
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const expected = process.env.CRON_SECRET;

  if (!expected || authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [ops, promotedAliases] = await Promise.all([
    purgeExpiredOpsRecords(),
    promoteMatureAliasesTo301(),
  ]);

  return NextResponse.json({
    ok: true,
    ...ops,
    promotedAliasesTo301: promotedAliases,
    ranAt: new Date().toISOString(),
  });
}
