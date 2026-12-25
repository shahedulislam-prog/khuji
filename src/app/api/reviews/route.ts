import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSessionUser } from "@/modules/auth/service";
import { verifyTurnstileToken } from "@/lib/turnstile";
import {
  ReviewServiceError,
  SubmitReviewSchema,
  submitReviewTransactional,
} from "@/modules/reviews/service";

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const idempotencyKey = req.headers.get("Idempotency-Key")?.trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    return NextResponse.json(
      { error: "Missing or invalid Idempotency-Key header (8-128 chars)." },
      { status: 400 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const turnstileToken =
    typeof body.turnstileToken === "string"
      ? body.turnstileToken
      : req.headers.get("X-Turnstile-Token");

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const turnstile = await verifyTurnstileToken(turnstileToken, ip);
  if (!turnstile.ok) {
    return NextResponse.json(
      { error: "Bot verification failed.", codes: turnstile.errorCodes },
      { status: 403 }
    );
  }

  const parsed = SubmitReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await submitReviewTransactional({
      userId: sessionUser.id,
      authorDisplayName: sessionUser.displayName,
      idempotencyKey,
      input: parsed.data,
    });

    const slug = (result.data as { businessSlug?: string }).businessSlug;
    if (slug && !result.replayed) {
      revalidateTag(`biz:${slug}`);
    }

    return NextResponse.json(result.data, {
      status: result.replayed ? 200 : 201,
      headers: { "X-Idempotent-Replay": String(result.replayed) },
    });
  } catch (err) {
    if (err instanceof ReviewServiceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to submit review." }, { status: 500 });
  }
}
