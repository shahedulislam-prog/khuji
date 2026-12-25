import { and, eq, gte, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db, getTxDb } from "@/db";
import {
  auditLogs,
  businesses,
  businessHourOverrides,
  businessHours,
  specialCalendarEvents,
} from "@/db/schema";
import { withTenantScope } from "@/lib/tenant";
import { uuidv7 } from "@/lib/uuidv7";

export const DailyShiftSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6), // 0 = Sunday .. 5 = Friday .. 6 = Saturday
  openTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Must be 24h HH:MM"),
  closeTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Must be 24h HH:MM"),
});

export type DailyShiftInput = z.infer<typeof DailyShiftSchema>;

export const OverrideShiftSchema = z.object({
  open: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  close: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
});

export const UpsertOverrideSchema = z.object({
  eventKey: z.string().min(3).max(64).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isClosed: z.boolean().default(false),
  shifts: z.array(OverrideShiftSchema).default([]),
});

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 10080;

export function parseHhMm(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) {
    throw new Error(`Invalid HH:MM time: ${hhmm}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export interface IntRangeTuple {
  start: number;
  end: number;
  literal: string;
}

/**
 * Converts daily shifts into sorted, validated PostgreSQL int4range tuples within [0, 10080).
 * - Natively supports Friday Jumma splits (e.g., 09:00-12:30 & 14:30-22:00).
 * - Automatically splits Sat 18:00 -> Sun 02:00 wraps into [9720, 10080) and [0, 120).
 * - Throws immediately if any two intervals overlap (before hitting Postgres EXCLUDE GIST).
 */
export function buildAndValidateWeeklyRanges(shifts: DailyShiftInput[]): IntRangeTuple[] {
  const tuples: IntRangeTuple[] = [];

  for (const s of shifts) {
    if (s.dayOfWeek < 0 || s.dayOfWeek > 6) {
      throw new Error(`Invalid dayOfWeek: ${s.dayOfWeek}`);
    }
    const openMin = parseHhMm(s.openTime);
    const closeMin = parseHhMm(s.closeTime);
    if (openMin === closeMin) {
      throw new Error("Shift openTime and closeTime cannot be identical.");
    }

    const dayOffset = s.dayOfWeek * MINUTES_PER_DAY;
    const start = dayOffset + openMin;

    if (closeMin > openMin) {
      tuples.push({ start, end: dayOffset + closeMin, literal: `[${start},${dayOffset + closeMin})` });
    } else {
      const end = dayOffset + MINUTES_PER_DAY + closeMin;
      if (end <= MINUTES_PER_WEEK) {
        tuples.push({ start, end, literal: `[${start},${end})` });
      } else {
        tuples.push({ start, end: MINUTES_PER_WEEK, literal: `[${start},${MINUTES_PER_WEEK})` });
        const wrappedEnd = end - MINUTES_PER_WEEK;
        if (wrappedEnd > 0) {
          tuples.push({ start: 0, end: wrappedEnd, literal: `[0,${wrappedEnd})` });
        }
      }
    }
  }

  // Sort and detect any overlap in-memory prior to DB transaction
  tuples.sort((a, b) => a.start - b.start);
  for (let i = 1; i < tuples.length; i++) {
    const prev = tuples[i - 1]!;
    const curr = tuples[i]!;
    if (curr.start < prev.end) {
      throw new Error(
        `Overlapping business hours detected: ${prev.literal} overlaps with ${curr.literal}.`
      );
    }
  }

  return tuples;
}

export function buildWeeklyInt4Ranges(shifts: DailyShiftInput[]): string[] {
  return buildAndValidateWeeklyRanges(shifts).map((t) => t.literal);
}

export async function getBusinessHoursSchedule(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  businessId: string;
}) {
  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    const [ownedBusiness] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(tenant.scope(businesses.organizationId, eq(businesses.id, params.businessId)))
      .limit(1);

    if (!ownedBusiness) {
      throw new Error("Branch not found in your organization.");
    }

    const rows = await db
      .select({ intervalRange: businessHours.intervalRange })
      .from(businessHours)
      .where(eq(businessHours.businessId, ownedBusiness.id));

    return rows.flatMap(({ intervalRange }) => {
      const match = /^\[(\d+),(\d+)\)$/.exec(intervalRange);
      if (!match) {
        throw new Error("Stored business hours interval is invalid.");
      }
      const start = Number(match[1]);
      const end = Number(match[2]);
      const dayOfWeek = Math.floor(start / MINUTES_PER_DAY);
      const openMinute = start % MINUTES_PER_DAY;
      const closeMinute = end % MINUTES_PER_DAY;
      if (dayOfWeek > 6 || end <= start) return [];
      return [{
        dayOfWeek,
        openTime: `${String(Math.floor(openMinute / 60)).padStart(2, "0")}:${String(openMinute % 60).padStart(2, "0")}`,
        closeTime: `${String(Math.floor(closeMinute / 60)).padStart(2, "0")}:${String(closeMinute % 60).padStart(2, "0")}`,
      }];
    });
  });
}

/**
 * Returns Asia/Dhaka (UTC+6, no DST) calendar components for any Date.
 */
export function getDhakaTimeParts(date = new Date()) {
  const dhakaMs = date.getTime() + 6 * 60 * 60 * 1000;
  const d = new Date(dhakaMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const dayOfWeek = d.getUTCDay(); // 0 = Sunday
  const minuteOfDay = d.getUTCHours() * 60 + d.getUTCMinutes();
  const minuteOfWeek = dayOfWeek * MINUTES_PER_DAY + minuteOfDay;
  return {
    isoDate: `${year}-${month}-${day}`,
    dayOfWeek,
    minuteOfDay,
    minuteOfWeek,
  };
}

export function getCurrentDhakaWeekMinute(date = new Date()): number {
  return getDhakaTimeParts(date).minuteOfWeek;
}

/**
 * Pure evaluator for an override shift list (useful for unit tests & Ramadan Iftar/Sehri windows).
 */
export function isOpenInOverrideShifts(
  minuteOfDay: number,
  isClosed: boolean,
  shifts: Array<{ open: string; close: string }>
): boolean {
  if (isClosed) return false;
  for (const s of shifts) {
    const o = parseHhMm(s.open);
    const c = parseHhMm(s.close);
    if (c > o) {
      if (minuteOfDay >= o && minuteOfDay < c) return true;
    } else {
      // Overnight Ramadan Sehri shift (e.g., 17:30 -> 03:30)
      if (minuteOfDay >= o || minuteOfDay < c) return true;
    }
  }
  return false;
}

/**
 * Live Dhaka Open-Now Resolver:
 * 1. Checks active business_hour_overrides (including admin-confirmed Ramadan/Eid events).
 * 2. Falls back to PostgreSQL int4range containment (`interval_range @> $minuteOfWeek`).
 */
export async function resolveBusinessOpenStatus(businessId: string, atDate = new Date()) {
  const dhaka = getDhakaTimeParts(atDate);

  // 1. Check active date overrides first (e.g., Ramadan 2027, Eid-ul-Fitr 2027, merchant holiday)
  const [override] = await db
    .select()
    .from(businessHourOverrides)
    .where(
      and(
        eq(businessHourOverrides.businessId, businessId),
        lte(businessHourOverrides.startDate, dhaka.isoDate),
        gte(businessHourOverrides.endDate, dhaka.isoDate)
      )
    )
    .limit(1);

  if (override) {
    const open = isOpenInOverrideShifts(
      dhaka.minuteOfDay,
      override.isClosed,
      override.shiftsJsonb ?? []
    );
    return {
      isOpenNow: open,
      source: "override" as const,
      eventKey: override.eventKey,
      dhakaDate: dhaka.isoDate,
      reason: override.isClosed
        ? `Closed for ${override.eventKey ?? "special schedule"}`
        : open
          ? `Open (${override.eventKey ?? "special hours"})`
          : `Closed right now (${override.eventKey ?? "special hours"})`,
    };
  }

  // 2. Evaluate weekly int4range schedule via GIST index
  const res = await db.execute(sql`
    SELECT COUNT(*)::int AS total_slots,
           COUNT(*) FILTER (WHERE interval_range @> ${dhaka.minuteOfWeek}::int)::int AS open_slots
    FROM business_hours
    WHERE business_id = ${businessId}::uuid
  `);

  const row = res.rows[0] as { total_slots: number; open_slots: number } | undefined;
  const totalSlots = Number(row?.total_slots ?? 0);
  const openSlots = Number(row?.open_slots ?? 0);

  if (totalSlots === 0) {
    return {
      isOpenNow: null,
      source: "unset" as const,
      eventKey: null,
      dhakaDate: dhaka.isoDate,
      reason: "Hours not listed yet",
    };
  }

  return {
    isOpenNow: openSlots > 0,
    source: "weekly_schedule" as const,
    eventKey: null,
    dhakaDate: dhaka.isoDate,
    reason: openSlots > 0 ? "Open now" : "Closed now",
  };
}

/**
 * Tenant-scoped atomic replacement of a business's weekly hours.
 */
export async function replaceBusinessHours(params: {
  sessionOrgId: string | null;
  actorUserId: string;
  businessId: string;
  shifts: DailyShiftInput[];
}) {
  const ranges = buildAndValidateWeeklyRanges(params.shifts);

  return withTenantScope(params.sessionOrgId, params.actorUserId, async (tenant) => {
    const txDb = getTxDb();
    return txDb.transaction(async (tx) => {
      const [ownedBiz] = await tx
        .select({ id: businesses.id, slug: businesses.slug })
        .from(businesses)
        .where(tenant.scope(businesses.organizationId, eq(businesses.id, params.businessId)))
        .limit(1);

      if (!ownedBiz) {
        throw new Error("Business not found in your organization.");
      }

      await tx.delete(businessHours).where(eq(businessHours.businessId, ownedBiz.id));

      if (ranges.length > 0) {
        await tx.insert(businessHours).values(
          ranges.map((r) => ({
            id: uuidv7(),
            businessId: ownedBiz.id,
            intervalRange: r.literal,
          }))
        );
      }

      return { businessId: ownedBiz.id, slug: ownedBiz.slug, intervalsStored: ranges.length };
    });
  });
}

/**
 * Admin-only confirmation of Bangladesh National Moon Sighting Committee dates (Ramadan/Eid).
 * Never uses algorithmic Hijri approximations.
 */
export async function upsertSpecialCalendarEvent(params: {
  eventKey: string;
  startDate: string;
  endDate: string;
  adminUserId: string;
}) {
  if (params.endDate < params.startDate) {
    throw new Error("endDate must be on or after startDate.");
  }

  const [event] = await db
    .insert(specialCalendarEvents)
    .values({
      eventKey: params.eventKey.trim().toLowerCase(),
      startDate: params.startDate,
      endDate: params.endDate,
    })
    .onConflictDoUpdate({
      target: specialCalendarEvents.eventKey,
      set: { startDate: params.startDate, endDate: params.endDate },
    })
    .returning();

  await db.insert(auditLogs).values({
    id: uuidv7(),
    actorUserId: params.adminUserId,
    action: "calendar.special_event_upserted",
    entityType: "special_calendar_event",
    entityId: uuidv7(),
    diffKeysJsonb: {
      eventKey: params.eventKey,
      startDate: params.startDate,
      endDate: params.endDate,
    },
  });

  return event!;
}
