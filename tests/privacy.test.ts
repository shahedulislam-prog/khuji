import { describe, it, expect } from "vitest";
import { computeProofHmac, scrubPiiDeep, scrubPiiString } from "@/lib/privacy";

describe("PDPA 2026 Privacy & PII Scrubber", () => {
  it("scrubs Bangladesh phone numbers, emails, and TrxIDs from Sentry strings", () => {
    const raw = "User 01712345678 (rafiq@example.com) sent TrxID: BK9X8Y7Z6W";
    const scrubbed = scrubPiiString(raw);
    expect(scrubbed).not.toContain("01712345678");
    expect(scrubbed).not.toContain("rafiq@example.com");
    expect(scrubbed).not.toContain("BK9X8Y7Z6W");
  });

  it("deeply redacts sensitive keys like nid, phone, and token", () => {
    const res = scrubPiiDeep({
      email: "owner@dhaka.bd",
      nidNumber: "1990123456789",
      note: "Call +8801811223344",
    });
    expect(res.email).toBe("[REDACTED]");
    expect(res.nidNumber).toBe("[REDACTED]");
    expect(res.note).toBe("Call [REDACTED_BD_PHONE]");
  });

  it("produces deterministic, case-insensitive HMAC proofs without storing raw TrxID", () => {
    const h1 = computeProofHmac("bkash_trx", " ab12 cd34 ");
    const h2 = computeProofHmac("bkash_trx", "AB12CD34");
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
