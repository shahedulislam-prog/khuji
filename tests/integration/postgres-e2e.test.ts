import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";
import { uuidv7 } from "@/lib/uuidv7";

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
const runIfDb = TEST_DB_URL ? describe : describe.skip;

type ReviewServiceModule = typeof import("@/modules/reviews/service");
type DirectoryServiceModule = typeof import("@/modules/directory/service");
type PairwiseModule = typeof import("@/modules/reviews/pairwise");
type AnalyticsModule = typeof import("@/modules/analytics/service");
type TenantModule = typeof import("@/lib/tenant");
type ReviewRouteModule = typeof import("@/app/api/reviews/route");

/**
 * Full PostgreSQL 16 + PostGIS service integration harness. All service imports
 * use a real pg-backed Drizzle instance connected to TEST_DATABASE_URL.
 */
runIfDb("PostgreSQL 16 + PostGIS Production Invariants E2E", () => {
  let pool: Pool;
  let closeServicePool: () => Promise<void> = async () => {};
  let reviewService: ReviewServiceModule;
  let directoryService: DirectoryServiceModule;
  let pairwiseService: PairwiseModule;
  let analyticsService: AnalyticsModule;
  let tenantModule: TenantModule;
  let reviewRoute: ReviewRouteModule;
  let activeRouteUserId = "";
  let previousEnvironment: {
    databaseUrl: string | undefined;
    directDatabaseUrl: string | undefined;
    serverPepper: string | undefined;
  };
  let createdBusinessIds: string[] = [];
  let createdUserIds: string[] = [];
  let createdOrganizationIds: string[] = [];

  beforeAll(async () => {
    previousEnvironment = {
      databaseUrl: process.env.DATABASE_URL,
      directDatabaseUrl: process.env.DATABASE_URL_DIRECT,
      serverPepper: process.env.SERVER_PEPPER,
    };
    process.env.DATABASE_URL = TEST_DB_URL;
    process.env.DATABASE_URL_DIRECT = TEST_DB_URL;
    process.env.SERVER_PEPPER ??= "integration-test-server-pepper-minimum-16";

    pool = new Pool({ connectionString: TEST_DB_URL });
    const migration1 = fs.readFileSync(
      path.resolve("src/db/migrations/0001_initial_khuji_production.sql"),
      "utf8"
    );
    const migration2 = fs.readFileSync(
      path.resolve("src/db/migrations/0002_backend_hardening.sql"),
      "utf8"
    );
    await pool.query(migration1);
    await pool.query(migration2);

    vi.doMock("@/db", async () => {
      const [{ drizzle }, { Pool: PgPool }, schema] = await Promise.all([
        import("drizzle-orm/node-postgres"),
        import("pg"),
        import("@/db/schema"),
      ]);
      const servicePool = new PgPool({ connectionString: TEST_DB_URL });
      const testDb = drizzle(servicePool, { schema, logger: false });
      closeServicePool = () => servicePool.end();
      return {
        db: testDb,
        getTxDb: () => testDb,
      };
    });

    vi.doMock("@/modules/auth/service", () => ({
      getServerSessionUser: async () => ({
        id: activeRouteUserId,
        displayName: "Integration Reviewer",
        organizationId: null,
        role: "consumer",
      }),
    }));
    vi.doMock("next/cache", async () => ({
      ...(await vi.importActual<typeof import("next/cache")>("next/cache")),
      revalidateTag: vi.fn(),
    }));

    [
      reviewService,
      directoryService,
      pairwiseService,
      analyticsService,
      tenantModule,
      reviewRoute,
    ] = await Promise.all([
      import("@/modules/reviews/service"),
      import("@/modules/directory/service"),
      import("@/modules/reviews/pairwise"),
      import("@/modules/analytics/service"),
      import("@/lib/tenant"),
      import("@/app/api/reviews/route"),
    ]);
  }, 30_000);

  afterEach(async () => {
    if (!pool) return;

    await pool.query(
      `DELETE FROM audit_logs
       WHERE entity_id = ANY($1::uuid[])
          OR actor_user_id = ANY($2::uuid[])`,
      [createdBusinessIds, createdUserIds]
    );
    await pool.query(`DELETE FROM idempotency_keys WHERE user_id = ANY($1::uuid[])`, [
      createdUserIds,
    ]);
    await pool.query(`DELETE FROM businesses WHERE id = ANY($1::uuid[])`, [createdBusinessIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [createdUserIds]);
    await pool.query(`DELETE FROM organizations WHERE id = ANY($1::uuid[])`, [
      createdOrganizationIds,
    ]);

    createdBusinessIds = [];
    createdUserIds = [];
    createdOrganizationIds = [];
    activeRouteUserId = "";
  });

  afterAll(async () => {
    await closeServicePool();
    await pool?.end();

    if (previousEnvironment) {
      if (previousEnvironment.databaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousEnvironment.databaseUrl;

      if (previousEnvironment.directDatabaseUrl === undefined) {
        delete process.env.DATABASE_URL_DIRECT;
      } else {
        process.env.DATABASE_URL_DIRECT = previousEnvironment.directDatabaseUrl;
      }

      if (previousEnvironment.serverPepper === undefined) delete process.env.SERVER_PEPPER;
      else process.env.SERVER_PEPPER = previousEnvironment.serverPepper;
    }
  });

  async function createOrganization(name: string): Promise<string> {
    const id = uuidv7();
    createdOrganizationIds.push(id);
    await pool.query(`INSERT INTO organizations (id, brand_name) VALUES ($1, $2)`, [id, name]);
    return id;
  }

  async function createUser(organizationId: string | null = null): Promise<string> {
    const id = uuidv7();
    createdUserIds.push(id);
    await pool.query(
      `INSERT INTO users (id, email, display_name, role, organization_id)
       VALUES ($1, $2, 'Integration Tester', $3, $4)`,
      [id, `integration-${id}@example.test`, organizationId ? "merchant" : "consumer", organizationId]
    );
    return id;
  }

  async function createBusiness(options: {
    categorySlug?: string;
    organizationId?: string | null;
    name?: string;
  } = {}): Promise<string> {
    const id = uuidv7();
    createdBusinessIds.push(id);
    await pool.query(
      `INSERT INTO businesses
         (id, organization_id, slug, name_en, category_slug, area_slug, search_normalized)
       VALUES ($1, $2, $3, $4, $5, 'dhanmondi', $6)`,
      [
        id,
        options.organizationId ?? null,
        `integration-${id}`,
        options.name ?? "Integration Test Cafe",
        options.categorySlug ?? "cafes",
        `integration ${options.name ?? "cafe"}`,
      ]
    );
    return id;
  }

  async function insertReview(options: {
    businessId: string;
    userId: string;
    rating: number;
    status?: string;
    verificationTier?: string;
  }): Promise<string> {
    const id = uuidv7();
    await pool.query(
      `INSERT INTO reviews
         (id, business_id, user_id, author_display_snapshot, overall_rating, status, verification_tier)
       VALUES ($1, $2, $3, 'Integration Tester', $4, $5, $6)`,
      [
        id,
        options.businessId,
        options.userId,
        options.rating,
        options.status ?? "published",
        options.verificationTier ?? "unverified",
      ]
    );
    return id;
  }

  async function submitReview(params: {
    userId: string;
    businessId: string;
    idempotencyKey?: string;
    overallRating?: number;
    subRatings?: Record<string, number>;
    proof?: {
      proofType: "qr_bill" | "receipt_photo" | "bkash_trx" | "nagad_trx";
      proofReferenceId: string;
    };
  }) {
    return reviewService.submitReviewTransactional({
      userId: params.userId,
      authorDisplayName: "Integration Tester",
      idempotencyKey: params.idempotencyKey ?? uuidv7(),
      input: {
        businessId: params.businessId,
        overallRating: params.overallRating ?? 5,
        subRatings: params.subRatings ?? {},
        bodyText: "",
        mediaKeys: [],
        ...(params.proof ? { proof: params.proof } : {}),
      },
    });
  }

  function postReviewRequest(userId: string, idempotencyKey: string, body: unknown): NextRequest {
    activeRouteUserId = userId;
    return new NextRequest("http://localhost/api/reviews", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
    });
  }

  it("enforces EXCLUDE USING GIST against overlapping weekly business hours (SQLSTATE 23P01)", async () => {
    const businessId = await createBusiness();

    await pool.query(
      `INSERT INTO business_hours (id, business_id, interval_range)
       VALUES ($1, $2, '[600,900)'::int4range)`,
      [uuidv7(), businessId]
    );

    await expect(
      pool.query(
        `INSERT INTO business_hours (id, business_id, interval_range)
         VALUES ($1, $2, '[850,1100)'::int4range)`,
        [uuidv7(), businessId]
      )
    ).rejects.toMatchObject({ code: "23P01" });
  });

  it("preserves anonymized reviews via ON DELETE SET NULL on PDPA user erasure", async () => {
    const userId = await createUser();
    const businessId = await createBusiness({ name: "PDPA Test Diner" });
    const reviewId = await insertReview({ businessId, userId, rating: 5 });

    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);

    const { rows } = await pool.query(
      `SELECT id, user_id, overall_rating FROM reviews WHERE id = $1`,
      [reviewId]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBeNull();
    expect(rows[0].overall_rating).toBe(5);
  });

  it("runs transactional reviews, idempotent HTTP replay, proof dedupe, and moderation counters", async () => {
    const businessId = await createBusiness();
    const verifiedUserId = await createUser();
    const idemKey = `review-${uuidv7()}`;
    const proofReferenceId = `trx-${uuidv7()}`;
    const validInput = {
      businessId,
      overallRating: 4,
      subRatings: { food_quality: 4, service: 5 },
      proof: { proofType: "bkash_trx" as const, proofReferenceId },
    };

    const firstResponse = await reviewRoute.POST(
      postReviewRequest(verifiedUserId, idemKey, validInput)
    );
    expect(firstResponse.status).toBe(201);
    const firstBody = await firstResponse.json();

    const replayResponse = await reviewRoute.POST(
      postReviewRequest(verifiedUserId, idemKey, validInput)
    );
    expect(replayResponse.status).toBe(200);
    expect(replayResponse.headers.get("X-Idempotent-Replay")).toBe("true");
    expect(await replayResponse.json()).toEqual(firstBody);

    await expect(
      submitReview({
        userId: verifiedUserId,
        businessId,
        idempotencyKey: idemKey,
        overallRating: 3,
        subRatings: validInput.subRatings,
        proof: validInput.proof,
      })
    ).rejects.toMatchObject({ statusCode: 422, code: "IDEMPOTENCY_PAYLOAD_MISMATCH" });

    const duplicateProofUserId = await createUser();
    await expect(
      submitReview({
        userId: duplicateProofUserId,
        businessId,
        proof: validInput.proof,
      })
    ).rejects.toMatchObject({ statusCode: 409, code: "DUPLICATE_PROOF" });

    const invalidRatingUserId = await createUser();
    await expect(
      submitReview({
        userId: invalidRatingUserId,
        businessId,
        subRatings: { unknown_dimension: 5 },
      })
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_SUB_RATINGS" });

    const { rows: verifiedCounters } = await pool.query(
      `SELECT rating_sum, rating_count, verified_rating_count
       FROM businesses WHERE id = $1`,
      [businessId]
    );
    expect(verifiedCounters[0]).toMatchObject({
      rating_sum: 4,
      rating_count: 1,
      verified_rating_count: 1,
    });

    const spikeBusinessId = await createBusiness({ name: "Moderation Spike Cafe" });
    const spikeResults = [];
    for (let index = 0; index < 6; index += 1) {
      const userId = await createUser();
      spikeResults.push(
        await submitReview({
          userId,
          businessId: spikeBusinessId,
          overallRating: 1,
        })
      );
    }
    expect(spikeResults.slice(0, 5).map(({ data }) => data.status)).toEqual([
      "published",
      "published",
      "published",
      "published",
      "published",
    ]);
    expect(spikeResults[5]?.data.status).toBe("pending_moderation");

    const { rows: spikeCounters } = await pool.query(
      `SELECT rating_sum, rating_count, verified_rating_count
       FROM businesses WHERE id = $1`,
      [spikeBusinessId]
    );
    expect(spikeCounters[0]).toMatchObject({
      rating_sum: 5,
      rating_count: 5,
      verified_rating_count: 0,
    });
    const { rows: pendingReviews } = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM reviews
       WHERE business_id = $1 AND status = 'pending_moderation'`,
      [spikeBusinessId]
    );
    expect(pendingReviews[0].count).toBe(1);
  });

  it("atomically merges businesses with duplicate-user reviews and creates a 302 alias", async () => {
    const sourceId = await createBusiness({ name: "Merge Source Cafe" });
    const targetId = await createBusiness({ name: "Merge Target Cafe" });
    const duplicateUserId = await createUser();
    const sourceOnlyUserId = await createUser();
    const actorUserId = await createUser();

    const duplicateSourceReviewId = await insertReview({
      businessId: sourceId,
      userId: duplicateUserId,
      rating: 1,
    });
    const duplicateTargetReviewId = await insertReview({
      businessId: targetId,
      userId: duplicateUserId,
      rating: 5,
    });
    const sourceOnlyReviewId = await insertReview({
      businessId: sourceId,
      userId: sourceOnlyUserId,
      rating: 4,
    });
    await pool.query(
      `UPDATE businesses SET rating_sum = 90, rating_count = 10 WHERE id = $1`,
      [targetId]
    );

    await directoryService.mergeBusinesses(sourceId, targetId, actorUserId);

    const { rows: reviews } = await pool.query(
      `SELECT id, business_id, status
       FROM reviews WHERE id = ANY($1::uuid[])`,
      [[duplicateSourceReviewId, duplicateTargetReviewId, sourceOnlyReviewId]]
    );
    expect(reviews.find((review) => review.id === duplicateSourceReviewId)).toMatchObject({
      business_id: targetId,
      status: "superseded_by_merge",
    });
    expect(reviews.find((review) => review.id === duplicateTargetReviewId)).toMatchObject({
      business_id: targetId,
      status: "published",
    });
    expect(reviews.find((review) => review.id === sourceOnlyReviewId)).toMatchObject({
      business_id: targetId,
      status: "published",
    });

    const { rows: targetRows } = await pool.query(
      `SELECT rating_sum, rating_count FROM businesses WHERE id = $1`,
      [targetId]
    );
    expect(targetRows[0]).toMatchObject({ rating_sum: 9, rating_count: 2 });

    const { rows: aliasRows } = await pool.query(
      `SELECT redirect_mode FROM business_aliases WHERE slug = $1`,
      [`integration-${sourceId}`]
    );
    expect(aliasRows).toEqual([{ redirect_mode: "302" }]);
  });

  it("updates pairwise Elo atomically and rejects a repeated unordered pair (23505)", async () => {
    const userId = await createUser();
    const winnerBusinessId = await createBusiness({ name: "Pairwise Winner" });
    const loserBusinessId = await createBusiness({ name: "Pairwise Loser" });

    const result = await pairwiseService.submitPairwisePreference({
      userId,
      winnerBusinessId,
      loserBusinessId,
    });
    expect(result.winner.newElo).toBeGreaterThan(1500);
    expect(result.loser.newElo).toBeLessThan(1500);

    const { rows: afterFirstVote } = await pool.query(
      `SELECT id, pairwise_elo, pairwise_matches
       FROM businesses WHERE id = ANY($1::uuid[])`,
      [[winnerBusinessId, loserBusinessId]]
    );
    expect(afterFirstVote.find((row) => row.id === winnerBusinessId)).toMatchObject({
      pairwise_elo: result.winner.newElo,
      pairwise_matches: 1,
    });
    expect(afterFirstVote.find((row) => row.id === loserBusinessId)).toMatchObject({
      pairwise_elo: result.loser.newElo,
      pairwise_matches: 1,
    });

    await expect(
      pairwiseService.submitPairwisePreference({
        userId,
        winnerBusinessId: loserBusinessId,
        loserBusinessId: winnerBusinessId,
      })
    ).rejects.toMatchObject({ code: "23505" });

    const { rows: afterDuplicateVote } = await pool.query(
      `SELECT id, pairwise_elo, pairwise_matches
       FROM businesses WHERE id = ANY($1::uuid[])`,
      [[winnerBusinessId, loserBusinessId]]
    );
    expect(afterDuplicateVote).toEqual(afterFirstVote);
  });

  it("scopes merchant dashboards and ticket replies to the session organization", async () => {
    const organizationA = await createOrganization("Integration Org A");
    const organizationB = await createOrganization("Integration Org B");
    const userA = await createUser(organizationA);
    const userB = await createUser(organizationB);
    const businessA = await createBusiness({
      organizationId: organizationA,
      name: "Org A Branch",
    });
    const businessB = await createBusiness({
      organizationId: organizationB,
      name: "Org B Branch",
    });
    const ticketA = uuidv7();
    const ticketB = uuidv7();
    await pool.query(
      `INSERT INTO engagement_tickets (id, organization_id, business_id)
       VALUES ($1, $2, $3), ($4, $5, $6)`,
      [ticketA, organizationA, businessA, ticketB, organizationB, businessB]
    );

    await expect(
      tenantModule.withTenantScope(organizationA, userA, async (tenant) => tenant.organizationId)
    ).resolves.toBe(organizationA);
    await expect(
      tenantModule.withTenantScope(null, userA, async () => "unreachable")
    ).rejects.toBeInstanceOf(tenantModule.TenantScopeError);

    const overview = await analyticsService.getMerchantOverview(organizationA, userA);
    expect(overview.branches.map((branch) => branch.id)).toEqual([businessA]);
    expect(overview.tickets.map((ticket) => ticket.id)).toEqual([ticketA]);

    const replied = await analyticsService.replyToEngagementTicket({
      sessionOrgId: organizationA,
      actorUserId: userA,
      ticketId: ticketA,
      replyText: "We will follow up.",
    });
    expect(replied.status).toBe("replied");

    await expect(
      analyticsService.replyToEngagementTicket({
        sessionOrgId: organizationA,
        actorUserId: userA,
        ticketId: ticketB,
        replyText: "Cross-tenant attempt.",
      })
    ).rejects.toThrow(/Ticket not found in your organization/);

    const { rows: orgBTicket } = await pool.query(
      `SELECT status, merchant_reply_text FROM engagement_tickets WHERE id = $1`,
      [ticketB]
    );
    expect(orgBTicket[0]).toEqual({ status: "open", merchant_reply_text: null });
  });
});
