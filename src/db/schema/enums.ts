export const USER_ROLES = ["consumer", "merchant", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CONSENT_TYPES = ["tos", "privacy_location", "proof_upload"] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];

export const SUBSCRIPTION_TIERS = ["free", "pro", "enterprise"] as const;
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number];

export const SOURCE_PROVIDERS = ["osm", "overture", "barikoi", "merchant", "user"] as const;
export type SourceProvider = (typeof SOURCE_PROVIDERS)[number];

export const GEOCODED_BY = ["osm", "barikoi", "manual"] as const;
export type GeocodedBy = (typeof GEOCODED_BY)[number];

export const BUSINESS_STATUSES = ["active", "merged", "suspended", "closed"] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export const REVIEW_SUBMISSION_STATES = [
  "open",
  "verified_only",
  "frozen_under_spike",
] as const;
export type ReviewSubmissionState = (typeof REVIEW_SUBMISSION_STATES)[number];

export const REDIRECT_MODES = ["302", "301"] as const;
export type RedirectMode = (typeof REDIRECT_MODES)[number];

export const DETECTED_LANGUAGES = ["bn", "en", "banglish"] as const;
export type DetectedLanguage = (typeof DETECTED_LANGUAGES)[number];

export const VERIFICATION_TIERS = [
  "unverified",
  "qr_bill",
  "receipt_ocr",
  "trx_verified",
] as const;
export type VerificationTier = (typeof VERIFICATION_TIERS)[number];

export const REVIEW_STATUSES = [
  "published",
  "pending_moderation",
  "quarantined_fraud",
  "under_legal_review",
  "superseded_by_merge",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const PROOF_TYPES = [
  "qr_bill",
  "receipt_photo",
  "bkash_trx",
  "nagad_trx",
] as const;
export type ProofType = (typeof PROOF_TYPES)[number];

// Explicitly prohibits NID images per PDPA 2026 & privacy rules
export const CLAIM_PROOF_TYPES = [
  "trade_license",
  "storefront_sign_photo",
  "phone_callback",
] as const;
export type ClaimProofType = (typeof CLAIM_PROOF_TYPES)[number];

export const CLAIM_STATUSES = [
  "pending",
  "under_review",
  "approved",
  "rejected",
  "revoked",
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const TICKET_CHANNELS = ["public_review", "qr_private"] as const;
export type TicketChannel = (typeof TICKET_CHANNELS)[number];

export const TICKET_STATUSES = ["open", "replied", "resolved"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
