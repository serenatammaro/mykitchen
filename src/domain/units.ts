import type { Unit } from './types';

type Dimension = 'mass' | 'volume' | 'count' | 'container';

const BASE: Record<Unit, { dim: Dimension; factor: number }> = {
  g: { dim: 'mass', factor: 1 },
  kg: { dim: 'mass', factor: 1000 },
  ml: { dim: 'volume', factor: 1 },
  l: { dim: 'volume', factor: 1000 },
  pcs: { dim: 'count', factor: 1 },
  pack: { dim: 'container', factor: 1 },
  jar: { dim: 'container', factor: 1 },
  can: { dim: 'container', factor: 1 },
  bottle: { dim: 'container', factor: 1 },
};

export function dimension(u: Unit): Dimension {
  return BASE[u].dim;
}

/**
 * Converts between units of the same dimension. Mass and volume are never treated as
 * interchangeable (no density data). Containers only convert to the same container type.
 * Returns null when no safe conversion exists.
 */
export function convert(qty: number, from: Unit, to: Unit): number | null {
  if (from === to) return qty;
  const a = BASE[from];
  const b = BASE[to];
  if (a.dim !== b.dim || a.dim === 'container') return null;
  return (qty * a.factor) / b.factor;
}

/** Parses package sizes as written by Open Food Facts or users: "500 g", "1,5 L", "6 x 125 g". */
export function parsePackageSize(s: string | null | undefined): { quantity: number; unit: Unit } | null {
  if (!s) return null;
  const t = s.toLowerCase().replace(',', '.');
  const multi = /(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/.exec(t);
  if (multi) {
    const base = toUnit(Number(multi[2]), multi[3]);
    return base && { quantity: Number(multi[1]) * base.quantity, unit: base.unit };
  }
  const single = /(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/.exec(t);
  return single ? toUnit(Number(single[1]), single[2]) : null;
}

function toUnit(q: number, u: string): { quantity: number; unit: Unit } | null {
  switch (u) {
    case 'g':
    case 'kg':
    case 'ml':
    case 'l':
      return { quantity: q, unit: u };
    case 'cl':
      return { quantity: q * 10, unit: 'ml' };
    default:
      return null;
  }
}

/**
 * Total amount of an inventory batch expressed in `target`, using the package size when the
 * batch is counted in packs/pieces ("2 pack" of "500 g" = 1000 g). Null if not convertible.
 */
export function amountIn(
  batch: { quantity: number; unit: Unit; packageSize: string | null },
  target: Unit,
): number | null {
  const direct = convert(batch.quantity, batch.unit, target);
  if (direct !== null) return direct;
  if (dimension(batch.unit) === 'container' || batch.unit === 'pcs') {
    const size = parsePackageSize(batch.packageSize);
    if (size) {
      const per = convert(size.quantity, size.unit, target);
      if (per !== null) return per * batch.quantity;
    }
  }
  return null;
}

export function formatQuantity(q: number, unit: Unit): string {
  const rounded = Math.round(q * 100) / 100;
  if (unit === 'g' && q >= 1000) return `${Math.round(q / 10) / 100} kg`;
  if (unit === 'ml' && q >= 1000) return `${Math.round(q / 10) / 100} l`;
  return `${rounded} ${unit}`;
}
