import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

import { demoRecipes } from '@/data/demoRecipes';
import { migrate } from '@/db/migrations';
import { createRepositories } from '@/repositories';
import { mergeQuantity, resolveRow } from '@/sync/conflict';

import { nodeDb, setup } from './nodeDb';

describe('migrations', () => {
  it('creates the schema once and is idempotent', async () => {
    const db = nodeDb();
    expect(await migrate(db)).toBe(1);
    expect(await migrate(db)).toBe(1);
    const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
    expect(tables.map((t) => t.name)).toEqual(
      expect.arrayContaining(['inventory_items', 'inventory_transactions', 'products', 'recipes', 'sync_outbox', 'activity_read_status']),
    );
  });
});

describe('local setup', () => {
  it('creates user, household, three locations and staples once', async () => {
    const { repos, session } = await setup();
    expect(await repos.household.listLocations(session.householdId)).toHaveLength(3);
    const again = await repos.household.ensureLocalSetup({ userName: 'X', householdName: 'Y', locations: { fridge: 'a', freezer: 'b', pantry: 'c' }, staples: [] });
    expect(again.userId).toBe(session.userId);
    expect((await repos.household.listStaples(session.householdId)).map((s) => s.name)).toEqual(['olive oil', 'salt']);
  });
});

describe('inventory', () => {
  it('adds, edits and lists items, with activity and outbox entries', async () => {
    const { repos, session, loc, db } = await setup();
    const item = await repos.inventory.add({ householdId: session.householdId, name: ' Yogurt ', quantity: 2, locationId: loc('fridge'), expiryDate: '2027-01-05', dateType: 'use_by' }, session.userId);
    expect(item).toMatchObject({ name: 'Yogurt', quantity: 2, dateType: 'use_by', status: 'active', addedBy: session.userId, purchaseDate: '2026-12-28' });
    const edited = await repos.inventory.edit(item.id, { brand: 'Muller', opened: true }, session.userId);
    expect(edited).toMatchObject({ brand: 'Muller', opened: true });
    expect(edited.openedAt).not.toBeNull();
    expect(await repos.inventory.listActive(session.householdId)).toHaveLength(1);
    const outbox = await db.all<{ table_name: string }>("SELECT table_name FROM sync_outbox WHERE table_name = 'inventory_items'");
    expect(outbox.length).toBe(2);
    const activity = await repos.household.activity(session.householdId);
    expect(activity.map((a) => a.type)).toEqual(['edit', 'add']);
  });

  it('rejects invalid input', async () => {
    const { repos, session, loc } = await setup();
    await expect(repos.inventory.add({ householdId: session.householdId, name: '  ', locationId: loc('fridge') }, session.userId)).rejects.toThrow();
    await expect(repos.inventory.add({ householdId: session.householdId, name: 'x', quantity: -1, locationId: loc('fridge') }, session.userId)).rejects.toThrow();
    await expect(repos.inventory.add({ householdId: session.householdId, name: 'x', locationId: loc('fridge'), expiryDate: '2027-01-01', dateType: 'unknown' }, session.userId)).rejects.toThrow();
  });

  it('keeps separate batches of the same product with different expiry dates', async () => {
    const { repos, session, loc } = await setup();
    const product = await repos.products.upsert({ barcode: '8001505005707', name: 'Yogurt bianco', brand: null, imageUrl: null, category: 'dairy', packageSize: '125 g', unit: 'pcs', ingredientsText: null, allergens: [], nutriments: null, source: 'manual' });
    const a = await repos.inventory.add({ householdId: session.householdId, productId: product.id, barcode: product.barcode, name: product.name, locationId: loc('fridge'), expiryDate: '2027-01-03', dateType: 'use_by' }, session.userId);
    const b = await repos.inventory.add({ householdId: session.householdId, productId: product.id, barcode: product.barcode, name: product.name, locationId: loc('fridge'), expiryDate: '2027-01-10', dateType: 'use_by' }, session.userId);
    expect(a.id).not.toBe(b.id);
    const items = await repos.inventory.listActive(session.householdId);
    expect(items.map((i) => i.expiryDate).sort()).toEqual(['2027-01-03', '2027-01-10']);
    await repos.inventory.consume(a.id, session.userId);
    expect((await repos.inventory.listActive(session.householdId)).map((i) => i.id)).toEqual([b.id]);
  });

  it('adjusts quantities, clamps at zero, auto-consumes and undoes', async () => {
    const { repos, session, loc, advance } = await setup();
    const item = await repos.inventory.add({ householdId: session.householdId, name: 'Eggs', quantity: 6, locationId: loc('fridge') }, session.userId);
    advance(1000);
    expect((await repos.inventory.adjustQuantity(item.id, -2, session.userId)).quantity).toBe(4);
    advance(1000);
    const zero = await repos.inventory.adjustQuantity(item.id, -10, session.userId);
    expect(zero).toMatchObject({ quantity: 0, status: 'consumed' });
    advance(1000);
    expect(await repos.inventory.undoLast(item.id, session.userId)).toMatchObject({ quantity: 4, status: 'active' });
    advance(1000);
    expect(await repos.inventory.undoLast(item.id, session.userId)).toMatchObject({ quantity: 6 });
    advance(1000);
    expect(await repos.inventory.undoLast(item.id, session.userId)).toBeNull(); // only "add" left: not undoable
    expect((await repos.inventory.setQuantity(item.id, 2.5, session.userId)).quantity).toBe(2.5);
  });

  it('marks opened, moves, freezes, discards — each undoable', async () => {
    const { repos, session, loc, advance } = await setup();
    const item = await repos.inventory.add({ householdId: session.householdId, name: 'Salmon', quantity: 1, locationId: loc('fridge') }, session.userId);
    advance(1000);
    expect((await repos.inventory.markOpened(item.id, session.userId)).opened).toBe(true);
    advance(1000);
    const frozen = await repos.inventory.freeze(item.id, loc('freezer'), session.userId);
    expect(frozen.locationId).toBe(loc('freezer'));
    expect(frozen.frozenAt).not.toBeNull();
    advance(1000);
    const back = await repos.inventory.undoLast(item.id, session.userId);
    expect(back).toMatchObject({ locationId: loc('fridge'), frozenAt: null });
    advance(1000);
    expect((await repos.inventory.undoLast(item.id, session.userId))!.opened).toBe(false);
    advance(1000);
    expect((await repos.inventory.move(item.id, loc('pantry'), session.userId)).locationId).toBe(loc('pantry'));
    advance(1000);
    expect(await repos.inventory.discard(item.id, session.userId)).toMatchObject({ status: 'discarded', quantity: 0 });
    advance(1000);
    expect(await repos.inventory.undoLast(item.id, session.userId)).toMatchObject({ status: 'active', quantity: 1 });
    const txs = await repos.inventory.transactions(item.id);
    expect(txs.filter((t) => t.undone).map((t) => t.type).sort()).toEqual(['discard', 'freeze', 'open']);
  });

  it('persists data across reopening the database file (offline persistence)', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'mk-')), 'test.db');
    const first = await setup(undefined, path);
    await first.repos.inventory.add({ householdId: first.session.householdId, name: 'Milk', locationId: first.loc('fridge') }, first.session.userId);
    const db2 = nodeDb(path);
    await migrate(db2);
    const repos2 = createRepositories(db2, randomUUID);
    const session2 = await repos2.household.getSession();
    expect(session2?.userId).toBe(first.session.userId);
    expect((await repos2.inventory.listActive(session2!.householdId)).map((i) => i.name)).toEqual(['Milk']);
  });
});

