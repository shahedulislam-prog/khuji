import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString && process.env.NODE_ENV === "production") {
  throw new Error("DATABASE_URL is not configured.");
}

/**
 * Stage 1 defaults to Neon HTTP. Set DATABASE_DRIVER=postgres for the VPS adapter.
 * SQL parameter logging is disabled in production to prevent PII leakage.
 */
const postgresPool =
  process.env.DATABASE_DRIVER === "postgres"
    ? new Pool({
        connectionString,
        max: 5,
        idleTimeoutMillis: 15_000,
        connectionTimeoutMillis: 10_000,
      })
    : null;

function createDatabase(): ReturnType<typeof drizzlePg<typeof schema>> {
  if (postgresPool) return drizzlePg(postgresPool, { schema, logger: false });
  // Both drivers implement the same query-builder API; only their result HKT differs.
  return drizzleNeon(
    neon(connectionString ?? "postgresql://user:password@localhost:5432/khuji?sslmode=require"),
    { schema, logger: false }
  ) as unknown as ReturnType<typeof drizzlePg<typeof schema>>;
}

export const db = createDatabase();

/**
 * Transactional pg Pool client (uses pooled or direct URL) for multi-statement ACID transactions:
 * - Review submission + synchronous counter update + idempotency completion
 * - Atomic business merge (ORDER BY id FOR UPDATE)
 */
let _txPool: Pool | null = null;
export function getTxDb() {
  if (!_txPool) {
    const txConnectionString = process.env.DATABASE_URL_DIRECT ?? connectionString;
    _txPool =
      (postgresPool && txConnectionString === connectionString
        ? postgresPool
        : null) ??
      new Pool({
        connectionString: txConnectionString,
        max: 5,
        idleTimeoutMillis: 15_000,
        connectionTimeoutMillis: 10_000,
      });
  }
  return drizzlePg(_txPool, { schema, logger: false });
}

export type TxDb = ReturnType<typeof getTxDb>;
