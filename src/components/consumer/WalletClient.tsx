"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface WalletCard {
  id: string;
  cardCode: string;
  stampsBalance: number;
  pointsBalance: number;
  lifetimeVisits: number;
  lifetimeSpendBdt: number;
  rewardsRedeemed: number;
  tier: string;
  programId: string;
  programName: string;
  cardType: string;
  stampsRequired: number;
  rewardTitle: string;
  accentColor: string;
  brandName: string;
}

interface WalletTx {
  id: string;
  cardId: string;
  txType: string;
  stampsDelta: number;
  pointsDelta: number;
  spendBdt: number;
  note: string | null;
  createdAt: string;
}

interface AvailableProgram {
  id: string;
  name: string;
  cardType: string;
  stampsRequired: number;
  rewardTitle: string;
  brandName: string;
  businessSlug: string | null;
  businessName: string | null;
  areaSlug: string | null;
}

export function WalletClient() {
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [cards, setCards] = useState<WalletCard[]>([]);
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [programs, setPrograms] = useState<AvailableProgram[]>([]);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/loyalty/cards", { credentials: "include" });
      if (res.status === 401) {
        setSignedOut(true);
        return;
      }
      const payload = (await res.json()) as {
        cards?: WalletCard[];
        transactions?: WalletTx[];
        availablePrograms?: AvailableProgram[];
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load wallet.");
      setSignedOut(false);
      setCards(payload.cards ?? []);
      setTransactions(payload.transactions ?? []);
      setPrograms(payload.availablePrograms ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load wallet.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  async function joinProgram(programId: string) {
    setJoiningId(programId);
    setError(null);
    try {
      const res = await fetch("/api/loyalty/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ programId }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not join program.");
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join program.");
    } finally {
      setJoiningId(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-[20px] border border-mist bg-white p-8 text-sm text-moss">
        Loading your KHUJI loyalty wallet...
      </div>
    );
  }

  if (signedOut) {
    return (
      <div className="rounded-[20px] border border-mist bg-white p-8">
        <h2 className="font-display text-2xl font-semibold text-pine">
          Sign in to access your Loyalty Wallet
        </h2>
        <p className="mt-2 max-w-xl text-sm text-moss">
          Collect digital stamps, earn points across Dhaka merchants, and show your unique KHUJI
          card code at checkout.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/signin"
            className="inline-flex h-11 items-center rounded-full bg-pine px-7 text-sm font-medium text-white"
          >
            Log in / Sign up ↗
          </Link>
          <Link
            href="/offers"
            className="inline-flex h-11 items-center rounded-full border border-mist px-7 text-sm font-medium text-pine"
          >
            Browse live offers
          </Link>
        </div>
      </div>
    );
  }

  const joinedProgramIds = new Set(cards.map((c) => c.programId));
  const joinablePrograms = programs.filter((p) => !joinedProgramIds.has(p.id));

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Active Loyalty Cards */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-pine">My Loyalty Cards</h2>
            <p className="text-xs text-moss">
              Show your card code at the counter to collect stamps and redeem rewards.
            </p>
          </div>
          <span className="text-xs font-semibold text-pine">{cards.length} active card(s)</span>
        </div>

        {cards.length === 0 ? (
          <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
            You haven&apos;t added any loyalty cards yet. Join a merchant program below to get your
            first card code.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => {
              const progressPct = Math.min(
                100,
                Math.round((card.stampsBalance / Math.max(card.stampsRequired, 1)) * 100)
              );
              const rewardReady = card.stampsBalance >= card.stampsRequired;
              return (
                <article
                  key={card.id}
                  className="flex flex-col justify-between rounded-[20px] border border-mist bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-pine"
                        style={{ backgroundColor: card.accentColor || "#D0E870" }}
                      >
                        {card.tier} · {card.cardType}
                      </span>
                      <code className="rounded bg-sage px-2.5 py-1 text-xs font-bold text-pine">
                        {card.cardCode}
                      </code>
                    </div>
                    <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-moss">
                      {card.brandName}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-semibold text-pine">
                      {card.programName}
                    </h3>
                    <p className="mt-1 text-xs text-moss">Reward: {card.rewardTitle}</p>

                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs font-semibold text-pine">
                        <span>
                          {card.stampsBalance} of {card.stampsRequired} stamps
                        </span>
                        <span>{card.pointsBalance} PTS</span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-sage">
                        <div
                          className="h-full rounded-full bg-pine transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-mist pt-3 text-xs">
                    <span className={rewardReady ? "font-bold text-emerald-700" : "text-moss"}>
                      {rewardReady ? "Reward ready to redeem at counter!" : `${card.lifetimeVisits} visit(s)`}
                    </span>
                    <span className="font-semibold text-pine">
                      ৳{card.lifetimeSpendBdt.toLocaleString()}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Available Programs to Join */}
      {joinablePrograms.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-pine">Join Merchant Loyalty Programs</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {joinablePrograms.map((program) => (
              <article
                key={program.id}
                className="flex flex-col justify-between rounded-[18px] border border-mist bg-white p-5"
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-moss">
                    {program.brandName}
                    {program.areaSlug ? ` · ${program.areaSlug}` : ""}
                  </p>
                  <h3 className="mt-1.5 text-lg font-semibold text-pine">{program.name}</h3>
                  <p className="mt-1 text-xs text-moss">
                    {program.stampsRequired} stamps → {program.rewardTitle}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={joiningId === program.id}
                  onClick={() => void joinProgram(program.id)}
                  className="mt-4 inline-flex h-10 items-center justify-center rounded-full bg-pine px-5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {joiningId === program.id ? "Adding..." : "+ Add Card to Wallet"}
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Transaction Ledger */}
      {transactions.length > 0 && (
        <section className="rounded-[20px] border border-mist bg-white p-6">
          <h2 className="text-lg font-semibold text-pine">Recent Loyalty Activity</h2>
          <ul className="mt-4 divide-y divide-mist text-xs">
            {transactions.map((tx) => (
              <li key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <span className="font-semibold uppercase text-pine">{tx.txType}</span>
                  {tx.note ? <span className="ml-2 text-moss">· {tx.note}</span> : null}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-pine">
                    {tx.stampsDelta >= 0 ? `+${tx.stampsDelta}` : tx.stampsDelta} stamps
                  </span>
                  {tx.pointsDelta !== 0 && (
                    <span className="text-moss">
                      {tx.pointsDelta >= 0 ? `+${tx.pointsDelta}` : tx.pointsDelta} pts
                    </span>
                  )}
                  <time className="text-moss" dateTime={tx.createdAt}>
                    {new Date(tx.createdAt).toLocaleDateString()}
                  </time>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
