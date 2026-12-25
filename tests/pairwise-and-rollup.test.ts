import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { computeEloUpdate } from "@/modules/reviews/pairwise";

const thanasGeoJson = JSON.parse(
  readFileSync(resolve(process.cwd(), "config/dhaka-42-thanas.geojson"), "utf8")
) as {
  features: Array<{ properties: { slug: string } }>;
};

describe("Beli-Style Pairwise Elo & 42-Thana Dhaka Polygon Coverage", () => {
  it("rewards upsets with a larger Elo delta than expected wins", () => {
    const expectedWin = computeEloUpdate(1650, 1400, 10, 10);
    const upsetWin = computeEloUpdate(1400, 1650, 10, 10);

    expect(upsetWin.delta).toBeGreaterThan(expectedWin.delta);
    expect(upsetWin.winnerNextElo).toBe(1400 + upsetWin.delta);
    expect(upsetWin.loserNextElo).toBe(1650 - upsetWin.delta);
  });

  it("covers all 42+ Dhaka Metropolitan thanas plus Tongi in static GeoJSON", () => {
    const slugs = new Set(thanasGeoJson.features.map((f) => f.properties.slug));
    expect(thanasGeoJson.features.length).toBeGreaterThanOrEqual(42);
    for (const core of ["gulshan", "banani", "dhanmondi", "uttara-east", "mirpur", "tongi"]) {
      expect(slugs.has(core)).toBe(true);
    }
  });
});
