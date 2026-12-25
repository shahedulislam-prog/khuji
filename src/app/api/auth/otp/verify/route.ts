import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthOtpError, verifyEmailOtpAndCreateSession } from "@/modules/auth/otp";

const VerifyOtpSchema = z.object({
  email: z.string().trim().email().max(180),
  code: z.string().trim().regex(/^\d{6}$/, "Must be a 6-digit code"),
  displayName: z.string().trim().min(2).max(80).optional(),
});

export async function POST(req: NextRequest) {
  const parsed = VerifyOtpSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid email and 6-digit code required." }, { status: 400 });
  }

  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1";
  const userAgent = req.headers.get("user-agent") ?? undefined;

  try {
    const result = await verifyEmailOtpAndCreateSession({
      email: parsed.data.email,
      code: parsed.data.code,
      displayName: parsed.data.displayName,
      clientIp,
      userAgent,
    });

    const response = NextResponse.json({ ok: true, user: result.user }, { status: 200 });
    response.cookies.set("better-auth.session_token", result.sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: result.expiresAt,
    });
    return response;
  } catch (err) {
    if (err instanceof AuthOtpError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Verification failed." }, { status: 500 });
  }
}
