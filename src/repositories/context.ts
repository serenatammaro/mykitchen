import type { Db, SqlValue } from '@/db/adapter';
import type { ISODate } from '@/domain/types';

export interface RepoContext {
  db: Db;
  newId: () => string;
  /** ISO-8601 UTC timestamp */
  now: () => string;
  today: () => ISODate;
}

/** Records a local change for the future cloud sync (Phase 3). */
export async function outbox(
  ctx: RepoContext,
  table: string,
  rowId: string,
  op: 'insert' | 'update' | 'delete',
  payload?: Record<string, unknown>,
): Promise<void> {
  await ctx.db.run('INSERT INTO sync_outbox (id, table_name, row_id, op, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    ctx.newId(),
    table,
    rowId,
    op,
    payload ? JSON.stringify(payload) : null,
    ctx.now(),
  ]);
}

/** Builds "INSERT INTO t (a,b) VALUES (?,?)" from an object of column → value. */
export async function insertRow(ctx: RepoContext, table: string, row: Record<string, SqlValue>): Promise<void> {
  const cols = Object.keys(row);
  await ctx.db.run(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((c) => row[c]),
  );
  await outbox(ctx, table, String(row.id), 'insert', row);
}

/** Updates columns, bumps version and updated_at, and records the change. */
export async function updateRow(ctx: RepoContext, table: string, id: string, patch: Record<string, SqlValue>): Promise<void> {
  const cols = Object.keys(patch);
  const now = ctx.now();
  await ctx.db.run(
    `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')}${cols.length ? ', ' : ''}updated_at = ?, version = version + 1 WHERE id = ?`,
    [...cols.map((c) => patch[c]), now, id],
  );
  await outbox(ctx, table, id, 'update', { ...patch, updated_at: now });
}

export async function softDelete(ctx: RepoContext, table: string, id: string): Promise<void> {
  const now = ctx.now();
  await ctx.db.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?`, [now, now, id]);
  await outbox(ctx, table, id, 'delete', { deleted_at: now });
}

export function syncCols(ctx: RepoContext): { created_at: string; updated_at: string } {
  const now = ctx.now();
  return { created_at: now, updated_at: now };
}
