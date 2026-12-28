import { daysInMonth, fromParts, parseISO } from './dates';
import type { ISODate } from './types';

/**
 * GS1 Application Identifier parsing for GS1 DataMatrix, GS1-128, GS1 QR and GS1 Digital Link.
 * Only the AIs relevant to food are interpreted; others are kept raw.
 */

export interface Gs1Result {
  isGs1: boolean;
  /** AI 01 */
  gtin: string | null;
  /** AI 17 — expiration (use-by) */
  expiryDate: ISODate | null;
  /** AI 15 — best before */
  bestBeforeDate: ISODate | null;
  /** AI 10 — batch / lot */
  batch: string | null;
  /** AI 11 — production date */
  productionDate: ISODate | null;
  /** Every element found, raw. */
  elements: Record<string, string>;
  errors: string[];
}

const GS = '\u001d';

/** Data length for fixed-length AIs (excluding the AI itself). */
const FIXED: Record<string, number> = {
  '00': 18, '01': 14, '02': 14, '03': 14, '04': 16,
  '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '18': 6, '19': 6,
  '20': 2, '41': 14,
};
/** Variable-length AIs we accept (max data length). */
const VARIABLE: Record<string, number> = {
  '10': 20, '21': 20, '22': 20, '30': 8, '37': 8, '240': 30, '241': 30, '250': 30, '251': 30,
  '253': 30, '254': 20, '400': 30, '401': 30, '402': 17, '403': 30, '420': 20, '421': 12,
  '422': 3, '7003': 10, '8008': 12,
};

function readAi(s: string, i: number): { ai: string; fixed?: number; max?: number } | null {
  const two = s.slice(i, i + 2);
  if (FIXED[two] !== undefined) return { ai: two, fixed: FIXED[two] };
  if (VARIABLE[two] !== undefined) return { ai: two, max: VARIABLE[two] };
  // 310n–369n: 4-digit measure AIs, always 6 data digits
  if (/^3[1-6]\d\d$/.test(s.slice(i, i + 4))) return { ai: s.slice(i, i + 4), fixed: 6 };
  const three = s.slice(i, i + 3);
  if (VARIABLE[three] !== undefined) return { ai: three, max: VARIABLE[three] };
  if (/^41[0-7]$/.test(three)) return { ai: three, fixed: 13 };
  const four = s.slice(i, i + 4);
  if (VARIABLE[four] !== undefined) return { ai: four, max: VARIABLE[four] };
  return null;
}

/**
 * GS1 date YYMMDD. DD = 00 means "last day of the month".
 * Century rule (GS1 General Specifications 7.12): the year lies within −49…+50 of `today`.
 */
export function parseGs1Date(v: string, today: ISODate): ISODate | null {
  if (!/^\d{6}$/.test(v)) return null;
  const yy = Number(v.slice(0, 2));
  const mm = Number(v.slice(2, 4));
  const dd = Number(v.slice(4, 6));
  const cur = parseISO(today).y;
  const curCentury = Math.floor(cur / 100) * 100;
  const diff = yy - (cur % 100);
  let year = curCentury + yy;
  if (diff >= 51) year -= 100;
  else if (diff <= -50) year += 100;
  if (mm < 1 || mm > 12) return null;
  return fromParts(year, mm, dd === 0 ? daysInMonth(year, mm) : dd);
}

function emptyResult(): Gs1Result {
  return { isGs1: false, gtin: null, expiryDate: null, bestBeforeDate: null, batch: null, productionDate: null, elements: {}, errors: [] };
}

function interpret(res: Gs1Result, today: ISODate): Gs1Result {
  const e = res.elements;
  if (e['01']) res.gtin = e['01'];
  if (e['10']) res.batch = e['10'];
  for (const [ai, key] of [['17', 'expiryDate'], ['15', 'bestBeforeDate'], ['11', 'productionDate']] as const) {
    if (e[ai] === undefined) continue;
    const d = parseGs1Date(e[ai], today);
    if (d) res[key] = d;
    else res.errors.push(`Invalid date in AI ${ai}: ${e[ai]}`);
  }
  res.isGs1 = Object.keys(e).length > 0;
  return res;
}

/** Parses an element string such as "]d2010123456789012817270131" or "(01)…(17)270131(10)ABC". */
export function parseGs1(input: string, today: ISODate): Gs1Result {
  const res = emptyResult();
  let s = input.trim();

  if (/^https?:\/\//i.test(s)) return parseDigitalLink(s, today);

  // Human-readable form with parentheses
  if (s.startsWith('(')) {
    for (const m of s.matchAll(/\((\d{2,4})\)([^(]*)/g)) res.elements[m[1]] = m[2].trim();
    return interpret(res, today);
  }

  // Symbology identifiers: ]C1 (GS1-128), ]d2 (DataMatrix), ]Q3 (QR), ]e0 (DataBar)
  const symbology = /^\](C1|d2|Q3|e0|J1)/.exec(s);
  if (symbology) s = s.slice(3);
  else if (s.startsWith(GS)) s = s.slice(1);
  else if (!/^(01|02|00)\d/.test(s)) return res; // not recognisably GS1

  let i = 0;
  while (i < s.length) {
    if (s[i] === GS) { i++; continue; }
    const def = readAi(s, i);
    if (!def) {
      res.errors.push(`Unknown AI at position ${i}`);
      break;
    }
    i += def.ai.length;
    if (def.fixed !== undefined) {
      const v = s.slice(i, i + def.fixed);
      if (v.length !== def.fixed) {
        res.errors.push(`Truncated AI ${def.ai}`);
        break;
      }
      res.elements[def.ai] = v;
      i += def.fixed;
    } else {
      const end = s.indexOf(GS, i);
      const stop = end === -1 ? s.length : end;
      res.elements[def.ai] = s.slice(i, Math.min(stop, i + (def.max ?? 30)));
      i = stop;
    }
  }
  if (res.elements['01'] && !/^\d{14}$/.test(res.elements['01'])) res.errors.push('Invalid GTIN');
  return interpret(res, today);
}

/** GS1 Digital Link: https://id.gs1.org/01/09501101530003/10/ABC?17=270131 */
export function parseDigitalLink(url: string, today: ISODate): Gs1Result {
  const res = emptyResult();
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return res;
  }
  const parts = u.pathname.split('/').filter(Boolean);
  const start = parts.findIndex((p, idx) => /^(01|00|414|8004)$/.test(p) && idx + 1 < parts.length);
  if (start === -1) return res;
  for (let i = start; i + 1 < parts.length; i += 2) {
    res.elements[parts[i]] = decodeURIComponent(parts[i + 1]);
  }
  u.searchParams.forEach((value, key) => {
    if (/^\d{2,4}$/.test(key)) res.elements[key] = value;
  });
  if (res.elements['01'] && res.elements['01'].length < 14) res.elements['01'] = res.elements['01'].padStart(14, '0');
  return interpret(res, today);
}

/** True when a scanned payload looks like it may carry GS1 data worth parsing. */
export function looksLikeGs1(data: string): boolean {
  return /^\]/.test(data) || data.includes(GS) || data.startsWith('(01)') || /^(01)\d{14}.+/.test(data) || /\/01\/\d{8,14}/.test(data);
}
