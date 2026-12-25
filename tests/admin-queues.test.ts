import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/service", () => ({ getServerSessionUser: vi.fn() }));
vi.mock("@/modules/claims/service", () => ({ listAdminPendingClaims: vi.fn() }));
vi.mock("@/modules/reviews/service", () => ({ listAdminFlaggedReviews: vi.fn() }));

import { GET } from "@/app/api/admin/queues/route";
import { getServerSessionUser } from "@/modules/auth/service";
import { listAdminPendingClaims } from "@/modules/claims/service";
import { listAdminFlaggedReviews } from "@/modules/reviews/service";

describe("GET /api/admin/queues", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects non-admin callers without caching", async () => {
    vi.mocked(getServerSessionUser).mockResolvedValue(null);
    const response = await GET(new NextRequest("http://localhost/api/admin/queues"));

    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({ error: "Admin privileges required." });
    expect(listAdminPendingClaims).not.toHaveBeenCalled();
  });

  it("returns both moderation queues for admins", async () => {
    vi.mocked(getServerSessionUser).mockResolvedValue({
      id: "admin-id",
      email: "admin@example.test",
      displayName: "Admin",
      role: "admin",
      organizationId: null,
    });
    vi.mocked(listAdminPendingClaims).mockResolvedValue([]);
    vi.mocked(listAdminFlaggedReviews).mockResolvedValue([]);

    const response = await GET(new NextRequest("http://localhost/api/admin/queues"));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({ claims: [], flaggedReviews: [] });
    expect(listAdminPendingClaims).toHaveBeenCalledWith(50);
    expect(listAdminFlaggedReviews).toHaveBeenCalledWith(50);
  });
});
