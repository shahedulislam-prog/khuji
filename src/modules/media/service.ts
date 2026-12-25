import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  CopyObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { flags } from "@/lib/flags";
import { uuidv7 } from "@/lib/uuidv7";

export const PresignUploadSchema = z.object({
  purpose: z.enum(["review_photo", "receipt_proof", "claim_proof"]),
  contentType: z.enum(["image/webp", "image/jpeg"]),
  contentLength: z.number().int().positive(),
});

export type PresignUploadInput = z.infer<typeof PresignUploadSchema>;

const MAX_PUBLIC_BYTES = 500 * 1024; // 500 KB strict cap for food/storefront photos
const MAX_PRIVATE_BYTES = 1024 * 1024; // 1 MB strict cap for receipt / trade license proofs

function createR2Client(bucketKind: "public" | "private"): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId =
    bucketKind === "public"
      ? process.env.R2_PUBLIC_ACCESS_KEY_ID
      : process.env.R2_PRIVATE_ACCESS_KEY_ID;
  const secretAccessKey =
    bucketKind === "public"
      ? process.env.R2_PUBLIC_SECRET_ACCESS_KEY
      : process.env.R2_PRIVATE_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(`Cloudflare R2 ${bucketKind} bucket credentials are not configured.`);
  }

  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

/**
 * Verifies that an uploaded key strictly belongs to the authenticated user and intended prefix.
 * Prevents IDOR key hijacking where User A references User B's private receipt R2 key.
 */
export function assertUserOwnsMediaKey(
  userId: string,
  key: string,
  expectedPrefix: "reviews" | "tmp/receipt_proof" | "tmp/claim_proof"
): void {
  const requiredStart = `${expectedPrefix}/${userId}/`;
  if (!key.startsWith(requiredStart) || key.includes("..") || key.includes("\\")) {
    throw new Error("Invalid media key ownership or path traversal detected.");
  }
}

export async function createPresignedUpload(userId: string, input: PresignUploadInput) {
  if (!flags.mediaUploadsEnabled) {
    throw new Error("Media uploads are temporarily disabled.");
  }

  const isPublic = input.purpose === "review_photo";
  const maxBytes = isPublic ? MAX_PUBLIC_BYTES : MAX_PRIVATE_BYTES;

  if (input.contentLength > maxBytes) {
    throw new Error(
      `File exceeds strict ${Math.round(maxBytes / 1024)} KB limit for ${input.purpose}. Compress to WebP first.`
    );
  }

  const ext = input.contentType === "image/webp" ? "webp" : "jpg";
  const objectId = uuidv7();
  const key = isPublic
    ? `reviews/${userId}/${objectId}.${ext}`
    : `tmp/${input.purpose}/${userId}/${objectId}.${ext}`;

  if (flags.storageProvider === "supabase") {
    const baseUrl = process.env.SUPABASE_URL;
    if (!baseUrl) {
      throw new Error("STORAGE_PROVIDER=supabase requires SUPABASE_URL.");
    }
    const bucket = isPublic ? "khuji-public" : "khuji-private-proofs";
    return {
      provider: "supabase" as const,
      bucket,
      key,
      uploadUrl: `${baseUrl}/storage/v1/object/${bucket}/${key}`,
      publicUrl: isPublic ? `${baseUrl}/storage/v1/object/public/${bucket}/${key}` : null,
      expiresInSeconds: 60,
    };
  }

  const bucket = isPublic
    ? process.env.R2_PUBLIC_BUCKET ?? "khuji-public"
    : process.env.R2_PRIVATE_BUCKET ?? "khuji-private-proofs";

  const client = createR2Client(isPublic ? "public" : "private");
  const cmd = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: input.contentType,
    ContentLength: input.contentLength,
  });

  const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: 60 });
  const publicBase = (process.env.R2_PUBLIC_BASE_URL ?? "").replace(/\/$/, "");

  return {
    provider: "r2" as const,
    bucket,
    key,
    uploadUrl,
    publicUrl: isPublic && publicBase ? `${publicBase}/${key}` : null,
    expiresInSeconds: 60,
  };
}

/**
 * Promotes a verified private proof from `tmp/*` (24h abandoned-upload lifecycle purge)
 * to `proofs/*` (14-day PDPA 2026 auto-deletion lifecycle purge) upon successful review/claim submit.
 */
export async function promoteReceiptProofToPermanentPrefix(
  userId: string,
  tmpKey: string,
  kind: "receipt_proof" | "claim_proof"
): Promise<string> {
  assertUserOwnsMediaKey(userId, tmpKey, kind === "receipt_proof" ? "tmp/receipt_proof" : "tmp/claim_proof");
  const promotedKey = tmpKey.replace(/^tmp\//, "proofs/");

  if (flags.storageProvider === "supabase" || !process.env.R2_ACCOUNT_ID) {
    return promotedKey;
  }

  const bucket = process.env.R2_PRIVATE_BUCKET ?? "khuji-private-proofs";
  const client = createR2Client("private");

  await client.send(
    new CopyObjectCommand({
      Bucket: bucket,
      CopySource: `${bucket}/${tmpKey}`,
      Key: promotedKey,
    })
  );
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: tmpKey,
    })
  );

  return promotedKey;
}

/**
 * Generates a 90-second audited Admin GET URL for private proof review.
 * Enforces Content-Disposition: attachment and Cache-Control: private, no-store.
 */
export async function createAuditedPrivateProofReadUrl(params: {
  privateR2Key: string;
  adminUserId: string;
  entityId: string;
}): Promise<string> {
  if (!params.privateR2Key.startsWith("proofs/") && !params.privateR2Key.startsWith("tmp/")) {
    throw new Error("Invalid private proof prefix.");
  }

  const bucket = process.env.R2_PRIVATE_BUCKET ?? "khuji-private-proofs";
  const client = createR2Client("private");
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: params.privateR2Key,
    ResponseContentDisposition: "attachment",
    ResponseCacheControl: "private, no-store",
  });

  const signedUrl = await getSignedUrl(client, cmd, { expiresIn: 90 });

  await db.insert(auditLogs).values({
    id: uuidv7(),
    actorUserId: params.adminUserId,
    action: "admin.private_proof_viewed",
    entityType: "private_proof",
    entityId: params.entityId,
    diffKeysJsonb: { bucket, keyPrefix: params.privateR2Key.split("/").slice(0, 2).join("/") },
  });

  return signedUrl;
}
