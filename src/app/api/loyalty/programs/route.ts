import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import {
  createLoyaltyProgram,
  listOrgLoyaltyPrograms,
  toggleLoyaltyProgram,
} from "@/modules/loyalty/service";
import { TenantScopeError } from "@/lib/tenant";

const createProgramSchema = z.object({
  businessId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(80),
  cardType: z.enum(["stamp", "points", "tier"]).default("stamp"),
  stampsRequired: z.number().int().min(2).max(20).default(6),
  pointsPer100Bdt: z.number().int().min(1).max(100).default(10),
  rewardTitle: z.string().min(2).max(100),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

const patchProgramSchema = z.object({
  programId: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (sessionUser.role !== "merchant" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  try {
    const programs = await listOrgLoyaltyPrograms(sessionUser.organizationId, sessionUser.id);
    return NextResponse.json({ programs });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to load loyalty programs." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (sessionUser.role !== "merchant" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createProgramSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid loyalty program payload." }, { status: 400 });
  }

  try {
    const program = await createLoyaltyProgram({
      sessionOrgId: sessionUser.organizationId,
      actorUserId: sessionUser.id,
      ...parsed.data,
    });
    return NextResponse.json({ program }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create loyalty program." },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (sessionUser.role !== "merchant" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchProgramSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  try {
    const program = await toggleLoyaltyProgram({
      sessionOrgId: sessionUser.organizationId,
      actorUserId: sessionUser.id,
      ...parsed.data,
    });
    return NextResponse.json({ program });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update loyalty program." },
      { status: 400 }
    );
  }
}
