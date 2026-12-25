import { NextRequest } from "next/server";
import { auth } from "@/modules/auth/service";

export async function POST(req: NextRequest) {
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
