import { NextRequest, NextResponse } from "next/server";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { PrivateQrFeedbackSchema, submitPrivateQrFeedback } from "@/modules/reviews/qr-tokens";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const turnstile = await verifyTurnstileToken(
    typeof body.turnstileToken === "string" ? body.turnstileToken : req.headers.get("X-Turnstile-Token")
  );
  if (!turnstile.ok) {
    return NextResponse.json({ error: "Bot verification failed." }, { status: 403 });
  }

  const parsed = PrivateQrFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid feedback payload.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await submitPrivateQrFeedback(parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid or expired QR code." },
      { status: 400 }
    );
  }
}
