import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { getMerchantCustomerInsights } from "@/modules/loyalty/service";
import { TenantScopeError } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (sessionUser.role !== "merchant" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Merchant access required." }, { status: 403 });
  }

  try {
    const insights = await getMerchantCustomerInsights(sessionUser.organizationId, sessionUser.id);
    return NextResponse.json(insights);
  } catch (err) {
    if (err instanceof TenantScopeError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to load customer insights." }, { status: 500 });
  }
}
