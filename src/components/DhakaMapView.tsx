"use client";

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export interface MapPin {
  slug: string;
  nameEn: string;
  lat: number;
  lng: number;
  bayesianScore: number;
}

/**
 * Flow C: 100% Zero-Call Public Map using MapLibre GL JS + OpenFreeMap vector tiles.
 */
export function DhakaMapView({ pins, center = [90.4125, 23.7925] }: { pins: MapPin[]; center?: [number, number] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center,
      zoom: 12.5,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    for (const pin of pins) {
      const popup = new maplibregl.Popup({ offset: 18 }).setHTML(
        `<div style="font-size:12px;"><strong>${pin.nameEn}</strong><br/>Trust Score: ${pin.bayesianScore.toFixed(1)} ★<br/><a href="/p/${pin.slug}" style="color:#059669;text-decoration:underline;">View Profile</a></div>`
      );
      new maplibregl.Marker({ color: "#059669" })
        .setLngLat([pin.lng, pin.lat])
        .setPopup(popup)
        .addTo(map);
    }

    return () => map.remove();
  }, [pins, center]);

  return (
    <div
      ref={containerRef}
      className="h-72 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
      aria-label="Dhaka Verified Businesses Map"
    />
  );
}
