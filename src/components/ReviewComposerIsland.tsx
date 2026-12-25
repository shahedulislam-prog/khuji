"use client";

import { useState } from "react";
import imageCompression from "browser-image-compression";
import { getActiveVerticalConfig, type VerticalProofType } from "@/lib/verticals";

const VERTICAL_CONFIG = getActiveVerticalConfig();
const PROOF_TYPE_LABELS: Record<VerticalProofType, string> = {
  qr_bill: "Counter QR Bill Token",
  receipt_photo: "Receipt photo",
  bkash_trx: "bKash TrxID",
  nagad_trx: "Nagad TrxID",
};

export function ReviewComposerIsland({
  businessId,
  submissionState,
}: {
  businessId: string;
  submissionState: string;
}) {
  const [overallRating, setOverallRating] = useState(5);
  const [subRatings, setSubRatings] = useState<Record<string, number>>({});
  const [bodyText, setBodyText] = useState("");
  const [proofType, setProofType] = useState<"" | VerticalProofType>("");
  const [proofRef, setProofRef] = useState("");
  const [mediaKeys, setMediaKeys] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (submissionState === "frozen_under_spike") {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        Reviews are temporarily paused on this listing while our moderation team reviews unusual traffic.
      </div>
    );
  }

  async function handlePhotoUpload(file: File) {
    setUploading(true);
    setFeedback(null);
    try {
      // Client-side WebP compression (<250 KB) stripping EXIF before direct-to-R2 PUT
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.24,
        maxWidthOrHeight: 1440,
        fileType: "image/webp",
        useWebWorker: true,
      });

      const presignRes = await fetch("/api/media/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "review_photo",
          contentType: "image/webp",
          contentLength: compressed.size,
        }),
      });
      if (!presignRes.ok) {
        const err = (await presignRes.json()) as { error?: string };
        throw new Error(err.error ?? "Sign in required to upload photos.");
      }

      const ticket = (await presignRes.json()) as { uploadUrl: string; key: string };
      const putRes = await fetch(ticket.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/webp" },
        body: compressed,
      });
      if (!putRes.ok) throw new Error("Direct upload to storage failed.");

      setMediaKeys((prev) => [...prev, ticket.key]);
      setFeedback("Photo compressed to WebP and uploaded.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const idempotencyKey = crypto.randomUUID();
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          businessId,
          overallRating,
          subRatings,
          bodyText,
          mediaKeys,
          proof:
            proofType && proofRef.trim().length >= 4
              ? { proofType, proofReferenceId: proofRef.trim() }
              : undefined,
        }),
      });

      const data = (await res.json()) as { error?: string; status?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Could not submit review.");
      }
      setFeedback(
        data.status === "pending_moderation"
          ? "Review received and queued for quick verification."
          : "Review published! Thank you for helping Dhaka discover trusted spots."
      );
      setBodyText("");
      setProofRef("");
      setMediaKeys([]);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="text-base font-bold text-slate-900">Quick Micro-Rating (30 seconds)</h3>
      {submissionState === "verified_only" && (
        <p className="rounded bg-blue-50 p-2 text-xs text-blue-800">
          Verified-Only Mode active: attach a QR Bill token or bKash/Nagad TrxID below.
        </p>
      )}

      <div className="flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setOverallRating(star)}
            className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
              overallRating >= star ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500"
            }`}
          >
            {star} ★
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {VERTICAL_CONFIG.subRatings.map((tag) => {
          const active = subRatings[tag.key] === 5;
          return (
            <button
              key={tag.key}
              type="button"
              onClick={() =>
                setSubRatings((prev) => {
                  const next = { ...prev };
                  if (next[tag.key]) delete next[tag.key];
                  else next[tag.key] = 5;
                  return next;
                })
              }
              className={`rounded-full border px-3 py-1 text-xs font-medium capitalize ${
                active
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-slate-200 text-slate-600"
              }`}
            >
              {tag.labelEn} ({tag.labelBn})
            </button>
          );
        })}
      </div>

      <textarea
        value={bodyText}
        onChange={(e) => setBodyText(e.target.value)}
        placeholder="Write in Bangla, Banglish, or English (e.g., Kacchi ta darun chilo, wait time 15 min)..."
        rows={3}
        className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-brand-600 focus:outline-none"
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <select
          value={proofType}
          onChange={(e) => setProofType(e.target.value as typeof proofType)}
          className="rounded-lg border border-slate-300 p-2 text-sm"
        >
          <option value="">Optional: Add Proof of Visit (2x Trust Weight)</option>
          {VERTICAL_CONFIG.allowedProofTypes.map((type) => (
            <option key={type} value={type}>
              {PROOF_TYPE_LABELS[type]}
              {type === "bkash_trx" || type === "nagad_trx" ? " (Hashed via HMAC)" : ""}
            </option>
          ))}
        </select>
        {proofType && (
          <input
            type="text"
            value={proofRef}
            onChange={(e) => setProofRef(e.target.value)}
            placeholder="Enter TrxID / QR Code (never stored in raw form)"
            className="rounded-lg border border-slate-300 p-2 text-sm"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
          {uploading ? "Compressing WebP..." : `Attach Photo (${mediaKeys.length}/4)`}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={uploading || mediaKeys.length >= 4}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePhotoUpload(f);
            }}
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {submitting ? "Submitting..." : "Publish Review"}
        </button>
      </div>

      {feedback && <p className="text-xs font-medium text-slate-700">{feedback}</p>}
    </form>
  );
}
