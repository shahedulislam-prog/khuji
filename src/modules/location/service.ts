import { sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { flags } from "@/lib/flags";
import type thanasGeoJsonType from "../../../config/dhaka-42-thanas.geojson";

const thanasGeoJson = JSON.parse(
  readFileSync(resolve(process.cwd(), "config/dhaka-42-thanas.geojson"), "utf8")
) as typeof thanasGeoJsonType;

// Strict Bangladesh geographic bounding box (lat 20.5-26.7, lng 88.0-92.7)
export const BangladeshCoordSchema = z.object({
  lat: z.number().min(20.5).max(26.7),
  lng: z.number().min(88.0).max(92.7),
});

const BENGALI_SCRIPT_REGEX = /[ঀ-৿]/;

/**
 * Zero-call Dhaka thana detection: queries PostGIS dhaka_thanas ST_Contains first,
 * falling back to in-memory bounding polygon check against config/dhaka-42-thanas.geojson.
 */
export async function detectDhakaThana(lat: number, lng: number): Promise<{
  slug: string;
  nameEn: string;
  nameBn: string;
} | null> {
  BangladeshCoordSchema.parse({ lat, lng });

  try {
    const { db } = await import("@/db");
    const res = await db.execute(sql`
      SELECT slug, name_en, name_bn
      FROM dhaka_thanas
      WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326))
      LIMIT 1
    `);
    const row = res.rows[0] as { slug: string; name_en: string; name_bn: string } | undefined;
    if (row) {
      return { slug: row.slug, nameEn: row.name_en, nameBn: row.name_bn };
    }
  } catch {
    // Fall back to static GeoJSON polygons if dhaka_thanas table is not seeded yet
  }

  for (const feature of thanasGeoJson.features) {
    const ring = feature.geometry.coordinates[0];
    if (!ring || ring.length < 4) continue;
    const lngs = ring.map((p: number[]) => p[0] ?? 0);
    const lats = ring.map((p: number[]) => p[1] ?? 0);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    if (lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat) {
      return {
        slug: feature.properties.slug,
        nameEn: feature.properties.name_en,
        nameBn: feature.properties.name_bn,
      };
    }
  }

  return null;
}

export interface AddressEnrichmentResult {
  provider: "barikoi" | "fallback_manual";
  suggestions: Array<{
    address: string;
    areaSlug: string | null;
    lat: number;
    lng: number;
  }>;
}

/**
 * Flow C: Stateless Barikoi V2 Autocomplete/Rupantor onboarding helper.
 * - Zero Neon quota tables (never wakes Neon!).
 * - Hard 2.5-second AbortSignal timeout.
 * - bangla=true ONLY when input contains Bengali Unicode [ঀ-৿].
 * - Immediate graceful fallback to OpenFreeMap pin-drop + 42-thana dropdown on 429/timeout/disabled.
 */
export async function enrichDhakaAddress(query: string): Promise<AddressEnrichmentResult> {
  const trimmed = query.trim();
  if (!trimmed || !flags.barikoiEnabled) {
    return { provider: "fallback_manual", suggestions: [] };
  }

  const apiKey = process.env.BARIKOI_API_KEY!;
  const isBangla = BENGALI_SCRIPT_REGEX.test(trimmed);
  const url = new URL("https://barikoi.xyz/v2/api/search/autocomplete/place");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("q", trimmed);
  url.searchParams.set("city", "dhaka");
  if (isBangla) {
    url.searchParams.set("bangla", "true");
  }

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(2500),
    });

    if (!res.ok) {
      return { provider: "fallback_manual", suggestions: [] };
    }

    const payload = (await res.json()) as {
      places?: Array<{
        address?: string;
        area?: string;
        latitude?: string | number;
        longitude?: string | number;
      }>;
    };

    const suggestions: AddressEnrichmentResult["suggestions"] = [];
    for (const place of payload.places ?? []) {
      const lat = Number(place.latitude);
      const lng = Number(place.longitude);
      const parsed = BangladeshCoordSchema.safeParse({ lat, lng });
      if (!parsed.success) continue;

      const thana = await detectDhakaThana(lat, lng);
      suggestions.push({
        address: place.address ?? trimmed,
        areaSlug: thana?.slug ?? place.area?.toLowerCase().replace(/\s+/g, "-") ?? null,
        lat,
        lng,
      });
    }

    return { provider: "barikoi", suggestions };
  } catch {
    return { provider: "fallback_manual", suggestions: [] };
  }
}
