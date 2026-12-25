-- =============================================================================
-- KHUJI Migration #2: Phase 2 Production Backend Hardening
-- Adds:
--   1. Beli-style pairwise preference rankings (Elo/win counters on businesses)
--   2. Cryptographic counter/table QR bill tokens (/f/{slug} verified funnels)
--   3. Nightly BI rollup table (daily_business_metrics) for Stage 1 low-CU B2B charts
--   4. Hardened OTP attempt tracking on verifications table
-- Run strictly over DATABASE_URL_DIRECT.
-- =============================================================================

-- 1. Add pairwise Elo ranking columns to businesses (default Elo 1500)
ALTER TABLE businesses
  ADD COLUMN IF NOT EXISTS pairwise_elo INTEGER NOT NULL DEFAULT 1500,
  ADD COLUMN IF NOT EXISTS pairwise_matches INTEGER NOT NULL DEFAULT 0 CHECK (pairwise_matches >= 0);

CREATE INDEX IF NOT EXISTS idx_businesses_pairwise_elo
  ON businesses (area_slug, category_slug, pairwise_elo DESC)
  WHERE status = 'active';

-- 2. Beli-Style Pairwise Preferences (Fast consumer head-to-head taps)
CREATE TABLE IF NOT EXISTS pairwise_preferences (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_slug TEXT NOT NULL,
  winner_business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  loser_business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  elo_delta SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pairwise_distinct CHECK (winner_business_id <> loser_business_id)
);

-- Prevent a single user from repeatedly spamming the exact same unordered pair in one day
CREATE UNIQUE INDEX IF NOT EXISTS uq_pairwise_user_pair
  ON pairwise_preferences (
    user_id,
    LEAST(winner_business_id, loser_business_id),
    GREATEST(winner_business_id, loser_business_id)
  );
CREATE INDEX IF NOT EXISTS idx_pairwise_winner ON pairwise_preferences (winner_business_id);
CREATE INDEX IF NOT EXISTS idx_pairwise_loser ON pairwise_preferences (loser_business_id);

-- 3. Counter / Table QR Bill Tokens (/f/{slug} verified funnel)
CREATE TABLE IF NOT EXISTS qr_bill_tokens (
  id UUID PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  token_hmac TEXT NOT NULL UNIQUE,
  label TEXT, -- e.g. 'Table 4' or 'Counter POS #1'
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1 AND max_uses <= 500),
  use_count INTEGER NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_tokens_biz ON qr_bill_tokens (business_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_qr_tokens_org ON qr_bill_tokens (organization_id);

-- 4. Stage 1 Lightweight BI Nightly Rollup Table (avoids full scans on Neon Free)
CREATE TABLE IF NOT EXISTS daily_business_metrics (
  metric_date DATE NOT NULL,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  review_count INTEGER NOT NULL DEFAULT 0,
  verified_review_count INTEGER NOT NULL DEFAULT 0,
  rating_sum INTEGER NOT NULL DEFAULT 0,
  verified_rating_sum INTEGER NOT NULL DEFAULT 0,
  low_rating_count INTEGER NOT NULL DEFAULT 0,
  tickets_opened INTEGER NOT NULL DEFAULT 0,
  tickets_resolved INTEGER NOT NULL DEFAULT 0,
  sub_ratings_avg_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (metric_date, business_id)
);

CREATE INDEX IF NOT EXISTS idx_daily_metrics_org_date
  ON daily_business_metrics (organization_id, metric_date DESC);

-- 5. OTP attempt counter on verifications to enforce brute-force lockout (max 5 attempts)
ALTER TABLE verifications
  ADD COLUMN IF NOT EXISTS attempts SMALLINT NOT NULL DEFAULT 0;
