"use client";

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import { getRTLTextPluginStatus, setRTLTextPlugin } from "maplibre-gl";
import { useLanguage } from "@/components/LanguageProvider";
import "maplibre-gl/dist/maplibre-gl.css";

export interface MapPin {
  slug: string;
  nameEn: string;
  nameBn?: string | null;
  lat: number;
  lng: number;
  bayesianScore: number;
}

/**
 * Flow C: 100% Zero-Call Public Map using MapLibre GL JS + OpenFreeMap vector tiles.
 */
export function DhakaMapView({ pins, center = [90.4125, 23.7925] }: { pins: MapPin[]; center?: [number, number] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { language } = useLanguage();

  useEffect(() => {
    if (!containerRef.current) return;

    if (getRTLTextPluginStatus() === "unavailable") {
      void setRTLTextPlugin(
        "https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js",
        true
      ).catch((error: unknown) => {
        console.error("MapLibre RTL text plugin failed to load.", error);
      });
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center,
      zoom: 12.5,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    for (const pin of pins) {
      const popupContent = document.createElement("div");
      popupContent.style.fontSize = "12px";
      const name = document.createElement("strong");
      name.textContent = language === "bn" && pin.nameBn ? pin.nameBn : pin.nameEn;
      const score = document.createElement("div");
      score.textContent = `Trust Score: ${pin.bayesianScore.toFixed(1)} ★`;
      const profileLink = document.createElement("a");
      profileLink.href = `/p/${encodeURIComponent(pin.slug)}`;
      profileLink.textContent = language === "bn" ? "প্রোফাইল দেখুন" : "View Profile";
      profileLink.style.color = "#059669";
      profileLink.style.textDecoration = "underline";
      popupContent.append(name, score, profileLink);

      const popup = new maplibregl.Popup({ offset: 18 }).setDOMContent(popupContent);
      new maplibregl.Marker({ color: "#059669" })
        .setLngLat([pin.lng, pin.lat])
        .setPopup(popup)
        .addTo(map);
    }

    return () => map.remove();
  }, [pins, center, language]);

  return (
    <div
      ref={containerRef}
      className="h-72 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
      aria-label="Dhaka Verified Businesses Map"
    />
  );
}
