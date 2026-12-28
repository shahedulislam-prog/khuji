-- KHUJI MVP Loyalty Programs, Consumer Wallet Cards, Transactions & Merchant Offers
CREATE TABLE IF NOT EXISTS loyalty_programs (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  card_type TEXT NOT NULL DEFAULT 'stamp',
  stamps_required INTEGER NOT NULL DEFAULT 6,
  points_per_100_bdt INTEGER NOT NULL DEFAULT 10,
  reward_title TEXT NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#D0E870',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_programs_org ON loyalty_programs (organization_id);

CREATE TABLE IF NOT EXISTS loyalty_cards (
  id UUID PRIMARY KEY,
  program_id UUID NOT NULL REFERENCES loyalty_programs(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_code TEXT NOT NULL UNIQUE,
  stamps_balance INTEGER NOT NULL DEFAULT 0,
  points_balance INTEGER NOT NULL DEFAULT 0,
  lifetime_visits INTEGER NOT NULL DEFAULT 0,
  lifetime_spend_bdt INTEGER NOT NULL DEFAULT 0,
  rewards_redeemed INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'member',
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_card_program_user ON loyalty_cards (program_id, user_id);
CREATE INDEX IF NOT EXISTS idx_loyalty_cards_org ON loyalty_cards (organization_id);
CREATE INDEX IF NOT EXISTS idx_loyalty_cards_user ON loyalty_cards (user_id);

CREATE TABLE IF NOT EXISTS loyalty_transactions (
  id UUID PRIMARY KEY,
  card_id UUID NOT NULL REFERENCES loyalty_cards(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id UUID REFERENCES businesses(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL,
  stamps_delta INTEGER NOT NULL DEFAULT 0,
  points_delta INTEGER NOT NULL DEFAULT 0,
  spend_bdt INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_card ON loyalty_transactions (card_id, created_at);
CREATE INDEX IF NOT EXISTS idx_loyalty_tx_org ON loyalty_transactions (organization_id, created_at);

CREATE TABLE IF NOT EXISTS merchant_offers (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  badge_label TEXT NOT NULL DEFAULT 'PERK',
  offer_type TEXT NOT NULL DEFAULT 'discount',
  promo_code TEXT,
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  redemption_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_merchant_offers_org ON merchant_offers (organization_id);
CREATE INDEX IF NOT EXISTS idx_merchant_offers_active ON merchant_offers (is_active, created_at);
