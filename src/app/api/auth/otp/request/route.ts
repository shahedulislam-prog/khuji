import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { AuthOtpError, requestEmailOtp } from "@/modules/auth/otp";

const RequestOtpSchema = z.object({
  email: z.string().trim().email().max(180),
  turnstileToken: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RequestOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid email address required." }, { status: 400 });
  }

  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1";
  const token = parsed.data.turnstileToken ?? req.headers.get("X-Turnstile-Token");
  const turnstile = await verifyTurnstileToken(token, clientIp);
  if (!turnstile.ok) {
    return NextResponse.json({ error: "Bot verification failed." }, { status: 403 });
  }

  try {
    const result = await requestEmailOtp({
      email: parsed.data.email,
      clientIp,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof AuthOtpError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        {
          status: err.statusCode,
          headers: err.retryAfterSeconds
            ? { "Retry-After": String(err.retryAfterSeconds) }
            : undefined,
        }
      );
    }
    return NextResponse.json({ error: "Failed to dispatch verification code." }, { status: 500 });
  }
}
