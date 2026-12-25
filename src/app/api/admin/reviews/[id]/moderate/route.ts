import { NextRequest } from "next/server";
import { z } from "zod";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { moderateReviewStatus, ReviewServiceError } from "@/modules/reviews/service";

const ModerateSchema = z.object({
  status: z.enum(["published", "quarantined_fraud", "under_legal_review"]),
});

/**
 * Incident Runbook #3 (quarantined_fraud) & Runbook #4 (under_legal_review).
 * Never hard-deletes evidentiary records; atomically recalculates parent business rating counters.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = ModerateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return adminJson({ error: "Invalid moderation status." }, { status: 400 });
  }

  try {
    const updated = await moderateReviewStatus({
      reviewId: id,
      newStatus: parsed.data.status,
      actorUserId: sessionUser.id,
    });
    return adminJson(updated, { status: 200 });
  } catch (err) {
    if (err instanceof ReviewServiceError) {
      return adminJson({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    return adminJson({ error: "Moderation update failed." }, { status: 500 });
  }
}
