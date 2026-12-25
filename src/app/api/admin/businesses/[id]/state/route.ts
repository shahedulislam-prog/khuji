import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { adminJson } from "@/lib/admin-api";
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
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = StateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return adminJson({ error: "Invalid state payload." }, { status: 400 });
  }

  try {
    const updated = await setBusinessSubmissionState({
      businessId: id,
      state: parsed.data.reviewSubmissionState,
      actorUserId: sessionUser.id,
    });
    revalidateTag(`biz:${updated.slug}`);
    return adminJson(updated);
  } catch (err) {
    return adminJson(
      { error: err instanceof Error ? err.message : "Update failed." },
      { status: 400 }
    );
  }
}
