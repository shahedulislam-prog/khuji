import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Zero-DB fast healthcheck by default (never wakes Neon).
 * Pass ?deep=1 during the 48-hour Dhaka -> sin1 latency spike to measure Neon roundtrip.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const deep = req.nextUrl.searchParams.get("deep") === "1";

  if (!deep) {
    return NextResponse.json(
      { ok: true, mode: "edge-fast", region: process.env.VERCEL_REGION ?? "local", ts: startedAt },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({
      ok: true,
      mode: "deep-db",
      dbLatencyMs: Date.now() - startedAt,
      region: process.env.VERCEL_REGION ?? "local",
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB probe failed" },
      { status: 503 }
    );
  }
}
