"use client";

import { Check, Coffee, Gift, Sparkles } from "lucide-react";

export interface LoyaltyPunchCardProps {
  brandName: string;
  programName: string;
  rewardTitle: string;
  stampsBalance: number;
  stampsRequired: number;
  pointsBalance?: number;
  cardCode?: string;
  tier?: string;
  cardType?: string;
  accentColor?: string;
  lifetimeVisits?: number;
  lifetimeSpendBdt?: number;
  isPreview?: boolean;
}

export function LoyaltyPunchCard({
  brandName,
  programName,
  rewardTitle,
  stampsBalance,
  stampsRequired,
  pointsBalance = 0,
  cardCode,
  tier = "member",
  cardType = "stamp",
  accentColor = "#D0E870",
  lifetimeVisits = 0,
  lifetimeSpendBdt = 0,
  isPreview = false,
}: LoyaltyPunchCardProps) {
  const totalSlots = Math.min(Math.max(stampsRequired, 2), 12);
  const filledCount = Math.min(Math.max(stampsBalance, 0), totalSlots);
  const rewardReady = stampsBalance >= stampsRequired;
  const colsClass =
    totalSlots <= 5
      ? "grid-cols-5"
      : totalSlots <= 6
      ? "grid-cols-3 sm:grid-cols-6"
      : totalSlots <= 8
      ? "grid-cols-4"
      : "grid-cols-5";

  return (
    <article className="overflow-hidden rounded-[20px] border-2 border-pine bg-cream shadow-sm">
      {/* Top Dark Band (like classic stamp card header) */}
      <div className="flex items-start justify-between gap-3 bg-pine px-5 py-4 text-cream">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-lime">
            {brandName} · {cardType} card
          </p>
          <h3 className="mt-0.5 truncate font-display text-xl font-semibold leading-tight">
            {programName || "Your Loyalty Card"}
          </h3>
        </div>
        {cardCode ? (
          <code className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wider text-lime">
            {cardCode}
          </code>
        ) : (
          <span className="shrink-0 rounded-full bg-lime px-2.5 py-0.5 text-[10px] font-bold uppercase text-pine">
            {isPreview ? "Preview" : tier}
          </span>
        )}
      </div>

      {/* Card Body with Stamp Punch Grid */}
      <div className="px-5 py-4" style={{ backgroundColor: `${accentColor}26` }}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-pine">
            Collect {stampsRequired} stamps → <span className="font-bold">{rewardTitle || "Free reward"}</span>
          </span>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-pine shadow-sm">
            {filledCount} / {stampsRequired}
          </span>
        </div>

        {/* Punch Slots */}
        <div className={`grid gap-2.5 ${colsClass}`}>
          {Array.from({ length: totalSlots }, (_, idx) => {
            const isLast = idx === totalSlots - 1;
            const stamped = idx < filledCount;

            return (
              <div
                key={idx}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-full border-2 transition ${
                  stamped
                    ? "border-pine bg-pine text-lime shadow-sm"
                    : isLast
                    ? "border-dashed border-pine bg-lime/80 text-pine"
                    : "border-pine/30 bg-white text-pine/55"
                }`}
              >
                {stamped ? (
                  isLast ? (
                    <Sparkles className="size-4" aria-hidden />
                  ) : (
                    <Coffee className="size-4" aria-hidden />
                  )
                ) : isLast ? (
                  <span className="flex flex-col items-center leading-none">
                    <Gift className="size-3.5" aria-hidden />
                    <span className="mt-0.5 text-[9px] font-extrabold tracking-tight">FREE</span>
                  </span>
                ) : (
                  <span className="text-xs font-bold">{idx + 1}</span>
                )}

                {stamped && (
                  <span
                    aria-hidden
                    className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-lime text-pine"
                  >
                    <Check className="size-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-pine/15 bg-white px-5 py-3 text-xs">
        <span className={rewardReady ? "font-bold text-emerald-700" : "font-medium text-moss"}>
          {rewardReady
            ? "Reward unlocked — show code at counter!"
            : `${Math.max(stampsRequired - filledCount, 0)} more stamp(s) to free reward`}
        </span>
        <div className="flex items-center gap-3 font-semibold text-pine">
          <span className="uppercase">{tier}</span>
          <span>·</span>
          <span>{pointsBalance} PTS</span>
          {lifetimeVisits > 0 && (
            <>
              <span>·</span>
              <span>৳{lifetimeSpendBdt.toLocaleString()}</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
