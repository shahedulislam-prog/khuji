# Stage 2 Singapore VPS cutover

The Stage 1 to Stage 2 move is triggered by the first of these thresholds:

1. First **৳1 of revenue**.
2. Neon reaches **80 CU-hours or 750 MB**.
3. Email volume reaches **70 messages/day**.
4. Vercel reaches **3 CPU-hours**.

Deploy `docker-compose.stage2.yml` with Coolify or Dokploy on a Singapore VPS (budget target:
$5–$10/month). Set its required variables in the platform secret store; do not commit a `.env`
file. Use a URL-safe hex value for `POSTGRES_PASSWORD` because the connection URL embeds it. Run
the app's Drizzle migrations against the VPS before pointing production traffic at it.
PostGIS and Redis use named persistent volumes. The app selects the existing Node PostgreSQL
adapter with `DATABASE_DRIVER=postgres`; the Stage 1 Neon HTTP adapter remains the default.

## Data migration and cutover

A single `pg_dump` cannot capture writes made after its snapshot, so it cannot by itself provide
a zero-downtime migration. For a no-read-downtime / minimal-write-pause cutover, use a supported
logical replication or CDC tool for the catch-up phase. If that is unavailable, schedule a
maintenance window and keep the source database authoritative until the final restore completes.

1. Provision the VPS stack and initialize the target schema by applying the checked-in Drizzle
   migrations. Verify PostGIS (`SELECT PostGIS_Version();`) and take a target backup.
2. Seed the target from the live source without stopping reads:
   `pg_dump "$SOURCE_DATABASE_URL" --data-only --format=custom --no-owner --no-acl --file=stage1.dump`
   then restore data into the migrated VPS schema with
   `pg_restore --data-only --no-owner --no-acl --dbname="$VPS_DATABASE_URL" stage1.dump`.
3. Catch up writes since the dump with logical replication/CDC and verify row counts, constraints,
   sequences, PostGIS indexes, and a production smoke test. Do not proceed while replication has
   lag or errors.
4. Briefly fence writes at the application/API edge, wait for in-flight writes to drain, sync the
   remaining changes and sequences, then switch `DATABASE_URL`/`DATABASE_URL_DIRECT` to the VPS
   connection through Coolify/Dokploy. Keep reads online during the switch where possible.
5. Verify sign-in, review submission, proof storage, admin moderation, and backups. Re-enable
   writes on the VPS, monitor errors and replication-free operation, and retain the source database
   read-only for the rollback window. Never allow writes on both databases during cutover.
