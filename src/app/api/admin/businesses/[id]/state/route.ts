import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import { setBusinessSubmissionState } from "@/modules/reviews/service";

const StateSchema = z.object({
  reviewSubmissionState: z.enum(["open", "verified_only", "frozen_under_spike"]),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser || sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = StateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid state payload." }, { status: 400 });
  }

  try {
    const updated = await setBusinessSubmissionState({
      businessId: id,
      state: parsed.data.reviewSubmissionState,
      actorUserId: sessionUser.id,
    });
    revalidateTag(`biz:${updated.slug}`);
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed." },
      { status: 400 }
    );
  }
}
