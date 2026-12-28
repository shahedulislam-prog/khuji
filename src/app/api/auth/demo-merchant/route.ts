import { NextRequest, NextResponse } from "next/server";
import {
  isLocalDemoMode,
  localCreateSessionForUser,
  readLocalStore,
} from "@/lib/local-store";

export async function POST(req: NextRequest) {
  if (!isLocalDemoMode()) {
    return NextResponse.json({ error: "Demo sign-in is only available in local mode." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { role?: "consumer" | "merchant" };
  const targetRole = body.role === "merchant" ? "merchant" : "consumer";
  const store = readLocalStore();
  const user = store.users.find((u) => u.role === targetRole) ?? store.users[0];

  if (!user) {
    return NextResponse.json({ error: "No demo user available." }, { status: 500 });
  }

  const { sessionToken, expiresAt } = localCreateSessionForUser(user);
  const res = NextResponse.json({ ok: true, user });
  res.cookies.set("better-auth.session_token", sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    expires: expiresAt,
  });
  return res;
}
