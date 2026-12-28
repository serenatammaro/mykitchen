import { analyseBarcode, expandUpcE, hasValidCheckDigit } from '../barcode';
import { addDays, diffDays, extractDates } from '../dates';
import { byExpiry, expiryGroup, safetyLevel } from '../expiry';
import { looksLikeGs1, parseGs1, parseGs1Date } from '../gs1';

const today = '2026-12-28'; // a Monday

describe('barcode', () => {
  it('validates EAN-13 check digits', () => {
    expect(hasValidCheckDigit('8001505005707')).toBe(true);
    expect(hasValidCheckDigit('8001505005708')).toBe(false);
  });
  it('classifies EAN-13, EAN-8, UPC-A and GTIN-14', () => {
    expect(analyseBarcode('8001505005707')).toMatchObject({ kind: 'EAN-13', valid: true, lookupCode: '8001505005707' });
    expect(analyseBarcode('96385074')).toMatchObject({ kind: 'EAN-8', valid: true });
    expect(analyseBarcode('036000291452')).toMatchObject({ kind: 'UPC-A', valid: true, lookupCode: '0036000291452' });
    expect(analyseBarcode('08001505005707')).toMatchObject({ kind: 'GTIN-14', valid: true, lookupCode: '8001505005707' });
  });
  it('expands UPC-E using the scanner type hint', () => {
    expect(expandUpcE('04252614')).toBe('042100005264');
    expect(analyseBarcode('04252614', 'upc_e')).toMatchObject({ kind: 'UPC-E', valid: true, lookupCode: '0042100005264' });
  });
  it('rejects non-numeric or wrong-length codes', () => {
    expect(analyseBarcode('ABC123').valid).toBe(false);
    expect(analyseBarcode('12345').valid).toBe(false);
  });
});

describe('GS1', () => {
  it('parses dates with the century rule and DD=00', () => {
    expect(parseGs1Date('270131', today)).toBe('2027-01-31');
    expect(parseGs1Date('270200', today)).toBe('2027-02-28');
    expect(parseGs1Date('271301', today)).toBeNull();
    expect(parseGs1Date('990101', today)).toBe('1999-01-01');
  });
  it('extracts AI 01, 17, 10 from a DataMatrix element string with GS separators', () => {
    const r = parseGs1(']d2010800150500570717270131' + '10LOT42\u001d' + '11261201', today);
    expect(r.isGs1).toBe(true);
    expect(r.gtin).toBe('08001505005707');
    expect(r.expiryDate).toBe('2027-01-31');
    expect(r.batch).toBe('LOT42');
    expect(r.productionDate).toBe('2026-12-01');
    expect(r.errors).toEqual([]);
  });
  it('extracts AI 15 best-before from human-readable form', () => {
    const r = parseGs1('(01)08001505005707(15)270615(10)A1', today);
    expect(r.bestBeforeDate).toBe('2027-06-15');
    expect(r.expiryDate).toBeNull();
    expect(r.batch).toBe('A1');
  });
  it('reports invalid dates instead of using them', () => {
    const r = parseGs1('(01)08001505005707(17)271345', today);
    expect(r.expiryDate).toBeNull();
    expect(r.errors.length).toBe(1);
  });
  it('parses GS1 Digital Link URLs', () => {
    const r = parseGs1('https://id.gs1.org/01/08001505005707/10/ABC?17=270131', today);
    expect(r.gtin).toBe('08001505005707');
    expect(r.batch).toBe('ABC');
    expect(r.expiryDate).toBe('2027-01-31');
  });
  it('ignores plain EAN-13 and non-GS1 QR codes', () => {
    expect(parseGs1('8001505005707', today).isGs1).toBe(false);
    expect(looksLikeGs1('8001505005707')).toBe(false);
    expect(looksLikeGs1('hello world')).toBe(false);
    expect(looksLikeGs1('010800150500570717270131')).toBe(true);
  });
});

