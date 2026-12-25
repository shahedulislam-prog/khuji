import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { findDuplicateCandidates } from "@/modules/directory/service";

export async function GET(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const nameEn = sp.get("nameEn") ?? "";
  const nameBn = sp.get("nameBn") ?? undefined;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));

  if (!nameEn || Number.isNaN(lat) || Number.isNaN(lng)) {
    return NextResponse.json(
      { error: "nameEn, lat, and lng query parameters are required." },
      { status: 400 }
    );
  }

  const candidates = await findDuplicateCandidates({ nameEn, nameBn, lat, lng });
  return NextResponse.json({ candidates }, { status: 200 });
}
