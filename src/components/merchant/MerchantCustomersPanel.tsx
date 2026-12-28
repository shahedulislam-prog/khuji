"use client";

import { useEffect, useState } from "react";
import type { PresetOfferDraft } from "./MerchantOffersPanel";

interface CustomerRow {
  cardId: string;
  cardCode: string;
  programName: string;
  stampsBalance: number;
  stampsRequired: number;
  pointsBalance: number;
  lifetimeVisits: number;
  lifetimeSpendBdt: number;
  tier: string;
  displayName: string;
  email: string;
  segment: "VIP" | "Loyal" | "At Risk" | "New";
  churnRisk: "low" | "medium" | "high";
  daysSinceLastVisit: number;
  estimatedClvBdt: number;
  suggestedAction: string;
}

interface Recommendation {
  id: string;
  title: string;
  detail: string;
  presetOffer: PresetOfferDraft;
}

interface InsightsPayload {
  summary: {
    totalMembers: number;
    totalClvBdt: number;
    atRiskCount: number;
    vipCount: number;
    segmentCounts: Record<string, number>;
  };
  customers: CustomerRow[];
  recommendations: Recommendation[];
}

export function MerchantCustomersPanel({
  onLaunchCampaign,
}: {
  onLaunchCampaign: (preset: PresetOfferDraft) => void;
}) {
  const [data, setData] = useState<InsightsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [segmentFilter, setSegmentFilter] = useState<string>("all");

  useEffect(() => {
    let active = true;
    fetch("/api/merchant/customers", { credentials: "include" })
      .then(async (res) => {
        const payload = (await res.json()) as InsightsPayload & { error?: string };
        if (!res.ok) throw new Error(payload.error ?? "Failed to load customer insights.");
        return payload;
      })
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load customer insights.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  }
  if (!data) {
    return <p className="text-sm text-slate-500">Computing RFM segments, churn risk, and CLV...</p>;
  }

  const filtered = data.customers.filter(
    (c) => segmentFilter === "all" || c.segment === segmentFilter
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Loyalty Members</div>
          <div className="mt-1 text-2xl font-bold text-pine">{data.summary.totalMembers}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">VIP Regulars</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{data.summary.vipCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Churn Risk (At Risk)</div>
          <div className="mt-1 text-2xl font-bold text-amber-700">{data.summary.atRiskCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Projected 12m CLV</div>
          <div className="mt-1 text-2xl font-bold text-pine">
            ৳{data.summary.totalClvBdt.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Ready-Made AI Campaign Suggestions */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">AI Retention &amp; Campaign Suggestions</h2>
        <p className="mt-1 text-xs text-slate-500">
          Generated from your live loyalty visit recency, frequency, and spend patterns.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {data.recommendations.map((rec) => (
            <article
              key={rec.id}
              className="flex flex-col justify-between rounded-xl border border-mist bg-sage/40 p-4"
            >
              <div>
                <h3 className="text-sm font-bold text-pine">{rec.title}</h3>
                <p className="mt-1 text-xs text-moss">{rec.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => onLaunchCampaign(rec.presetOffer)}
                className="mt-4 inline-flex items-center justify-center rounded-lg bg-pine px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Launch Suggested Offer ↗
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* Customer CRM Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Customer CRM &amp; Segments</h2>
          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">All Segments ({data.customers.length})</option>
            <option value="VIP">VIP ({data.summary.segmentCounts.VIP ?? 0})</option>
            <option value="Loyal">Loyal ({data.summary.segmentCounts.Loyal ?? 0})</option>
            <option value="At Risk">At Risk ({data.summary.segmentCounts["At Risk"] ?? 0})</option>
            <option value="New">New ({data.summary.segmentCounts.New ?? 0})</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500">
            No loyalty card members in this segment yet. Issue stamps or invite guests via your public profile.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Card</th>
                  <th className="py-2 pr-3">Segment</th>
                  <th className="py-2 pr-3">Churn Risk</th>
                  <th className="py-2 pr-3">Visits</th>
                  <th className="py-2 pr-3">Spend</th>
                  <th className="py-2 pr-3">Est. CLV</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.cardId}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{c.displayName}</div>
                      <div className="text-[11px] text-slate-500">{c.email}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <code>{c.cardCode}</code>
                      <div className="text-[11px] text-slate-500">
                        {c.stampsBalance}/{c.stampsRequired} stamps · {c.tier}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="rounded-full bg-sage px-2.5 py-0.5 font-semibold text-pine">
                        {c.segment}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 capitalize">{c.churnRisk}</td>
                    <td className="py-2.5 pr-3">{c.lifetimeVisits}</td>
                    <td className="py-2.5 pr-3">৳{c.lifetimeSpendBdt.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 font-semibold text-pine">
                      ৳{c.estimatedClvBdt.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
