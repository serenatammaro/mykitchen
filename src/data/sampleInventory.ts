/**
 * Clearly-labelled SAMPLE food for testing the dashboard, expiry groups and recipe suggestions.
 * Loaded only when the user taps "Load sample food" in Settings. Every item has "SAMPLE" in its notes.
 */
import { addDays } from '@/domain/dates';
import type { DateType, FoodCategory, ISODate, LocationKind, Unit } from '@/domain/types';

interface Sample {
  it: string;
  en: string;
  category: FoodCategory;
  location: LocationKind;
  quantity: number;
  unit: Unit;
  packageSize?: string;
  days: number | null;
  dateType: DateType;
  opened?: boolean;
}

const SAMPLES: Sample[] = [
  { it: 'Mozzarella', en: 'Mozzarella', category: 'dairy', location: 'fridge', quantity: 250, unit: 'g', days: 1, dateType: 'use_by' },
  { it: 'Pomodori', en: 'Tomatoes', category: 'vegetables', location: 'fridge', quantity: 500, unit: 'g', days: 3, dateType: 'estimated' },
  { it: 'Uova', en: 'Eggs', category: 'eggs', location: 'fridge', quantity: 6, unit: 'pcs', days: 12, dateType: 'best_before' },
  { it: 'Zucchine', en: 'Courgettes', category: 'vegetables', location: 'fridge', quantity: 400, unit: 'g', days: 4, dateType: 'estimated' },
  { it: 'Salmone', en: 'Salmon', category: 'fish', location: 'fridge', quantity: 300, unit: 'g', days: 0, dateType: 'use_by' },
  { it: 'Spinaci', en: 'Spinach', category: 'vegetables', location: 'fridge', quantity: 200, unit: 'g', days: -1, dateType: 'best_before' },
  { it: 'Yogurt bianco', en: 'Plain yoghurt', category: 'dairy', location: 'fridge', quantity: 2, unit: 'pcs', packageSize: '125 g', days: 6, dateType: 'use_by' },
  { it: 'Parmigiano Reggiano', en: 'Parmesan', category: 'dairy', location: 'fridge', quantity: 200, unit: 'g', days: 40, dateType: 'best_before', opened: true },
  { it: 'Piselli surgelati', en: 'Frozen peas', category: 'frozen', location: 'freezer', quantity: 1, unit: 'pack', packageSize: '450 g', days: 180, dateType: 'best_before' },
  { it: 'Spaghetti', en: 'Spaghetti', category: 'grains', location: 'pantry', quantity: 1, unit: 'pack', packageSize: '500 g', days: 300, dateType: 'best_before' },
  { it: 'Pomodori pelati', en: 'Tinned tomatoes', category: 'canned', location: 'pantry', quantity: 2, unit: 'can', packageSize: '400 g', days: 500, dateType: 'best_before' },
  { it: 'Ceci', en: 'Chickpeas', category: 'canned', location: 'pantry', quantity: 1, unit: 'can', packageSize: '400 g', days: 400, dateType: 'best_before' },
  { it: 'Aglio', en: 'Garlic', category: 'vegetables', location: 'pantry', quantity: 4, unit: 'pcs', days: null, dateType: 'unknown' },
  { it: 'Sale grosso', en: 'Coarse salt', category: 'condiments', location: 'pantry', quantity: 1, unit: 'pack', days: null, dateType: 'none' },
];

export function sampleItems(lang: 'it' | 'en', today: ISODate) {
  return SAMPLES.map((s) => ({
    name: s[lang],
    category: s.category,
    location: s.location,
    quantity: s.quantity,
    unit: s.unit,
    packageSize: s.packageSize ?? null,
    expiryDate: s.days === null ? null : addDays(today, s.days),
    dateType: s.dateType,
    opened: !!s.opened,
    notes: lang === 'it' ? 'ESEMPIO' : 'SAMPLE',
  }));
}
