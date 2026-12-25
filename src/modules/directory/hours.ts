/**
 * Dhaka Weekly Business Hours Engine using PostgreSQL INT4RANGE (0..10080 minutes from Sunday 00:00 Asia/Dhaka).
 * Supports Friday Jumma splits (09:00-12:30, 14:30-22:00) and midnight wrap-arounds (Sat 18:00 -> Sun 02:00)
 * natively without overlapping ranges.
 */

export interface DailyShiftInput {
  /** 0 = Sunday ... 5 = Friday ... 6 = Saturday */
  dayOfWeek: number;
  /** HH:MM in 24-hour Asia/Dhaka time */
  openTime: string;
  /** HH:MM in 24-hour Asia/Dhaka time (if <= openTime, wraps past midnight into next day) */
  closeTime: string;
}

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 10080;

function parseHhMm(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) {
    throw new Error(`Invalid HH:MM time: ${hhmm}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Converts daily shift definitions into PostgreSQL int4range literals ("[start,end)").
 * Automatically splits Saturday night -> Sunday morning wraps into two ranges within [0, 10080).
 */
export function buildWeeklyInt4Ranges(shifts: DailyShiftInput[]): string[] {
  const ranges: string[] = [];

  for (const s of shifts) {
    if (s.dayOfWeek < 0 || s.dayOfWeek > 6) {
      throw new Error(`Invalid dayOfWeek: ${s.dayOfWeek}`);
    }
    const openMin = parseHhMm(s.openTime);
    const closeMin = parseHhMm(s.closeTime);
    const dayOffset = s.dayOfWeek * MINUTES_PER_DAY;
    const start = dayOffset + openMin;

    if (closeMin > openMin) {
      ranges.push(`[${start},${dayOffset + closeMin})`);
    } else {
      // Cross-midnight shift
      const end = dayOffset + MINUTES_PER_DAY + closeMin;
      if (end <= MINUTES_PER_WEEK) {
        ranges.push(`[${start},${end})`);
      } else {
        // Wraps past Saturday 24:00 (10080) into Sunday 00:00 (0)
        ranges.push(`[${start},${MINUTES_PER_WEEK})`);
        const wrappedEnd = end - MINUTES_PER_WEEK;
        if (wrappedEnd > 0) {
          ranges.push(`[0,${wrappedEnd})`);
        }
      }
    }
  }

  return ranges;
}

/**
 * Returns current minute-of-week (0..10079) in Asia/Dhaka (UTC+6, no DST).
 */
export function getCurrentDhakaWeekMinute(date = new Date()): number {
  const dhakaMs = date.getTime() + 6 * 60 * 60 * 1000;
  const dhakaDate = new Date(dhakaMs);
  const day = dhakaDate.getUTCDay(); // 0 = Sunday
  const minutes = dhakaDate.getUTCHours() * 60 + dhakaDate.getUTCMinutes();
  return day * MINUTES_PER_DAY + minutes;
}
