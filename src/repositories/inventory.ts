import { bool } from '@/db/adapter';
import type { DateType, FoodCategory, InventoryItem, ISODate, ItemStatus, Unit } from '@/domain/types';

import { insertRow, softDelete, syncCols, updateRow, type RepoContext } from './context';

export interface NewItemInput {
  householdId: string;
  productId?: string | null;
  name: string;
  barcode?: string | null;
  brand?: string | null;
  imageUrl?: string | null;
  category?: FoodCategory;
  packageSize?: string | null;
  unit?: Unit;
  quantity?: number;
  locationId: string;
  expiryDate?: ISODate | null;
  dateType?: DateType;
  purchaseDate?: ISODate | null;
  opened?: boolean;
  notes?: string | null;
}

export type ItemPatch = Partial<Omit<NewItemInput, 'householdId'>>;

export type TxType = 'add' | 'adjust' | 'open' | 'consume' | 'discard' | 'move' | 'freeze' | 'edit' | 'restore';

export interface InventoryTransaction {
  id: string;
  itemId: string;
  userId: string;
  userName: string | null;
  type: TxType;
  quantityDelta: number | null;
  fromLocationId: string | null;
  toLocationId: string | null;
  undone: boolean;
  createdAt: string;
}

const UNDOABLE: TxType[] = ['adjust', 'open', 'consume', 'discard', 'move', 'freeze'];

interface ItemRow {
  id: string; household_id: string; product_id: string | null; name: string; barcode: string | null; brand: string | null;
  image_url: string | null; category: FoodCategory; package_size: string | null; unit: Unit; quantity: number;
  location_id: string; expiry_date: string | null; date_type: DateType; purchase_date: string | null; added_at: string;
  opened: number; opened_at: string | null; frozen_at: string | null; notes: string | null; added_by: string;
  updated_by: string; status: ItemStatus; updated_at: string;
}

function toItem(r: ItemRow): InventoryItem {
  return {
    id: r.id, householdId: r.household_id, productId: r.product_id, name: r.name, barcode: r.barcode, brand: r.brand,
    imageUrl: r.image_url, category: r.category, packageSize: r.package_size, unit: r.unit, quantity: r.quantity,
    locationId: r.location_id, expiryDate: r.expiry_date, dateType: r.date_type, purchaseDate: r.purchase_date,
    addedAt: r.added_at, opened: !!r.opened, openedAt: r.opened_at, frozenAt: r.frozen_at, notes: r.notes,
    addedBy: r.added_by, updatedBy: r.updated_by, status: r.status, updatedAt: r.updated_at,
  };
}

const patchColumns: Record<keyof ItemPatch, string> = {
  productId: 'product_id', name: 'name', barcode: 'barcode', brand: 'brand', imageUrl: 'image_url', category: 'category',
  packageSize: 'package_size', unit: 'unit', quantity: 'quantity', locationId: 'location_id', expiryDate: 'expiry_date',
  dateType: 'date_type', purchaseDate: 'purchase_date', opened: 'opened', notes: 'notes',
};

