/**
 * Minimal database interface used by repositories. The app implements it with expo-sqlite;
 * tests implement it with Node's built-in node:sqlite, so repository logic is tested for real.
 */
export type SqlValue = string | number | null;

export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number }>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Runs `fn` in a transaction; rolls back if it throws. */
  tx<T>(fn: () => Promise<T>): Promise<T>;
}

export const bool = (b: boolean): number => (b ? 1 : 0);
