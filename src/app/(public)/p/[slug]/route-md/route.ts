import { NextResponse } from "next/server";
import { getBusinessBySlug } from "@/modules/directory/service";

/**
 * Agentic Web / GEO Markdown representation for LLM crawlers and structured discovery.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const resolved = await getBusinessBySlug(slug);

  if (resolved.kind !== "found") {
    return new NextResponse("# Not Found\n", {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }

  const { business, bayesianScore, reviews } = resolved;
  const lines = [
    `# ${business.nameEn}${business.nameBn ? ` (${business.nameBn})` : ""}`,
    `- Area: ${business.areaSlug}, Dhaka, Bangladesh`,
    `- Category: ${business.categorySlug}`,
    `- Trust Score (Bayesian): ${bayesianScore.toFixed(2)} / 5`,
    `- Reviews: ${business.ratingCount} total (${business.verifiedRatingCount} transaction-verified)`,
    "",
    "## Recent Verified & Community Reviews",
    ...reviews.slice(0, 10).map(
      (r) => `- **${r.overallRating}/5** [${r.verificationTier}] by ${r.authorDisplaySnapshot}: ${r.bodyText ?? "(Quick micro-rating)"}`
    ),
  ];

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