describe('household permissions and new-item indicators', () => {
  it('shows other members’ new items per location and clears only for the viewer', async () => {
    const { repos, session, loc, db, advance } = await setup();
    // Simulate a second member (as Phase 3 sync would insert): user B in the same household.
    const now = '2026-12-28T10:00:00.000Z';
    await db.run('INSERT INTO users (id, display_name, created_at, updated_at) VALUES (?,?,?,?)', ['user-b', 'B', now, now]);
    await db.run("INSERT INTO household_members (id, household_id, user_id, role, joined_at, created_at, updated_at) VALUES ('m-b', ?, 'user-b', 'member', ?, ?, ?)", [session.householdId, now, now, now]);
    expect(await repos.household.isMember('user-b', session.householdId)).toBe(true);
    expect(await repos.household.isMember('stranger', session.householdId)).toBe(false);

    advance(1000);
    await repos.inventory.add({ householdId: session.householdId, name: 'Salmon', locationId: loc('fridge') }, 'user-b');
    await repos.inventory.add({ householdId: session.householdId, name: 'Peas', locationId: loc('freezer') }, 'user-b');
    await repos.inventory.add({ householdId: session.householdId, name: 'Mine', locationId: loc('fridge') }, session.userId);

    expect(await repos.inventory.newCounts(session.userId, session.householdId)).toEqual({ [loc('fridge')]: 1, [loc('freezer')]: 1 });
    expect(await repos.inventory.newCounts('user-b', session.householdId)).toEqual({ [loc('fridge')]: 1 });

    advance(1000);
    await repos.inventory.markSeen(session.userId, session.householdId, loc('fridge'));
    expect(await repos.inventory.newCounts(session.userId, session.householdId)).toEqual({ [loc('freezer')]: 1 });
    expect(await repos.inventory.newCounts('user-b', session.householdId)).toEqual({ [loc('fridge')]: 1 }); // unaffected
    expect((await repos.household.members(session.householdId)).map((m) => m.displayName)).toEqual(['Me', 'B']);
  });
});

