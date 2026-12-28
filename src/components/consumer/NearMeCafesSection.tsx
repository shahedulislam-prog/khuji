"use client";

import { useState } from "react";
import { BusinessCard, type BusinessCardModel } from "@/components/consumer/BusinessCard";

type GeoBusiness = BusinessCardModel & {
  distanceMeters: number | null;
  addressEn?: string | null;
};

export function NearMeCafesSection({ category = "cafes" }: { category?: string }) {
  const [items, setItems] = useState<GeoBusiness[] | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [coordsLabel, setCoordsLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function queryByCoords(lat: number, lng: number) {
    const params = new URLSearchParams({
      category,
      lat: String(lat),
      lng: String(lng),
      limit: "12",
    });
    const res = await fetch(`/api/search?${params.toString()}`);
    const payload = (await res.json()) as {
      items?: GeoBusiness[];
      source?: string;
      error?: string;
    };
    if (!res.ok) throw new Error(payload.error ?? "Failed to find nearby places.");
    setItems(payload.items ?? []);
    setSource(payload.source ?? null);
    setCoordsLabel(`${lat.toFixed(3)}, ${lng.toFixed(3)}`);
  }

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
          await queryByCoords(pos.coords.latitude, pos.coords.longitude);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to find nearby places.");
        } finally {
          setLoading(false);
        }
      },
      async () => {
        setError("Location permission denied — please allow browser location access to see places around your exact GPS.");
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-mist bg-white p-4">
        <div>
          <p className="text-sm font-semibold text-pine">
            Find real-time {category} around your GPS location
          </p>
          <p className="text-xs text-moss">
            {coordsLabel
              ? `Showing live results near (${coordsLabel}) · Source: ${source === "khuji_db+osm_live" ? "Live OpenStreetMap + KHUJI" : "KHUJI Index"}`
              : "Uses your browser GPS + live OpenStreetMap Overpass & PostGIS distance ranking."}
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={findNearby}
          className="inline-flex h-10 items-center rounded-full bg-pine px-5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {loading ? "Fetching live nearby..." : "Use My Location ⌖"}
        </button>
      </div>

      {error && <p className="text-xs font-medium text-amber-800">{error}</p>}

      {items && items.length > 0 && (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((business) => (
            <li key={`geo-${business.id}`} className="space-y-1.5">
              <BusinessCard business={business} />
              <div className="flex items-center justify-between px-2 text-[11px] font-medium text-moss">
                <span>
                  {business.distanceMeters !== null
                    ? `${(business.distanceMeters / 1000).toFixed(2)} km away`
                    : business.areaSlug}
                </span>
                {business.addressEn && (
                  <span className="max-w-[180px] truncate">{business.addressEn}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
