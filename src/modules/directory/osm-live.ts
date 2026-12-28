import type { BusinessSearchCard } from "./service";
import { haversineMeters, isLocalDemoMode, readLocalStore, writeLocalStore } from "@/lib/local-store";
import { toCanonicalSlug } from "./normalize-bn";

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function overpassFilterForCategory(categorySlug?: string): string {
  const cat = (categorySlug ?? "cafes").toLowerCase();
  if (cat === "cafes" || cat === "cafe") return '["amenity"="cafe"]';
  if (cat === "dining" || cat === "restaurants" || cat === "restaurant") return '["amenity"="restaurant"]';
  if (cat === "fast_food") return '["amenity"="fast_food"]';
  if (cat === "bakery") return '["shop"="bakery"]';
  if (cat === "clinics" || cat === "clinic" || cat === "hospital") return '["amenity"~"clinic|hospital|doctors"]';
  if (cat === "pharmacy") return '["amenity"="pharmacy"]';
  if (cat === "retail" || cat === "shops" || cat === "grocery" || cat === "supermarket") {
    return '["shop"~"supermarket|convenience|clothes|electronics|books|department_store"]';
  }
  return '["amenity"~"cafe|restaurant"]';
}

/**
 * Queries live OpenStreetMap Overpass API around the user's real-time GPS coordinates.
 * Merges with KHUJI DB results and persists discovered nodes in local-store during Stage 1 dev
 * so clicking any nearby cafe opens a working /p/[slug] profile.
 */
export async function fetchLiveOsmNearby(params: {
  lat: number;
  lng: number;
  categorySlug?: string;
  radiusMeters?: number;
  limit?: number;
}): Promise<BusinessSearchCard[]> {
  const radius = Math.min(Math.max(params.radiusMeters ?? 3000, 500), 8000);
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 25);
  const filter = overpassFilterForCategory(params.categorySlug);

  const query = `[out:json][timeout:6];(node${filter}(around:${radius},${params.lat},${params.lng});way${filter}(around:${radius},${params.lat},${params.lng}););out center ${limit * 2};`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { elements?: OverpassElement[] };
    const elements = json.elements ?? [];

    const cards: BusinessSearchCard[] = [];
    const store = isLocalDemoMode() ? readLocalStore() : null;
    let storeDirty = false;

    for (const el of elements) {
      const tags = el.tags ?? {};
      const nameEn = (tags["name:en"] || tags.name || "").trim();
      if (!nameEn) continue;

      const elLat = el.lat ?? el.center?.lat;
      const elLng = el.lon ?? el.center?.lon;
      if (typeof elLat !== "number" || typeof elLng !== "number") continue;

      const slug = `${toCanonicalSlug(nameEn, "")}-${el.id}`;
      const areaSlug =
        tags["addr:suburb"] ||
        tags["addr:neighbourhood"] ||
        tags["addr:city"] ||
        "nearby";
      const addressParts = [tags["addr:housenumber"], tags["addr:street"], tags["addr:suburb"], tags["addr:city"]]
        .filter(Boolean)
        .join(", ");
      const distanceMeters = Math.round(haversineMeters(params.lat, params.lng, elLat, elLng));
      const catSlug = params.categorySlug ?? "cafes";

      const card: BusinessSearchCard = {
        id: `osm-${el.type}-${el.id}`,
        slug,
        nameEn,
        nameBn: tags["name:bn"] ?? null,
        categorySlug: catSlug,
        areaSlug: toCanonicalSlug(areaSlug, "") || "nearby",
        addressEn: addressParts || `${elLat.toFixed(4)}, ${elLng.toFixed(4)}`,
        addressBn: null,
        isOnlineOnly: false,
        lat: elLat,
        lng: elLng,
        distanceMeters,
        ratingAvg: 0,
        ratingCount: 0,
        verifiedRatingCount: 0,
        bayesianScore: 0,
        reviewSubmissionState: "open",
        googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${elLat},${elLng}`,
      };

      if (store && !store.businesses.some((b) => b.slug === slug)) {
        store.businesses.push({
          id: card.id,
          organizationId: null,
          slug,
          nameEn,
          nameBn: card.nameBn,
          categorySlug: catSlug,
          areaSlug: card.areaSlug,
          addressEn: card.addressEn,
          addressBn: null,
          isOnlineOnly: false,
          lat: elLat,
          lng: elLng,
          ratingSum: 0,
          ratingCount: 0,
          verifiedRatingSum: 0,
          verifiedRatingCount: 0,
          reviewSubmissionState: "open",
          googleMapsUrl: card.googleMapsUrl,
        });
        storeDirty = true;
      }

      cards.push(card);
    }

    if (store && storeDirty) {
      writeLocalStore(store);
    }

    return cards
      .sort((a, b) => (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999))
      .slice(0, limit);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}
