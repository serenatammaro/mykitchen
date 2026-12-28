import type { Db } from '@/db/adapter';
import { toISODate } from '@/domain/dates';

import type { RepoContext } from './context';
import { householdRepo } from './household';
import { inventoryRepo } from './inventory';
import { productRepo } from './products';
import { recipeRepo } from './recipes';
import { settingsRepo } from './settings';

export function createRepositories(db: Db, newId: () => string, clock: () => Date = () => new Date()) {
  const ctx: RepoContext = {
    db,
    newId,
    now: () => clock().toISOString(),
    today: () => toISODate(clock()),
  };
  return {
    ctx,
    household: householdRepo(ctx),
    inventory: inventoryRepo(ctx),
    products: productRepo(ctx),
    recipes: recipeRepo(ctx),
    settings: settingsRepo(ctx),

    /** Structured export of all household data (privacy: data portability). */
    async exportHousehold(householdId: string): Promise<Record<string, unknown>> {
      const q = (sql: string) => db.all<Record<string, unknown>>(sql, [householdId]);
      return {
        format: 'mykitchen-export',
        version: 1,
        exportedAt: ctx.now(),
        household: await q('SELECT * FROM households WHERE id = ?'),
        members: await q('SELECT m.*, u.display_name FROM household_members m JOIN users u ON u.id = m.user_id WHERE m.household_id = ?'),
        locations: await q('SELECT * FROM storage_locations WHERE household_id = ?'),
        inventory: await q('SELECT * FROM inventory_items WHERE household_id = ? AND deleted_at IS NULL'),
        transactions: await q('SELECT * FROM inventory_transactions WHERE household_id = ?'),
        recipes: await q('SELECT * FROM recipes WHERE household_id = ? AND is_demo = 0 AND deleted_at IS NULL'),
        recipeIngredients: await q(
          'SELECT ri.* FROM recipe_ingredients ri JOIN recipes r ON r.id = ri.recipe_id WHERE r.household_id = ? AND r.is_demo = 0 AND ri.deleted_at IS NULL',
        ),
        staples: await q('SELECT * FROM staples WHERE household_id = ? AND deleted_at IS NULL'),
      };
    },

    /** Deletes every local row (used by "Delete all my data"). */
    async wipeAll(): Promise<void> {
      const tables = [
        'sync_outbox', 'app_settings', 'notification_preferences', 'shopping_list_items', 'shopping_lists', 'staples',
        'recipe_favourites', 'recipe_ingredients', 'recipes', 'activity_read_status', 'household_activity',
        'inventory_transactions', 'inventory_items', 'products', 'storage_locations', 'household_members', 'households', 'users',
      ];
      await db.tx(async () => {
        for (const t of tables) await db.run(`DELETE FROM ${t}`);
      });
    },
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
