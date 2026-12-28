/**
 * Cloud synchronisation interface (implemented in Phase 3, e.g. with Supabase).
 *
 * Phase 1 ships only `NotConfiguredCloud`, which honestly reports that sync is unavailable.
 * Nothing in the app pretends data has been synced.
 */

export interface OutboxEntry {
  id: string;
  table: string;
  rowId: string;
  op: 'insert' | 'update' | 'delete';
  payload: Record<string, unknown> | null;
  createdAt: string;
}

export interface RemoteChange {
  table: string;
  row: Record<string, unknown> & { id: string; updated_at: string; deleted_at: string | null; version: number };
}

export type SyncStatus = { state: 'not_configured' } | { state: 'offline' } | { state: 'idle'; lastSyncedAt: string } | { state: 'syncing' } | { state: 'error'; message: string };

export interface CloudRepository {
  status(): SyncStatus;
  signIn(email: string): Promise<void>;
  signOut(): Promise<void>;
  createHousehold(name: string): Promise<{ householdId: string; inviteCode: string }>;
  joinHousehold(inviteCode: string): Promise<{ householdId: string }>;
  leaveHousehold(householdId: string): Promise<void>;
  /** Sends local changes; returns the ids of outbox entries the server accepted. */
  push(entries: OutboxEntry[]): Promise<string[]>;
  /** Fetches changes made by other members since `since` (server time). */
  pull(householdId: string, since: string | null): Promise<RemoteChange[]>;
  subscribe(householdId: string, onChange: (c: RemoteChange) => void): () => void;
  deleteAccount(): Promise<void>;
}

class NotConfiguredError extends Error {
  constructor() {
    super('Cloud sync is not configured yet (planned for Phase 3).');
  }
}

export const NotConfiguredCloud: CloudRepository = {
  status: () => ({ state: 'not_configured' }),
  signIn: async () => { throw new NotConfiguredError(); },
  signOut: async () => { throw new NotConfiguredError(); },
  createHousehold: async () => { throw new NotConfiguredError(); },
  joinHousehold: async () => { throw new NotConfiguredError(); },
  leaveHousehold: async () => { throw new NotConfiguredError(); },
  push: async () => { throw new NotConfiguredError(); },
  pull: async () => { throw new NotConfiguredError(); },
  subscribe: () => () => undefined,
  deleteAccount: async () => { throw new NotConfiguredError(); },
};
