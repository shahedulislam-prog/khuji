import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { SubmitClaimSchema, submitBusinessClaim } from "@/modules/claims/service";

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const turnstile = await verifyTurnstileToken(
    typeof body.turnstileToken === "string" ? body.turnstileToken : req.headers.get("X-Turnstile-Token")
  );
  if (!turnstile.ok) {
    return NextResponse.json({ error: "Bot verification failed." }, { status: 403 });
  }

  const parsed = SubmitClaimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid claim payload (NID photos are strictly prohibited).", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const claim = await submitBusinessClaim({
      claimantUserId: sessionUser.id,
      existingOrgId: sessionUser.organizationId,
      input: parsed.data,
    });
    return NextResponse.json(claim, { status: 201 });
  } catch (err) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return NextResponse.json(
        { error: "An active or pending claim already exists for this business." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to submit business claim." }, { status: 500 });
  }
}
