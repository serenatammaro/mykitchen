export type GtinKind = 'EAN-8' | 'UPC-E' | 'UPC-A' | 'EAN-13' | 'GTIN-14';

export interface BarcodeInfo {
  /** Digits as scanned (whitespace removed). */
  raw: string;
  kind: GtinKind | null;
  valid: boolean;
  /** Code to use for product lookups (EAN-13 where possible). */
  lookupCode: string | null;
}

/** GS1 mod-10 check digit over all digits except the last. */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

export function hasValidCheckDigit(code: string): boolean {
  if (!/^\d{8,14}$/.test(code)) return false;
  return gs1CheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/** Expands a UPC-E (8 digits incl. number system and check digit) to UPC-A. */
export function expandUpcE(upce: string): string | null {
  if (!/^[01]\d{7}$/.test(upce)) return null;
  const ns = upce[0];
  const d = upce.slice(1, 7);
  const check = upce[7];
  const last = d[5];
  let body: string;
  if ('012'.includes(last)) body = `${d[0]}${d[1]}${last}0000${d[2]}${d[3]}${d[4]}`;
  else if (last === '3') body = `${d[0]}${d[1]}${d[2]}00000${d[3]}${d[4]}`;
  else if (last === '4') body = `${d[0]}${d[1]}${d[2]}${d[3]}00000${d[4]}`;
  else body = `${d[0]}${d[1]}${d[2]}${d[3]}${d[4]}0000${last}`;
  return `${ns}${body}${check}`;
}

/**
 * Classifies and validates a retail barcode. `typeHint` is the symbology reported by the
 * scanner (e.g. 'upc_e'), needed because 8-digit codes can be EAN-8 or UPC-E.
 */
export function analyseBarcode(input: string, typeHint?: string): BarcodeInfo {
  const raw = input.replace(/\s+/g, '');
  const none: BarcodeInfo = { raw, kind: null, valid: false, lookupCode: null };
  if (!/^\d+$/.test(raw)) return none;

  if (raw.length === 8 && typeHint?.toLowerCase().includes('upc')) {
    const upca = expandUpcE(raw);
    const valid = !!upca && hasValidCheckDigit(upca);
    return { raw, kind: 'UPC-E', valid, lookupCode: valid ? `0${upca}` : null };
  }
  switch (raw.length) {
    case 8: {
      const valid = hasValidCheckDigit(raw);
      return { raw, kind: 'EAN-8', valid, lookupCode: valid ? raw : null };
    }
    case 12: {
      const valid = hasValidCheckDigit(raw);
      return { raw, kind: 'UPC-A', valid, lookupCode: valid ? `0${raw}` : null };
    }
    case 13: {
      const valid = hasValidCheckDigit(raw);
      return { raw, kind: 'EAN-13', valid, lookupCode: valid ? raw : null };
    }
    case 14: {
      const valid = hasValidCheckDigit(raw);
      // A GTIN-14 starting with 0 is an EAN-13 padded with a leading zero.
      const lookup = valid ? (raw.startsWith('0') ? raw.slice(1) : raw) : null;
      return { raw, kind: 'GTIN-14', valid, lookupCode: lookup };
    }
    default:
      return none;
  }
}
