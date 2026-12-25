"use client";

import { useEffect, useState } from "react";

type Panel = "claims" | "reviews" | "freeze" | "duplicates" | "calendar";
type AdminClaim = {
  id: string;
  businessId: string;
  claimantUserId: string;
  claimantDisplayName: string;
  proofType: string;
  privateR2Key: string | null;
  status: string;
  businessNameEn: string;
  businessSlug: string;
  areaSlug: string;
  brandName: string;
  tradeLicenseNo: string | null;
};
type AdminReview = {
  id: string;
  businessId: string;
  overallRating: number;
  bodyText: string | null;
  authorDisplaySnapshot: string;
  verificationTier: string;
  status: string;
  businessNameEn: string;
  businessSlug: string;
  proofType: string | null;
  privateR2Key: string | null;
};
type DuplicateCandidate = {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string | null;
  areaSlug: string;
  addressEn: string | null;
  distanceMeters: number;
  crossScriptScore: number;
};
type AuditItem = {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  diffKeysJsonb: Record<string, unknown>;
  createdAt: string;
};

const panels: { id: Panel; label: string }[] = [
  { id: "claims", label: "Claims & proofs" },
  { id: "reviews", label: "Review moderation" },
  { id: "freeze", label: "Spike freeze" },
  { id: "duplicates", label: "Duplicates & merge" },
  { id: "calendar", label: "Calendar & audit" },
];

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status}).`);
  return payload;
}

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const buttonClass =
  "rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50";

export default function AdminModerationPage() {
  const [panel, setPanel] = useState<Panel>("claims");
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [auditItems, setAuditItems] = useState<AuditItem[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewId, setReviewId] = useState("");
  const [businessId, setBusinessId] = useState("");
  const [businessState, setBusinessState] =
    useState<"open" | "verified_only" | "frozen_under_spike">("verified_only");
  const [duplicateInput, setDuplicateInput] = useState({
    nameEn: "",
    nameBn: "",
    lat: "",
    lng: "",
  });
  const [sourceBusinessId, setSourceBusinessId] = useState("");
  const [candidates, setCandidates] = useState<DuplicateCandidate[]>([]);
  const [target, setTarget] = useState<DuplicateCandidate | null>(null);
  const [calendarInput, setCalendarInput] = useState({
    eventKey: "",
    startDate: "",
    endDate: "",
  });

  async function refreshQueues() {
    const data = await requestJson<{ claims: AdminClaim[]; flaggedReviews: AdminReview[] }>(
      "/api/admin/queues"
    );
    setClaims(data.claims);
    setReviews(data.flaggedReviews);
  }

  async function refreshAudit() {
    const data = await requestJson<{ items: AuditItem[] }>("/api/admin/audit-logs?limit=50");
    setAuditItems(data.items);
  }

  useEffect(() => {
    void Promise.all([refreshQueues(), refreshAudit()]).catch((error: unknown) => {
      setNotice(error instanceof Error ? error.message : "Unable to load admin queues.");
    });
  }, []);

  async function runAction(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setNotice("");
    try {
      await action();
      setNotice(successMessage);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Admin action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function decideClaim(id: string, decision: "approved" | "rejected" | "revoked") {
    await runAction(async () => {
      await requestJson(`/api/admin/claims/${id}/decide`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      await refreshQueues();
    }, `Claim ${decision}.`);
  }

  async function moderateReview(id: string, status: "published" | "quarantined_fraud" | "under_legal_review") {
    await runAction(async () => {
      await requestJson(`/api/admin/reviews/${id}/moderate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await refreshQueues();
    }, `Review updated to ${status}.`);
  }

  async function checkProof(key: string, entityId: string) {
    await runAction(async () => {
      const query = new URLSearchParams({ key, entityId });
      const data = await requestJson<{ signedUrl: string }>(`/api/admin/proofs/sign?${query}`);
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    }, "Private proof opened. The download link expires in 90 seconds.");
  }

  async function lookupReview(event: React.FormEvent) {
    event.preventDefault();
    await runAction(async () => {
      const data = await requestJson<{ review: AdminReview }>(
        `/api/admin/reviews/${encodeURIComponent(reviewId.trim())}`
      );
      setReviews((current) => [data.review, ...current.filter((item) => item.id !== data.review.id)]);
    }, "Review loaded.");
  }

  async function applyBusinessState(event: React.FormEvent) {
    event.preventDefault();
    await runAction(async () => {
      const result = await requestJson<{ reviewSubmissionState: string }>(
        `/api/admin/businesses/${encodeURIComponent(businessId.trim())}/state`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reviewSubmissionState: businessState }),
        }
      );
      setNotice(`Business state is now ${result.reviewSubmissionState}.`);
    }, "Business state updated.");
  }

  async function findDuplicates(event: React.FormEvent) {
    event.preventDefault();
    await runAction(async () => {
      const query = new URLSearchParams({
        nameEn: duplicateInput.nameEn.trim(),
        nameBn: duplicateInput.nameBn.trim(),
        lat: duplicateInput.lat,
        lng: duplicateInput.lng,
      });
      const data = await requestJson<{ candidates: DuplicateCandidate[] }>(
        `/api/admin/duplicates?${query}`
      );
      setCandidates(data.candidates);
      setTarget(null);
    }, "Duplicate search complete.");
  }

  async function mergeBusinesses(event: React.FormEvent) {
    event.preventDefault();
    if (!target) {
      setNotice("Choose the canonical target business first.");
      return;
    }
    const confirmed = window.confirm(
      `Merge source ${sourceBusinessId.trim()} into ${target.nameEn} (${target.id})? The old slug will redirect with 302 for 7 days, then promote to 301.`
    );
    if (!confirmed) return;

    await runAction(async () => {
      await requestJson("/api/admin/businesses/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceBusinessId: sourceBusinessId.trim(),
          targetBusinessId: target.id,
        }),
      });
      setCandidates([]);
      setTarget(null);
    }, "Businesses merged atomically.");
  }

  async function saveCalendarEvent(event: React.FormEvent) {
    event.preventDefault();
    if (!window.confirm("Confirm these dates as the Moon-Sighting Committee dates?")) return;
    await runAction(async () => {
      await requestJson("/api/admin/calendar-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(calendarInput),
      });
      await refreshAudit();
    }, "Moon-sighting calendar event saved.");
  }

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-700">Operations</p>
        <h1 className="text-2xl font-extrabold text-slate-900">Trust & runbook console</h1>
        <p className="text-sm text-slate-600">
          Admin actions are audited. Receipt and claim proofs are private and signed for 90 seconds.
        </p>
      </header>

      <div role="tablist" aria-label="Admin operations" className="flex flex-wrap gap-2">
        {panels.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={panel === item.id}
            onClick={() => setPanel(item.id)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${
              panel === item.id ? "bg-brand-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {notice && (
        <p role="status" className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
          {notice}
        </p>
      )}

      {panel === "claims" && (
        <section className="space-y-3" aria-label="Claims and proof review">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Pending claims ({claims.length})</h2>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => void runAction(refreshQueues, "Queues refreshed.")}>
              Refresh
            </button>
          </div>
          {claims.length === 0 && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">No claims awaiting review.</p>}
          {claims.map((claim) => (
            <article key={claim.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <h3 className="font-bold text-slate-900">{claim.businessNameEn}</h3>
                <p className="text-xs text-slate-500">
                  {claim.businessSlug} · {claim.areaSlug} · {claim.status}
                </p>
              </div>
              <p className="text-sm text-slate-700">
                {claim.brandName} · claimant {claim.claimantDisplayName} ({claim.claimantUserId})
                {claim.tradeLicenseNo ? ` · License ${claim.tradeLicenseNo}` : ""}
              </p>
              <p className="text-xs text-slate-500">Proof type: {claim.proofType}</p>
              <div className="flex flex-wrap gap-2">
                {claim.privateR2Key && (
                  <button type="button" className={buttonClass} disabled={busy} onClick={() => void checkProof(claim.privateR2Key!, claim.id)}>
                    Open 90s proof
                  </button>
                )}
                <button type="button" className={buttonClass} disabled={busy} onClick={() => void decideClaim(claim.id, "approved")}>Approve</button>
                <button type="button" className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => void decideClaim(claim.id, "rejected")}>Reject</button>
                <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50" disabled={busy} onClick={() => void decideClaim(claim.id, "revoked")}>Revoke</button>
              </div>
            </article>
          ))}
        </section>
      )}

      {panel === "reviews" && (
        <section className="space-y-3" aria-label="Review moderation">
          <form onSubmit={lookupReview} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4">
            <input className={`${inputClass} min-w-64 flex-1`} value={reviewId} onChange={(event) => setReviewId(event.target.value)} placeholder="Review UUID" required />
            <button className={buttonClass} disabled={busy}>Lookup UUID</button>
          </form>
          <h2 className="text-lg font-bold text-slate-900">Flagged reviews ({reviews.length})</h2>
          {reviews.length === 0 && <p className="rounded-xl bg-white p-5 text-sm text-slate-600">No flagged reviews loaded.</p>}
          {reviews.map((review) => (
            <article key={review.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <h3 className="font-bold text-slate-900">{review.businessNameEn} · {review.overallRating}/5</h3>
                <p className="break-all text-xs text-slate-500">{review.id} · {review.businessSlug} · {review.status} · {review.verificationTier}</p>
              </div>
              <p className="text-sm text-slate-700">{review.authorDisplaySnapshot}: {review.bodyText || "No written review."}</p>
              <div className="flex flex-wrap gap-2">
                {review.privateR2Key && (
                  <button type="button" className={buttonClass} disabled={busy} onClick={() => void checkProof(review.privateR2Key!, review.id)}>
                    Check private {review.proofType ?? "receipt"} proof
                  </button>
                )}
                <button type="button" className={buttonClass} disabled={busy} onClick={() => void moderateReview(review.id, "published")}>Publish</button>
                <button type="button" className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => void moderateReview(review.id, "quarantined_fraud")}>Quarantine fraud</button>
                <button type="button" className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-800 disabled:opacity-50" disabled={busy} onClick={() => void moderateReview(review.id, "under_legal_review")}>Hold for legal review</button>
              </div>
            </article>
          ))}
        </section>
      )}

      {panel === "freeze" && (
        <form onSubmit={applyBusinessState} className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold text-slate-900">Anti-extortion spike freeze</h2>
          <p className="text-sm text-slate-600">Apply a submission state to pause or require verified reviews. Each change is audited.</p>
          <input className={inputClass} value={businessId} onChange={(event) => setBusinessId(event.target.value)} placeholder="Target Business UUID" required />
          <select className={inputClass} value={businessState} onChange={(event) => setBusinessState(event.target.value as typeof businessState)}>
            <option value="open">Open (normal)</option>
            <option value="verified_only">Verified proof only</option>
            <option value="frozen_under_spike">Frozen under spike</option>
          </select>
          <button className={buttonClass} disabled={busy}>Apply state</button>
        </form>
      )}

      {panel === "duplicates" && (
        <section className="space-y-4">
          <form onSubmit={findDuplicates} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
            <h2 className="text-lg font-bold text-slate-900 sm:col-span-2">120m cross-script duplicate finder</h2>
            <input className={inputClass} value={duplicateInput.nameEn} onChange={(event) => setDuplicateInput({ ...duplicateInput, nameEn: event.target.value })} placeholder="English business name" required />
            <input className={inputClass} value={duplicateInput.nameBn} onChange={(event) => setDuplicateInput({ ...duplicateInput, nameBn: event.target.value })} placeholder="Bangla name (optional)" />
            <input className={inputClass} type="number" step="any" value={duplicateInput.lat} onChange={(event) => setDuplicateInput({ ...duplicateInput, lat: event.target.value })} placeholder="Latitude" required />
            <input className={inputClass} type="number" step="any" value={duplicateInput.lng} onChange={(event) => setDuplicateInput({ ...duplicateInput, lng: event.target.value })} placeholder="Longitude" required />
            <button className={buttonClass} disabled={busy}>Find candidates</button>
          </form>
          {candidates.length > 0 && (
            <div className="space-y-2">
              {candidates.map((candidate) => (
                <button key={candidate.id} type="button" onClick={() => setTarget(candidate)} className={`block w-full rounded-xl border bg-white p-4 text-left ${target?.id === candidate.id ? "border-brand-700 ring-2 ring-brand-100" : "border-slate-200"}`}>
                  <span className="font-semibold text-slate-900">{candidate.nameEn}{candidate.nameBn ? ` · ${candidate.nameBn}` : ""}</span>
                  <span className="block text-xs text-slate-500">{candidate.id} · {candidate.areaSlug} · {candidate.distanceMeters}m · cross-script {candidate.crossScriptScore}</span>
                </button>
              ))}
            </div>
          )}
          <form onSubmit={mergeBusinesses} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold text-slate-900">Atomic merge</h3>
            <input className={inputClass} value={sourceBusinessId} onChange={(event) => setSourceBusinessId(event.target.value)} placeholder="Source business UUID (A)" required />
            <p className="text-sm text-slate-600">Canonical target: {target ? `${target.nameEn} (${target.id})` : "Select a candidate above."}</p>
            <p className="text-xs text-amber-800">Confirmation preserves the old slug as a 302 redirect for 7 days before promotion to 301.</p>
            <button className={buttonClass} disabled={busy || !target}>Confirm merge</button>
          </form>
        </section>
      )}

      {panel === "calendar" && (
        <section className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={saveCalendarEvent} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-bold text-slate-900">Moon-Sighting Committee calendar</h2>
            <input className={inputClass} value={calendarInput.eventKey} onChange={(event) => setCalendarInput({ ...calendarInput, eventKey: event.target.value })} placeholder="e.g. ramadan_2027" required />
            <label className="block space-y-1 text-xs font-semibold text-slate-600">Start date<input className={inputClass} type="date" value={calendarInput.startDate} onChange={(event) => setCalendarInput({ ...calendarInput, startDate: event.target.value })} required /></label>
            <label className="block space-y-1 text-xs font-semibold text-slate-600">End date<input className={inputClass} type="date" value={calendarInput.endDate} onChange={(event) => setCalendarInput({ ...calendarInput, endDate: event.target.value })} required /></label>
            <button className={buttonClass} disabled={busy}>Confirm committee dates</button>
          </form>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">Zero-PII audit events</h2>
              <button type="button" className={buttonClass} disabled={busy} onClick={() => void runAction(refreshAudit, "Audit log refreshed.")}>Refresh</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-2 pr-3">Time</th><th className="py-2 pr-3">Action</th><th className="py-2 pr-3">Entity</th></tr></thead>
                <tbody>
                  {auditItems.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 align-top">
                      <td className="whitespace-nowrap py-2 pr-3">{new Date(item.createdAt).toLocaleString()}</td>
                      <td className="py-2 pr-3">{item.action}</td>
                      <td className="break-all py-2 pr-3">{item.entityType} · {item.entityId}</td>
                    </tr>
                  ))}
                  {auditItems.length === 0 && <tr><td className="py-3 text-slate-500" colSpan={3}>No audit events.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      )}
    </section>
  );
}
