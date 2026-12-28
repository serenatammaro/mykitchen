import type { LocationKind, StorageLocation } from '@/domain/types';

import { insertRow, softDelete, syncCols, updateRow, type RepoContext } from './context';

export interface LocalSession {
  userId: string;
  userName: string;
  householdId: string;
  householdName: string;
}

export interface SetupNames {
  userName: string;
  householdName: string;
  locations: Record<Exclude<LocationKind, 'custom'>, string>;
  staples: string[];
}

export interface Member {
  userId: string;
  displayName: string;
  role: 'owner' | 'member';
}

export interface ActivityEntry {
  id: string;
  userId: string;
  userName: string | null;
  type: string;
  itemId: string | null;
  summary: string | null;
  createdAt: string;
}

export function householdRepo(ctx: RepoContext) {
  const { db } = ctx;

  async function getSession(): Promise<LocalSession | null> {
    const row = await db.first<{ user_id: string; display_name: string; household_id: string; name: string }>(
      `SELECT m.user_id, u.display_name, m.household_id, h.name
         FROM household_members m
         JOIN users u ON u.id = m.user_id
         JOIN households h ON h.id = m.household_id
        WHERE m.deleted_at IS NULL AND h.deleted_at IS NULL
        ORDER BY m.joined_at LIMIT 1`,
    );
    return row ? { userId: row.user_id, userName: row.display_name, householdId: row.household_id, householdName: row.name } : null;
  }

  /** Creates the local user, household, default storage locations and staples on first launch. */
  async function ensureLocalSetup(names: SetupNames): Promise<LocalSession> {
    const existing = await getSession();
    if (existing) return existing;
    return db.tx(async () => {
      const userId = ctx.newId();
      const householdId = ctx.newId();
      await insertRow(ctx, 'users', { id: userId, display_name: names.userName, email: null, ...syncCols(ctx) });
      await insertRow(ctx, 'households', { id: householdId, name: names.householdName, invite_code: null, ...syncCols(ctx) });
      await insertRow(ctx, 'household_members', {
        id: ctx.newId(), household_id: householdId, user_id: userId, role: 'owner', joined_at: ctx.now(), ...syncCols(ctx),
      });
      const kinds: Exclude<LocationKind, 'custom'>[] = ['fridge', 'freezer', 'pantry'];
      for (const [i, kind] of kinds.entries()) {
        await insertRow(ctx, 'storage_locations', {
          id: ctx.newId(), household_id: householdId, kind, name: names.locations[kind], sort_order: i, ...syncCols(ctx),
        });
      }
      for (const s of names.staples) {
        await insertRow(ctx, 'staples', { id: ctx.newId(), household_id: householdId, name: s, ...syncCols(ctx) });
      }
      await insertRow(ctx, 'notification_preferences', { id: ctx.newId(), user_id: userId, ...syncCols(ctx) });
      return { userId, userName: names.userName, householdId, householdName: names.householdName };
    });
  }

  async function listLocations(householdId: string): Promise<StorageLocation[]> {
    const rows = await db.all<{ id: string; household_id: string; kind: LocationKind; name: string; sort_order: number }>(
      'SELECT id, household_id, kind, name, sort_order FROM storage_locations WHERE household_id = ? AND deleted_at IS NULL ORDER BY sort_order',
      [householdId],
    );
    return rows.map((r) => ({ id: r.id, householdId: r.household_id, kind: r.kind, name: r.name, sortOrder: r.sort_order }));
  }

  async function members(householdId: string): Promise<Member[]> {
    const rows = await db.all<{ user_id: string; display_name: string; role: 'owner' | 'member' }>(
      `SELECT m.user_id, u.display_name, m.role FROM household_members m JOIN users u ON u.id = m.user_id
        WHERE m.household_id = ? AND m.deleted_at IS NULL ORDER BY m.joined_at`,
      [householdId],
    );
    return rows.map((r) => ({ userId: r.user_id, displayName: r.display_name, role: r.role }));
  }

  /** Server-side checks come in Phase 3 (RLS). Locally we still refuse cross-household access. */
  async function isMember(userId: string, householdId: string): Promise<boolean> {
    const r = await db.first<{ n: number }>(
      'SELECT COUNT(*) AS n FROM household_members WHERE user_id = ? AND household_id = ? AND deleted_at IS NULL',
      [userId, householdId],
    );
    return (r?.n ?? 0) > 0;
  }

  return {
    getSession,
    ensureLocalSetup,
    listLocations,
    members,
    isMember,
    renameHousehold: (id: string, name: string) => updateRow(ctx, 'households', id, { name }),
    renameUser: (id: string, name: string) => updateRow(ctx, 'users', id, { display_name: name }),

    async listStaples(householdId: string): Promise<{ id: string; name: string }[]> {
      return db.all('SELECT id, name FROM staples WHERE household_id = ? AND deleted_at IS NULL ORDER BY name', [householdId]);
    },
    async addStaple(householdId: string, name: string): Promise<void> {
      const n = name.trim();
      if (!n) return;
      await insertRow(ctx, 'staples', { id: ctx.newId(), household_id: householdId, name: n, ...syncCols(ctx) });
    },
    removeStaple: (id: string) => softDelete(ctx, 'staples', id),

    async activity(householdId: string, limit = 30): Promise<ActivityEntry[]> {
      const rows = await db.all<{ id: string; user_id: string; display_name: string | null; type: string; item_id: string | null; summary: string | null; created_at: string }>(
        `SELECT a.id, a.user_id, u.display_name, a.type, a.item_id, a.summary, a.created_at
           FROM household_activity a LEFT JOIN users u ON u.id = a.user_id
          WHERE a.household_id = ? AND a.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT ?`,
        [householdId, limit],
      );
      return rows.map((r) => ({ id: r.id, userId: r.user_id, userName: r.display_name, type: r.type, itemId: r.item_id, summary: r.summary, createdAt: r.created_at }));
    },
  };
}

export type HouseholdRepo = ReturnType<typeof householdRepo>;