export function inventoryRepo(ctx: RepoContext) {
  const { db } = ctx;

  async function get(id: string): Promise<InventoryItem | null> {
    const r = await db.first<ItemRow>('SELECT * FROM inventory_items WHERE id = ? AND deleted_at IS NULL', [id]);
    return r ? toItem(r) : null;
  }

  async function mustGet(id: string): Promise<InventoryItem> {
    const item = await get(id);
    if (!item) throw new Error(`Inventory item ${id} not found`);
    return item;
  }

  async function logTx(
    item: InventoryItem,
    userId: string,
    type: TxType,
    extra: { quantity_delta?: number | null; from_location_id?: string | null; to_location_id?: string | null; prev_status?: string | null; prev_opened?: number | null; prev_frozen_at?: string | null } = {},
  ) {
    await insertRow(ctx, 'inventory_transactions', {
      id: ctx.newId(), household_id: item.householdId, item_id: item.id, user_id: userId, type,
      quantity_delta: extra.quantity_delta ?? null, from_location_id: extra.from_location_id ?? null,
      to_location_id: extra.to_location_id ?? null, prev_status: extra.prev_status ?? null,
      prev_opened: extra.prev_opened ?? null, prev_frozen_at: extra.prev_frozen_at ?? null, undone: 0, ...syncCols(ctx),
    });
    await insertRow(ctx, 'household_activity', {
      id: ctx.newId(), household_id: item.householdId, user_id: userId, type, item_id: item.id,
      location_id: extra.to_location_id ?? item.locationId, summary: item.name, ...syncCols(ctx),
    });
  }

  async function add(input: NewItemInput, userId: string): Promise<InventoryItem> {
    const name = input.name.trim();
    if (!name) throw new Error('Name is required');
    const quantity = input.quantity ?? 1;
    if (!(quantity >= 0)) throw new Error('Quantity must be zero or more');
    const dateType: DateType = input.dateType ?? (input.expiryDate ? 'estimated' : 'unknown');
    if (input.expiryDate && (dateType === 'unknown' || dateType === 'none')) throw new Error('A date needs a date type');
    return db.tx(async () => {
      const id = ctx.newId();
      const now = ctx.now();
      await insertRow(ctx, 'inventory_items', {
        id, household_id: input.householdId, product_id: input.productId ?? null, name, barcode: input.barcode ?? null,
        brand: input.brand ?? null, image_url: input.imageUrl ?? null, category: input.category ?? 'other',
        package_size: input.packageSize ?? null, unit: input.unit ?? 'pcs', quantity, location_id: input.locationId,
        expiry_date: input.expiryDate ?? null, date_type: dateType, purchase_date: input.purchaseDate ?? ctx.today(),
        added_at: now, opened: bool(!!input.opened), opened_at: input.opened ? now : null, frozen_at: null,
        notes: input.notes ?? null, added_by: userId, updated_by: userId, status: 'active', created_at: now, updated_at: now,
      });
      const item = await mustGet(id);
      await logTx(item, userId, 'add', { quantity_delta: quantity, to_location_id: input.locationId });
      return item;
    });
  }

  async function edit(id: string, patch: ItemPatch, userId: string): Promise<InventoryItem> {
    return db.tx(async () => {
      const item = await mustGet(id);
      const cols: Record<string, string | number | null> = { updated_by: userId };
      for (const [k, v] of Object.entries(patch) as [keyof ItemPatch, unknown][]) {
        if (v === undefined) continue;
        cols[patchColumns[k]] = typeof v === 'boolean' ? bool(v) : (v as string | number | null);
      }
      if (patch.opened && !item.opened) cols.opened_at = ctx.now();
      await updateRow(ctx, 'inventory_items', id, cols);
      await logTx(item, userId, 'edit');
      return mustGet(id);
    });
  }

  /** Adds `delta` (may be negative). Reaching zero marks the batch consumed. */
  async function adjustQuantity(id: string, delta: number, userId: string): Promise<InventoryItem> {
    return db.tx(async () => {
      const item = await mustGet(id);
      const next = Math.max(0, Math.round((item.quantity + delta) * 1000) / 1000);
      const applied = next - item.quantity;
      if (applied === 0) return item;
      const status: ItemStatus = next === 0 ? 'consumed' : item.status === 'consumed' ? 'active' : item.status;
      await updateRow(ctx, 'inventory_items', id, { quantity: next, status, updated_by: userId });
      await logTx(item, userId, 'adjust', { quantity_delta: applied, prev_status: item.status });
      return mustGet(id);
    });
  }

  async function finish(id: string, userId: string, type: 'consume' | 'discard'): Promise<InventoryItem> {
    return db.tx(async () => {
      const item = await mustGet(id);
      await updateRow(ctx, 'inventory_items', id, { status: type === 'consume' ? 'consumed' : 'discarded', quantity: 0, updated_by: userId });
      await logTx(item, userId, type, { quantity_delta: -item.quantity, prev_status: item.status });
      return mustGet(id);
    });
  }

  async function markOpened(id: string, userId: string): Promise<InventoryItem> {
    return db.tx(async () => {
      const item = await mustGet(id);
      if (item.opened) return item;
      await updateRow(ctx, 'inventory_items', id, { opened: 1, opened_at: ctx.now(), updated_by: userId });
      await logTx(item, userId, 'open', { prev_opened: 0 });
      return mustGet(id);
    });
  }

  async function move(id: string, locationId: string, userId: string, freeze = false): Promise<InventoryItem> {
    return db.tx(async () => {
      const item = await mustGet(id);
      if (item.locationId === locationId && !freeze) return item;
      const cols: Record<string, string | number | null> = { location_id: locationId, updated_by: userId };
      if (freeze) cols.frozen_at = ctx.now();
      await updateRow(ctx, 'inventory_items', id, cols);
      await logTx(item, userId, freeze ? 'freeze' : 'move', {
        from_location_id: item.locationId, to_location_id: locationId, prev_frozen_at: item.frozenAt,
      });
      return mustGet(id);
    });
  }

  /** Reverts the most recent undoable, not-yet-undone action on an item. Returns null if none. */
  async function undoLast(id: string, userId: string): Promise<InventoryItem | null> {
    return db.tx(async () => {
      const tx = await db.first<{
        id: string; type: TxType; quantity_delta: number | null; from_location_id: string | null;
        prev_status: string | null; prev_opened: number | null; prev_frozen_at: string | null;
      }>(
        `SELECT id, type, quantity_delta, from_location_id, prev_status, prev_opened, prev_frozen_at
           FROM inventory_transactions WHERE item_id = ? AND undone = 0 AND type <> 'restore' AND deleted_at IS NULL
          ORDER BY created_at DESC, rowid DESC LIMIT 1`,
        [id],
      );
      if (!tx || !UNDOABLE.includes(tx.type)) return null;
      const item = await mustGet(id);
      const cols: Record<string, string | number | null> = { updated_by: userId };
      switch (tx.type) {
        case 'adjust':
        case 'consume':
        case 'discard':
          cols.quantity = Math.max(0, item.quantity - (tx.quantity_delta ?? 0));
          if (tx.prev_status) cols.status = tx.prev_status;
          break;
        case 'open':
          cols.opened = tx.prev_opened ?? 0;
          cols.opened_at = null;
          break;
        case 'move':
        case 'freeze':
          if (tx.from_location_id) cols.location_id = tx.from_location_id;
          if (tx.type === 'freeze') cols.frozen_at = tx.prev_frozen_at;
          break;
      }
      await updateRow(ctx, 'inventory_items', id, cols);
      await updateRow(ctx, 'inventory_transactions', tx.id, { undone: 1 });
      await logTx(item, userId, 'restore');
      return mustGet(id);
    });
  }

  return {
    get,
    add,
    edit,
    adjustQuantity,
    setQuantity: async (id: string, quantity: number, userId: string) => {
      const item = await mustGet(id);
      return adjustQuantity(id, quantity - item.quantity, userId);
    },
    consume: (id: string, userId: string) => finish(id, userId, 'consume'),
    discard: (id: string, userId: string) => finish(id, userId, 'discard'),
    markOpened,
    move: (id: string, locationId: string, userId: string) => move(id, locationId, userId, false),
    freeze: (id: string, freezerLocationId: string, userId: string) => move(id, freezerLocationId, userId, true),
    undoLast,
    /** Removes an entry added by mistake (tombstone, kept for sync). */
    remove: (id: string) => softDelete(ctx, 'inventory_items', id),

    async listActive(householdId: string): Promise<InventoryItem[]> {
      const rows = await db.all<ItemRow>(
        "SELECT * FROM inventory_items WHERE household_id = ? AND status = 'active' AND deleted_at IS NULL",
        [householdId],
      );
      return rows.map(toItem);
    },

    async recentlyAdded(householdId: string, limit = 5): Promise<InventoryItem[]> {
      const rows = await db.all<ItemRow>(
        "SELECT * FROM inventory_items WHERE household_id = ? AND status = 'active' AND deleted_at IS NULL ORDER BY added_at DESC, rowid DESC LIMIT ?",
        [householdId, limit],
      );
      return rows.map(toItem);
    },

    async transactions(itemId: string): Promise<InventoryTransaction[]> {
      const rows = await db.all<{
        id: string; item_id: string; user_id: string; display_name: string | null; type: TxType; quantity_delta: number | null;
        from_location_id: string | null; to_location_id: string | null; undone: number; created_at: string;
      }>(
        `SELECT t.*, u.display_name FROM inventory_transactions t LEFT JOIN users u ON u.id = t.user_id
          WHERE t.item_id = ? AND t.deleted_at IS NULL ORDER BY t.created_at DESC, t.rowid DESC`,
        [itemId],
      );
      return rows.map((r) => ({
        id: r.id, itemId: r.item_id, userId: r.user_id, userName: r.display_name, type: r.type, quantityDelta: r.quantity_delta,
        fromLocationId: r.from_location_id, toLocationId: r.to_location_id, undone: !!r.undone, createdAt: r.created_at,
      }));
    },

    async canUndo(itemId: string): Promise<boolean> {
      const r = await db.first<{ type: TxType }>(
        "SELECT type FROM inventory_transactions WHERE item_id = ? AND undone = 0 AND type <> 'restore' AND deleted_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 1",
        [itemId],
      );
      return !!r && UNDOABLE.includes(r.type);
    },

    /** Items added by *other* members since this user last viewed each location. */
    async newCounts(userId: string, householdId: string): Promise<Record<string, number>> {
      const rows = await db.all<{ location_id: string; n: number }>(
        `SELECT i.location_id, COUNT(*) AS n
           FROM inventory_items i
           LEFT JOIN activity_read_status s
             ON s.user_id = ? AND s.household_id = i.household_id AND s.location_id = i.location_id
          WHERE i.household_id = ? AND i.status = 'active' AND i.deleted_at IS NULL
            AND i.added_by <> ? AND (s.last_seen_at IS NULL OR i.added_at > s.last_seen_at)
          GROUP BY i.location_id`,
        [userId, householdId, userId],
      );
      return Object.fromEntries(rows.map((r) => [r.location_id, r.n]));
    },

    async newItemIds(userId: string, householdId: string): Promise<Set<string>> {
      const rows = await db.all<{ id: string }>(
        `SELECT i.id FROM inventory_items i
           LEFT JOIN activity_read_status s
             ON s.user_id = ? AND s.household_id = i.household_id AND s.location_id = i.location_id
          WHERE i.household_id = ? AND i.status = 'active' AND i.deleted_at IS NULL
            AND i.added_by <> ? AND (s.last_seen_at IS NULL OR i.added_at > s.last_seen_at)`,
        [userId, householdId, userId],
      );
      return new Set(rows.map((r) => r.id));
    },

    /** Clears this user's "new" indicator for a location; other members are unaffected. */
    async markSeen(userId: string, householdId: string, locationId: string): Promise<void> {
      const existing = await db.first<{ id: string }>(
        'SELECT id FROM activity_read_status WHERE user_id = ? AND household_id = ? AND location_id = ?',
        [userId, householdId, locationId],
      );
      const now = ctx.now();
      if (existing) await updateRow(ctx, 'activity_read_status', existing.id, { last_seen_at: now });
      else
        await insertRow(ctx, 'activity_read_status', {
          id: ctx.newId(), user_id: userId, household_id: householdId, location_id: locationId, last_seen_at: now, ...syncCols(ctx),
        });
    },
  };
}

export type InventoryRepo = ReturnType<typeof inventoryRepo>;
