import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Pool } from "pg";
import fs from "fs";
import path from "path";
import { uuidv7 } from "@/lib/uuidv7";

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
const runIfDb = TEST_DB_URL ? describe : describe.skip;

/**
 * Full PostgreSQL 16 + PostGIS Integration Harness.
 * Run against a Neon branch or local PostGIS container:
 *   TEST_DATABASE_URL="postgresql://..." pnpm test:integration
 */
runIfDb("PostgreSQL 16 + PostGIS Production Invariants E2E", () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = new Pool({ connectionString: TEST_DB_URL });
    const mig1 = fs.readFileSync(
      path.resolve("src/db/migrations/0001_initial_khuji_production.sql"),
      "utf-8"
    );
    const mig2 = fs.readFileSync(
      path.resolve("src/db/migrations/0002_backend_hardening.sql"),
      "utf-8"
    );
    await pool.query(mig1);
    await pool.query(mig2);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("enforces EXCLUDE USING GIST against overlapping weekly business hours (SQLSTATE 23P01)", async () => {
    const bizId = uuidv7();
    await pool.query(
      `INSERT INTO businesses (id, slug, name_en, category_slug, area_slug, search_normalized)
       VALUES ($1, $2, 'GIST Test Cafe', 'cafes', 'banani', 'gist test banani')`,
      [bizId, `gist-test-${bizId.slice(-6)}`]
    );

    await pool.query(
      `INSERT INTO business_hours (id, business_id, interval_range) VALUES ($1, $2, '[600,900)'::int4range)`,
      [uuidv7(), bizId]
    );

    await expect(
      pool.query(
        `INSERT INTO business_hours (id, business_id, interval_range) VALUES ($1, $2, '[850,1100)'::int4range)`,
        [uuidv7(), bizId]
      )
    ).rejects.toMatchObject({ code: "23P01" });

    await pool.query(`DELETE FROM businesses WHERE id = $1`, [bizId]);
  });

  it("preserves anonymized reviews via ON DELETE SET NULL on PDPA user erasure", async () => {
    const userId = uuidv7();
    const bizId = uuidv7();
    const reviewId = uuidv7();

    await pool.query(
      `INSERT INTO users (id, email, display_name) VALUES ($1, $2, 'Dhaka Tester')`,
      [userId, `pdpa-${userId.slice(-6)}@example.com`]
    );
    await pool.query(
      `INSERT INTO businesses (id, slug, name_en, category_slug, area_slug, search_normalized)
       VALUES ($1, $2, 'PDPA Test Diner', 'cafes', 'dhanmondi', 'pdpa test dhanmondi')`,
      [bizId, `pdpa-biz-${bizId.slice(-6)}`]
    );
    await pool.query(
      `INSERT INTO reviews (id, business_id, user_id, author_display_snapshot, overall_rating, status)
       VALUES ($1, $2, $3, 'Dhaka Tester', 5, 'published')`,
      [reviewId, bizId, userId]
    );

    // Execute PDPA erasure
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);

    const { rows } = await pool.query(
      `SELECT id, user_id, overall_rating FROM reviews WHERE id = $1`,
      [reviewId]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBeNull();
    expect(rows[0].overall_rating).toBe(5);

    await pool.query(`DELETE FROM businesses WHERE id = $1`, [bizId]);
  });
});
