import { NextRequest } from "next/server";
import { adminJson } from "@/lib/admin-api";
import { listAdminAuditLogs } from "@/modules/admin/service";
import { getServerSessionUser } from "@/modules/auth/service";

export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit") ?? 50), 1), 200);
  try {
    const items = await listAdminAuditLogs(limit);
    return adminJson({ items });
  } catch {
    return adminJson({ error: "Unable to load audit log." }, { status: 500 });
  }
}
