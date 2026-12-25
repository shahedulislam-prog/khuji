"use client";

import { useState } from "react";

export default function AdminModerationPage() {
  const [businessId, setBusinessId] = useState("");
  const [state, setState] = useState<"open" | "verified_only" | "frozen_under_spike">("verified_only");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function applyFreeze(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch(`/api/admin/businesses/${businessId}/state`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviewSubmissionState: state }),
    });
    const j = (await res.json()) as { error?: string; reviewSubmissionState?: string };
    setStatusMsg(res.ok ? `Updated to ${j.reviewSubmissionState}` : j.error ?? "Failed");
  }

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-900">Admin Trust & Anti-Extortion Console</h1>
      <form onSubmit={applyFreeze} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-800">1-Click Extortion Spike Protection</h2>
        <input
          type="text"
          value={businessId}
          onChange={(e) => setBusinessId(e.target.value)}
          placeholder="Target Business UUID"
          className="w-full rounded-lg border border-slate-300 p-2 text-sm"
          required
        />
        <select
          value={state}
          onChange={(e) => setState(e.target.value as typeof state)}
          className="w-full rounded-lg border border-slate-300 p-2 text-sm"
        >
          <option value="open">Open (Normal)</option>
          <option value="verified_only">Verified Proof Only (QR / TrxID Required)</option>
          <option value="frozen_under_spike">Frozen Under Extortion Spike</option>
        </select>
        <button
          type="submit"
          className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
        >
          Apply State + Audit Log
        </button>
        {statusMsg && <p className="text-xs font-medium text-slate-700">{statusMsg}</p>}
      </form>
    </div>
  );
}
