import { NextResponse } from "next/server";
import { getBusinessBySlug } from "@/modules/directory/service";
import { renderTrustBadgeSvg } from "@/lib/trust-badge";

const CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const resolved = await getBusinessBySlug(slug);

  if (resolved.kind !== "found") {
    return new NextResponse(
      `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="72" viewBox="0 0 300 72" role="img" aria-label="KHUJI listing not found"><rect width="300" height="72" rx="12" fill="#f8fafc" stroke="#cbd5e1"/><text x="20" y="43" font-family="Arial,sans-serif" font-size="16" fill="#475569">KHUJI listing not found · khuji.bd</text></svg>`,
      {
        status: 404,
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": CACHE_CONTROL,
        },
      }
    );
  }

  const { business, bayesianScore } = resolved;
  return new NextResponse(
    renderTrustBadgeSvg({
      name: business.nameEn,
      score: bayesianScore.toFixed(2),
      verifiedCount: business.verifiedRatingCount,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": CACHE_CONTROL,
      },
    }
  );
}
