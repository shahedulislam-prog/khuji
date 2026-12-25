import { describe, it, expect } from "vitest";
import { computeBayesianScore } from "@/lib/bayesian";

describe("computeBayesianScore (Verified-Weighted Ranking)", () => {
  it("prevents a single unverified 5-star review from beating a proven 4.6 verified business", () => {
    const oneReviewFake = computeBayesianScore({
      ratingSum: 5,
      ratingCount: 1,
      verifiedRatingSum: 0,
      verifiedRatingCount: 0,
    });
    const provenSpot = computeBayesianScore({
      ratingSum: 184,
      ratingCount: 40,
      verifiedRatingSum: 140,
      verifiedRatingCount: 30,
    });
    expect(provenSpot).toBeGreaterThan(oneReviewFake);
  });

  it("weights verified ratings higher than identical unverified ratings", () => {
    const unverified = computeBayesianScore({
      ratingSum: 25,
      ratingCount: 5,
      verifiedRatingSum: 0,
      verifiedRatingCount: 0,
    });
    const verified = computeBayesianScore({
      ratingSum: 25,
      ratingCount: 5,
      verifiedRatingSum: 25,
      verifiedRatingCount: 5,
    });
    expect(verified).toBeGreaterThan(unverified);
  });
});
