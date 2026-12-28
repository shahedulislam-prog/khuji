import Link from "next/link";
import { TRUST_PANELS } from "@/lib/frontend-catalog";
import { WalletClient } from "@/components/consumer/WalletClient";

export const revalidate = 300;

export default function WalletPage() {
  return (
    <div className="bg-cream py-12">
      <div className="khuji-page-gutter space-y-10">
        <div className="rounded-[24px] bg-pine p-8 text-cream lg:p-12">
          <p className="inline-flex h-7 items-center rounded-full bg-lime px-3.5 text-[10px] font-bold tracking-wide text-pine">
            GOOD PLACES. REAL PERKS.
          </p>
          <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            One wallet. So many little wins.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#D6E1D9]">
            All your favourite Dhaka loyalty cards, stamp progress, and verified transaction proofs
            in one unified wallet.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/offers"
              className="inline-flex h-12 items-center rounded-full bg-lime px-8 text-sm font-medium text-pine"
            >
              Explore live offers ↗
            </Link>
            <Link
              href="/discover"
              className="inline-flex h-12 items-center rounded-full border border-cream/30 px-8 text-sm font-medium text-cream"
            >
              Discover businesses
            </Link>
          </div>
        </div>

        <WalletClient />

        <div className="grid gap-5 md:grid-cols-3">
          {TRUST_PANELS.map((panel, index) => (
            <div
              key={panel.kicker}
              className={`rounded-[20px] p-6 text-pine ${
                index === 0 ? "bg-lime" : index === 1 ? "bg-[#EADFD1]" : "bg-[#DEE8DD]"
              }`}
            >
              <p className="text-[11px] font-bold uppercase tracking-wide">{panel.kicker}</p>
              <h2 className="mt-3 font-display text-2xl font-semibold">{panel.title}</h2>
              <p className="mt-2 text-sm text-pine/85">{panel.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
