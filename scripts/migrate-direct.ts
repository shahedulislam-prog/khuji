import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Client } from "pg";

const migrations = [
  "src/db/migrations/0001_initial_khuji_production.sql",
  "src/db/migrations/0002_backend_hardening.sql",
];
const requiredExtensions = ["postgis", "pg_trgm", "btree_gist"];
const expectedMinimumTableCount = 22;

function getDirectDatabaseUrl(): string {
  const connectionString = process.env.DATABASE_URL_DIRECT;
  if (!connectionString) {
    throw new Error("DATABASE_URL_DIRECT must be configured.");
  }
  if (connectionString.toLowerCase().includes("-pooler")) {
    throw new Error("DATABASE_URL_DIRECT must not use a pooled (-pooler) connection.");
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(connectionString);
  } catch {
    throw new Error("DATABASE_URL_DIRECT is not a valid PostgreSQL connection URL.");
  }
  if (
    !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
    !databaseUrl.hostname
  ) {
    throw new Error("DATABASE_URL_DIRECT must be a PostgreSQL URL with a hostname.");
  }

  return connectionString;
}

async function runMigrations(): Promise<void> {
  const client = new Client({ connectionString: getDirectDatabaseUrl() });
  let connected = false;

  try {
    await client.connect();
    connected = true;

    for (const migrationPath of migrations) {
      const sql = await readFile(resolve(process.cwd(), migrationPath), "utf8");
      console.info(`Running ${migrationPath}`);
      await client.query(sql);
      console.info(`Completed ${migrationPath}`);
    }

    const extensionResult = await client.query<{ extname: string }>(
      `SELECT extname
       FROM pg_extension
       WHERE extname = ANY($1::text[])`,
      [requiredExtensions]
    );
    const installedExtensions = new Set(extensionResult.rows.map(({ extname }) => extname));
    const missingExtensions = requiredExtensions.filter(
      (extension) => !installedExtensions.has(extension)
    );
    if (missingExtensions.length > 0) {
      throw new Error(`Required PostgreSQL extensions are missing: ${missingExtensions.join(", ")}`);
    }

    const tableResult = await client.query<{ table_count: string; schema_name: string }>(
      `SELECT current_schema() AS schema_name,
              COUNT(*)::text AS table_count
       FROM information_schema.tables
       WHERE table_schema = current_schema()
         AND table_type = 'BASE TABLE'`
    );
    const tableCount = Number(tableResult.rows[0]?.table_count);
    if (!Number.isInteger(tableCount) || tableCount < expectedMinimumTableCount) {
      throw new Error(
        `Expected at least ${expectedMinimumTableCount} tables in schema ${tableResult.rows[0]?.schema_name ?? "(unknown)"}; found ${tableResult.rows[0]?.table_count ?? "none"}.`
      );
    }

    console.info(`Verified extensions: ${requiredExtensions.join(", ")}`);
    console.info(`Verified ${tableCount} tables in schema ${tableResult.rows[0]?.schema_name}.`);
  } finally {
    if (connected) {
      await client.end();
    }
  }
}

runMigrations().catch((error: unknown) => {
  console.error("Direct database migration failed:", error);
  process.exitCode = 1;
});
