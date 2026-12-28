"use client";

import { useState } from "react";
import Link from "next/link";

export function JoinLoyaltyButton({
  programId,
  programName,
}: {
  programId: string;
  programName: string;
}) {
  const [busy, setBusy] = useState(false);
  const [cardCode, setCardCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/loyalty/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ programId }),
      });
      const payload = (await res.json()) as {
        card?: { cardCode: string };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error ?? "Sign in to add this card to your wallet.");
      }
      setCardCode(payload.card?.cardCode ?? "Added");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add loyalty card.");
    } finally {
      setBusy(false);
    }
  }

  if (cardCode) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-lime px-3 py-1.5 font-semibold text-pine">
          Added · Card {cardCode}
        </span>
        <Link href="/wallet" className="font-semibold text-pine underline">
          Open wallet ↗
        </Link>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleJoin()}
        className="inline-flex h-9 items-center rounded-full bg-pine px-4 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
      >
        {busy ? "Adding..." : `+ Join ${programName}`}
      </button>
      {error && (
        <p className="mt-1.5 text-xs text-red-700">
          {error}{" "}
          <Link href="/signin" className="underline">
            Sign in
          </Link>
        </p>
      )}
    </div>
  );
}