describe('expiry date extraction', () => {
  const dates = (s: string) => extractDates(s, { today }).map((c) => c.date);

  it('reads common European numeric formats', () => {
    expect(dates('Da consumarsi entro 15/01/2027')).toEqual(['2027-01-15']);
    expect(dates('EXP 15/01/27')).toEqual(['2027-01-15']);
    expect(dates('15-01-2027')).toEqual(['2027-01-15']);
    expect(dates('15.01.2027 L2345')).toEqual(['2027-01-15']);
  });
  it('reads month/year as end of month', () => {
    const [c] = extractDates('TMC 03/2027', { today });
    expect(c.date).toBe('2027-03-31');
    expect(c.precision).toBe('month');
  });
  it('reads written month names in Italian and English', () => {
    expect(dates('15 GEN 2027')).toEqual(['2027-01-15']);
    expect(dates('15 gennaio 2027')).toEqual(['2027-01-15']);
    expect(dates('best before 3 March 2027')).toEqual(['2027-03-03']);
    expect(dates('January 15, 2027')).toEqual(['2027-01-15']);
    expect(dates('gennaio 2027')).toEqual(['2027-01-31']);
  });
  it('infers the nearest future year when no year is printed, and says so', () => {
    const [c] = extractDates('15 gennaio', { today });
    expect(c.date).toBe('2027-01-15');
    expect(c.yearInferred).toBe(true);
  });
  it('flags day/month ambiguity and offers the alternative', () => {
    const [c] = extractDates('05/06/2027', { today });
    expect(c.date).toBe('2027-06-05');
    expect(c.ambiguous).toBe(true);
    expect(c.alternative).toBe('2027-05-06');
    expect(extractDates('25/06/2027', { today })[0].ambiguous).toBe(false);
  });
  it('returns several candidates when several dates are printed', () => {
    expect(dates('PROD 01/12/2026 EXP 15/01/2027')).toEqual(['2026-12-01', '2027-01-15']);
  });
  it('rejects impossible and implausible dates and never invents one', () => {
    expect(dates('31/02/2027')).toEqual([]);
    expect(dates('Lotto 12345')).toEqual([]);
    expect(dates('1.5 kg')).toEqual([]);
    expect(dates('15/01/1990')).toEqual([]);
  });
});

describe('expiry groups', () => {
  const item = (offset: number | null, dateType: any = 'use_by') => ({
    expiryDate: offset === null ? null : addDays(today, offset),
    dateType,
  });
  it('groups by days left', () => {
    expect(expiryGroup(item(-1), today)).toBe('expired');
    expect(expiryGroup(item(0), today)).toBe('today');
    expect(expiryGroup(item(1), today)).toBe('tomorrow');
    expect(expiryGroup(item(3), today)).toBe('within3');
    expect(expiryGroup(item(7), today)).toBe('within7');
    expect(expiryGroup(item(8), today)).toBe('later');
    expect(expiryGroup(item(null, 'unknown'), today)).toBe('unknown');
    expect(expiryGroup(item(null, 'none'), today)).toBe('none');
  });
  it('distinguishes past use-by from past best-before', () => {
    expect(safetyLevel(item(-1, 'use_by'), today)).toBe('do_not_use');
    expect(safetyLevel(item(-1, 'best_before'), today)).toBe('check');
    expect(safetyLevel(item(2, 'best_before'), today)).toBe('ok');
    expect(safetyLevel(item(null, 'unknown'), today)).toBe('unknown');
  });
  it('sorts earliest first with unknown dates last', () => {
    const list = [item(null, 'unknown'), item(5), item(-2)].sort(byExpiry);
    expect(list.map((i) => i.expiryDate)).toEqual([addDays(today, -2), addDays(today, 5), null]);
  });
  it('diffDays crosses year boundaries', () => {
    expect(diffDays('2026-12-31', '2027-01-01')).toBe(1);
  });
});
