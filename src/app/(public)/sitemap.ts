import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { businesses } from "@/db/schema";

export const revalidate = 86400; // Edge-cached 24h

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://khuji.bd").replace(/\/$/, "");

  try {
    // Strictly excludes merged, suspended, and closed slugs
    const active = await db
      .select({ slug: businesses.slug, updatedAt: businesses.updatedAt })
      .from(businesses)
      .where(eq(businesses.status, "active"))
      .limit(10000);

    return [
      { url: baseUrl, lastModified: new Date() },
      ...active.map((b) => ({
        url: `${baseUrl}/p/${b.slug}`,
        lastModified: b.updatedAt,
      })),
    ];
  } catch {
    return [{ url: baseUrl, lastModified: new Date() }];
  }
}
