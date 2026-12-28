import type { ISODate } from './types';

// ---------- calendar helpers (no time zones: dates are local calendar days) ----------

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

export function fromParts(year: number, month: number, day: number): ISODate | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(year, month)) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function parseISO(d: ISODate): { y: number; m: number; d: number } {
  const [y, m, day] = d.split('-').map(Number);
  return { y, m, d: day };
}

function toUTCms(d: ISODate): number {
  const p = parseISO(d);
  return Date.UTC(p.y, p.m - 1, p.d);
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((toUTCms(to) - toUTCms(from)) / 86_400_000);
}

export function addDays(d: ISODate, days: number): ISODate {
  const t = new Date(toUTCms(d) + days * 86_400_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(d: ISODate): number {
  return new Date(toUTCms(d)).getUTCDay();
}

export function formatDate(d: ISODate, locale: string): string {
  const p = parseISO(d);
  return new Date(p.y, p.m - 1, p.d).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// ---------- month names (IT / EN, full and abbreviated) ----------

const MONTHS: Record<string, number> = {};
const monthNames: [number, string[]][] = [
  [1, ['gennaio', 'gen', 'january', 'jan']],
  [2, ['febbraio', 'feb', 'february']],
  [3, ['marzo', 'mar', 'march']],
  [4, ['aprile', 'apr', 'april']],
  [5, ['maggio', 'mag', 'may']],
  [6, ['giugno', 'giu', 'june', 'jun']],
  [7, ['luglio', 'lug', 'july', 'jul']],
  [8, ['agosto', 'ago', 'august', 'aug']],
  [9, ['settembre', 'set', 'sett', 'september', 'sep', 'sept']],
  [10, ['ottobre', 'ott', 'october', 'oct']],
  [11, ['novembre', 'nov', 'november']],
  [12, ['dicembre', 'dic', 'december', 'dec']],
];
for (const [n, names] of monthNames) for (const name of names) MONTHS[name] = n;
const MONTH_RE = Object.keys(MONTHS)
  .sort((a, b) => b.length - a.length)
  .join('|');

export function monthFromName(name: string): number | null {
  return MONTHS[name.toLowerCase().replace(/\.$/, '')] ?? null;
}

// ---------- expiry date extraction (OCR text, typed text, voice transcripts) ----------

export interface DateCandidate {
  date: ISODate;
  /** The text the date was read from. */
  raw: string;
  /** 'month' when only month + year was printed (date = last day of that month). */
  precision: 'day' | 'month';
  /** True when the reading could also mean something else (see `alternative`). */
  ambiguous: boolean;
  /** Another plausible reading, e.g. MM/DD for an imported product. */
  alternative?: ISODate;
  /** True when the year was not printed and was inferred as the nearest future one. */
  yearInferred: boolean;
}

export interface ExtractOptions {
  today: ISODate;
  /** Discard dates further than this many years in the future (default 15). */
  maxYearsAhead?: number;
  /** Discard dates further than this many years in the past (default 2). */
  maxYearsBehind?: number;
}

function expandYear(y: string): number {
  return y.length === 2 ? 2000 + Number(y) : Number(y);
}

/**
 * Finds every plausible expiry date in a piece of text. European order (day first) is assumed;
 * readings that could also be US month-first are flagged as ambiguous with an alternative.
 * Never invents a date: returns [] when nothing valid is found.
 */
export function extractDates(text: string, opts: ExtractOptions): DateCandidate[] {
  const { today } = opts;
  const t = parseISO(today);
  const maxAhead = opts.maxYearsAhead ?? 15;
  const maxBehind = opts.maxYearsBehind ?? 2;
  const out: DateCandidate[] = [];
  const consumed: [number, number][] = [];
  const src = text.toLowerCase();

  const plausible = (d: ISODate) => {
    const y = parseISO(d).y;
    return y >= t.y - maxBehind && y <= t.y + maxAhead;
  };
  const overlaps = (s: number, e: number) => consumed.some(([a, b]) => s < b && e > a);
  const push = (c: DateCandidate, start: number, end: number) => {
    if (overlaps(start, end) || !plausible(c.date)) return;
    consumed.push([start, end]);
    if (!out.some((o) => o.date === c.date)) out.push(c);
  };

  // 1) numeric day-month-year: 15/01/2027, 15-01-27, 15.01.2027, 15 01 2027
  const dmy = /(?<!\d)(\d{1,2})\s?([\/\-.])\s?(\d{1,2})\2\s?(\d{4}|\d{2})(?!\d)/g;
  for (const m of src.matchAll(dmy)) {
    const a = Number(m[1]);
    const b = Number(m[3]);
    const y = expandYear(m[4]);
    const eu = fromParts(y, b, a);
    const us = fromParts(y, a, b);
    if (!eu && !us) continue;
    const start = m.index ?? 0;
    if (eu) {
      const ambiguous = !!us && a !== b && a <= 12 && b <= 12;
      push(
        { date: eu, raw: m[0], precision: 'day', ambiguous, alternative: ambiguous ? us! : undefined, yearInferred: false },
        start,
        start + m[0].length,
      );
    } else if (us) {
      // Only readable as month-first (e.g. 01/25/2027): keep it, but flag it.
      push({ date: us, raw: m[0], precision: 'day', ambiguous: true, yearInferred: false }, start, start + m[0].length);
    }
  }

  // 2) day + month name (+ optional year): "15 gen 2027", "15 gennaio", "15-JAN-27", "january 15 2027"
  const dMonY = new RegExp(`(?<![\\d\\w])(\\d{1,2})\\s?[\\s\\-./]?\\s?(${MONTH_RE})\\.?(?:\\s?[\\s\\-./,]?\\s?(\\d{4}|\\d{2}))?(?![\\w])`, 'g');
  for (const m of src.matchAll(dMonY)) {
    const day = Number(m[1]);
    const month = monthFromName(m[2])!;
    const start = m.index ?? 0;
    if (m[3]) {
      const date = fromParts(expandYear(m[3]), month, day);
      if (date) push({ date, raw: m[0], precision: 'day', ambiguous: false, yearInferred: false }, start, start + m[0].length);
    } else {
      const date = nearestFutureDayMonth(today, month, day);
      if (date) push({ date, raw: m[0], precision: 'day', ambiguous: false, yearInferred: true }, start, start + m[0].length);
    }
  }
  const monDY = new RegExp(`(?<![\\w])(${MONTH_RE})\\.?\\s(\\d{1,2})(?:st|nd|rd|th)?,?\\s(\\d{4})(?!\\d)`, 'g');
  for (const m of src.matchAll(monDY)) {
    const date = fromParts(Number(m[3]), monthFromName(m[1])!, Number(m[2]));
    const start = m.index ?? 0;
    if (date) push({ date, raw: m[0], precision: 'day', ambiguous: false, yearInferred: false }, start, start + m[0].length);
  }

  // 3) month + year only: "01/2027", "01-27", "gen 2027", "gennaio 2027" → last day of month
  const my = /(?<![\d\/\-.])(\d{1,2})\s?[\/\-.]\s?(\d{4}|\d{2})(?![\d\/\-.])/g;
  for (const m of src.matchAll(my)) {
    const month = Number(m[1]);
    if (month < 1 || month > 12) continue;
    // Short forms like "1.5" are usually quantities, not dates: require "MM/YY" with two digits each.
    if (m[2].length === 2 && m[1].length !== 2) continue;
    const y = expandYear(m[2]);
    const start = m.index ?? 0;
    const date = fromParts(y, month, daysInMonth(y, month));
    // "12/05" could also be day/month without a year: offer that reading too.
    const dayMonth = m[2].length === 2 ? nearestFutureDayMonth(today, Number(m[2]), month) : null;
    if (date && plausible(date)) {
      push(
        { date, raw: m[0], precision: 'month', ambiguous: !!dayMonth, alternative: dayMonth ?? undefined, yearInferred: false },
        start,
        start + m[0].length,
      );
    } else if (dayMonth) {
      push({ date: dayMonth, raw: m[0], precision: 'day', ambiguous: true, yearInferred: true }, start, start + m[0].length);
    }
  }
  const monY = new RegExp(`(?<![\\w])(${MONTH_RE})\\.?\\s?[\\s\\-./]?\\s?(\\d{4})(?!\\d)`, 'g');
  for (const m of src.matchAll(monY)) {
    const month = monthFromName(m[1])!;
    const y = Number(m[2]);
    const start = m.index ?? 0;
    const date = fromParts(y, month, daysInMonth(y, month));
    if (date) push({ date, raw: m[0], precision: 'month', ambiguous: false, yearInferred: false }, start, start + m[0].length);
  }

  return out;
}

/** Next occurrence of day/month on or after today. */
export function nearestFutureDayMonth(today: ISODate, month: number, day: number): ISODate | null {
  const t = parseISO(today);
  for (const y of [t.y, t.y + 1]) {
    const d = fromParts(y, month, day);
    if (d && diffDays(today, d) >= 0) return d;
  }
  return null;
}

/** Next occurrence of a day of the month on or after today ("il 5", "the 5th"). */
export function nearestFutureDayOfMonth(today: ISODate, day: number): ISODate | null {
  const t = parseISO(today);
  for (let i = 0; i < 3; i++) {
    const month = ((t.m - 1 + i) % 12) + 1;
    const year = t.y + Math.floor((t.m - 1 + i) / 12);
    const d = fromParts(year, month, day);
    if (d && diffDays(today, d) >= 0) return d;
  }
  return null;
}
