"use client";

import { useCallback, useEffect, useState } from "react";

interface Offer {
  id: string;
  businessId: string;
  businessName: string;
  title: string;
  description: string;
  badgeLabel: string;
  offerType: string;
  promoCode: string | null;
  validUntil: string | null;
  isActive: boolean;
  redemptionCount: number;
}

export interface PresetOfferDraft {
  title: string;
  badgeLabel: string;
  offerType: "discount" | "b1g1" | "loyalty_reward" | "return_visit";
  description: string;
}

export function MerchantOffersPanel({
  selectedBranchId,
  presetDraft,
}: {
  selectedBranchId: string;
  presetDraft?: PresetOfferDraft | null;
}) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [badgeLabel, setBadgeLabel] = useState("20% OFF");
  const [offerType, setOfferType] = useState<"discount" | "b1g1" | "loyalty_reward" | "return_visit">("discount");
  const [promoCode, setPromoCode] = useState("");
  const [validDays, setValidDays] = useState(14);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (presetDraft) {
      setTitle(presetDraft.title);
      setBadgeLabel(presetDraft.badgeLabel);
      setOfferType(presetDraft.offerType);
      setDescription(presetDraft.description);
    }
  }, [presetDraft]);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/merchant/offers", { credentials: "include" });
      const payload = (await res.json()) as { offers?: Offer[]; error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load offers.");
      setOffers(payload.offers ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load offers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBranchId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/merchant/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessId: selectedBranchId,
          title,
          description,
          badgeLabel,
          offerType,
          promoCode: promoCode || null,
          validDays,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to publish offer.");
      setTitle("");
      setDescription("");
      setPromoCode("");
      await loadOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish offer.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(offer: Offer) {
    try {
      const res = await fetch("/api/merchant/offers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ offerId: offer.id, isActive: !offer.isActive }),
      });
      if (!res.ok) throw new Error("Could not update offer.");
      setOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, isActive: !o.isActive } : o))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update offer.");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Active Offers &amp; Campaigns</h2>
          <span className="text-xs text-slate-500">Shown on /offers &amp; your public profile</span>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {loading ? (
          <p className="text-xs text-slate-500">Loading offers...</p>
        ) : offers.length === 0 ? (
          <p className="text-sm text-slate-500">
            No active offers yet. Publish a perk or return-visit deal on the right.
          </p>
        ) : (
          <div className="space-y-3">
            {offers.map((offer) => (
              <article
                key={offer.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-lime px-2.5 py-0.5 text-[10px] font-bold text-pine">
                      {offer.badgeLabel}
                    </span>
                    <span className="text-xs text-slate-500">{offer.businessName}</span>
                    {offer.promoCode && (
                      <code className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold">
                        {offer.promoCode}
                      </code>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{offer.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{offer.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggle(offer)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {offer.isActive ? "Pause" : "Activate"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">Publish New Offer</h2>
        <label className="block text-xs font-semibold text-slate-700">
          Offer Title
          <input
            required
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Coffee tastes better with perks"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold text-slate-700">
            Badge Label
            <input
              required
              type="text"
              value={badgeLabel}
              onChange={(e) => setBadgeLabel(e.target.value)}
              placeholder="20% OFF"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Offer Type
            <select
              value={offerType}
              onChange={(e) => setOfferType(e.target.value as typeof offerType)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="discount">Discount</option>
              <option value="b1g1">Buy 1 Get 1</option>
              <option value="return_visit">Return Visit Perk</option>
              <option value="loyalty_reward">Loyalty Reward</option>
            </select>
          </label>
        </div>
        <label className="block text-xs font-semibold text-slate-700">
          Description &amp; Terms
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Valid on weekday dine-in orders over ৳400."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold text-slate-700">
            Promo Code (Optional)
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="KHUJI20"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Valid Days
            <input
              type="number"
              min={1}
              max={365}
              value={validDays}
              onChange={(e) => setValidDays(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={busy || !selectedBranchId}
          className="w-full rounded-lg bg-pine px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {busy ? "Publishing..." : "Publish Offer"}
        </button>
      </form>
    </div>
  );
}
