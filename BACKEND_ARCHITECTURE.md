# KHUJI Backend Production Reference (v0.2)

Complete backend API surface, transactional invariants, and security boundaries implemented in `src/modules/` and `src/app/api/`.

## 1. Public & Consumer APIs

| Method & Route | Auth | Cache / Protection | Purpose |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | Public | `no-store` (`?deep=1` probes Neon) | Zero-DB uptime probe + `sin1` spike latency check |
| `GET /api/search` | Public (Cookie-Free) | `s-maxage=60, SWR=300` (3-decimal geo bucket) | PostGIS `ST_DWithin` (2km→5km→15km) + `pg_trgm` Banglish search + Bayesian rerank |
| `GET /api/businesses/[id]/hours` | Public | `s-maxage=60` | Live `Asia/Dhaka` open-now resolver (overrides → `int4range @>`) |
| `POST /api/auth/otp/request` | Public | Turnstile + 3/hr IP + 1/2m Email | Dispatches peppered 6-digit Email OTP while protecting Resend 100/day cap |
| `POST /api/auth/otp/verify` | Public | Constant-time compare + 5-try lockout | Consumes OTP, upserts user, mints `HttpOnly` session cookie |
| `POST /api/reviews` | Session | Turnstile + `Idempotency-Key` (30s lock) | ACID review write, merge pointer follow, velocity filter, QR/proof HMAC, sync counters |
| `GET / POST /api/reviews/pairwise` | Session | `uq_pairwise_user_pair` + `FOR UPDATE` | Beli-style head-to-head matchup & deadlock-free Elo update |
| `POST /api/media/presign` | Session | 15/day user quota, strict MIME + byte cap | 60s direct-to-R2 PUT URL (≤500 KB public, ≤1 MB private; Supabase fallback supported) |
| `GET /api/location/enrich` | Session | Zero Neon quota tables, 2.5s timeout | Zero-call 42-thana PostGIS lookup + optional stateless Barikoi onboarding helper |
| `POST /api/qr/private-feedback` | Public + QR Token | Turnstile + cryptographic HMAC QR check | Closed-loop `qr_private` recovery intake (never suppresses public reviews) |
| `POST /api/user/consents` | Session | Salted IP hash | PDPA 2026 consent audit log (`tos`, `privacy_location`, `proof_upload`) |
| `DELETE /api/user/account` | Session | Explicit confirm phrase | PDPA 2026 account erasure (`ON DELETE SET NULL` preserves anonymized ratings) |

## 2. Merchant B2B APIs (Strictly Scoped via `withTenantScope`)

| Method & Route | Role | Isolation | Purpose |
| :--- | :--- | :--- | :--- |
| `POST /api/claims` | Consumer/Merchant | Turnstile + `uq_active_claim` (No NID) | Race-safe ownership claim with trade license / storefront sign / phone callback |
| `GET /api/merchant/analytics` | Merchant/Admin | `withTenantScope(session.organizationId)` | Multi-branch BI KPIs + 30-day trend (reads `daily_business_metrics` nightly rollup) |
| `PATCH /api/merchant/tickets` | Merchant/Admin | `withTenantScope(session.organizationId)` | Closed-loop merchant reply & resolution on recovery tickets |
| `PUT /api/businesses/[id]/hours` | Merchant/Admin | `withTenantScope(session.organizationId)` | Transactional weekly shift replacement (`int4range` Jumma splits + midnight wraps) |
| `POST /api/qr/issue` | Merchant/Admin | `withTenantScope(session.organizationId)` | Issues signed `/f/{slug}?t=kjqr...` printable counter/table QR tokens |

## 3. Admin Trust, Anti-Extortion & Reconciliation APIs

| Method & Route | Auth | Purpose |
| :--- | :--- | :--- |
| `GET /api/admin/duplicates` | Admin | 120m cross-script (`কাচ্চি ভাই` ↔ `kacchi bhai`) entity resolution finder |
| `POST /api/admin/businesses/merge` | Admin | Atomic `ORDER BY id FOR UPDATE` merge, `superseded_by_merge`, counter recompute, 302 alias |
| `PATCH /api/admin/businesses/[id]/state` | Admin | 1-click anti-extortion toggle (`open` / `verified_only` / `frozen_under_spike`) |
| `PATCH /api/admin/reviews/[id]/moderate` | Admin | Runbook #3/#4 (`quarantined_fraud` / `under_legal_review`) + sync counter recompute |
| `PATCH /api/admin/claims/[id]/decide` | Admin | Approve/reject/revoke claims & provision merchant role/org binding |
| `GET /api/admin/proofs/sign` | Admin | Audited 90s private proof GET (`Content-Disposition: attachment`, `nosniff`, `no-store`) |
| `POST /api/admin/calendar-events` | Admin | Manual Moon Sighting Committee confirmation (`ramadan_2027`, `eid_ul_fitr_2027`) |
| `GET /api/admin/audit-logs` | Admin | Paginated zero-PII security/moderation audit trail |
| `GET /api/cron/reconcile` | `CRON_SECRET` | Daily cleanup (idempotency keys, 180d logs, 302→301 aliases, QR tokens) + nightly BI rollup |
