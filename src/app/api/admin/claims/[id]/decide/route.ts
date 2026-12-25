import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import { decideBusinessClaim } from "@/modules/claims/service";

const DecideClaimSchema = z.object({
  decision: z.enum(["approved", "rejected", "revoked"]),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getServerSessionUser(req.headers);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = DecideClaimSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid claim decision." }, { status: 400 });
  }

  try {
    const claim = await decideBusinessClaim({
      claimId: id,
      decision: parsed.data.decision,
      adminUserId: user.id,
    });
    return NextResponse.json(claim, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update claim." },
      { status: 400 }
    );
  }
}
