import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/modules/auth/service";
import { createAuditedPrivateProofReadUrl } from "@/modules/media/service";

/**
 * Issues a 90-second audited download URL for khuji-private-proofs.
 * Enforces Content-Disposition: attachment, X-Content-Type-Options: nosniff, Cache-Control: private, no-store.
 */
export async function GET(req: NextRequest) {
  const user = await getServerSessionUser(req.headers);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const key = req.nextUrl.searchParams.get("key");
  const entityId = req.nextUrl.searchParams.get("entityId");
  if (!key || !entityId) {
    return NextResponse.json({ error: "key and entityId are required." }, { status: 400 });
  }

  try {
    const signedUrl = await createAuditedPrivateProofReadUrl({
      privateR2Key: key,
      adminUserId: user.id,
      entityId,
    });
    return NextResponse.json(
      { signedUrl, expiresInSeconds: 90 },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to sign private proof URL." },
      { status: 400 }
    );
  }
}
