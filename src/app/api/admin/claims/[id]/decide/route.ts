import { NextRequest } from "next/server";
import { z } from "zod";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { decideBusinessClaim } from "@/modules/claims/service";

const DecideClaimSchema = z.object({
  decision: z.enum(["approved", "rejected", "revoked"]),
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
  const parsed = DecideClaimSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return adminJson({ error: "Invalid claim decision." }, { status: 400 });
  }

  try {
    const claim = await decideBusinessClaim({
      claimId: id,
      decision: parsed.data.decision,
      adminUserId: sessionUser.id,
    });
    return adminJson(claim, { status: 200 });
  } catch (err) {
    return adminJson(
      { error: err instanceof Error ? err.message : "Failed to update claim." },
      { status: 400 }
    );
  }
}
