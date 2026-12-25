import Link from "next/link";

export const revalidate = 3600;

const LAUNCH_AREAS = [
  { slug: "gulshan", nameEn: "Gulshan", nameBn: "গুলশান" },
  { slug: "banani", nameEn: "Banani", nameBn: "বনানী" },
  { slug: "dhanmondi", nameEn: "Dhanmondi", nameBn: "ধানমন্ডি" },
  { slug: "uttara", nameEn: "Uttara", nameBn: "উত্তরা" },
];

const VERTICALS = [
  { slug: "cafes", label: "Dining & Cafes", desc: "QR bill & receipt-verified Dhaka food spots" },
  { slug: "retail", label: "F-Commerce & Retail", desc: "bKash/Nagad TrxID verified stores" },
  { slug: "clinics", label: "Clinics & Salons", desc: "High-trust local service providers" },
];

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-brand-900 to-brand-700 p-8 text-white shadow-sm">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Verified Local Trust for Dhaka — খুঁজি
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-brand-100 sm:text-base">
          Search in Bangla or Banglish. Every verified review is backed by hashed bKash/Nagad TrxID,
          receipt proof, or counter QR bill tokens — never paid suppression.
        </p>

        <form action="/dhaka/dhanmondi/cafes" method="GET" className="mt-6 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            name="q"
            placeholder="Search 'kacchi dmd', 'বনানী কফি', 'tehari'..."
            className="flex-1 rounded-xl px-4 py-3 text-sm text-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-brand-900 hover:bg-brand-50"
          >
            Search Dhaka
          </button>
        </form>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-slate-900">Dhaka Launch Wedge Areas</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {LAUNCH_AREAS.map((area) => (
            <Link
              key={area.slug}
              href={`/dhaka/${area.slug}/cafes`}
              className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-brand-500"
            >
              <div className="font-bold text-slate-900">{area.nameEn}</div>
              <div className="text-xs text-slate-500">{area.nameBn}</div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-slate-900">Verticals</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {VERTICALS.map((v) => (
            <Link
              key={v.slug}
              href={`/dhaka/gulshan/${v.slug}`}
              className="rounded-xl border border-slate-200 bg-white p-5 hover:border-brand-500"
            >
              <div className="font-bold text-slate-900">{v.label}</div>
              <p className="mt-1 text-xs text-slate-600">{v.desc}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
