"use client";

import { useCallback, useEffect, useState } from "react";
import { LoyaltyPunchCard } from "@/components/consumer/LoyaltyPunchCard";

interface BranchOption {
  id: string;
  nameEn: string;
  areaSlug: string;
}

interface LoyaltyProgram {
  id: string;
  businessId: string | null;
  name: string;
  cardType: "stamp" | "points" | "tier" | string;
  stampsRequired: number;
  pointsPer100Bdt: number;
  rewardTitle: string;
  accentColor: string;
  isActive: boolean;
  memberCount: number;
}

export function MerchantLoyaltyPanel({
  branches,
  selectedBranchId,
}: {
  branches: BranchOption[];
  selectedBranchId: string;
}) {
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Create program form
  const [name, setName] = useState("");
  const [cardType, setCardType] = useState<"stamp" | "points" | "tier">("stamp");
  const [stampsRequired, setStampsRequired] = useState(6);
  const [pointsPer100Bdt, setPointsPer100Bdt] = useState(10);
  const [rewardTitle, setRewardTitle] = useState("");
  const [accentColor, setAccentColor] = useState("#D0E870");
  const [allBranches, setAllBranches] = useState(true);
  const [creating, setCreating] = useState(false);

  // Counter Stamp / Redeem terminal
  const [lookupMode, setLookupMode] = useState<"code" | "email">("code");
  const [cardCode, setCardCode] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [terminalProgramId, setTerminalProgramId] = useState("");
  const [stamps, setStamps] = useState(1);
  const [spendBdt, setSpendBdt] = useState(350);
  const [note, setNote] = useState("");
  const [terminalBusy, setTerminalBusy] = useState(false);
  const [terminalResult, setTerminalResult] = useState<{
    cardCode: string;
    stampsBalance: number;
    pointsBalance: number;
    tier: string;
    action: string;
  } | null>(null);

  const loadPrograms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/loyalty/programs", { credentials: "include" });
      const payload = (await res.json()) as { programs?: LoyaltyProgram[]; error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load loyalty programs.");
      const list = payload.programs ?? [];
      setPrograms(list);
      setTerminalProgramId((prev) => prev || list[0]?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load loyalty programs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPrograms();
  }, [loadPrograms]);

  async function handleCreateProgram(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/loyalty/programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessId: allBranches ? null : selectedBranchId || null,
          name,
          cardType,
          stampsRequired,
          pointsPer100Bdt,
          rewardTitle,
          accentColor,
        }),
      });
      const payload = (await res.json()) as { program?: LoyaltyProgram; error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to create loyalty program.");
      setName("");
      setRewardTitle("");
      setStatusMsg(`Created "${payload.program?.name}". Customers can now add it to their KHUJI wallet.`);
      await loadPrograms();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create loyalty program.");
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(program: LoyaltyProgram) {
    setError(null);
    try {
      const res = await fetch("/api/loyalty/programs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ programId: program.id, isActive: !program.isActive }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to update program.");
      setPrograms((prev) =>
        prev.map((p) => (p.id === program.id ? { ...p, isActive: !p.isActive } : p))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update program.");
    }
  }

  async function handleTerminalAction(action: "earn" | "redeem") {
    setTerminalBusy(true);
    setError(null);
    setTerminalResult(null);
    try {
      const res = await fetch("/api/loyalty/stamp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessId: selectedBranchId || null,
          programId: lookupMode === "email" ? terminalProgramId : undefined,
          cardCode: lookupMode === "code" ? cardCode : undefined,
          customerEmail: lookupMode === "email" ? customerEmail : undefined,
          action,
          stamps,
          spendBdt: action === "earn" ? spendBdt : 0,
          note: note || undefined,
        }),
      });
      const payload = (await res.json()) as {
        card?: {
          cardCode: string;
          stampsBalance: number;
          pointsBalance: number;
          tier: string;
        };
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error ?? "Transaction failed.");
      if (payload.card) {
        setTerminalResult({ ...payload.card, action });
      }
      setNote("");
      await loadPrograms();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transaction failed.");
    } finally {
      setTerminalBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {statusMsg && (
        <p role="status" className="rounded-lg bg-sage p-3 text-sm font-medium text-pine">
          {statusMsg}
        </p>
      )}

      {/* Counter Stamp & Redeem Terminal */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Counter Stamp &amp; Redeem Terminal</h2>
            <p className="text-xs text-slate-500">
              Scan or enter a customer&apos;s KHUJI card code (e.g. <code>KJ-8F3A21</code>) or email to issue stamps/points or redeem a reward.
            </p>
          </div>
          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLookupMode("code")}
              className={`rounded-md px-3 py-1.5 ${
                lookupMode === "code" ? "bg-pine text-white" : "text-slate-600"
              }`}
            >
              By Card Code
            </button>
            <button
              type="button"
              onClick={() => setLookupMode("email")}
              className={`rounded-md px-3 py-1.5 ${
                lookupMode === "email" ? "bg-pine text-white" : "text-slate-600"
              }`}
            >
              By Customer Email
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {lookupMode === "code" ? (
            <label className="text-xs font-semibold text-slate-700">
              Customer Card Code
              <input
                type="text"
                value={cardCode}
                onChange={(e) => setCardCode(e.target.value)}
                placeholder="KJ-A1B2C3"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </label>
          ) : (
            <>
              <label className="text-xs font-semibold text-slate-700">
                Customer Email
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="guest@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Loyalty Program
                <select
                  value={terminalProgramId}
                  onChange={(e) => setTerminalProgramId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label className="text-xs font-semibold text-slate-700">
            Stamps to Issue
            <input
              type="number"
              min={1}
              max={10}
              value={stamps}
              onChange={(e) => setStamps(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Bill Amount (৳ BDT)
            <input
              type="number"
              min={0}
              value={spendBdt}
              onChange={(e) => setSpendBdt(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Note (Optional)
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Iced latte + croissant"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={terminalBusy}
            onClick={() => void handleTerminalAction("earn")}
            className="rounded-lg bg-pine px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {terminalBusy ? "Processing..." : "+ Issue Stamps & Points"}
          </button>
          <button
            type="button"
            disabled={terminalBusy}
            onClick={() => void handleTerminalAction("redeem")}
            className="rounded-lg border border-pine bg-lime px-4 py-2 text-xs font-semibold text-pine hover:brightness-95 disabled:opacity-50"
          >
            Redeem Reward
          </button>
        </div>

        {terminalResult && (
          <div className="mt-4 rounded-lg border border-mist bg-sage/50 p-3 text-xs text-pine">
            <strong>{terminalResult.action === "earn" ? "Stamped" : "Reward Redeemed"}:</strong>{" "}
            Card <code>{terminalResult.cardCode}</code> · Stamps: <strong>{terminalResult.stampsBalance}</strong> · Points:{" "}
            <strong>{terminalResult.pointsBalance}</strong> · Tier:{" "}
            <span className="uppercase">{terminalResult.tier}</span>
          </div>
        )}
      </section>

      {/* Loyalty Card Builder */}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold text-slate-900">Your Loyalty Card Programs</h2>
          {loading ? (
            <p className="text-xs text-slate-500">Loading programs...</p>
          ) : programs.length === 0 ? (
            <p className="text-sm text-slate-500">
              No loyalty card programs yet. Create your first digital stamp or points card on the right.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {programs.map((program) => (
                <article
                  key={program.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase text-pine"
                        style={{ backgroundColor: program.accentColor }}
                      >
                        {program.cardType}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {program.memberCount} member(s)
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-slate-900">{program.name}</h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {program.stampsRequired} stamps → <strong>{program.rewardTitle}</strong>
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {program.pointsPer100Bdt} pts / ৳100 ·{" "}
                      {program.businessId
                        ? branches.find((b) => b.id === program.businessId)?.nameEn ?? "Single branch"
                        : "All branches"}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span
                      className={`text-xs font-semibold ${
                        program.isActive ? "text-emerald-700" : "text-slate-400"
                      }`}
                    >
                      {program.isActive ? "Active" : "Paused"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleToggle(program)}
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {program.isActive ? "Pause" : "Activate"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <form
          onSubmit={handleCreateProgram}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
        >
          <h2 className="text-lg font-bold text-slate-900">Create Branded Card</h2>
          <label className="block text-xs font-semibold text-slate-700">
            Program Name
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sunday Coffee Club"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-semibold text-slate-700">
              Card Type
              <select
                value={cardType}
                onChange={(e) => setCardType(e.target.value as "stamp" | "points" | "tier")}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="stamp">Stamp Card</option>
                <option value="points">Points Card</option>
                <option value="tier">Tier Club</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Card Accent
              <select
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="#D0E870">KHUJI Lime</option>
                <option value="#E8F0E0">Sage Green</option>
                <option value="#EADFD1">Warm Sand</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-semibold text-slate-700">
              Stamps for Reward
              <input
                type="number"
                min={2}
                max={20}
                value={stampsRequired}
                onChange={(e) => setStampsRequired(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Points / ৳100
              <input
                type="number"
                min={1}
                max={100}
                value={pointsPer100Bdt}
                onChange={(e) => setPointsPer100Bdt(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Reward Description
            <input
              required
              type="text"
              value={rewardTitle}
              onChange={(e) => setRewardTitle(e.target.value)}
              placeholder="Free regular cappuccino or cold brew"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={allBranches}
              onChange={(e) => setAllBranches(e.target.checked)}
            />
            Valid across all branches in my organization
          </label>
          <div className="pt-2">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Live Punch Card Preview
            </p>
            <LoyaltyPunchCard
              brandName={branches[0]?.nameEn ?? "Your Brand"}
              programName={name || "Coffee Club"}
              rewardTitle={rewardTitle || "Free specialty drink"}
              stampsBalance={Math.min(2, stampsRequired)}
              stampsRequired={stampsRequired}
              cardType={cardType}
              accentColor={accentColor}
              isPreview
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-lg bg-pine px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {creating ? "Creating..." : "Publish Loyalty Card"}
          </button>
        </form>
      </div>
    </div>
  );
}
