import { NextRequest } from "next/server";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { findDuplicateCandidates } from "@/modules/directory/service";

export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const nameEn = sp.get("nameEn") ?? "";
  const nameBn = sp.get("nameBn") ?? undefined;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));

  if (!nameEn || Number.isNaN(lat) || Number.isNaN(lng)) {
    return adminJson(
      { error: "nameEn, lat, and lng query parameters are required." },
      { status: 400 }
    );
  }

  try {
    const candidates = await findDuplicateCandidates({ nameEn, nameBn, lat, lng });
    return adminJson({ candidates }, { status: 200 });
  } catch {
    return adminJson({ error: "Duplicate search failed." }, { status: 500 });
  }
}
