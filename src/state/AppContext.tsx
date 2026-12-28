import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { demoRecipes } from '@/data/demoRecipes';
import { expoDb } from '@/db/expoAdapter';
import { todayISO } from '@/domain/dates';
import type { Allergen, LocationKind, StorageLocation } from '@/domain/types';
import { localeTag, resolveLang, strings, type Lang, type LangSetting, type Strings } from '@/i18n';
import { createRepositories, type Repositories } from '@/repositories';
import type { LocalSession } from '@/repositories/household';

interface AppState {
  repos: Repositories;
  session: LocalSession;
  locations: StorageLocation[];
  locationByKind: (kind: LocationKind) => StorageLocation | undefined;
  locationName: (id: string) => string;
  lang: Lang;
  langSetting: LangSetting;
  setLangSetting: (l: LangSetting) => Promise<void>;
  locale: string;
  t: Strings;
  today: string;
  allergies: Allergen[];
  setAllergies: (a: Allergen[]) => Promise<void>;
  /** Incremented after every change; screens reload when it changes. */
  version: number;
  bump: () => void;
  reloadSession: () => Promise<void>;
  /** Deletes all local data and recreates an empty household. */
  resetAll: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const sqlite = useSQLiteContext();
  const repos = useMemo(() => createRepositories(expoDb(sqlite), randomUUID), [sqlite]);
  const [session, setSession] = useState<LocalSession | null>(null);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [langSetting, setLangState] = useState<LangSetting>('system');
  const [allergies, setAllergyState] = useState<Allergen[]>([]);
  const [version, setVersion] = useState(0);
  const [today, setToday] = useState(todayISO());

  const lang = resolveLang(langSetting);
  const t = strings(lang);

  const reloadSession = useCallback(async () => {
    const s = await repos.household.getSession();
    if (s) {
      setSession(s);
      setLocations(await repos.household.listLocations(s.householdId));
    }
  }, [repos]);

  const init = useCallback(async () => {
    {
      const setting = ((await repos.settings.get('language')) as LangSetting | null) ?? 'system';
      setLangState(setting);
      setAllergyState(await repos.settings.getJson<Allergen[]>('allergies', []));
      const l = resolveLang(setting);
      const tt = strings(l);
      const s = await repos.household.ensureLocalSetup({
        userName: tt.setup.userName,
        householdName: tt.setup.householdName,
        locations: { fridge: tt.locations.fridge, freezer: tt.locations.freezer, pantry: tt.locations.pantry },
        staples: tt.setup.staples,
      });
      if (!(await repos.recipes.hasDemos())) {
        for (const d of demoRecipes(l)) await repos.recipes.create(d, s.householdId, s.userId, d.demoKey);
      }
      setSession(s);
      setLocations(await repos.household.listLocations(s.householdId));
    }
  }, [repos]);

  useEffect(() => {
    // One-time load from SQLite; state is set after the awaits inside init().
    // eslint-disable-next-line react-hooks/set-state-in-effect
    init();
  }, [init]);

  // Keep "today" correct if the app stays open past midnight.
  useEffect(() => {
    const id = setInterval(() => setToday(todayISO()), 60_000);
    return () => clearInterval(id);
  }, []);

  const value = useMemo<AppState | null>(() => {
    if (!session) return null;
    return {
      repos,
      session,
      locations,
      locationByKind: (kind) => locations.find((l) => l.kind === kind),
      locationName: (id) => {
        const l = locations.find((x) => x.id === id);
        if (!l) return '';
        return l.kind === 'custom' ? l.name : t.locations[l.kind];
      },
      lang,
      langSetting,
      setLangSetting: async (l) => {
        await repos.settings.set('language', l);
        setLangState(l);
      },
      locale: localeTag(lang),
      t,
      today,
      allergies,
      setAllergies: async (a) => {
        await repos.settings.setJson('allergies', a);
        setAllergyState(a);
      },
      version,
      bump: () => setVersion((v) => v + 1),
      reloadSession,
      resetAll: async () => {
        await repos.wipeAll();
        await init();
        setVersion((v) => v + 1);
      },
    };
  }, [repos, session, locations, lang, langSetting, t, today, allergies, version, reloadSession, init]);

  if (!value) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

/**
 * Loads data when the screen gains focus and whenever the app's data version changes.
 */
export function useData<T>(loader: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; reload: () => void } {
  const { version } = useApp();
  const [data, setData] = useState<T>();
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });
  const key = JSON.stringify([version, ...deps]);
  const load = useCallback(() => {
    let alive = true;
    loaderRef.current().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
    // `key` captures every dependency; the loader itself is read from the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useFocusEffect(load);
  return { data, reload: load };
}

/** In-memory hand-over of drafts between screens (e.g. imported recipe → editor). */
const drafts = new Map<string, unknown>();
export const draftStore = {
  put(value: unknown): string {
    const key = Math.random().toString(36).slice(2);
    drafts.set(key, value);
    return key;
  },
  take<T>(key: string | undefined): T | undefined {
    if (!key) return undefined;
    return drafts.get(key) as T | undefined;
  },
};
