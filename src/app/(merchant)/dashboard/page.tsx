"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface AnalyticsPayload {
  summary: {
    branchCount: number;
    totalReviews: number;
    averageRating: number;
    verifiedSharePct: number;
    openRecoveryTickets: number;
  };
  branches: Array<{
    id: string;
    nameEn: string;
    areaSlug: string;
    averageRating: number;
    ratingCount: number;
    qrFunnelPath: string;
  }>;
  tickets: Array<{
    id: string;
    status: string;
    channel: string;
    merchantReplyText: string | null;
    createdAt: string;
  }>;
  dailyTrend: Array<{
    day: string;
    review_count: number;
    avg_rating: string;
    verified_count: number;
  }>;
}

export default function MerchantDashboardPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/merchant/analytics", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          const j = (await res.json()) as { error?: string };
          throw new Error(j.error ?? "Sign in with a claimed merchant account to view B2B analytics.");
        }
        return (await res.json()) as AnalyticsPayload;
      })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load dashboard."));
  }, []);

  if (error) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold text-slate-900">KHUJI Merchant Intelligence Portal</h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
        <p className="mt-2 text-xs text-slate-500">
          Neutrality Guarantee: Basic listings, owner replies, and counter QR codes remain free forever.
          Verified negative reviews can never be deleted or hidden.
        </p>
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-slate-500">Loading tenant-scoped merchant analytics...</p>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-900">Merchant BI & Recovery Portal</h1>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Branches</div>
          <div className="text-2xl font-bold">{data.summary.branchCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Avg Rating</div>
          <div className="text-2xl font-bold">{data.summary.averageRating} ★</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Verified Share</div>
          <div className="text-2xl font-bold">{data.summary.verifiedSharePct}%</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Open Recovery Tickets</div>
          <div className="text-2xl font-bold text-amber-700">{data.summary.openRecoveryTickets}</div>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-800">30-Day Review & Verified Volume</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.dailyTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Area type="monotone" dataKey="review_count" stroke="#059669" fill="#d1fae5" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
