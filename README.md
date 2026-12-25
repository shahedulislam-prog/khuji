# KHUJI (খুঁজি) — Verified Local Trust Engine &amp; B2B Intelligence SaaS

Production-grade Stage 1 Beta (`$0/mo` lean stack) built as a portable Next.js App Router modular monolith (`output: "standalone"`) engineered to scale from Stage 1 (Vercel Hobby / Cloudflare OpenNext + Neon Free) to Stage 2 (`$5-$10/mo` Singapore VPS + Coolify) with **zero code rewrites**.

---

## 1. Push This Repository to GitHub (3 Commands)

```bash
unzip khuji-beta-repo.zip
cd khuji
git init -b main
git add .
git commit -m "feat: KHUJI Stage 1 Beta + Production Backend Modular Monolith"
git remote add origin https://github.com/&lt;YOUR_GITHUB_USERNAME&gt;/khuji.git
git push -u origin main
```

---

## 2. Local &amp; Neon `sin1` Setup

1. **Install dependencies** (Node 22 + pnpm 9):
   ```bash
   pnpm install
   cp .env.example .env.local
   ```
2. **Provision Neon PostgreSQL 16 in `ap-southeast-1` (Singapore)** and fill both `DATABASE_URL` (pooled) and `DATABASE_URL_DIRECT` (unpooled) in `.env.local`.
3. **Run Migration #1 strictly over `DATABASE_URL_DIRECT`** (never use `drizzle-kit push` in production):
   ```bash
   psql "$DATABASE_URL_DIRECT" -f src/db/migrations/0001_initial_khuji_production.sql
   ```
4. **Seed Dhaka OSM listings** (respects `config/takedowns.json` and 5% shrink guardrail):
   ```bash
   pip install psycopg[binary] requests
   KHUJI_VERTICAL=dining python3 scripts/seed-dhaka-osm.py
   ```
5. **Run Verification Suite &amp; Dev Server**:
   ```bash
   pnpm typecheck
   pnpm test
   pnpm dev
   ```

---

## 3. Core Architecture Guarantees

- **Strict Module Boundaries (`src/modules/*`)**: Route Handlers &amp; UI pages never import raw Drizzle tables or external vendor SDKs directly.
- **Cookie-Free Public SSR/ISR**: Root layout and `(public)` pages never touch `cookies()` or `headers()`. Logged-in user state renders inside `&lt;UserMenuIsland /&gt;` so public pages stay `x-vercel-cache: HIT`.
- **Single-Source Bengali + Banglish Normalization**: `src/modules/directory/normalize-bn.ts` handles NFC, Bengali Unicode composition exclusions (`ড়/ঢ়/য়`), Khanda Ta (`ৎ`), Bengali digits (`০-৯` -&gt; `0-9`), Dhaka stop-words, and ~100+ Banglish synonyms.
- **Idempotent Synchronous Reviews**: `POST /api/reviews` uses 30s stale-lock recovery, Cloudflare Turnstile, merge-pointer following, velocity spam protection (&gt;5 unverified 1-star in 60m -&gt; `pending_moderation`), peppered HMAC-SHA256 TrxID deduplication, and synchronous rating counter updates inside one PostgreSQL ACID transaction.
- **Two-Bucket Cloudflare R2 Isolation**: `khuji-public` (Edge-cached WebP food photos ≤500 KB) vs. `khuji-private-proofs` (no public domain, 14-day R2 lifecycle purge, 90s admin presigned GET with `Content-Disposition: attachment`). Set `STORAGE_PROVIDER=supabase` if no USD card is available during beta.
- **Zero-PII PDPA 2026 Compliance**: Explicit `user_consents` logging, `ON DELETE SET NULL` review erasure path, strict prohibition on NID uploads in `modules/claims`, and Sentry `beforeSend` regex scrubbing for BD phone numbers, emails, TrxIDs, and cards.

---

## 4. Incident Kill Switches (Zero-DB Env Variables)

| Incident | Immediate Action (&lt;15 min) |
|---|---|
| Neon 100 CU-hr spike | Set `REVIEWS_READ_ONLY=true` (public ISR pages stay up from Edge CDN) |
| R2 $1 billing alert | Set `MEDIA_UPLOADS_ENABLED=false` and verify `CF-Cache-Status: HIT` on `khuji-public` |
| Barikoi 429 / Commercial Cutover | Set `BARIKOI_ENABLED=false` (falls back instantly to OpenFreeMap + PostGIS 42-thana) |
| Coordinated 1-Star Extortion | Flip listing to `verified_only` or `frozen_under_spike` in `/admin` |
