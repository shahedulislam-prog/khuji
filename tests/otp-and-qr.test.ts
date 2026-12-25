import { describe, it, expect } from "vitest";
import { generateSixDigitOtp, hashOtpCode } from "@/modules/auth/otp";
import { checkEmailOtpLimit } from "@/lib/rate-limit";
import { mintSignedQrToken, verifyQrTokenFormat } from "@/modules/reviews/qr-tokens";
import { assertUserOwnsMediaKey } from "@/modules/media/service";

describe("OTP Throttling, Cryptographic QR Tokens & Media Ownership Guards", () => {
  it("generates uniform 6-digit numeric OTPs and deterministic peppered digests", () => {
    const code = generateSixDigitOtp();
    expect(code).toMatch(/^\d{6}$/);
    expect(hashOtpCode("User@Dhaka.BD", code)).toBe(hashOtpCode("user@dhaka.bd", code));
    expect(hashOtpCode("user@dhaka.bd", code)).not.toBe(code);
  });

  it("enforces Resend protection: 1 per 2min per email and 3 per hour per IP", () => {
    const ipHash = "test-ip-hash-unique-1";
    expect(checkEmailOtpLimit(ipHash, "a@dhaka.bd").allowed).toBe(true);
    // Immediate second request to same email blocked
    expect(checkEmailOtpLimit(ipHash, "a@dhaka.bd").allowed).toBe(false);
    // Different emails on same IP allowed up to 3/hr
    expect(checkEmailOtpLimit(ipHash, "b@dhaka.bd").allowed).toBe(true);
    expect(checkEmailOtpLimit(ipHash, "c@dhaka.bd").allowed).toBe(true);
    // 4th request from same IP within 1 hour blocked
    expect(checkEmailOtpLimit(ipHash, "d@dhaka.bd").allowed).toBe(false);
  });

  it("mints tamper-evident QR bill tokens bound to a specific businessId", () => {
    const bizA = "01950000-0000-7000-8000-0000000000aa";
    const bizB = "01950000-0000-7000-8000-0000000000bb";
    const { rawToken, tokenHmac } = mintSignedQrToken("tok-1", bizA);

    expect(tokenHmac).toHaveLength(64);
    expect(verifyQrTokenFormat(rawToken, bizA)).toBe(true);
    // Replaying Business A's QR token on Business B fails signature check
    expect(verifyQrTokenFormat(rawToken, bizB)).toBe(false);
    // Tampering a single character fails signature check
    expect(verifyQrTokenFormat(`${rawToken.slice(0, -1)}X`, bizA)).toBe(false);
  });

  it("blocks cross-user R2 media key hijacking and path traversal", () => {
    const userA = "01950000-0000-7000-8000-000000000001";
    const userB = "01950000-0000-7000-8000-000000000002";

    expect(() =>
      assertUserOwnsMediaKey(userA, `tmp/receipt_proof/${userA}/abc.webp`, "tmp/receipt_proof")
    ).not.toThrow();

    expect(() =>
      assertUserOwnsMediaKey(userA, `tmp/receipt_proof/${userB}/abc.webp`, "tmp/receipt_proof")
    ).toThrow(/Invalid media key ownership/);

    expect(() =>
      assertUserOwnsMediaKey(userA, `tmp/receipt_proof/${userA}/../${userB}/abc.webp`, "tmp/receipt_proof")
    ).toThrow(/Invalid media key ownership/);
  });
});
