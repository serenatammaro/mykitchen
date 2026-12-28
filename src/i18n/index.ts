import { getLocales } from 'expo-localization';

import { en, type Strings } from './en';
import { it } from './it';

export type Lang = 'it' | 'en';
export type LangSetting = Lang | 'system';

const DICTS: Record<Lang, Strings> = { it, en };

export function systemLang(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return code === 'it' ? 'it' : 'en';
}

export function resolveLang(setting: LangSetting): Lang {
  return setting === 'system' ? systemLang() : setting;
}

export function strings(lang: Lang): Strings {
  return DICTS[lang];
}

/** Replaces {name} placeholders. */
export function fmt(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

export function localeTag(lang: Lang): string {
  return lang === 'it' ? 'it-IT' : 'en-GB';
}

export type { Strings };
