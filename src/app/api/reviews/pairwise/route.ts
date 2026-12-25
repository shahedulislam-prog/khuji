import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import {
  PairwiseVoteSchema,
  submitPairwisePreference,
  suggestPairwiseOpponent,
} from "@/modules/reviews/pairwise";

export async function GET(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const businessId = sp.get("businessId");
  const areaSlug = sp.get("area");
  const categorySlug = sp.get("category");

  if (!businessId || !areaSlug || !categorySlug) {
    return NextResponse.json(
      { error: "businessId, area, and category query parameters are required." },
      { status: 400 }
    );
  }

  const candidates = await suggestPairwiseOpponent({
    userId: user.id,
    businessId,
    areaSlug,
    categorySlug,
  });

  return NextResponse.json({ candidates }, { status: 200 });
}

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const parsed = PairwiseVoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid pairwise vote payload.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await submitPairwisePreference({
      userId: user.id,
      winnerBusinessId: parsed.data.winnerBusinessId,
      loserBusinessId: parsed.data.loserBusinessId,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return NextResponse.json(
        { error: "You have already compared these two businesses." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pairwise vote failed." },
      { status: 400 }
    );
  }
}
