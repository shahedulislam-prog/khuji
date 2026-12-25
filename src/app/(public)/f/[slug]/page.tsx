import Link from "next/link";
import { notFound } from "next/navigation";
import { getBusinessBySlug } from "@/modules/directory/service";
import { verifyQrTokenFormat } from "@/modules/reviews/qr-tokens";

export const revalidate = 60;

/**
 * Printable Counter/Table QR Funnel (/f/{slug}?t=kjqr...).
 * STRICT NEUTRALITY RULE: Always gives consumers equal access to write a Verified Public Review
 * alongside optional direct manager recovery — never gates or suppresses negative public reviews.
 */
export default async function CounterQrFunnelPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { slug } = await params;
  const { t } = await searchParams;
  const resolved = await getBusinessBySlug(slug);

  if (resolved.kind !== "found") {
    notFound();
  }

  const { business } = resolved;
  const hasValidToken = Boolean(t && verifyQrTokenFormat(t, business.id));

  return (
    <div className="mx-auto max-w-lg space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
          {hasValidToken ? "Verified Visit QR Detected (2x Trust Weight)" : "KHUJI Counter Check-In"}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">{business.nameEn}</h1>
        {business.nameBn && <p className="text-sm text-slate-500">{business.nameBn}</p>}
      </div>

      <p className="text-sm text-slate-600">
        Share your honest experience in 30 seconds. Paying merchants can never hide or delete
        verified public reviews on KHUJI.
      </p>

      <div className="space-y-3">
        <Link
          href={`/p/${business.slug}${hasValidToken && t ? `?qr=${encodeURIComponent(t)}` : ""}`}
          className="block w-full rounded-xl bg-brand-600 px-4 py-3 text-center text-sm font-bold text-white hover:bg-brand-700"
        >
          Write a Verified Public Review ★
        </Link>
        <p className="text-center text-xs text-slate-500">
          Have a service issue you want the branch manager to resolve right away? Use the{" "}
          <code>POST /api/qr/private-feedback</code> recovery flow or leave a public review above.
        </p>
      </div>
    </div>
  );
}
