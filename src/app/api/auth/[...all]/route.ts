import { NextRequest, NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth, getServerSessionUser } from "@/modules/auth/service";
import { isLocalDemoMode, localDeleteSessionByToken } from "@/lib/local-store";

const betterAuthHandler = toNextJsHandler(auth);

export async function GET(req: NextRequest) {
  if (isLocalDemoMode() && req.nextUrl.pathname.endsWith("/get-session")) {
    const user = await getServerSessionUser(req.headers);
    return NextResponse.json({ user, session: user ? { userId: user.id } : null });
  }
  return betterAuthHandler.GET(req);
}

export async function POST(req: NextRequest) {
  if (isLocalDemoMode() && req.nextUrl.pathname.endsWith("/sign-out")) {
    const cookieHeader = req.headers.get("cookie") ?? "";
    const match = /(?:^|;\s*)better-auth\.session_token=([^;]+)/.exec(cookieHeader);
    const token = match?.[1] ? decodeURIComponent(match[1]) : undefined;
    localDeleteSessionByToken(token);
    const res = NextResponse.json({ success: true });
    res.cookies.delete("better-auth.session_token");
    return res;
  }
  return betterAuthHandler.POST(req);
}
