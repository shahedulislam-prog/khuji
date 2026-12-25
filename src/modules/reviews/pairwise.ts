import { sql } from "drizzle-orm";
import { z } from "zod";
import { db, getTxDb } from "@/db";
import { businesses, pairwisePreferences } from "@/db/schema";
import { uuidv7 } from "@/lib/uuidv7";

export const PairwiseVoteSchema = z
  .object({
    winnerBusinessId: z.string().uuid(),
    loserBusinessId: z.string().uuid(),
  })
  .refine((d) => d.winnerBusinessId !== d.loserBusinessId, {
    message: "Winner and loser must be distinct businesses.",
  });

/**
 * Pure Elo delta calculation (K-factor adapts: 32 for <30 matches, 16 for established listings).
 */
export function computeEloUpdate(
  winnerElo: number,
  loserElo: number,
  winnerMatches: number,
  loserMatches: number
): { winnerNextElo: number; loserNextElo: number; delta: number } {
  const expectedWin = 1 / (1 + Math.pow(10, (loserElo - winnerElo) / 400));
  const kWinner = winnerMatches < 30 ? 32 : 16;
  const kLoser = loserMatches < 30 ? 32 : 16;
  const kEffective = Math.round((kWinner + kLoser) / 2);

  const delta = Math.max(1, Math.round(kEffective * (1 - expectedWin)));
  return {
    winnerNextElo: winnerElo + delta,
    loserNextElo: Math.max(800, loserElo - delta),
    delta,
  };
}

/**
 * Records a Beli-style head-to-head consumer preference tap inside a deadlock-free ACID transaction.
 * Enforces same-category comparison and 1 vote per user per unordered pair (uq_pairwise_user_pair).
 */
export async function submitPairwisePreference(params: {
  userId: string;
  winnerBusinessId: string;
  loserBusinessId: string;
}) {
  const txDb = getTxDb();

  return txDb.transaction(async (tx) => {
    const orderedIds = [params.winnerBusinessId, params.loserBusinessId].sort();
    const locked = await tx.execute(sql`
      SELECT id, category_slug, status, pairwise_elo, pairwise_matches
      FROM businesses
      WHERE id IN (${orderedIds[0]}::uuid, ${orderedIds[1]}::uuid)
      ORDER BY id ASC
      FOR UPDATE
    `);

    const rows = locked.rows as Array<{
      id: string;
      category_slug: string;
      status: string;
      pairwise_elo: number;
      pairwise_matches: number;
    }>;

    const winner = rows.find((r) => r.id === params.winnerBusinessId);
    const loser = rows.find((r) => r.id === params.loserBusinessId);

    if (!winner || !loser || winner.status !== "active" || loser.status !== "active") {
      throw new Error("Both businesses must be active listings.");
    }
    if (winner.category_slug !== loser.category_slug) {
      throw new Error("Pairwise comparisons must be within the same category.");
    }

    const { winnerNextElo, loserNextElo, delta } = computeEloUpdate(
      Number(winner.pairwise_elo),
      Number(loser.pairwise_elo),
      Number(winner.pairwise_matches),
      Number(loser.pairwise_matches)
    );

    const voteId = uuidv7();
    await tx.insert(pairwisePreferences).values({
      id: voteId,
      userId: params.userId,
      categorySlug: winner.category_slug,
      winnerBusinessId: winner.id,
      loserBusinessId: loser.id,
      eloDelta: delta,
    });

    await tx.execute(sql`
      UPDATE businesses
      SET pairwise_elo = ${winnerNextElo}, pairwise_matches = pairwise_matches + 1, updated_at = NOW()
      WHERE id = ${winner.id}::uuid
    `);

    await tx.execute(sql`
      UPDATE businesses
      SET pairwise_elo = ${loserNextElo}, pairwise_matches = pairwise_matches + 1, updated_at = NOW()
      WHERE id = ${loser.id}::uuid
    `);

    return {
      voteId,
      categorySlug: winner.category_slug,
      winner: { id: winner.id, newElo: winnerNextElo },
      loser: { id: loser.id, newElo: loserNextElo },
      delta,
    };
  });
}

/**
 * Fetches a smart head-to-head matchup for a consumer right after they publish a review
 * (pairs the just-reviewed business against a nearby same-category Dhaka peer they haven't compared yet).
 */
export async function suggestPairwiseOpponent(params: {
  userId: string;
  businessId: string;
  areaSlug: string;
  categorySlug: string;
}) {
  const res = await db.execute(sql`
    SELECT b.id, b.slug, b.name_en, b.name_bn, b.area_slug, b.pairwise_elo
    FROM businesses b
    WHERE b.status = 'active'
      AND b.id <> ${params.businessId}::uuid
      AND b.category_slug = ${params.categorySlug}
      AND b.area_slug = ${params.areaSlug}
      AND NOT EXISTS (
        SELECT 1 FROM pairwise_preferences p
        WHERE p.user_id = ${params.userId}::uuid
          AND LEAST(p.winner_business_id, p.loser_business_id) = LEAST(${params.businessId}::uuid, b.id)
          AND GREATEST(p.winner_business_id, p.loser_business_id) = GREATEST(${params.businessId}::uuid, b.id)
      )
    ORDER BY b.rating_count DESC, b.pairwise_matches ASC
    LIMIT 3
  `);

  return res.rows as Array<{
    id: string;
    slug: string;
    name_en: string;
    name_bn: string | null;
    area_slug: string;
    pairwise_elo: number;
  }>;
}
