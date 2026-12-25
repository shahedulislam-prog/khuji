import { NextRequest } from "next/server";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { listAdminPendingClaims } from "@/modules/claims/service";
import { listAdminFlaggedReviews } from "@/modules/reviews/service";

export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const requestedLimit = Number(req.nextUrl.searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(requestedLimit) ? requestedLimit : 50;
  try {
    const [claims, flaggedReviews] = await Promise.all([
      listAdminPendingClaims(limit),
      listAdminFlaggedReviews(limit),
    ]);
    return adminJson({ claims, flaggedReviews });
  } catch {
    return adminJson({ error: "Unable to load admin moderation queues." }, { status: 500 });
  }
}
