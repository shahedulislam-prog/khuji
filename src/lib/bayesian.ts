export interface BayesianRatingInput {
  ratingSum: number;
  ratingCount: number;
  verifiedRatingSum: number;
  verifiedRatingCount: number;
  /** Category baseline mean C (default 3.8 for Dhaka dining/services) */
  categoryMean?: number;
  /** Minimum review threshold m (default 10) */
  minThreshold?: number;
  /** Extra weight multiplier given to transaction-verified reviews (default 2.0) */
  verifiedWeight?: number;
}

/**
 * Computes Bayesian-smoothed trust score weighted toward verified reviews:
 *   Score = (v / (v + m)) * R + (m / (v + m)) * C
 *
 * Verified reviews count with `verifiedWeight` (default 2x) so a 1-review fake 5.0
 * cannot outrank a 40-review 4.6 business with verified receipt/TrxID proofs.
 */
export function computeBayesianScore(input: BayesianRatingInput): number {
  const C = input.categoryMean ?? 3.8;
  const m = input.minThreshold ?? 10;
  const w = input.verifiedWeight ?? 2.0;

  const unverifiedCount = Math.max(0, input.ratingCount - input.verifiedRatingCount);
  const unverifiedSum = Math.max(0, input.ratingSum - input.verifiedRatingSum);

  const effectiveV = unverifiedCount + input.verifiedRatingCount * w;
  if (effectiveV <= 0) {
    return Number(C.toFixed(4));
  }

  const effectiveSum = unverifiedSum + input.verifiedRatingSum * w;
  const R = effectiveSum / effectiveV;

  const score = (effectiveV / (effectiveV + m)) * R + (m / (effectiveV + m)) * C;
  return Number(score.toFixed(4));
}
