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
 * Pooled Neon HTTP client for stateless low-latency reads on Edge/Serverless.
 * SQL parameter logging is explicitly disabled in production to prevent PII leakage.
 */
const sqlClient = neon(
  connectionString ?? "postgresql://user:password@localhost:5432/khuji?sslmode=require"
);
export const db = drizzleNeon(sqlClient, {
  schema,
  logger: false,
});

/**
 * Transactional pg Pool client (uses pooled or direct URL) for multi-statement ACID transactions:
 * - Review submission + synchronous counter update + idempotency completion
 * - Atomic business merge (ORDER BY id FOR UPDATE)
 */
let _txPool: Pool | null = null;
export function getTxDb() {
  if (!_txPool) {
    _txPool = new Pool({
      connectionString: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return drizzlePg(_txPool, { schema, logger: false });
}

export type TxDb = ReturnType<typeof getTxDb>;
