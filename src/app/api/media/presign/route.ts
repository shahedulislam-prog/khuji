import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { checkDailyUploadLimit } from "@/lib/rate-limit";
import { createPresignedUpload, PresignUploadSchema } from "@/modules/media/service";

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rate = checkDailyUploadLimit(sessionUser.id, 15);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Daily upload quota reached.", retryAfterSeconds: rate.retryAfterSeconds },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = PresignUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid upload metadata.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const ticket = await createPresignedUpload(sessionUser.id, parsed.data);
    return NextResponse.json(ticket, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Presign failed." },
      { status: 400 }
    );
  }
}
