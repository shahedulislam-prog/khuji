"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";

interface OpenStatus {
  isOpenNow: boolean | null;
  source: "override" | "weekly_schedule" | "unset";
  reason: string;
}

export function OpenStatusBadge({ businessId }: { businessId: string }) {
  const [status, setStatus] = useState<OpenStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const { language } = useLanguage();

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/businesses/${encodeURIComponent(businessId)}/hours`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Hours unavailable.");
        setStatus((await response.json()) as OpenStatus);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
      });

    return () => controller.abort();
  }, [businessId]);

  const label = failed
    ? language === "bn"
      ? "সময়সূচি পাওয়া যায়নি"
      : "Hours unavailable"
    : !status
      ? language === "bn"
        ? "সময়সূচি দেখছি…"
        : "Checking hours…"
      : status.source === "unset"
        ? language === "bn"
          ? "সময়সূচি দেওয়া হয়নি"
          : "Hours not listed"
        : status.source === "override"
          ? status.reason.replaceAll("_", " ")
          : status.isOpenNow
            ? language === "bn"
              ? "এখন খোলা"
              : "Open now"
            : language === "bn"
              ? "এখন বন্ধ"
              : "Closed now";

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        status?.isOpenNow
          ? "bg-emerald-100 text-emerald-800"
          : status?.isOpenNow === false
            ? "bg-slate-100 text-slate-700"
            : "bg-amber-50 text-amber-800"
      }`}
      aria-live="polite"
    >
      {label}
    </span>
  );
}
