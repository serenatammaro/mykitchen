import { useColorScheme } from 'react-native';

import { BRAND } from '@/config/branding';
import type { ExpiryGroup, SafetyLevel } from '@/domain/expiry';

export interface Theme {
  dark: boolean;
  bg: string;
  card: string;
  text: string;
  muted: string;
  border: string;
  primary: string;
  onPrimary: string;
  accent: string;
  danger: string;
  warning: string;
  ok: string;
  chip: string;
  chipActive: string;
  badge: string;
}

const light: Theme = {
  dark: false,
  bg: '#F6F7F4',
  card: '#FFFFFF',
  text: '#1C2420',
  muted: '#5F6B64',
  border: '#E1E5E0',
  primary: BRAND.colors.primary,
  onPrimary: '#FFFFFF',
  accent: BRAND.colors.accent,
  danger: '#C62828',
  warning: '#B26A00',
  ok: '#2E7D4F',
  chip: '#EEF1ED',
  chipActive: '#D5EBDD',
  badge: '#D32F2F',
};

const dark: Theme = {
  dark: true,
  bg: '#101412',
  card: '#1A201C',
  text: '#E8EDE9',
  muted: '#9AA69F',
  border: '#2A332D',
  primary: BRAND.colors.primaryDark,
  onPrimary: '#0E1A13',
  accent: BRAND.colors.accent,
  danger: '#FF8A80',
  warning: '#FFC266',
  ok: '#7BD3A0',
  chip: '#232B26',
  chipActive: '#2C4A37',
  badge: '#FF5252',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Colour for an expiry group. Always paired with a text label: never colour alone. */
export function expiryColor(t: Theme, group: ExpiryGroup, safety: SafetyLevel): string {
  if (group === 'expired') return safety === 'do_not_use' ? t.danger : t.warning;
  if (group === 'today' || group === 'tomorrow') return t.danger;
  if (group === 'within3') return t.warning;
  if (group === 'within7') return t.accent;
  if (group === 'unknown') return t.muted;
  return t.ok;
}
