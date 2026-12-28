import Link from "next/link";

export default function ForEnterprisesPage() {
  return (
    <div className="bg-cream py-12">
      <div className="khuji-page-gutter space-y-10">
        <div className="rounded-[24px] bg-pine p-8 text-cream lg:p-12">
          <p className="text-[10px] font-bold uppercase tracking-wide text-lime">
            B2B Multi-Branch Intelligence
          </p>
          <h1 className="mt-3 font-display text-4xl font-semibold sm:text-5xl">
            Tenant-scoped intelligence for multi-outlet brands.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#D6E1D9]">
            Built for restaurant groups, retail chains, and clinics operating across Dhaka. Track
            branch-level sub-ratings, recovery SLAs, and nightly metric rollups in one portal.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="inline-flex h-12 items-center rounded-full bg-lime px-8 text-sm font-medium text-pine"
            >
              Open B2B portal ↗
            </Link>
            <Link
              href="/claim"
              className="inline-flex h-12 items-center rounded-full border border-cream/30 px-8 text-sm font-medium text-cream"
            >
              Onboard your outlets
            </Link>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-[18px] border border-mist bg-white p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">Tenant Isolation</p>
            <h2 className="mt-2 text-lg font-semibold text-pine">Strict org-scoped BI</h2>
            <p className="mt-2 text-sm text-moss">
              Every query is enforced via <code>withTenantScope(organizationId)</code>.
            </p>
          </div>
          <div className="rounded-[18px] border border-mist bg-white p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">Daily Rollups</p>
            <h2 className="mt-2 text-lg font-semibold text-pine">30-day branch trends</h2>
            <p className="mt-2 text-sm text-moss">
              Nightly <code>daily_business_metrics</code> snapshots across all verified outlets.
            </p>
          </div>
          <div className="rounded-[18px] border border-mist bg-white p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">PDPA 2026</p>
            <h2 className="mt-2 text-lg font-semibold text-pine">Zero-PII compliance</h2>
            <p className="mt-2 text-sm text-moss">
              Salted IP hashes, explicit consent logs, and automatic proof retention limits.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
