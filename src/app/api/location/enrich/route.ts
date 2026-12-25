import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { detectDhakaThana, enrichDhakaAddress } from "@/modules/location/service";

/**
 * Stateless Dhaka address enrichment helper (authenticated onboarding/claim only).
 * Supports either ?q=Banani Road 11 (stateless Barikoi helper) or ?lat=23.79&lng=90.40 (0-call PostGIS ST_Contains).
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const lat = sp.get("lat");
  const lng = sp.get("lng");
  const q = sp.get("q");

  if (lat && lng) {
    try {
      const thana = await detectDhakaThana(Number(lat), Number(lng));
      return NextResponse.json({ provider: "postgis_static", thana });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Coordinates outside Bangladesh." },
        { status: 400 }
      );
    }
  }

  if (q) {
    const result = await enrichDhakaAddress(q);
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "Provide either q or lat+lng query parameters." }, { status: 400 });
}
