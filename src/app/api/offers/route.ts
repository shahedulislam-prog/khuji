import { NextRequest, NextResponse } from "next/server";
import { listPublicOffers } from "@/modules/loyalty/service";

export async function GET(req: NextRequest) {
  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "18");
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 50) : 18;

  try {
    const offers = await listPublicOffers(limit);
    return NextResponse.json(
      { offers },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch {
    return NextResponse.json({ offers: [] });
  }
}
