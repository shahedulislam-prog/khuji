import { describe, expect, it } from "vitest";
import { computeTier, generateCardCode, segmentCustomer } from "@/modules/loyalty/service";

describe("Loyalty & AI Customer Segmentation", () => {
  it("generates KJ-prefixed scannable card codes", () => {
    const code = generateCardCode();
    expect(code).toMatch(/^KJ-[0-9A-F]{6}$/);
  });

  it("computes member, silver, and gold tiers accurately", () => {
    expect(computeTier(1, 200)).toBe("member");
    expect(computeTier(4, 900)).toBe("silver");
    expect(computeTier(2, 1600)).toBe("silver");
    expect(computeTier(10, 2000)).toBe("gold");
    expect(computeTier(5, 5500)).toBe("gold");
  });

  it("segments VIP, At Risk, Loyal, and New customers with CLV", () => {
    const now = new Date("2026-12-29T00:00:00Z");

    const vip = segmentCustomer({
      lifetimeVisits: 12,
      lifetimeSpendBdt: 8400,
      lastActivityAt: new Date("2026-12-25T00:00:00Z"),
      now,
    });
    expect(vip.segment).toBe("VIP");
    expect(vip.churnRisk).toBe("low");
    expect(vip.estimatedClvBdt).toBeGreaterThan(0);

    const atRisk = segmentCustomer({
      lifetimeVisits: 4,
      lifetimeSpendBdt: 2000,
      lastActivityAt: new Date("2026-11-01T00:00:00Z"),
      now,
    });
    expect(atRisk.segment).toBe("At Risk");
    expect(atRisk.churnRisk).toBe("high");

    const loyal = segmentCustomer({
      lifetimeVisits: 4,
      lifetimeSpendBdt: 1800,
      lastActivityAt: new Date("2026-12-20T00:00:00Z"),
      now,
    });
    expect(loyal.segment).toBe("Loyal");

    const fresh = segmentCustomer({
      lifetimeVisits: 1,
      lifetimeSpendBdt: 350,
      lastActivityAt: new Date("2026-12-28T00:00:00Z"),
      now,
    });
    expect(fresh.segment).toBe("New");
  });
});
