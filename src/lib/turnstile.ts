export interface TurnstileResult {
  ok: boolean;
  errorCodes?: string[];
}

/**
 * Server-side Cloudflare Turnstile verification.
 * Mandatory on login/OTP, review submission, and merchant claim endpoints.
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteIp?: string
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  // Local development bypass only when explicitly unconfigured in non-production
  if (!secret && process.env.NODE_ENV !== "production") {
    return { ok: true };
  }
  if (!secret) {
    return { ok: false, errorCodes: ["missing-turnstile-secret"] };
  }
  if (!token || token.trim().length === 0) {
    return { ok: false, errorCodes: ["missing-input-response"] };
  }

  try {
    const formData = new URLSearchParams();
    formData.append("secret", secret);
    formData.append("response", token);
    if (remoteIp) formData.append("remoteip", remoteIp);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return { ok: false, errorCodes: [`http-${res.status}`] };
    }
    const data = (await res.json()) as { success: boolean; "error-codes"?: string[] };
    return { ok: Boolean(data.success), errorCodes: data["error-codes"] };
  } catch {
    return { ok: false, errorCodes: ["turnstile-network-error"] };
  }
}
