"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { MerchantLoyaltyPanel } from "@/components/merchant/MerchantLoyaltyPanel";
import { MerchantOffersPanel, type PresetOfferDraft } from "@/components/merchant/MerchantOffersPanel";
import { MerchantCustomersPanel } from "@/components/merchant/MerchantCustomersPanel";

interface Branch {
  id: string;
  slug: string;
  nameEn: string;
  areaSlug: string;
  averageRating: number;
  ratingCount: number;
  verifiedRatingCount?: number;
  qrFunnelPath: string;
}

interface Ticket {
  id: string;
  businessId: string;
  reviewId: string | null;
  status: "open" | "replied" | "resolved" | string;
  channel: string;
  merchantReplyText: string | null;
  createdAt: string;
}

interface AnalyticsPayload {
  summary: {
    branchCount: number;
    totalReviews: number;
    averageRating: number;
    verifiedSharePct: number;
    openRecoveryTickets: number;
  };
  branches: Branch[];
  tickets: Ticket[];
  dailyTrend: Array<{
    day: string;
    review_count: number;
    avg_rating: string;
    verified_count: number;
  }>;
}

interface Shift {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
}

interface IssuedQr {
  rawToken: string;
  funnelUrl: string;
}

const TABS = [
  ["overview", "Overview & BI"],
  ["loyalty", "Loyalty Cards & Terminal"],
  ["offers", "Offers & Campaigns"],
  ["customers", "Customer CRM & AI"],
  ["inbox", "Recovery Inbox"],
  ["qr", "Counter QR & Trust Badge"],
  ["hours", "Branch Hours"],
] as const;

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function MerchantDashboardPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("overview");
  const [branchId, setBranchId] = useState("");
  const [ticketFilter, setTicketFilter] = useState("open");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [qr, setQr] = useState<IssuedQr | null>(null);
  const [qrBusy, setQrBusy] = useState(false);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [hoursBusy, setHoursBusy] = useState(false);
  const [hoursMessage, setHoursMessage] = useState<string | null>(null);
  const [presetOffer, setPresetOffer] = useState<PresetOfferDraft | null>(null);
  const [baseUrl, setBaseUrl] = useState("https://khuji.bd");

  useEffect(() => {
    setBaseUrl(window.location.origin);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/merchant/analytics", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json()) as { error?: string };
          throw new Error(payload.error ?? "Sign in with a claimed merchant account to view this portal.");
        }
        return (await response.json()) as AnalyticsPayload;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);
        setBranchId(payload.branches[0]?.id ?? "");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Failed to load dashboard.");
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedBranch = useMemo(
    () => data?.branches.find((branch) => branch.id === branchId) ?? null,
    [branchId, data]
  );

  const loadSchedule = useCallback(async (id: string) => {
    if (!id) {
      setShifts([]);
      return;
    }
    setHoursBusy(true);
    setHoursMessage(null);
    try {
      const response = await fetch(`/api/businesses/${encodeURIComponent(id)}/hours?schedule=1`, {
        credentials: "include",
      });
      const payload = (await response.json()) as { shifts?: Shift[]; error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not load branch hours.");
      setShifts(payload.shifts ?? []);
    } catch (loadError) {
      setHoursMessage(loadError instanceof Error ? loadError.message : "Could not load branch hours.");
      setShifts([]);
    } finally {
      setHoursBusy(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "hours") void loadSchedule(branchId);
  }, [branchId, loadSchedule, tab]);

  async function updateTicket(ticket: Ticket, markResolved: boolean) {
    const replyText = (replyDrafts[ticket.id] ?? ticket.merchantReplyText ?? "").trim();
    if (replyText.length < 2) {
      setActionError("Enter a reply of at least 2 characters.");
      return;
    }
    setActionError(null);
    try {
      const response = await fetch("/api/merchant/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ticketId: ticket.id, replyText, markResolved }),
      });
      const payload = (await response.json()) as Ticket & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Ticket update failed.");
      setData((current) =>
        current
          ? { ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? payload : item) }
          : current
      );
    } catch (ticketError) {
      setActionError(ticketError instanceof Error ? ticketError.message : "Ticket update failed.");
    }
  }

  async function issueQr() {
    if (!selectedBranch) return;
    setQrBusy(true);
    setActionError(null);
    try {
      const response = await fetch("/api/qr/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessId: selectedBranch.id,
          label: "Counter QR",
          maxUses: 100,
          ttlHours: 168,
        }),
      });
      const payload = (await response.json()) as IssuedQr & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not create QR code.");
      setQr(payload);
    } catch (qrError) {
      setActionError(qrError instanceof Error ? qrError.message : "Could not create QR code.");
    } finally {
      setQrBusy(false);
    }
  }

  async function saveSchedule() {
    if (!selectedBranch) return;
    setHoursBusy(true);
    setHoursMessage(null);
    try {
      const response = await fetch(`/api/businesses/${encodeURIComponent(selectedBranch.id)}/hours`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ shifts }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not save the schedule.");
      setHoursMessage("Schedule saved.");
    } catch (saveError) {
      setHoursMessage(saveError instanceof Error ? saveError.message : "Could not save the schedule.");
    } finally {
      setHoursBusy(false);
    }
  }

  function copyText(text: string) {
    void navigator.clipboard.writeText(text).then(
      () => setActionError(null),
      () => setActionError("Could not copy to clipboard.")
    );
  }

  if (error) {
    return (
      <div className="khuji-page-gutter py-10">
        <div className="mx-auto max-w-xl rounded-[20px] border border-mist bg-white p-8">
          <h1 className="font-display text-2xl font-bold text-pine">KHUJI Merchant Intelligence Portal</h1>
          <p className="mt-2 text-sm text-moss">{error}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="/signin"
              className="inline-flex h-11 items-center rounded-full bg-pine px-6 text-sm font-medium text-white hover:bg-brand-700"
            >
              Sign in / Demo Merchant ↗
            </a>
            <a
              href="/claim"
              className="inline-flex h-11 items-center rounded-full border border-mist px-6 text-sm font-medium text-pine hover:bg-sage"
            >
              Claim a business
            </a>
          </div>
          <p className="mt-4 text-xs text-moss">
            Neutrality Guarantee: Basic listings, owner replies, and counter QR codes remain free forever. Verified negative reviews can never be deleted or hidden.
          </p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="khuji-page-gutter py-10">
        <p className="text-sm text-moss">Loading tenant-scoped merchant analytics...</p>
      </div>
    );
  }

  const tickets = data.tickets.filter((ticket) => ticketFilter === "all" || ticket.status === ticketFilter);
  const badgeUrl = selectedBranch ? `${baseUrl}/api/badges/${encodeURIComponent(selectedBranch.slug)}` : "";
  const publicFunnelUrl = qr ? new URL(qr.funnelUrl, baseUrl).toString() : "";
  const badgeEmbed = selectedBranch
    ? `<a href="${baseUrl}/p/${selectedBranch.slug}"><img src="${badgeUrl}" alt="${selectedBranch.nameEn} KHUJI verified trust badge" /></a>`
    : "";

  return (
    <div className="khuji-page-gutter space-y-6 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-[20px] border border-mist bg-white p-6">
        <div>
          <p className="inline-flex rounded-full bg-lime px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide text-pine">
            Merchant B2B Workspace
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-pine">
            Manage &amp; Grow Your Business
          </h1>
          <p className="mt-1 text-sm text-moss">
            Loyalty cards, counter stamping, offers, AI customer segments, and branch operations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {data.branches.length > 0 && (
            <label className="text-xs font-semibold text-pine">
              Active branch
              <select
                value={branchId}
                onChange={(event) => setBranchId(event.target.value)}
                className="ml-2 rounded-xl border border-mist bg-cream px-3 py-2 text-sm font-medium text-pine outline-none"
              >
                {data.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.nameEn} · {branch.areaSlug}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selectedBranch && (
            <a
              href={`/p/${selectedBranch.slug}`}
              className="inline-flex h-10 items-center rounded-full border border-mist bg-cream px-4 text-xs font-semibold text-pine hover:bg-sage"
            >
              View Public Page ↗
            </a>
          )}
        </div>
      </header>

      <nav
        className="flex flex-wrap gap-2 rounded-[16px] border border-mist bg-white p-2"
        aria-label="Merchant workspace tabs"
      >
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
              tab === id
                ? "bg-pine text-lime shadow-sm"
                : "text-moss hover:bg-sage hover:text-pine"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {actionError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{actionError}</p>}

      {tab === "overview" && (
        <section className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Branches", data.summary.branchCount],
              ["Total Reviews", data.summary.totalReviews],
              ["Average Rating", `${data.summary.averageRating} ★`],
              ["Verified Share", `${data.summary.verifiedSharePct}%`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">{label}</div>
                <div className="mt-1 text-2xl font-bold">{value}</div>
              </div>
            ))}
          </div>
          <section className="rounded-xl border border-mist bg-white p-5">
            <h2 className="mb-3 text-sm font-bold text-pine">30-day review and verified volume</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" />
                  <YAxis />
                  <Tooltip />
                  <Area type="monotone" dataKey="review_count" name="Reviews" stroke="#103830" fill="#E8F0E0" />
                  <Area type="monotone" dataKey="verified_count" name="Verified" stroke="#103830" fill="#D0E870" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-mist bg-white p-5">
            <h2 className="mb-3 text-sm font-bold text-pine">Your Branches</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {data.branches.map((branch) => (
                <div key={branch.id} className="rounded-xl border border-mist bg-cream p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-moss">
                    {branch.areaSlug}
                  </p>
                  <p className="mt-1 font-semibold text-pine">{branch.nameEn}</p>
                  <p className="mt-2 text-xs text-moss">
                    ★ {branch.averageRating} · {branch.ratingCount} reviews ({branch.verifiedRatingCount ?? 0} verified)
                  </p>
                </div>
              ))}
            </div>
          </section>
        </section>
      )}

      {tab === "loyalty" && (
        <MerchantLoyaltyPanel branches={data.branches} selectedBranchId={branchId} />
      )}

      {tab === "offers" && (
        <MerchantOffersPanel selectedBranchId={branchId} presetDraft={presetOffer} />
      )}

      {tab === "customers" && (
        <MerchantCustomersPanel
          onLaunchCampaign={(preset) => {
            setPresetOffer(preset);
            setTab("offers");
          }}
        />
      )}

      {tab === "inbox" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">Recovery Inbox</h2>
            <select
              value={ticketFilter}
              onChange={(event) => setTicketFilter(event.target.value)}
              aria-label="Filter tickets by status"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="open">Open</option>
              <option value="replied">Replied</option>
              <option value="resolved">Resolved</option>
              <option value="all">All statuses</option>
            </select>
          </div>
          {tickets.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">No tickets in this view.</p>
          ) : tickets.map((ticket) => (
            <article key={ticket.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                <span>{data.branches.find((branch) => branch.id === ticket.businessId)?.nameEn ?? "Branch"} · {ticket.channel}</span>
                <span className="rounded-full bg-slate-100 px-2 py-1 capitalize">{ticket.status}</span>
                <time dateTime={ticket.createdAt}>{new Date(ticket.createdAt).toLocaleDateString()}</time>
              </div>
              {ticket.reviewId && <p className="text-xs text-slate-500">Linked community review</p>}
              <textarea
                value={replyDrafts[ticket.id] ?? ticket.merchantReplyText ?? ""}
                onChange={(event) => setReplyDrafts((drafts) => ({ ...drafts, [ticket.id]: event.target.value }))}
                maxLength={1500}
                rows={3}
                aria-label={`Reply to ticket ${ticket.id}`}
                placeholder="Write a respectful response..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void updateTicket(ticket, false)} className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white">
                  Send Reply
                </button>
                {ticket.status !== "resolved" && (
                  <button type="button" onClick={() => void updateTicket(ticket, true)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">
                    Mark Resolved
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {tab === "qr" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold text-slate-900">Counter QR & Verified Trust Badge</h2>
          <p className="text-sm text-slate-600">Generate a neutral QR funnel that always leaves public reviews equally available.</p>
          <button type="button" disabled={!selectedBranch || qrBusy} onClick={() => void issueQr()} className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {qrBusy ? "Generating..." : "Generate Counter QR"}
          </button>
          {qr && selectedBranch && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 print:border-0 print:bg-white">
              <div className="text-center">
                <p className="text-xs font-bold uppercase text-brand-700">KHUJI · Verified Visit</p>
                <h3 className="mt-2 text-xl font-bold">{selectedBranch.nameEn}</h3>
                <p className="mt-1 break-all text-sm text-slate-600">{publicFunnelUrl}</p>
                <p className="mt-3 text-xs text-slate-500">Scan to share honest feedback — public reviews are always welcome.</p>
              </div>
              <div className="mt-4 flex gap-2 print:hidden">
                <button type="button" onClick={() => copyText(publicFunnelUrl)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Copy QR link</button>
                <button type="button" onClick={() => window.print()} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">Print Counter Card</button>
              </div>
            </div>
          )}
          {selectedBranch && (
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-slate-800">Verified Trust Badge embed</h3>
              <p className="text-xs text-slate-500">Copy this HTML into your business website.</p>
              <textarea readOnly rows={3} value={badgeEmbed} className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs" />
              <button type="button" onClick={() => copyText(badgeEmbed)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Copy embed HTML</button>
            </div>
          )}
        </section>
      )}

      {tab === "hours" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">Weekly branch hours</h2>
            <button
              type="button"
              onClick={() => {
                setShifts((current) => [
                  ...current.filter((shift) => shift.dayOfWeek !== 5),
                  { dayOfWeek: 5, openTime: "09:00", closeTime: "12:30" },
                  { dayOfWeek: 5, openTime: "14:30", closeTime: "22:00" },
                ].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.openTime.localeCompare(b.openTime)));
              }}
              className="rounded-lg border border-brand-600 px-3 py-2 text-xs font-semibold text-brand-700"
            >
              Apply Friday Jumma Split (09:00–12:30, 14:30–22:00)
            </button>
          </div>
          {hoursBusy && <p className="text-xs text-slate-500">Loading branch schedule...</p>}
          <div className="space-y-3">
            {DAYS.map((day, dayOfWeek) => {
              const dayShifts = shifts
                .map((shift, index) => ({ shift, index }))
                .filter(({ shift }) => shift.dayOfWeek === dayOfWeek);
              return (
                <div key={dayOfWeek} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{day}</span>
                    <button type="button" onClick={() => setShifts((current) => [...current, { dayOfWeek, openTime: "09:00", closeTime: "17:00" }])} className="text-xs font-semibold text-brand-700">+ Add shift</button>
                  </div>
                  {dayShifts.length === 0 ? <p className="mt-2 text-xs text-slate-400">Closed</p> : (
                    <div className="mt-2 space-y-2">
                      {dayShifts.map(({ shift, index }) => (
                        <div key={`${dayOfWeek}-${index}`} className="flex flex-wrap items-center gap-2">
                          <input type="time" value={shift.openTime} aria-label={`${day} opening time`} onChange={(event) => setShifts((current) => current.map((item, i) => i === index ? { ...item, openTime: event.target.value } : item))} className="rounded border border-slate-300 px-2 py-1 text-sm" />
                          <span className="text-xs text-slate-500">to</span>
                          <input type="time" value={shift.closeTime} aria-label={`${day} closing time`} onChange={(event) => setShifts((current) => current.map((item, i) => i === index ? { ...item, closeTime: event.target.value } : item))} className="rounded border border-slate-300 px-2 py-1 text-sm" />
                          <button type="button" onClick={() => setShifts((current) => current.filter((_, i) => i !== index))} className="text-xs text-red-700 underline">Remove</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" disabled={!selectedBranch || hoursBusy} onClick={() => void saveSchedule()} className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Save Schedule</button>
          {hoursMessage && <p role="status" className="text-sm text-slate-600">{hoursMessage}</p>}
        </section>
      )}
    </div>
  );
}
