import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import {
  DailyShiftSchema,
  getBusinessHoursSchedule,
  replaceBusinessHours,
  resolveBusinessOpenStatus,
} from "@/modules/directory/hours";
import { TenantScopeError } from "@/lib/tenant";
import { isLocalDemoMode, readLocalStore, writeLocalStore } from "@/lib/local-store";

const ReplaceHoursSchema = z.object({
  shifts: z.array(DailyShiftSchema).max(28),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (req.nextUrl.searchParams.get("schedule") === "1") {
    const user = await getServerSessionUser(req.headers);
    if (!user || (user.role !== "merchant" && user.role !== "admin")) {
      return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
    }
    if (isLocalDemoMode()) {
      const store = readLocalStore();
      const biz = store.businesses.find(
        (b) => b.id === id && b.organizationId === user.organizationId
      );
      if (!biz) return NextResponse.json({ error: "Branch not found." }, { status: 404 });
      return NextResponse.json({ shifts: store.branchHours?.[id] ?? [] });
    }
    try {
      const shifts = await getBusinessHoursSchedule({
        sessionOrgId: user.organizationId,
        actorUserId: user.id,
        businessId: id,
      });
      return NextResponse.json({ shifts });
    } catch (err) {
      if (err instanceof TenantScopeError) {
        return NextResponse.json({ error: err.message }, { status: 403 });
      }
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Unable to load business hours." },
        { status: 404 }
      );
    }
  }
  try {
    const status = await resolveBusinessOpenStatus(id);
    return NextResponse.json(status, {
      status: 200,
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to evaluate business hours." },
      { status: 400 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getServerSessionUser(req.headers);
  if (!user || (user.role !== "merchant" && user.role !== "admin")) {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  const { id } = await context.params;
  const parsed = ReplaceHoursSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid weekly shift schedule.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (isLocalDemoMode()) {
    const store = readLocalStore();
    const biz = store.businesses.find(
      (b) => b.id === id && b.organizationId === user.organizationId
    );
    if (!biz) return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    store.branchHours = store.branchHours ?? {};
    store.branchHours[id] = parsed.data.shifts;
    writeLocalStore(store);
    return NextResponse.json({ slug: biz.slug, shifts: parsed.data.shifts }, { status: 200 });
  }

  try {
    const result = await replaceBusinessHours({
      sessionOrgId: user.organizationId,
      actorUserId: user.id,
      businessId: id,
      shifts: parsed.data.shifts,
    });
    revalidateTag(`biz:${result.slug}`);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23P01") {
      return NextResponse.json(
        { error: "Overlapping business hours rejected by PostgreSQL GIST exclusion constraint." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save business hours." },
      { status: 400 }
    );
  }
}
