import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import {
  createMerchantOffer,
  listOrgOffers,
  toggleMerchantOffer,
} from "@/modules/loyalty/service";
import { TenantScopeError } from "@/lib/tenant";

const createOfferSchema = z.object({
  businessId: z.string().uuid(),
  title: z.string().min(3).max(90),
  description: z.string().min(5).max(240),
  badgeLabel: z.string().min(2).max(24).default("PERK"),
  offerType: z.enum(["discount", "b1g1", "loyalty_reward", "return_visit"]).default("discount"),
  promoCode: z.string().max(24).optional().nullable(),
  validDays: z.number().int().min(1).max(365).optional(),
});

const patchOfferSchema = z.object({
  offerId: z.string().uuid(),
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
    const offers = await listOrgOffers(sessionUser.organizationId, sessionUser.id);
    return NextResponse.json({ offers });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to load merchant offers." }, { status: 500 });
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
  const parsed = createOfferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid offer payload." }, { status: 400 });
  }

  try {
    const validUntil = parsed.data.validDays
      ? new Date(Date.now() + parsed.data.validDays * 24 * 60 * 60 * 1000)
      : null;

    const offer = await createMerchantOffer({
      sessionOrgId: sessionUser.organizationId,
      actorUserId: sessionUser.id,
      businessId: parsed.data.businessId,
      title: parsed.data.title,
      description: parsed.data.description,
      badgeLabel: parsed.data.badgeLabel,
      offerType: parsed.data.offerType,
      promoCode: parsed.data.promoCode,
      validUntil,
    });
    return NextResponse.json({ offer }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create offer." },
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
  const parsed = patchOfferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid offer update." }, { status: 400 });
  }

  try {
    const offer = await toggleMerchantOffer({
      sessionOrgId: sessionUser.organizationId,
      actorUserId: sessionUser.id,
      ...parsed.data,
    });
    return NextResponse.json({ offer });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update offer." },
      { status: 400 }
    );
  }
}
