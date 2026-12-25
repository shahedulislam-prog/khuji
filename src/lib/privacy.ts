import crypto from "crypto";

// Bangladesh mobile numbers: 013-019 followed by 8 digits (optionally prefixed with +88 or 88)
const BD_PHONE_REGEX = /(?:\+?88)?01[3-9]\d{8}/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
// bKash/Nagad style uppercase alphanumeric 8-12 char TrxIDs preceded by common markers
const TRX_ID_REGEX = /\b(?:trx(?:id)?|txn|bkash|nagad)[\s:#-]*([A-Z0-9]{8,14})\b/gi;
// Payment card digits (13 to 19 digits, optionally spaced/hyphenated)
const CARD_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;

/**
 * Strips Bangladesh PII from strings before sending to Sentry or structured logs.
 */
export function scrubPiiString(input: string): string {
  return input
    .replace(EMAIL_REGEX, "[REDACTED_EMAIL]")
    .replace(BD_PHONE_REGEX, "[REDACTED_BD_PHONE]")
    .replace(TRX_ID_REGEX, "[REDACTED_TRXID]")
    .replace(CARD_REGEX, "[REDACTED_CARD]");
}

/**
 * Deeply scrubs objects/arrays for Sentry beforeSend & structured audit logging.
 */
export function scrubPiiDeep<T>(value: T): T {
  if (typeof value === "string") {
    return scrubPiiString(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubPiiDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const lower = k.toLowerCase();
      if (
        lower.includes("password") ||
        lower.includes("token") ||
        lower.includes("secret") ||
        lower.includes("nid") ||
        lower.includes("trx") ||
        lower.includes("phone") ||
        lower === "email"
      ) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = scrubPiiDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function getPepper(): string {
  const pepper = process.env.SERVER_PEPPER;
  if (!pepper || pepper.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SERVER_PEPPER must be configured (>=16 chars) in production.");
    }
    return "dev-only-insecure-pepper-change-me";
  }
  return pepper;
}

/**
 * Computes HMAC-SHA256(normalized_proof_id, SERVER_PEPPER).
 * Deduplicates bKash/Nagad TrxIDs and QR bill tokens without storing raw financial IDs (PDPA 2026).
 */
export function computeProofHmac(proofType: string, rawProofId: string): string {
  const normalized = `${proofType.trim().toLowerCase()}:${rawProofId.trim().toUpperCase().replace(/\s+/g, "")}`;
  return crypto.createHmac("sha256", getPepper()).update(normalized).digest("hex");
}

/**
 * Computes a salted one-way hash of a client IP address for PDPA consent logs & rate limiting.
 */
export function hashIpAddress(ip: string): string {
  return crypto.createHmac("sha256", getPepper()).update(`ip:${ip.trim()}`).digest("hex").slice(0, 32);
}

/**
 * Computes a deterministic SHA-256 hash of a JSON request payload for idempotency verification.
 */
export function hashRequestPayload(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
