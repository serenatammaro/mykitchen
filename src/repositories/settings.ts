import { bool } from '@/db/adapter';
import type { LocationKind } from '@/domain/types';

import { updateRow, type RepoContext } from './context';

export interface NotificationPrefs {
  enabled: boolean;
  daysBefore: number;
  time: string; // HH:MM
  mode: 'daily' | 'individual';
  locationKinds: LocationKind[];
}

/** Local, per-device settings (not synced) and per-user notification preferences. */
export function settingsRepo(ctx: RepoContext) {
  const { db } = ctx;
  return {
    async get(key: string): Promise<string | null> {
      const r = await db.first<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [key]);
      return r?.value ?? null;
    },
    async set(key: string, value: string | null): Promise<void> {
      if (value === null) await db.run('DELETE FROM app_settings WHERE key = ?', [key]);
      else await db.run('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
    },
    async getJson<T>(key: string, fallback: T): Promise<T> {
      const r = await db.first<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [key]);
      if (!r) return fallback;
      try {
        return JSON.parse(r.value) as T;
      } catch {
        return fallback;
      }
    },
    async setJson(key: string, value: unknown): Promise<void> {
      await db.run('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)]);
    },

    async notificationPrefs(userId: string): Promise<NotificationPrefs> {
      const r = await db.first<{ enabled: number; days_before: number; time: string; mode: 'daily' | 'individual'; location_kinds: string }>(
        'SELECT enabled, days_before, time, mode, location_kinds FROM notification_preferences WHERE user_id = ?',
        [userId],
      );
      return {
        enabled: !!r?.enabled,
        daysBefore: r?.days_before ?? 1,
        time: r?.time ?? '18:00',
        mode: r?.mode ?? 'daily',
        locationKinds: r ? JSON.parse(r.location_kinds) : ['fridge', 'freezer', 'pantry'],
      };
    },
    async setNotificationPrefs(userId: string, p: NotificationPrefs): Promise<void> {
      const row = await db.first<{ id: string }>('SELECT id FROM notification_preferences WHERE user_id = ?', [userId]);
      if (!row) return;
      await updateRow(ctx, 'notification_preferences', row.id, {
        enabled: bool(p.enabled), days_before: p.daysBefore, time: p.time, mode: p.mode, location_kinds: JSON.stringify(p.locationKinds),
      });
    },
  };
}

export type SettingsRepo = ReturnType<typeof settingsRepo>;
