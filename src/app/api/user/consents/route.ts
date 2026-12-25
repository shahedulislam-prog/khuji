import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser, recordUserConsent } from "@/modules/auth/service";

const ConsentSchema = z.object({
  consentType: z.enum(["tos", "privacy_location", "proof_upload"]),
  policyVersion: z.string().trim().min(2).max(40),
});

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const parsed = ConsentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid consent payload." }, { status: 400 });
  }

  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1";
  await recordUserConsent({
    userId: user.id,
    consentType: parsed.data.consentType,
    policyVersion: parsed.data.policyVersion,
    clientIp,
  });

  return NextResponse.json({ ok: true, recorded: true }, { status: 201 });
}
