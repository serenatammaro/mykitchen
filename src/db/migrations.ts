import type { Db } from './adapter';

/**
 * Append-only list of migrations. Never edit a migration that has shipped: add a new one.
 * Applied in order based on PRAGMA user_version.
 *
 * Every synced table has: id (UUID), created_at, updated_at, deleted_at (tombstone), version.
 */
const SYNC_COLS = `
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1`;

export const MIGRATIONS: string[] = [
  // 1 — initial schema
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY NOT NULL,
    display_name TEXT NOT NULL,
    email TEXT,
    ${SYNC_COLS}
  );
  CREATE TABLE households (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    invite_code TEXT,
    ${SYNC_COLS}
  );
  CREATE TABLE household_members (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT NOT NULL REFERENCES households(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK (role IN ('owner','member')),
    joined_at TEXT NOT NULL,
    ${SYNC_COLS},
    UNIQUE (household_id, user_id)
  );
  CREATE TABLE storage_locations (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT NOT NULL REFERENCES households(id),
    kind TEXT NOT NULL CHECK (kind IN ('fridge','freezer','pantry','custom')),
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    ${SYNC_COLS}
  );
  CREATE TABLE products (
    id TEXT PRIMARY KEY NOT NULL,
    barcode TEXT UNIQUE,
    name TEXT NOT NULL,
    brand TEXT,
    image_url TEXT,
    category TEXT NOT NULL DEFAULT 'other',
    package_size TEXT,
    unit TEXT,
    ingredients_text TEXT,
    allergens TEXT,
    nutriments TEXT,
    source TEXT NOT NULL CHECK (source IN ('off','manual')),
    fetched_at TEXT,
    ${SYNC_COLS}
  );
  CREATE TABLE inventory_items (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT NOT NULL REFERENCES households(id),
    product_id TEXT REFERENCES products(id),
    name TEXT NOT NULL,
    barcode TEXT,
    brand TEXT,
    image_url TEXT,
    category TEXT NOT NULL DEFAULT 'other',
    package_size TEXT,
    unit TEXT NOT NULL DEFAULT 'pcs',
    quantity REAL NOT NULL DEFAULT 1 CHECK (quantity >= 0),
    location_id TEXT NOT NULL REFERENCES storage_locations(id),
    expiry_date TEXT,
    date_type TEXT NOT NULL DEFAULT 'unknown' CHECK (date_type IN ('use_by','best_before','estimated','unknown','none')),
    purchase_date TEXT,
    added_at TEXT NOT NULL,
    opened INTEGER NOT NULL DEFAULT 0,
    opened_at TEXT,
    frozen_at TEXT,
    notes TEXT,
    added_by TEXT NOT NULL REFERENCES users(id),
    updated_by TEXT NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','consumed','discarded')),
    ${SYNC_COLS}
  );
  CREATE INDEX idx_items_household_status ON inventory_items(household_id, status);
  CREATE INDEX idx_items_barcode ON inventory_items(barcode);
  CREATE TABLE inventory_transactions (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT NOT NULL,
    item_id TEXT NOT NULL REFERENCES inventory_items(id),
    user_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('add','adjust','open','consume','discard','move','freeze','edit','restore')),
    quantity_delta REAL,
    from_location_id TEXT,
    to_location_id TEXT,
    prev_status TEXT,
    prev_opened INTEGER,
    prev_frozen_at TEXT,
    undone INTEGER NOT NULL DEFAULT 0,
    ${SYNC_COLS}
  );
  CREATE INDEX idx_tx_item ON inventory_transactions(item_id, created_at);
  CREATE TABLE household_activity (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    item_id TEXT,
    location_id TEXT,
    summary TEXT,
    ${SYNC_COLS}
  );
  CREATE INDEX idx_activity_household ON household_activity(household_id, created_at);
  CREATE TABLE activity_read_status (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    household_id TEXT NOT NULL,
    location_id TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    ${SYNC_COLS},
    UNIQUE (user_id, household_id, location_id)
  );
  CREATE TABLE recipes (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT,
    owner_id TEXT,
    title TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    instructions TEXT NOT NULL DEFAULT '',
    prep_minutes INTEGER,
    cook_minutes INTEGER,
    servings INTEGER NOT NULL DEFAULT 2,
    difficulty TEXT,
    category TEXT NOT NULL DEFAULT 'dinner',
    dietary_tags TEXT NOT NULL DEFAULT '[]',
    allergens TEXT NOT NULL DEFAULT '[]',
    source TEXT,
    attribution TEXT,
    visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','household')),
    is_demo INTEGER NOT NULL DEFAULT 0,
    demo_key TEXT,
    ${SYNC_COLS}
  );
  CREATE TABLE recipe_ingredients (
    id TEXT PRIMARY KEY NOT NULL,
    recipe_id TEXT NOT NULL REFERENCES recipes(id),
    name TEXT NOT NULL,
    quantity REAL,
    unit TEXT,
    optional INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    ${SYNC_COLS}
  );
  CREATE INDEX idx_ing_recipe ON recipe_ingredients(recipe_id);
  CREATE TABLE recipe_favourites (
    id TEXT PRIMARY KEY NOT NULL,
    recipe_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    ${SYNC_COLS},
    UNIQUE (recipe_id, user_id)
  );
  CREATE TABLE staples (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT NOT NULL,
    name TEXT NOT NULL,
    ${SYNC_COLS}
  );
  CREATE TABLE shopping_lists (
    id TEXT PRIMARY KEY NOT NULL,
    household_id TEXT NOT NULL,
    name TEXT NOT NULL,
    ${SYNC_COLS}
  );
  CREATE TABLE shopping_list_items (
    id TEXT PRIMARY KEY NOT NULL,
    list_id TEXT NOT NULL REFERENCES shopping_lists(id),
    name TEXT NOT NULL,
    quantity REAL,
    unit TEXT,
    purchased INTEGER NOT NULL DEFAULT 0,
    recipe_id TEXT,
    added_by TEXT,
    ${SYNC_COLS}
  );
  CREATE TABLE notification_preferences (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL UNIQUE,
    enabled INTEGER NOT NULL DEFAULT 0,
    days_before INTEGER NOT NULL DEFAULT 1,
    time TEXT NOT NULL DEFAULT '18:00',
    mode TEXT NOT NULL DEFAULT 'daily' CHECK (mode IN ('daily','individual')),
    location_kinds TEXT NOT NULL DEFAULT '["fridge","freezer","pantry"]',
    ${SYNC_COLS}
  );
  CREATE TABLE app_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE TABLE sync_outbox (
    id TEXT PRIMARY KEY NOT NULL,
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL,
    op TEXT NOT NULL CHECK (op IN ('insert','update','delete')),
    payload TEXT,
    created_at TEXT NOT NULL
  );
  `,
];

export async function migrate(db: Db): Promise<number> {
  await db.exec('PRAGMA foreign_keys = ON;');
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    await db.tx(async () => {
      await db.exec(sql);
      await db.exec(`PRAGMA user_version = ${version + 1}`);
    });
    version++;
  }
  return version;
}
