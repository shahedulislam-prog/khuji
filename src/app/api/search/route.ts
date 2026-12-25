import { NextRequest, NextResponse } from "next/server";
import { roundCoordBucket, searchBusinesses } from "@/modules/directory/service";

/**
 * Public Geo + Banglish Search Endpoint.
 * Strictly cookie-free; returns Edge-cached responses (s-maxage=60, SWR=300)
 * using rounded 3-decimal coordinate buckets so nearby Dhaka users share CDN hits.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") ?? undefined;
  const area = sp.get("area") ?? undefined;
  const category = sp.get("category") ?? undefined;
  const rawLat = sp.get("lat");
  const rawLng = sp.get("lng");
  const limit = sp.get("limit") ? Number(sp.get("limit")) : 20;

  const lat = rawLat !== null && !Number.isNaN(Number(rawLat)) ? roundCoordBucket(Number(rawLat)) : undefined;
  const lng = rawLng !== null && !Number.isNaN(Number(rawLng)) ? roundCoordBucket(Number(rawLng)) : undefined;

  try {
    const result = await searchBusinesses({
      query: q,
      areaSlug: area,
      categorySlug: category,
      lat,
      lng,
      limit,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        "CDN-Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        "Vercel-CDN-Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Search temporarily unavailable", detail: err instanceof Error ? err.message : "unknown" },
      { status: 500 }
    );
  }
}
