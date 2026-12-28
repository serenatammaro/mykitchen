/**
 * Natural-language quick-add parser (Italian + English).
 *
 * Shared by the typed quick-add field (Phase 1) and voice transcripts (Phase 2).
 * Deterministic and rule-based. It never invents an expiry date: if no date is spoken, the draft
 * has no date and is flagged so the UI asks for one. Everything it returns must be reviewed by
 * the user before saving.
 */
import { addDays, extractDates, nearestFutureDayOfMonth, weekday } from './dates';
import type { DateType, ISODate, LocationKind, Unit } from './types';

export type DraftField = 'name' | 'quantity' | 'expiry' | 'location';
export type FlagReason = 'missing' | 'assumed' | 'inferred' | 'ambiguous';

export interface DraftFlag {
  field: DraftField;
  reason: FlagReason;
}

export interface QuickAddDraft {
  /** The part of the sentence this draft was built from. */
  raw: string;
  name: string;
  quantity: number;
  unit: Unit;
  location: LocationKind | null;
  expiryDate: ISODate | null;
  dateType: DateType;
  opened: boolean;
  flags: DraftFlag[];
}

export interface QuickAddOptions {
  today: ISODate;
}

// ---------- vocabulary ----------

const NUMBER_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, "un'": 1, a: 1, an: 1, one: 1,
  due: 2, two: 2, tre: 3, three: 3, quattro: 4, four: 4, cinque: 5, five: 5, sei: 6, six: 6,
  sette: 7, seven: 7, otto: 8, eight: 8, nove: 9, nine: 9, dieci: 10, ten: 10,
  undici: 11, eleven: 11, dodici: 12, twelve: 12, venti: 20, twenty: 20,
};

/** Multi-word quantity expressions, checked before single words. */
const QTY_PHRASES: [RegExp, number][] = [
  [/^(?:mezza dozzina(?: di)?|half a dozen)\b/, 6],
  [/^(?:una dozzina(?: di)?|a dozen)\b/, 12],
  [/^(?:un paio(?: di)?|a couple(?: of)?|a pair of)\b/, 2],
  [/^(?:mezzo|mezza|half an?|half)\b/, 0.5],
];

const UNIT_WORDS: [RegExp, Unit, number][] = [
  // [pattern, unit, multiplier]
  [/^(?:etti|etto|hg)\b/, 'g', 100],
  [/^(?:kg|chilogrammi|chilogrammo|chili|chilo|kili|kilo|kilos|kilograms?|kilogrammes?)\b/, 'kg', 1],
  [/^(?:g|gr|grammi|grammo|grams?|grammes?)\b/, 'g', 1],
  [/^(?:ml|millilitri|millilitro|millilit(?:re|er)s?)\b/, 'ml', 1],
  [/^(?:cl|centilitri|centilitro)\b/, 'ml', 10],
  [/^(?:l|lt|litri|litro|lit(?:re|er)s?)\b/, 'l', 1],
  [/^(?:pezzi|pezzo|pz|pieces?|pcs)\b/, 'pcs', 1],
  [/^(?:confezioni|confezione|pacchi|pacco|pacchetti|pacchetto|packs?|packets?|packages?)\b/, 'pack', 1],
  [/^(?:vasetti|vasetto|vasi|vaso|barattoli|barattolo|jars?|pots?)\b/, 'jar', 1],
  [/^(?:lattine|lattina|scatolette|scatoletta|cans?|tins?)\b/, 'can', 1],
  [/^(?:bottiglie|bottiglia|bottles?)\b/, 'bottle', 1],
];

const UNIT_ALT =
  'etti|etto|hg|kg|chili|chilo|kili|kilo|kilos|kilograms?|g|gr|grammi|grammo|grams?|ml|millilitri|cl|l|lt|litri|litro|litres?|liters?|' +
  'pezzi|pezzo|pz|pieces?|confezioni|confezione|pacchi|pacco|pacchetti|packs?|packets?|vasetti|vasetto|barattoli|barattolo|jars?|' +
  'lattine|lattina|scatolette|cans?|tins?|bottiglie|bottiglia|bottles?';

const NUM_ALT = `\\d+(?:[.,]\\d+)?|${Object.keys(NUMBER_WORDS).filter((w) => w.length > 2).join('|')}|mezzo|mezza|half|un paio|a couple|una dozzina|a dozen`;

