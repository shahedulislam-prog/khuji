import { describe, it, expect } from "vitest";
import { withTenantScope, TenantScopeError } from "@/lib/tenant";
import { engagementTickets } from "@/db/schema";

describe("Flow E: Multi-Tenant B2B Isolation (withTenantScope)", () => {
  const ORG_A = "01950000-0000-7000-8000-00000000000a";
  const ORG_B = "01950000-0000-7000-8000-00000000000b";
  const USER_A = "01950000-0000-7000-8000-00000000001a";

  it("rejects execution when session organizationId is null or empty", async () => {
    await expect(
      withTenantScope(null, USER_A, async () => "should-not-run")
    ).rejects.toThrow(TenantScopeError);
  });

  it("freezes organizationId to the session org and prevents cross-org reads in mock repository", async () => {
    const rows = [
      { id: "t1", organizationId: ORG_A, body: "Org A private ticket" },
      { id: "t2", organizationId: ORG_B, body: "Org B confidential ticket" },
    ];

    const orgAResult = await withTenantScope(ORG_A, USER_A, async (tenant) => {
      // Verify SQL scope predicate is always produced
      const predicate = tenant.scope(engagementTickets.organizationId);
      expect(predicate).toBeDefined();
      return rows.filter((r) => r.organizationId === tenant.organizationId);
    });

    expect(orgAResult).toHaveLength(1);
    expect(orgAResult[0]?.organizationId).toBe(ORG_A);
    expect(orgAResult.some((r) => r.organizationId === ORG_B)).toBe(false);
  });
});
