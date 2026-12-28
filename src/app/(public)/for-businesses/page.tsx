import Link from "next/link";

export default function ForBusinessesPage() {
  return (
    <div className="bg-cream py-12">
      <div className="khuji-page-gutter space-y-10">
        <div className="rounded-[24px] bg-sage p-8 text-pine lg:p-12">
          <p className="text-[10px] font-bold uppercase tracking-wide text-moss">For Merchants</p>
          <h1 className="mt-3 font-display text-4xl font-semibold sm:text-5xl">
            Claim your Dhaka listing. Keep trust transparent.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-moss">
            Verify ownership using your trade license, storefront signage, or business phone — never
            NID uploads. Issue counter QR codes for closed-loop customer recovery and manage live
            Asia/Dhaka hours including Jumma breaks.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/claim"
              className="inline-flex h-12 items-center rounded-full bg-pine px-8 text-sm font-medium text-white"
            >
              Claim a business ↗
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-12 items-center rounded-full border border-pine/30 bg-white px-8 text-sm font-medium text-pine"
            >
              Open merchant portal
            </Link>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-[18px] border border-mist bg-white p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">01 · Non-NID Claim</p>
            <h2 className="mt-2 text-lg font-semibold text-pine">Privacy-first verification</h2>
            <p className="mt-2 text-sm text-moss">
              Submit trade license or storefront proof with automatic 14-day private bucket expiry.
            </p>
          </div>
          <div className="rounded-[18px] border border-mist bg-white p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">02 · Counter QR</p>
            <h2 className="mt-2 text-lg font-semibold text-pine">Closed-loop recovery</h2>
            <p className="mt-2 text-sm text-moss">
              Resolve guest issues privately via signed QR tickets without suppressing public reviews.
            </p>
          </div>
          <div className="rounded-[18px] border border-mist bg-white p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">03 · Anti-Extortion</p>
            <h2 className="mt-2 text-lg font-semibold text-pine">Coordinated spike protection</h2>
            <p className="mt-2 text-sm text-moss">
              Velocity spam filters and verified-only lock modes protect honest operators.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