const LOCATIONS: [RegExp, LocationKind][] = [
  [/(?:\b(?:in|nel|nella|nello|into|in the|to the|dentro il)\s+)?\b(?:frigorifero|frigo|fridge|refrigerator)\b/, 'fridge'],
  [/(?:\b(?:in|nel|nella|nello|into|in the|to the|dentro il)\s+)?\b(?:freezer|congelatore|surgelatore)\b/, 'freezer'],
  [/(?:\b(?:in|nel|nella|nello|into|in the|to the|dentro la)\s+)?\b(?:dispensa|pantry|cupboard|credenza)\b/, 'pantry'],
];

const BEST_BEFORE = /\b(?:da consumarsi preferibilmente entro(?: il| la| fine)?|preferibilmente entro(?: il| fine)?|best before(?: end(?: of)?)?|tmc)\s*$/;
const USE_BY = /\b(?:da consumarsi entro(?: il)?|use by(?: the)?)\s*$/;
const GENERIC_MARKER =
  /\b(?:scade(?: il)?|scadono(?: il)?|scadenza(?: il)?|in scadenza(?: il)?|consumare entro(?: il)?|mangiare entro(?: il)?|entro(?: il)?|expires?(?: on)?|expiry(?: date)?|exp|eat by|by|on)\s*$/;

const WEEKDAYS: [RegExp, number][] = [
  // (?![a-zà-ù]) instead of \b: "ì" is not a regex word character
  [/\b(?:domenica|sunday)(?![a-zà-ù])/, 0],
  [/\b(?:luned[iì]|monday)(?![a-zà-ù])/, 1],
  [/\b(?:marted[iì]|tuesday)(?![a-zà-ù])/, 2],
  [/\b(?:mercoled[iì]|wednesday)(?![a-zà-ù])/, 3],
  [/\b(?:gioved[iì]|thursday)(?![a-zà-ù])/, 4],
  [/\b(?:venerd[iì]|friday)(?![a-zà-ù])/, 5],
  [/\b(?:sabato|saturday)(?![a-zà-ù])/, 6],
];

const LEADING_FILLER = /^(?:(?:ho comprato|ho preso|aggiungi|metti|i bought|add|put|del|della|dello|dei|delle|degli|di|d'|some|of|the|il|lo|la|i|gli|le|l')\s+|l')+/;
const TRAILING_FILLER = /\s+(?:e|ed|and|poi|plus|di|of|in|nel|nella|the|il|la)$/;

function toNumber(s: string): number | null {
  const n = Number(s.replace(',', '.'));
  if (!Number.isNaN(n)) return n;
  return NUMBER_WORDS[s] ?? null;
}

// ---------- date extraction for one segment ----------

interface FoundDate {
  date: ISODate;
  start: number;
  end: number;
  reason: FlagReason | null;
}

function findDate(s: string, today: ISODate): FoundDate | null {
  const rel: [RegExp, (m: RegExpMatchArray) => number | null][] = [
    [/\b(?:dopodomani|day after tomorrow)\b/, () => 2],
    [/\b(?:oggi|today)\b/, () => 0],
    [/\b(?:domani|tomorrow)\b/, () => 1],
    [new RegExp(`\\b(?:tra|fra|in|entro)\\s+(${NUM_ALT}|un|una|a|one)\\s+(giorni|giorno|days?|settimane|settimana|weeks?)\\b`), (m) => {
      const n = toNumber(m[1]);
      if (n === null) return null;
      return /sett|week/.test(m[2]) ? n * 7 : n;
    }],
  ];
  for (const [re, fn] of rel) {
    const m = re.exec(s);
    if (m) {
      const days = fn(m);
      if (days !== null) return { date: addDays(today, days), start: m.index, end: m.index + m[0].length, reason: null };
    }
  }

  const explicit = extractDates(s, { today });
  if (explicit.length) {
    const c = explicit[0];
    const start = s.indexOf(c.raw);
    return {
      date: c.date,
      start,
      end: start + c.raw.length,
      reason: c.ambiguous || explicit.length > 1 ? 'ambiguous' : c.yearInferred ? 'inferred' : null,
    };
  }

  for (const [re, wd] of WEEKDAYS) {
    const m = re.exec(s);
    if (!m) continue;
    let delta = (wd - weekday(today) + 7) % 7;
    if (delta === 0) delta = 7; // "giovedì" said on a Thursday means next week
    const prefix = /(?:\b(?:prossimo|prossima|next|this|questo|questa)\s+)$/.exec(s.slice(0, m.index));
    const start = prefix ? m.index - prefix[0].length : m.index;
    return { date: addDays(today, delta), start, end: m.index + m[0].length, reason: 'inferred' };
  }

  const dom = /\b(?:il|the)\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?:\w))/.exec(s) ?? /\bthe\s+(\d{1,2})(?:st|nd|rd|th)\b/.exec(s);
  if (dom) {
    const d = nearestFutureDayOfMonth(today, Number(dom[1]));
    if (d) return { date: d, start: dom.index, end: dom.index + dom[0].length, reason: 'inferred' };
  }
  return null;
}

