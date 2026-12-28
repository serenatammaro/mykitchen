import { diffDays } from './dates';
import type { DateType, ISODate } from './types';

export type ExpiryGroup = 'expired' | 'today' | 'tomorrow' | 'within3' | 'within7' | 'later' | 'unknown' | 'none';

export const EXPIRY_GROUP_ORDER: ExpiryGroup[] = ['expired', 'today', 'tomorrow', 'within3', 'within7', 'later', 'unknown', 'none'];

export interface Datable {
  expiryDate: ISODate | null;
  dateType: DateType;
}

export function daysLeft(item: Datable, today: ISODate): number | null {
  if (!item.expiryDate || item.dateType === 'none') return null;
  return diffDays(today, item.expiryDate);
}

export function expiryGroup(item: Datable, today: ISODate): ExpiryGroup {
  if (item.dateType === 'none') return 'none';
  const d = daysLeft(item, today);
  if (d === null) return 'unknown';
  if (d < 0) return 'expired';
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d <= 3) return 'within3';
  if (d <= 7) return 'within7';
  return 'later';
}

/**
 * Safety level used for labels and recommendations.
 * - 'do_not_use': past a use-by date. Never suggested.
 * - 'check': past a best-before or estimated date. Only shown after explicit review.
 * - 'ok': not past its date (or no date applicable).
 * - 'unknown': no date known.
 */
export type SafetyLevel = 'do_not_use' | 'check' | 'ok' | 'unknown';

export function safetyLevel(item: Datable, today: ISODate): SafetyLevel {
  if (item.dateType === 'none') return 'ok';
  const d = daysLeft(item, today);
  if (d === null) return 'unknown';
  if (d >= 0) return 'ok';
  return item.dateType === 'use_by' ? 'do_not_use' : 'check';
}

/** Urgency weight for "use these first" ranking: higher = sooner. */
export function urgency(item: Datable, today: ISODate): number {
  switch (expiryGroup(item, today)) {
    case 'today':
      return 20;
    case 'tomorrow':
      return 15;
    case 'within3':
      return 10;
    case 'within7':
      return 5;
    default:
      return 0;
  }
}

/** Sort comparator: earliest expiry first, unknown dates last. */
export function byExpiry(a: Datable, b: Datable): number {
  const ka = a.expiryDate && a.dateType !== 'none' ? a.expiryDate : '9999-12-31';
  const kb = b.expiryDate && b.dateType !== 'none' ? b.expiryDate : '9999-12-31';
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}
