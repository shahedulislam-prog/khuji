import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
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
 * Generates a 60-second presigned direct-to-R2 PUT URL strictly binding Content-Type & Content-Length.
 * Bypasses Vercel's 4.5 MB request body limit and enforces Two-Bucket isolation:
 *   - khuji-public: reviews/* (Edge-cached public photos)
 *   - khuji-private-proofs: tmp/* (auto-deleted at 24h) / proofs/* (auto-deleted at 14d)
 */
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
    // Interim no-USD-card fallback behind exact same MediaStoragePort contract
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
 * Generates a short-lived (90s) Admin GET URL for private proof review.
 * Forces Content-Disposition: attachment to neutralize HTML/SVG XSS.
 */
export async function createPrivateProofReadUrl(privateR2Key: string): Promise<string> {
  const bucket = process.env.R2_PRIVATE_BUCKET ?? "khuji-private-proofs";
  const client = createR2Client("private");
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: privateR2Key,
    ResponseContentDisposition: "attachment",
    ResponseCacheControl: "private, no-store",
  });
  return getSignedUrl(client, cmd, { expiresIn: 90 });
}
