"use client";

import { useEffect, useState } from "react";
import imageCompression from "browser-image-compression";
import { TurnstileWidget } from "@/components/TurnstileWidget";

type ClaimProofType = "trade_license" | "storefront_sign_photo" | "phone_callback";

interface BusinessContext {
  id: string;
  name: string;
  slug: string;
}

export function ClaimForm() {
  const [business, setBusiness] = useState<BusinessContext>({ id: "", name: "", slug: "" });
  const [brandName, setBrandName] = useState("");
  const [tradeLicenseNo, setTradeLicenseNo] = useState("");
  const [proofType, setProofType] = useState<ClaimProofType>("phone_callback");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [addressQuery, setAddressQuery] = useState("");
  const [addressResult, setAddressResult] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const name = params.get("name") ?? "";
    setBusiness({
      id: params.get("businessId") ?? "",
      name,
      slug: params.get("slug") ?? "",
    });
    setBrandName(name);
  }, []);

  async function checkAddress() {
    setAddressResult(null);
    try {
      const response = await fetch(`/api/location/enrich?q=${encodeURIComponent(addressQuery)}`, {
        credentials: "include",
      });
      const payload = (await response.json()) as {
        suggestions?: Array<{ address: string; areaSlug: string | null }>;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error ?? "Address check failed.");
      const suggestion = payload.suggestions?.[0];
      setAddressResult(
        suggestion
          ? `${suggestion.address}${suggestion.areaSlug ? ` · ${suggestion.areaSlug}` : ""}`
          : "No address suggestions; continue with your business proof."
      );
    } catch (addressError) {
      setAddressResult(addressError instanceof Error ? addressError.message : "Address check failed.");
    }
  }

  async function submitClaim(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      if (!business.id) throw new Error("Choose a business from its KHUJI profile to start a claim.");
      if (proofType !== "phone_callback" && !proofFile) {
        throw new Error("Choose a proof image or document to continue.");
      }

      let privateR2Key: string | undefined;
      if (proofFile) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(proofFile.type)) {
          throw new Error("Use a JPEG, PNG, or WebP proof image. NID images are prohibited.");
        }
        const compressed = await imageCompression(proofFile, {
          maxSizeMB: 0.88,
          maxWidthOrHeight: 2200,
          fileType: "image/webp",
          useWebWorker: true,
        });
        if (compressed.size > 900 * 1024) throw new Error("Proof image must be at most 900 KB.");

        const presignResponse = await fetch("/api/media/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            purpose: "claim_proof",
            contentType: "image/webp",
            contentLength: compressed.size,
          }),
        });
        const ticket = (await presignResponse.json()) as {
          key?: string;
          uploadUrl?: string;
          error?: string;
        };
        if (!presignResponse.ok || !ticket.key || !ticket.uploadUrl) {
          throw new Error(ticket.error ?? "Could not prepare secure proof upload.");
        }
        const uploadResponse = await fetch(ticket.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "image/webp" },
          body: compressed,
        });
        if (!uploadResponse.ok) throw new Error("Secure proof upload failed.");
        privateR2Key = ticket.key;
      }

      const response = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessId: business.id,
          brandName,
          tradeLicenseNo: tradeLicenseNo || undefined,
          proofType,
          privateR2Key,
          turnstileToken: turnstileToken || undefined,
        }),
      });
      const payload = (await response.json()) as { claimId?: string; error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Claim submission failed.");
      setResult(`Claim submitted for review (${payload.claimId ?? "pending"}).`);
      setProofFile(null);
    } catch (claimError) {
      setError(claimError instanceof Error ? claimError.message : "Claim submission failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Free merchant claim</p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
          {business.name ? `Claim ${business.name}` : "Claim a KHUJI business"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Submit business proof for review. NID or personal identity document images are prohibited and must not be uploaded.
        </p>
      </div>
      <form onSubmit={submitClaim} className="space-y-4">
        <label className="block text-sm font-medium text-slate-700">
          Brand name
          <input
            required
            minLength={2}
            maxLength={120}
            value={brandName}
            onChange={(event) => setBrandName(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Trade license number (optional)
          <input
            maxLength={80}
            value={tradeLicenseNo}
            onChange={(event) => setTradeLicenseNo(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Proof method
          <select
            value={proofType}
            onChange={(event) => setProofType(event.target.value as ClaimProofType)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            <option value="trade_license">Trade license image/document</option>
            <option value="storefront_sign_photo">Storefront sign photo</option>
            <option value="phone_callback">Phone callback</option>
          </select>
        </label>
        {proofType !== "phone_callback" && (
          <label className="block text-sm font-medium text-slate-700">
            Proof image (JPEG, PNG, or WebP; compressed to WebP, max 900 KB)
            <input
              type="file"
              required
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setProofFile(event.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-sm"
            />
            <span className="mt-1 block text-xs text-red-700">
              Do not upload NID, passport, or any personal identity document.
            </span>
          </label>
        )}
        <div className="space-y-2 rounded-lg bg-slate-50 p-3">
          <label className="block text-sm font-medium text-slate-700">
            Dhaka address check (optional)
            <input
              value={addressQuery}
              onChange={(event) => setAddressQuery(event.target.value)}
              placeholder="e.g. Road 11, Banani"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <button
            type="button"
            onClick={() => void checkAddress()}
            disabled={!addressQuery.trim()}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            Check address
          </button>
          {addressResult && <p role="status" className="text-xs text-slate-600">{addressResult}</p>}
        </div>
        <TurnstileWidget onToken={setTurnstileToken} />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-brand-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? "Submitting claim..." : "Submit free business claim"}
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {result && <p role="status" className="text-sm text-emerald-700">{result}</p>}
    </section>
  );
}
