import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/modules/auth/service";
import { replyToEngagementTicket } from "@/modules/analytics/service";
import { TenantScopeError } from "@/lib/tenant";

const ReplySchema = z.object({
  ticketId: z.string().uuid(),
  replyText: z.string().trim().min(2).max(1500),
  markResolved: z.boolean().optional().default(false),
});

export async function PATCH(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser || (sessionUser.role !== "merchant" && sessionUser.role !== "admin")) {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  const parsed = ReplySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reply payload.", issues: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const updated = await replyToEngagementTicket({
      sessionOrgId: sessionUser.organizationId,
      actorUserId: sessionUser.id,
      ...parsed.data,
    });
    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to update ticket." },
      { status: 404 }
    );
  }
}
