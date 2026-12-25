import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { IssueQrTokenSchema, issueMerchantQrToken } from "@/modules/reviews/qr-tokens";
import { TenantScopeError } from "@/lib/tenant";

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user || (user.role !== "merchant" && user.role !== "admin")) {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  const parsed = IssueQrTokenSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid QR token configuration." }, { status: 400 });
  }

  try {
    const issued = await issueMerchantQrToken({
      sessionOrgId: user.organizationId,
      actorUserId: user.id,
      input: parsed.data,
    });
    return NextResponse.json(issued, { status: 201 });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not issue QR token." },
      { status: 400 }
    );
  }
}
