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

  return (
    <article className="w-full max-w-[360px] overflow-hidden rounded-[16px] border-2 border-pine bg-cream shadow-sm">
      {/* Compact Header Band */}
      <div className="flex items-center justify-between gap-2 bg-pine px-4 py-2.5 text-cream">
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-lime">
            {brandName} · {cardType}
          </p>
          <h3 className="truncate font-display text-base font-semibold leading-tight">
            {programName || "Your Loyalty Card"}
          </h3>
        </div>
        {cardCode ? (
          <code className="shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-lime">
            {cardCode}
          </code>
        ) : (
          <span className="shrink-0 rounded-full bg-lime px-2 py-0.5 text-[9px] font-bold uppercase text-pine">
            {isPreview ? "Preview" : tier}
          </span>
        )}
      </div>

      {/* Cute Compact Punch Grid */}
      <div className="px-4 py-3" style={{ backgroundColor: `${accentColor}26` }}>
        <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate font-semibold text-pine">
            {stampsRequired} stamps → <span className="font-bold">{rewardTitle || "Free reward"}</span>
          </span>
          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-pine shadow-sm">
            {filledCount}/{stampsRequired}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Array.from({ length: totalSlots }, (_, idx) => {
            const isLast = idx === totalSlots - 1;
            const stamped = idx < filledCount;

            return (
              <div
                key={idx}
                className={`relative flex size-8 shrink-0 flex-col items-center justify-center rounded-full border-[1.5px] transition ${
                  stamped
                    ? "border-pine bg-pine text-lime shadow-sm"
                    : isLast
                    ? "border-dashed border-pine bg-lime/80 text-pine"
                    : "border-pine/30 bg-white text-pine/60"
                }`}
              >
                {stamped ? (
                  isLast ? (
                    <Sparkles className="size-3.5" aria-hidden />
                  ) : (
                    <Coffee className="size-3.5" aria-hidden />
                  )
                ) : isLast ? (
                  <span className="flex flex-col items-center leading-none">
                    <Gift className="size-2.5" aria-hidden />
                    <span className="text-[7px] font-extrabold tracking-tight">FREE</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-bold">{idx + 1}</span>
                )}

                {stamped && (
                  <span
                    aria-hidden
                    className="absolute -bottom-0.5 -right-0.5 flex size-3 items-center justify-center rounded-full bg-lime text-pine"
                  >
                    <Check className="size-2 stroke-[3]" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Footer Strip */}
      <div className="flex items-center justify-between gap-2 border-t border-pine/15 bg-white px-4 py-2 text-[11px]">
        <span className={rewardReady ? "truncate font-bold text-emerald-700" : "truncate font-medium text-moss"}>
          {rewardReady
            ? "Reward ready!"
            : `${Math.max(stampsRequired - filledCount, 0)} more to reward`}
        </span>
        <div className="flex shrink-0 items-center gap-1.5 font-semibold text-pine">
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
