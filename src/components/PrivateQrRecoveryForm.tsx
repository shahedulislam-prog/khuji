"use client";

import { useState } from "react";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useLanguage } from "@/components/LanguageProvider";

export function PrivateQrRecoveryForm({
  businessId,
  qrToken,
}: {
  businessId: string;
  qrToken: string;
}) {
  const { language } = useLanguage();
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function submitFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/qr/private-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId,
          qrToken,
          rating,
          message,
          turnstileToken: turnstileToken || undefined,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not send private feedback.");
      setFeedback(language === "bn" ? "আপনার বার্তা পাঠানো হয়েছে।" : "Your private feedback was sent.");
      setMessage("");
      setTurnstileToken("");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not send private feedback.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submitFeedback} className="space-y-2 rounded-xl border border-slate-200 p-3">
      <p className="text-center text-sm font-bold text-slate-800">
        {language === "bn" ? "ব্যক্তিগতভাবে সমস্যা জানান" : "Send private feedback"}
      </p>
      <div className="flex justify-center gap-1" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            aria-label={`${value} stars`}
            aria-pressed={rating === value}
            onClick={() => setRating(value)}
            className={`rounded px-1 text-lg ${rating >= value ? "text-amber-500" : "text-slate-300"}`}
          >
            ★
          </button>
        ))}
      </div>
      <textarea
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        minLength={4}
        maxLength={1500}
        required
        rows={2}
        placeholder={language === "bn" ? "আপনার অভিজ্ঞতা লিখুন" : "Tell the manager what happened"}
        className="w-full rounded-lg border border-slate-300 p-2 text-sm"
      />
      <TurnstileWidget onToken={setTurnstileToken} refreshKey={refreshKey} />
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-lg border border-brand-600 px-3 py-2 text-sm font-semibold text-brand-700 disabled:opacity-50"
      >
        {busy
          ? language === "bn" ? "পাঠানো হচ্ছে..." : "Sending..."
          : language === "bn" ? "ব্যক্তিগত মতামত পাঠান" : "Send private feedback"}
      </button>
      {feedback && <p className="text-xs text-slate-600" role="status">{feedback}</p>}
    </form>
  );
}
