import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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
  const user = await getServerSessionUser(req.headers);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = ModerateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid moderation status." }, { status: 400 });
  }

  try {
    const updated = await moderateReviewStatus({
      reviewId: id,
      newStatus: parsed.data.status,
      actorUserId: user.id,
    });
    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    if (err instanceof ReviewServiceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Moderation update failed." }, { status: 500 });
  }
}
