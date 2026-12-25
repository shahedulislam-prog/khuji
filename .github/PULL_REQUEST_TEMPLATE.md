## Summary
- [ ] Module boundary respected (`src/app/` calls `src/modules/` services, never raw Drizzle tables)

## Non-Negotiable Architecture Checklist
- [ ] **Cookie-Free Public Routes**: No `cookies()` or `headers()` called in root layout or `(public)` pages.
- [ ] **Migration Safety**: Generated via `drizzle-kit generate`, NEVER `drizzle-kit push`.
- [ ] **Tenant Isolation**: Any B2B query uses `withTenantScope(orgId)` derived from server session.
- [ ] **PDPA 2026 & Privacy**: No NID uploads, no raw TrxID storage (HMAC only), no PII in logs/Sentry.
- [ ] **Portability**: No Vercel-only primitives (`after()` for durable writes, Vercel Blob, Next Image Optimizer).
