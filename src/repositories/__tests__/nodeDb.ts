// Test-only Db adapter backed by Node's built-in SQLite (node:sqlite, Node ≥ 22.13).
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

import type { Db, SqlValue } from '@/db/adapter';
import { migrate } from '@/db/migrations';
import { createRepositories } from '@/repositories';

export function nodeDb(path = ':memory:'): Db {
  const db = new DatabaseSync(path);
  let depth = 0;
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    run: async (sql, params: SqlValue[] = []) => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes) };
    },
    all: async <T,>(sql: string, params: SqlValue[] = []) => db.prepare(sql).all(...params) as T[],
    first: async <T,>(sql: string, params: SqlValue[] = []) => (db.prepare(sql).get(...params) as T | undefined) ?? null,
    tx: async <T,>(fn: () => Promise<T>) => {
      if (depth > 0) throw new Error('Nested transaction');
      depth++;
      db.exec('BEGIN');
      try {
        const r = await fn();
        db.exec('COMMIT');
        return r;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
  };
}

/** Fresh migrated database + repositories with a controllable clock. */
export async function setup(start = '2026-12-28T10:00:00.000Z', path?: string) {
  const db = nodeDb(path);
  await migrate(db);
  let t = new Date(start).getTime();
  const clock = () => new Date(t);
  const repos = createRepositories(db, randomUUID, clock);
  const session = await repos.household.ensureLocalSetup({
    userName: 'Me',
    householdName: 'Home',
    locations: { fridge: 'Fridge', freezer: 'Freezer', pantry: 'Pantry' },
    staples: ['salt', 'olive oil'],
  });
  const locations = await repos.household.listLocations(session.householdId);
  const loc = (kind: string) => locations.find((l) => l.kind === kind)!.id;
  return { db, repos, session, loc, advance: (ms: number) => (t += ms) };
}
