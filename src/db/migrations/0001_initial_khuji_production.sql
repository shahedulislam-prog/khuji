-- =============================================================================
-- KHUJI Migration #1: Locked Production Schema Blueprint
-- Target: PostgreSQL 16 (Neon sin1 Free -> Stage 2 VPS Postgres)
-- Run ONLY over DATABASE_URL_DIRECT (never pooled, never drizzle-kit push).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Organizations (Multi-branch B2B tenant parent)
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY,
  brand_name TEXT NOT NULL,
  trade_license_no TEXT,
  subscription_tier TEXT NOT NULL DEFAULT 'free'
    CHECK (subscription_tier IN ('free', 'pro', 'enterprise')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users & Better Auth Tables + PDPA 2026 Consents
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  display_name TEXT NOT NULL,
  image TEXT,
  role TEXT NOT NULL DEFAULT 'consumer'
    CHECK (role IN ('consumer', 'merchant', 'admin')),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  expires_at TIMESTAMPTZ,
  password TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);

CREATE TABLE IF NOT EXISTS verifications (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_consents (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL CHECK (consent_type IN ('tos', 'privacy_location', 'proof_upload')),
  policy_version TEXT NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  ip_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_consents_user ON user_consents(user_id, consent_type);

-- 3. Businesses (PostGIS + pg_trgm + tsvector + Provenance + Sync Counters)
CREATE TABLE IF NOT EXISTS businesses (
  id UUID PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT,
  category_slug TEXT NOT NULL,
  area_slug TEXT NOT NULL,
  address_en TEXT,
  address_bn TEXT,
  is_online_only BOOLEAN NOT NULL DEFAULT FALSE,
  location GEOGRAPHY(Point, 4326),
  search_normalized TEXT NOT NULL,
  source_provider TEXT NOT NULL DEFAULT 'user'
    CHECK (source_provider IN ('osm', 'overture', 'barikoi', 'merchant', 'user')),
  source_external_id TEXT,
  geocoded_by TEXT DEFAULT 'manual'
    CHECK (geocoded_by IN ('osm', 'barikoi', 'manual')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'merged', 'suspended', 'closed')),
  merged_into_business_id UUID REFERENCES businesses(id) ON DELETE SET NULL,
  review_submission_state TEXT NOT NULL DEFAULT 'open'
    CHECK (review_submission_state IN ('open', 'verified_only', 'frozen_under_spike')),
  rating_sum INTEGER NOT NULL DEFAULT 0 CHECK (rating_sum >= 0),
  rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  verified_rating_sum INTEGER NOT NULL DEFAULT 0 CHECK (verified_rating_sum >= 0),
  verified_rating_count INTEGER NOT NULL DEFAULT 0 CHECK (verified_rating_count >= 0),
  attributes_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_businesses_no_self_merge CHECK (merged_into_business_id IS NULL OR merged_into_business_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_businesses_loc ON businesses USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_businesses_search_trgm ON businesses USING GIN (search_normalized gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_businesses_search_tsv ON businesses USING GIN (to_tsvector('simple', search_normalized));
CREATE INDEX IF NOT EXISTS idx_businesses_area_cat ON businesses (area_slug, category_slug, status);
CREATE INDEX IF NOT EXISTS idx_businesses_org ON businesses (organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_businesses_source_ext
  ON businesses (source_provider, source_external_id)
  WHERE source_external_id IS NOT NULL;

-- 4. Business Aliases (7-day 302 hold before 301 promotion)
CREATE TABLE IF NOT EXISTS business_aliases (
  slug TEXT PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  redirect_mode TEXT NOT NULL DEFAULT '302' CHECK (redirect_mode IN ('302', '301')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  promoted_to_301_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_business_aliases_biz ON business_aliases(business_id);

-- 5. Dhaka Business Hours (int4range 0..10080 + GIST non-overlap) & Ramadan/Eid Overrides
CREATE TABLE IF NOT EXISTS business_hours (
  id UUID PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  interval_range INT4RANGE NOT NULL,
  CONSTRAINT chk_interval_week_bounds CHECK (lower(interval_range) >= 0 AND upper(interval_range) <= 10080),
  CONSTRAINT excl_business_hours_no_overlap EXCLUDE USING GIST (
    business_id WITH =,
    interval_range WITH &&
  )
);
CREATE INDEX IF NOT EXISTS idx_business_hours_biz ON business_hours(business_id);

CREATE TABLE IF NOT EXISTS special_calendar_events (
  event_key TEXT PRIMARY KEY,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS business_hour_overrides (
  id UUID PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  event_key TEXT REFERENCES special_calendar_events(event_key) ON DELETE SET NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  shifts_jsonb JSONB NOT NULL DEFAULT '[]'::jsonb,
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_hour_overrides_biz ON business_hour_overrides(business_id, start_date, end_date);

-- 6. Reviews, Media & Peppered Verifications
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  author_display_snapshot TEXT NOT NULL,
  overall_rating SMALLINT NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  sub_ratings_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb,
  body_text TEXT,
  detected_language TEXT DEFAULT 'en' CHECK (detected_language IN ('bn', 'en', 'banglish')),
  verification_tier TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_tier IN ('unverified', 'qr_bill', 'receipt_ocr', 'trx_verified')),
  status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('published', 'pending_moderation', 'quarantined_fraud', 'under_legal_review', 'superseded_by_merge')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Merge-safe uniqueness: allows superseded_by_merge during atomic business merges
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_review_per_user
  ON reviews (business_id, user_id)
  WHERE status IN ('published', 'pending_moderation') AND user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_business_status ON reviews (business_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews (user_id);

CREATE TABLE IF NOT EXISTS review_media (
  id UUID PRIMARY KEY,
  review_id UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  blurhash TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'approved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_review_media_review ON review_media(review_id);

CREATE TABLE IF NOT EXISTS review_verifications (
  id UUID PRIMARY KEY,
  review_id UUID NOT NULL UNIQUE REFERENCES reviews(id) ON DELETE CASCADE,
  proof_type TEXT NOT NULL CHECK (proof_type IN ('qr_bill', 'receipt_photo', 'bkash_trx', 'nagad_trx')),
  proof_hmac TEXT NOT NULL UNIQUE,
  private_r2_key TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Merchant Claims (Race-Safe Lock, Non-NID Only) & Engagement Tickets
CREATE TABLE IF NOT EXISTS business_claims (
  id UUID PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  claimant_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  proof_type TEXT NOT NULL CHECK (proof_type IN ('trade_license', 'storefront_sign_photo', 'phone_callback')),
  private_r2_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'under_review', 'approved', 'rejected', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_claim
  ON business_claims (business_id)
  WHERE status IN ('pending', 'under_review', 'approved');

CREATE INDEX IF NOT EXISTS idx_claims_org ON business_claims(organization_id, status);

CREATE TABLE IF NOT EXISTS engagement_tickets (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  review_id UUID REFERENCES reviews(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'public_review' CHECK (channel IN ('public_review', 'qr_private')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'replied', 'resolved')),
  merchant_reply_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_tickets_org_status ON engagement_tickets(organization_id, status, created_at DESC);

-- 8. Idempotency Keys (30s stale lock recovery) & Zero-PII Audit Logs
CREATE TABLE IF NOT EXISTS idempotency_keys (
  user_id UUID NOT NULL,
  route TEXT NOT NULL,
  key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed')),
  response_json JSONB,
  locked_until TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, route, key)
);
CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON idempotency_keys(expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY,
  actor_user_id UUID,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  diff_keys_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);

-- 9. Static Dhaka 42-Thana Polygons Table (Zero-Call PostGIS ST_Contains)
CREATE TABLE IF NOT EXISTS dhaka_thanas (
  slug TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  geom GEOMETRY(Polygon, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dhaka_thanas_geom ON dhaka_thanas USING GIST (geom);
