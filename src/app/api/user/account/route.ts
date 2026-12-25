import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import { executePdpaAccountErasure } from "@/modules/auth/otp";

const DeleteAccountSchema = z.object({
  confirmPhrase: z.literal("DELETE_MY_KHUJI_ACCOUNT"),
});

/**
 * PDPA 2026 Account Erasure Endpoint.
 * Severs user FK from reviews (ON DELETE SET NULL) while preserving anonymized rating math.
 */
export async function DELETE(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const parsed = DeleteAccountSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Explicit confirmPhrase 'DELETE_MY_KHUJI_ACCOUNT' required." },
      { status: 400 }
    );
  }

  const result = await executePdpaAccountErasure(user.id);
  const res = NextResponse.json(result, { status: 200 });
  res.cookies.delete("better-auth.session_token");
  return res;
}
