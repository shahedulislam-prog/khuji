import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL_DIRECT) {
  throw new Error(
    "DATABASE_URL_DIRECT is required for Drizzle migrations. Never run migrations over a pooled connection string."
  );
}

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL_DIRECT,
  },
  strict: true,
  verbose: true,
});
