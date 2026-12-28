/**
 * Conflict resolution rules for Phase 3 sync, kept pure so they can be tested now.
 *
 * 1. Quantities merge by deltas: concurrent "−1" from two people both count.
 * 2. A tombstone (deleted_at) or terminal status (consumed/discarded) beats concurrent field edits
 *    made before it; an explicit restore made after it wins.
 * 3. Other fields: last writer wins, compared by server timestamp, then by version.
 */

export interface QuantityDelta {
  id: string;
  delta: number;
}

/** Applies every delta exactly once (by id) to a base quantity, clamped at zero. */
export function mergeQuantity(base: number, deltas: QuantityDelta[]): number {
  const seen = new Set<string>();
  let q = base;
  for (const d of deltas) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    q += d.delta;
  }
  return Math.max(0, Math.round(q * 1000) / 1000);
}

export interface VersionedRow {
  id: string;
  updated_at: string;
  version: number;
  deleted_at: string | null;
  status?: string;
  [k: string]: unknown;
}

const TERMINAL = new Set(['consumed', 'discarded']);

function newer(a: VersionedRow, b: VersionedRow): boolean {
  if (a.updated_at !== b.updated_at) return a.updated_at > b.updated_at;
  return a.version > b.version;
}

/** Picks the surviving row when local and remote both changed. */
export function resolveRow<T extends VersionedRow>(local: T, remote: T): T {
  const localEnds = !!local.deleted_at || TERMINAL.has(String(local.status));
  const remoteEnds = !!remote.deleted_at || TERMINAL.has(String(remote.status));
  if (localEnds !== remoteEnds) {
    const ending = localEnds ? local : remote;
    const other = localEnds ? remote : local;
    // A later restore (status back to active, no tombstone) is an explicit user decision and wins.
    const otherIsRestore = other.status === 'active' && !other.deleted_at && newer(other, ending) && other.version > ending.version;
    return otherIsRestore ? other : ending;
  }
  return newer(remote, local) ? remote : local;
}
