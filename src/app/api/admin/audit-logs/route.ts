import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { getServerSessionUser } from "@/modules/auth/service";

export async function GET(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit") ?? 50), 1), 200);
  const rows = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);

  return NextResponse.json({ items: rows }, { headers: { "Cache-Control": "private, no-store" } });
}
