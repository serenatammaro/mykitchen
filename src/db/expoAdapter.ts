import * as SQLite from 'expo-sqlite';

import type { Db, SqlValue } from './adapter';

export const DATABASE_NAME = 'mykitchen.db';

export function expoDb(db: SQLite.SQLiteDatabase): Db {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlValue[] = []) => {
      const r = await db.runAsync(sql, params);
      return { changes: r.changes };
    },
    all: <T,>(sql: string, params: SqlValue[] = []) => db.getAllAsync<T>(sql, params),
    first: <T,>(sql: string, params: SqlValue[] = []) => db.getFirstAsync<T>(sql, params),
    tx: async <T,>(fn: () => Promise<T>) => {
      let result!: T;
      await db.withTransactionAsync(async () => {
        result = await fn();
      });
      return result;
    },
  };
}