describe('recipes', () => {
  it('creates, updates, favourites, hides private recipes from others and seeds demos', async () => {
    const { repos, session } = await setup();
    for (const d of demoRecipes('it')) await repos.recipes.create(d, session.householdId, session.userId, d.demoKey);
    expect(await repos.recipes.hasDemos()).toBe(true);
    const mine = await repos.recipes.create(
      { title: 'Mia', description: null, imageUrl: null, instructions: '', prepMinutes: 5, cookMinutes: 5, servings: 2, difficulty: null, category: 'snack', dietaryTags: [], allergens: [], source: null, attribution: null, visibility: 'private', ingredients: [{ name: 'pane', quantity: 2, unit: 'pcs', optional: false }] },
      session.householdId,
      session.userId,
    );
    expect((await repos.recipes.list(session.householdId, session.userId)).length).toBe(9);
    expect((await repos.recipes.list(session.householdId, 'other-user')).some((r) => r.id === mine.id)).toBe(false);

    const updated = await repos.recipes.update(mine.id, { ...mine, title: 'Mia 2', ingredients: [{ name: 'burro', quantity: 10, unit: 'g', optional: false }] });
    expect(updated.title).toBe('Mia 2');
    expect(updated.ingredients.map((i) => i.name)).toEqual(['burro']);

    expect(await repos.recipes.toggleFavourite(mine.id, session.userId)).toBe(true);
    expect((await repos.recipes.favourites(session.userId)).has(mine.id)).toBe(true);
    expect(await repos.recipes.toggleFavourite(mine.id, session.userId)).toBe(false);
    expect(await repos.recipes.toggleFavourite(mine.id, session.userId)).toBe(true);

    await repos.recipes.remove(mine.id);
    expect(await repos.recipes.get(mine.id)).toBeNull();
  });
});

describe('products cache', () => {
  it('caches by barcode and lets user corrections overwrite', async () => {
    const { repos } = await setup();
    await repos.products.upsert({ barcode: '123', name: 'Latte', brand: 'X', imageUrl: null, category: 'dairy', packageSize: '1 l', unit: 'pcs', ingredientsText: null, allergens: ['en:milk'], nutriments: null, source: 'off' });
    await repos.products.upsert({ barcode: '123', name: 'Latte intero', brand: 'X', imageUrl: null, category: 'dairy', packageSize: '1 l', unit: 'pcs', ingredientsText: null, allergens: [], nutriments: null, source: 'manual' });
    expect(await repos.products.findByBarcode('123')).toMatchObject({ name: 'Latte intero', source: 'manual' });
    expect((await repos.products.searchByName('intero')).length).toBe(1);
    expect((await repos.products.searchByName('100%')).length).toBe(0);
  });
});

describe('export and wipe', () => {
  it('exports household data and deletes everything on request', async () => {
    const { repos, session, loc } = await setup();
    await repos.inventory.add({ householdId: session.householdId, name: 'Milk', locationId: loc('fridge') }, session.userId);
    const exp = await repos.exportHousehold(session.householdId);
    expect((exp.inventory as unknown[]).length).toBe(1);
    await repos.wipeAll();
    expect(await repos.household.getSession()).toBeNull();
  });
});

describe('sync conflict rules (Phase 3 groundwork)', () => {
  it('merges concurrent quantity deltas once each', () => {
    expect(mergeQuantity(6, [{ id: 'a', delta: -1 }, { id: 'b', delta: -2 }, { id: 'a', delta: -1 }])).toBe(3);
    expect(mergeQuantity(1, [{ id: 'a', delta: -1 }, { id: 'b', delta: -1 }])).toBe(0);
  });
  it('lets deletion / consumption win over earlier concurrent edits, but a later restore wins', () => {
    const base: { id: string; version: number; deleted_at: string | null } = { id: '1', version: 2, deleted_at: null };
    const edited: Record<string, unknown> & { id: string; version: number; deleted_at: string | null; updated_at: string } = { ...base, updated_at: '2026-12-28T10:00:01Z', status: 'active', notes: 'x', version: 3 };
    const consumed = { ...base, updated_at: '2026-12-28T10:00:00Z', status: 'consumed', version: 3 };
    expect(resolveRow(edited, consumed).status).toBe('consumed');
    const restored = { ...base, updated_at: '2026-12-28T10:00:05Z', status: 'active', version: 4 };
    expect(resolveRow(consumed, restored).status).toBe('active');
    const deleted = { ...base, updated_at: '2026-12-28T09:00:00Z', deleted_at: '2026-12-28T09:00:00Z', version: 3 };
    expect(resolveRow(edited, deleted).deleted_at).not.toBeNull();
  });
  it('uses last-writer-wins otherwise', () => {
    const a = { id: '1', updated_at: '2026-12-28T10:00:00Z', version: 2, deleted_at: null, name: 'a' };
    const b = { ...a, updated_at: '2026-12-28T10:00:01Z', name: 'b' };
    expect(resolveRow(a, b).name).toBe('b');
    expect(resolveRow(b, a).name).toBe('b');
  });
});
