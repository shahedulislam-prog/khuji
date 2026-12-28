"use client";

import { useState } from "react";
import { BusinessCard, type BusinessCardModel } from "@/components/consumer/BusinessCard";

type GeoBusiness = BusinessCardModel & {
  distanceMeters: number | null;
};

export function NearMeCafesSection({ category = "cafes" }: { category?: string }) {
  const [items, setItems] = useState<GeoBusiness[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function findNearby() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    setLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const params = new URLSearchParams({
            category,
            lat: String(pos.coords.latitude),
            lng: String(pos.coords.longitude),
            limit: "12",
          });
          const res = await fetch(`/api/search?${params.toString()}`);
          const payload = (await res.json()) as { items?: GeoBusiness[]; error?: string };
          if (!res.ok) throw new Error(payload.error ?? "Failed to find nearby cafes.");
          setItems(payload.items ?? []);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to find nearby cafes.");
        } finally {
          setLoading(false);
        }
      },
      async () => {
        // Fallback to central Dhaka (Banani/Gulshan/Dhanmondi) if browser permission is denied
        try {
          const res = await fetch(`/api/search?category=${encodeURIComponent(category)}&lat=23.7808&lng=90.4066&limit=12`);
          const payload = (await res.json()) as { items?: GeoBusiness[] };
          setItems(payload.items ?? []);
          setError("Location permission denied — showing cafes around central Dhaka.");
        } catch {
          setError("Could not load nearby cafes.");
        } finally {
          setLoading(false);
        }
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-mist bg-white p-4">
        <div>
          <p className="text-sm font-semibold text-pine">Find cafes around your current location</p>
          <p className="text-xs text-moss">Uses browser geolocation + PostGIS distance ranking.</p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={findNearby}
          className="inline-flex h-10 items-center rounded-full bg-pine px-5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {loading ? "Locating..." : "Use My Location ⌖"}
        </button>
      </div>

      {error && <p className="text-xs font-medium text-moss">{error}</p>}

      {items && items.length > 0 && (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((business) => (
            <li key={`geo-${business.id}`} className="space-y-1.5">
              <BusinessCard business={business} />
              {business.distanceMeters !== null && (
                <p className="px-2 text-[11px] font-medium text-moss">
                  {(business.distanceMeters / 1000).toFixed(1)} km away
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
