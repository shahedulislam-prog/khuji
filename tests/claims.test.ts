import { describe, expect, it } from "vitest";
import { assertClaimProofKeyOwnership } from "@/modules/claims/service";
import { renderTrustBadgeSvg } from "@/lib/trust-badge";

describe("claim proof media ownership", () => {
  it("rejects a tmp claim proof key owned by another user", () => {
    expect(() =>
      assertClaimProofKeyOwnership(
        "11111111-1111-4111-8111-111111111111",
        "tmp/claim_proof/22222222-2222-4222-8222-222222222222/proof.webp"
      )
    ).toThrow(/ownership/i);
  });
});

describe("trust badge SVG", () => {
  it("escapes untrusted business names and stays under 4 KB", () => {
    const svg = renderTrustBadgeSvg({
      name: `<img src=x onerror="alert(1)"> & shop`,
      score: "4.87",
      verifiedCount: 14,
    });

    expect(svg).toContain("&lt;img");
    expect(svg).toContain("&amp; shop");
    expect(svg).not.toContain("<img");
    expect(Buffer.byteLength(svg, "utf8")).toBeLessThan(4 * 1024);
  });
});
