import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import { issueLoyaltyStampOrRedeem } from "@/modules/loyalty/service";
import { TenantScopeError } from "@/lib/tenant";

const stampSchema = z
  .object({
    programId: z.string().uuid().optional(),
    businessId: z.string().uuid().optional().nullable(),
    cardCode: z.string().min(4).max(24).optional(),
    customerEmail: z.string().email().optional(),
    action: z.enum(["earn", "redeem"]).default("earn"),
    stamps: z.number().int().min(1).max(10).default(1),
    spendBdt: z.number().int().min(0).max(500000).default(0),
    note: z.string().max(160).optional(),
  })
  .refine((d) => Boolean(d.cardCode || (d.customerEmail && d.programId)), {
    message: "Provide a cardCode or both customerEmail and programId.",
  });

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (sessionUser.role !== "merchant" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = stampSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid stamp request." },
      { status: 400 }
    );
  }

  try {
    const result = await issueLoyaltyStampOrRedeem({
      sessionOrgId: sessionUser.organizationId,
      actorUserId: sessionUser.id,
      ...parsed.data,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process loyalty transaction." },
      { status: 400 }
    );
  }
}