// ---------- segment parsing ----------

interface Parsed {
  raw: string;
  name: string;
  quantity: number | null;
  unit: Unit | null;
  location: LocationKind | null;
  expiryDate: ISODate | null;
  dateType: DateType | null;
  opened: boolean;
  dateReason: FlagReason | null;
}

function cut(s: string, start: number, end: number): string {
  return `${s.slice(0, start)} ${s.slice(end)}`;
}

function parseSegment(rawSegment: string, today: ISODate): Parsed {
  let s = ` ${rawSegment.toLowerCase().replace(/\s+/g, ' ').trim()} `;
  const out: Parsed = {
    raw: rawSegment.trim(), name: '', quantity: null, unit: null, location: null,
    expiryDate: null, dateType: null, opened: false, dateReason: null,
  };

  // Date and date-type qualifier
  const found = findDate(s, today);
  if (found) {
    let start = found.start;
    const before = s.slice(0, start);
    let type: DateType = 'estimated';
    const bb = BEST_BEFORE.exec(before);
    const ub = USE_BY.exec(before);
    const gen = GENERIC_MARKER.exec(before);
    if (bb) { type = 'best_before'; start = bb.index; }
    else if (ub) { type = 'use_by'; start = ub.index; }
    else if (gen) { start = gen.index; }
    out.expiryDate = found.date;
    out.dateType = type;
    out.dateReason = found.reason;
    s = cut(s, start, found.end);
  }

  // Location
  for (const [re, kind] of LOCATIONS) {
    const m = re.exec(s);
    if (m) {
      out.location = kind;
      s = cut(s, m.index, m.index + m[0].length);
      break;
    }
  }

  // Opened
  const op = /\b(?:gi[aà]\s+)?(?:aperto|aperta|aperti|aperte|opened|open)\b/.exec(s);
  if (op) {
    out.opened = true;
    s = cut(s, op.index, op.index + op[0].length);
  }

  s = s.replace(/\s+/g, ' ').trim().replace(LEADING_FILLER, '');

  // Quantity at the start: "2 yogurt", "500g pasta", "mezzo chilo di macinato", "due etti di prosciutto"
  let qty: number | null = null;
  let mult = 1;
  let unit: Unit | null = null;
  let rest = s;
  for (const [re, n] of QTY_PHRASES) {
    const m = re.exec(rest);
    if (m) { qty = n; rest = rest.slice(m[0].length).trim(); break; }
  }
  if (qty === null) {
    const m = /^(\d+(?:[.,]\d+)?)\s*/.exec(rest) ?? /^([a-z']+)\s+/.exec(rest);
    if (m) {
      const n = toNumber(m[1]);
      const after = rest.slice(m[0].length);
      // Articles ("a", "un") only count as 1 when followed by a unit, not before the product name.
      const isArticle = ['a', 'an', 'un', 'uno', 'una', "un'"].includes(m[1]);
      if (n !== null && (!isArticle || UNIT_WORDS.some(([re]) => re.test(after)))) {
        qty = n;
        rest = after;
      }
    }
  }
  if (qty !== null) {
    rest = rest.replace(/^(?:a|an)\s+/, ''); // "half a kilo"
    for (const [re, u, k] of UNIT_WORDS) {
      const m = re.exec(rest);
      if (m) { unit = u; mult = k; rest = rest.slice(m[0].length).trim(); break; }
    }
    rest = rest.replace(/^(?:di|d'|of)\s*/, '');
  } else {
    // Quantity at the end: "pasta 500 g", "latte 2 litri"
    const m = new RegExp(`\\s(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_ALT})$`).exec(` ${rest}`);
    if (m) {
      qty = toNumber(m[1]);
      for (const [re, u, k] of UNIT_WORDS) if (re.test(m[2])) { unit = u; mult = k; break; }
      rest = ` ${rest}`.slice(0, m.index).trim();
    }
  }
  if (qty !== null) {
    out.quantity = Math.round(qty * mult * 1000) / 1000;
    out.unit = unit ?? 'pcs';
  }

  out.name = rest.replace(LEADING_FILLER, '').replace(TRAILING_FILLER, '').replace(/[.:;!?]+$/, '').replace(/\s+/g, ' ').trim();
  return out;
}

function hasAttributes(p: Parsed): boolean {
  return p.expiryDate !== null || p.location !== null || p.opened || p.quantity !== null;
}

/** Splits a sentence into item segments: commas / semicolons / colons / new lines, and "e"/"and" before a quantity. */
export function splitSegments(text: string): string[] {
  const andBeforeQty = new RegExp(`\\s+(?:e|ed|and|poi|plus)\\s+(?=(?:${NUM_ALT})\\b)`, 'gi');
  return text
    .split(/[,;:\n]+/)
    .flatMap((part) => part.split(andBeforeQty))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseQuickAdd(text: string, opts: QuickAddOptions): QuickAddDraft[] {
  const segments = splitSegments(text).map((s) => parseSegment(s, opts.today));
  const items: Parsed[] = [];
  const leading: Parsed[] = [];

  for (const seg of segments) {
    if (seg.name) {
      items.push(seg);
    } else if (items.length) {
      // Attribute-only segment ("…, scadenza 15 gennaio, in frigo"): belongs to the previous item.
      const prev = items[items.length - 1];
      prev.raw = `${prev.raw}, ${seg.raw}`;
      if (!prev.expiryDate && seg.expiryDate) { prev.expiryDate = seg.expiryDate; prev.dateType = seg.dateType; prev.dateReason = seg.dateReason; }
      if (!prev.location && seg.location) prev.location = seg.location;
      if (seg.opened) prev.opened = true;
      if (prev.quantity === null && seg.quantity !== null) { prev.quantity = seg.quantity; prev.unit = seg.unit; }
    } else if (hasAttributes(seg)) {
      leading.push(seg); // "In frigo: latte e burro" — applies to every item
    }
  }

  // A single location said once at the very end ("…, latte e burro in frigo") applies to all items.
  const withLocation = items.filter((i) => i.location);
  const propagatedLocation =
    items.length > 1 && withLocation.length === 1 && withLocation[0] === items[items.length - 1] ? withLocation[0].location : null;
  const leadLocation = leading.find((l) => l.location)?.location ?? null;
  const leadDate = leading.find((l) => l.expiryDate);

  return items.map((p) => {
    const flags: DraftFlag[] = [];
    let location = p.location;
    if (!location && (leadLocation || propagatedLocation)) location = leadLocation ?? propagatedLocation;
    if (!location) flags.push({ field: 'location', reason: 'missing' });
    else if (!p.location && !leadLocation) flags.push({ field: 'location', reason: 'assumed' });

    let expiryDate = p.expiryDate;
    let dateType: DateType = p.dateType ?? 'unknown';
    let dateReason = p.dateReason;
    if (!expiryDate && leadDate) {
      expiryDate = leadDate.expiryDate;
      dateType = leadDate.dateType ?? 'estimated';
      dateReason = leadDate.dateReason;
    }
    if (!expiryDate) flags.push({ field: 'expiry', reason: 'missing' });
    else if (dateReason) flags.push({ field: 'expiry', reason: dateReason });

    if (p.quantity === null) flags.push({ field: 'quantity', reason: 'assumed' });

    return {
      raw: p.raw,
      name: p.name ? p.name[0].toUpperCase() + p.name.slice(1) : '',
      quantity: p.quantity ?? 1,
      unit: p.unit ?? 'pcs',
      location,
      expiryDate,
      dateType: expiryDate ? dateType : 'unknown',
      opened: p.opened,
      flags,
    };
  });
}
