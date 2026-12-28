import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/modules/auth/service";

export async function POST(req: NextRequest) {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.json(
      { error: "Google OAuth is not configured in .env.local. Use the 6-digit email code or Demo Sign-In below." },
      { status: 400 }
    );
  }

  const headers = new Headers(req.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  const socialRequest = new Request(new URL("/api/auth/sign-in/social", req.url), {
    method: "POST",
    headers,
    body: JSON.stringify({ provider: "google", callbackURL: "/signin?completeConsent=2026.1" }),
  });
  return auth.handler(socialRequest);
}
