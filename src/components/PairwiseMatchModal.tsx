"use client";

import { useEffect, useRef, useState } from "react";
import { LocalizedBusinessName } from "@/components/LocalizedBusinessName";
import { useLanguage } from "@/components/LanguageProvider";

interface Candidate {
  id: string;
  name_en: string;
  name_bn: string | null;
  pairwise_elo: number;
}

interface VoteResult {
  winner: { id: string; newElo: number };
  loser: { id: string; newElo: number };
}

export function PairwiseMatchModal({
  reviewSubmitted,
  businessId,
  areaSlug,
  categorySlug,
  businessNameEn,
  businessNameBn,
}: {
  reviewSubmitted: number;
  businessId: string;
  areaSlug: string;
  categorySlug: string;
  businessNameEn: string;
  businessNameBn?: string | null;
}) {
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [voteResult, setVoteResult] = useState<VoteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const { language } = useLanguage();
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    if (reviewSubmitted === 0) return;
    const controller = new AbortController();
    setCandidate(null);
    setVoteResult(null);
    setError(null);
    setVisible(false);

    const query = new URLSearchParams({
      businessId,
      area: areaSlug,
      category: categorySlug,
    });
    fetch(`/api/reviews/pairwise?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load a Dhaka comparison.");
        const payload = (await response.json()) as { candidates?: Candidate[] };
        const firstCandidate = payload.candidates?.[0];
        if (firstCandidate) {
          setCandidate(firstCandidate);
          setVisible(true);
        }
      })
      .catch((fetchError: unknown) => {
        if (!(fetchError instanceof DOMException && fetchError.name === "AbortError")) {
          setError(
            languageRef.current === "bn"
              ? "তুলনার পরামর্শ লোড করা যায়নি।"
              : "A comparison suggestion could not be loaded."
          );
        }
      });

    return () => controller.abort();
  }, [reviewSubmitted, businessId, areaSlug, categorySlug]);

  async function submitVote(winnerId: string, loserId: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/reviews/pairwise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          winnerBusinessId: winnerId,
          loserBusinessId: loserId,
        }),
      });
      const payload = (await response.json()) as VoteResult | { error?: string };
      if (!response.ok || !("winner" in payload)) {
        throw new Error("error" in payload ? payload.error : undefined);
      }
      setVoteResult(payload);
    } catch (voteError) {
      setError(
        voteError instanceof Error && voteError.message
          ? voteError.message
          : language === "bn"
            ? "আপনার পছন্দ জমা দেওয়া যায়নি।"
            : "Your preference could not be submitted."
      );
    } finally {
      setBusy(false);
    }
  }

  if (error && !visible) {
    return (
      <p className="text-xs text-slate-500" role="status">
        {error}
      </p>
    );
  }
  if (!visible || !candidate) return null;

  const currentName = (
    <LocalizedBusinessName nameEn={businessNameEn} nameBn={businessNameBn} />
  );
  const candidateName = (
    <LocalizedBusinessName nameEn={candidate.name_en} nameBn={candidate.name_bn} />
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <section
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pairwise-title"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pairwise-title" className="text-lg font-bold text-slate-900">
              {language === "bn" ? "ঢাকার কোন জায়গাটি আপনার পছন্দ?" : "Which Dhaka spot do you prefer?"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {language === "bn" ? "একটি ট্যাপেই তুলনা করুন।" : "One tap helps improve local rankings."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
          >
            {language === "bn" ? "এড়িয়ে যান" : "Skip"}
          </button>
        </div>

        {voteResult ? (
          <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
            {language === "bn" ? "ধন্যবাদ! নতুন Elo স্কোর:" : "Thanks! Updated Elo score:"}{" "}
            {voteResult.winner.id === businessId
              ? voteResult.winner.newElo
              : voteResult.loser.newElo}
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitVote(businessId, candidate.id)}
              className="min-h-20 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm font-bold text-brand-900 hover:bg-brand-100 disabled:opacity-50"
            >
              {currentName}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitVote(candidate.id, businessId)}
              className="min-h-20 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm font-bold text-brand-900 hover:bg-brand-100 disabled:opacity-50"
            >
              {candidateName}
            </button>
          </div>
        )}
        {error && visible && <p className="mt-3 text-sm text-red-700">{error}</p>}
        {voteResult && (
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="mt-4 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            {language === "bn" ? "সম্পন্ন" : "Done"}
          </button>
        )}
      </section>
    </div>
  );
}
