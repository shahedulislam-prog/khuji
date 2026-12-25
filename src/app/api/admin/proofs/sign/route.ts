import { NextRequest } from "next/server";
import { adminJson } from "@/lib/admin-api";
import { getServerSessionUser } from "@/modules/auth/service";
import { createAuditedPrivateProofReadUrl } from "@/modules/media/service";

/**
 * Issues a 90-second audited download URL for khuji-private-proofs.
 * Enforces Content-Disposition: attachment, X-Content-Type-Options: nosniff, Cache-Control: private, no-store.
 */
export async function GET(req: NextRequest) {
  const sessionUser = await getServerSessionUser(req.headers);
  if (sessionUser?.role !== "admin") {
    return adminJson({ error: "Admin privileges required." }, { status: 403 });
  }

  const key = req.nextUrl.searchParams.get("key");
  const entityId = req.nextUrl.searchParams.get("entityId");
  if (!key || !entityId) {
    return adminJson({ error: "key and entityId are required." }, { status: 400 });
  }

  try {
    const signedUrl = await createAuditedPrivateProofReadUrl({
      privateR2Key: key,
      adminUserId: sessionUser.id,
      entityId,
    });
    return adminJson(
      { signedUrl, expiresInSeconds: 90 },
      {
        status: 200,
        headers: { "X-Content-Type-Options": "nosniff" },
      }
    );
  } catch (err) {
    return adminJson(
      { error: err instanceof Error ? err.message : "Unable to sign private proof URL." },
      { status: 400 }
    );
  }
}
