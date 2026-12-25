import { desc } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";

export async function listAdminAuditLogs(limit = 50) {
  const safeLimit = Math.min(Math.max(Math.floor(Number.isFinite(limit) ? limit : 50), 1), 200);
  return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(safeLimit);
}
