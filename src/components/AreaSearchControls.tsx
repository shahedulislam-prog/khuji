"use client";

import { useState } from "react";
import Link from "next/link";
import type { BusinessSearchCard } from "@/modules/directory/service";
import { LocalizedBusinessName } from "@/components/LocalizedBusinessName";
import { useLanguage } from "@/components/LanguageProvider";

function straightLineDistanceMeters(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusMeters = 6_371_000;
  const latDelta = radians(toLat - fromLat);
  const lngDelta = radians(toLng - fromLng);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(radians(fromLat)) * Math.cos(radians(toLat)) * Math.sin(lngDelta / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function AreaSearchControls({
  initialItems,
  areaSlug,
  categorySlug,
  initialQuery = "",
}: {
  initialItems: BusinessSearchCard[];
  areaSlug: string;
  categorySlug: string;
  initialQuery?: string;
}) {
  const { language } = useLanguage();
  const [items, setItems] = useState(initialItems);
  const [query, setQuery] = useState(initialQuery);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function search(coords?: { lat: number; lng: number }) {
    setLoading(true);
    setMessage(null);
    const params = new URLSearchParams({
      q: query,
      category: categorySlug,
    });
    if (coords) {
      params.set("lat", String(coords.lat));
      params.set("lng", String(coords.lng));
    } else {
      params.set("area", areaSlug);
    }
    try {
      const response = await fetch(`/api/search?${params.toString()}`);
      const payload = (await response.json()) as {
        items?: BusinessSearchCard[];
        radiusUsedMeters?: number | null;
        error?: string;
      };
      if (!response.ok || !payload.items) {
        throw new Error(payload.error ?? "Search is temporarily unavailable.");
      }
      setItems(payload.items);
      if (coords && payload.radiusUsedMeters && payload.radiusUsedMeters > 2000) {
        setMessage(
          language === "bn"
            ? "২ কিমির মধ্যে কম ফল থাকায় কাছাকাছি পরিসর বাড়ানো হয়েছে।"
            : "Expanded beyond 2 km because there were too few nearby results."
        );
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Search is temporarily unavailable.");
    } finally {
      setLoading(false);
    }
  }

  function searchNearMe() {
    if (!navigator.geolocation) {
      setMessage(language === "bn" ? "এই ডিভাইসে অবস্থান সুবিধা নেই।" : "Geolocation is unavailable.");
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setLocation(coords);
        void search(coords);
      },
      () => {
        setLoading(false);
        setMessage(language === "bn" ? "আপনার অবস্থান পাওয়া যায়নি।" : "Could not get your location.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 }
    );
  }

  return (
    <section className="space-y-3" aria-label="Business search">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void search(location ?? undefined);
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={language === "bn" ? "ব্যবসা খুঁজুন" : "Search businesses"}
          placeholder={language === "bn" ? "নাম বা খাবার খুঁজুন" : "Search by name or specialty"}
          className="min-w-48 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {language === "bn" ? "খুঁজুন" : "Search"}
        </button>
        <button
          type="button"
          onClick={searchNearMe}
          disabled={loading}
          className="rounded-lg border border-brand-600 px-4 py-2 text-sm font-semibold text-brand-700 disabled:opacity-50"
        >
          {language === "bn" ? "কাছাকাছি (২ কিমি)" : "Near Me (2 km)"}
        </button>
      </form>
      {message && <p className="text-xs text-slate-600" role="status">{message}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((business) => {
          const distance =
            location && business.lat !== null && business.lng !== null
              ? straightLineDistanceMeters(location.lat, location.lng, business.lat, business.lng)
              : null;
          return (
            <article
              key={business.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/p/${business.slug}`}
                    className="text-base font-bold text-slate-900 hover:text-brand-700"
                  >
                    <LocalizedBusinessName nameEn={business.nameEn} nameBn={business.nameBn} />
                  </Link>
                  <span className="rounded-lg bg-brand-50 px-2 py-1 text-xs font-bold text-brand-800">
                    {business.bayesianScore.toFixed(1)} ★
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {language === "bn" ? business.addressBn ?? business.addressEn ?? business.areaSlug : business.addressEn ?? business.areaSlug}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {business.ratingCount} {language === "bn" ? "রিভিউ" : "reviews"} (
                  {business.verifiedRatingCount} {language === "bn" ? "যাচাইকৃত" : "verified"})
                </span>
                {distance !== null && (
                  <span>{(distance / 1000).toFixed(1)} km away</span>
                )}
                {business.googleMapsUrl && (
                  <a
                    href={business.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-brand-700 hover:underline"
                  >
                    {language === "bn" ? "দিকনির্দেশনা ↗" : "Directions ↗"}
                  </a>
                )}
              </div>
            </article>
          );
        })}
        {items.length === 0 && (
          <p className="text-sm text-slate-500">
            {language === "bn" ? "কোনো তালিকা পাওয়া যায়নি।" : "No listings found."}
          </p>
        )}
      </div>
    </section>
  );
}
