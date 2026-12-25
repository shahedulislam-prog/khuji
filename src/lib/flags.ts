/**
 * Zero-DB environment kill switches.
 * Flipping these in Vercel/Coolify env immediately protects Neon CU-hours and R2 billing
 * without executing a single database query.
 */
export const flags = {
  get reviewsReadOnly(): boolean {
    return process.env.REVIEWS_READ_ONLY === "true";
  },
  get barikoiEnabled(): boolean {
    return process.env.BARIKOI_ENABLED === "true" && Boolean(process.env.BARIKOI_API_KEY);
  },
  get mediaUploadsEnabled(): boolean {
    return process.env.MEDIA_UPLOADS_ENABLED !== "false";
  },
  get storageProvider(): "r2" | "supabase" {
    return process.env.STORAGE_PROVIDER === "supabase" ? "supabase" : "r2";
  },
} as const;
