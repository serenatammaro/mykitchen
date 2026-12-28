import { bool } from '@/db/adapter';
import type { Allergen, Difficulty, Recipe, RecipeCategory, RecipeDraft, RecipeIngredient, Unit } from '@/domain/types';

import { insertRow, softDelete, syncCols, updateRow, type RepoContext } from './context';

interface Row {
  id: string; household_id: string | null; owner_id: string | null; title: string; description: string | null;
  image_url: string | null; instructions: string; prep_minutes: number | null; cook_minutes: number | null; servings: number;
  difficulty: Difficulty | null; category: RecipeCategory; dietary_tags: string; allergens: string; source: string | null;
  attribution: string | null; visibility: 'private' | 'household'; is_demo: number;
}
interface IngRow { id: string; recipe_id: string; name: string; quantity: number | null; unit: Unit | null; optional: number }

function toRecipe(r: Row, ings: IngRow[]): Recipe {
  return {
    id: r.id, householdId: r.household_id, ownerId: r.owner_id, title: r.title, description: r.description,
    imageUrl: r.image_url, instructions: r.instructions, prepMinutes: r.prep_minutes, cookMinutes: r.cook_minutes,
    servings: r.servings, difficulty: r.difficulty, category: r.category, dietaryTags: JSON.parse(r.dietary_tags),
    allergens: JSON.parse(r.allergens) as Allergen[], source: r.source, attribution: r.attribution,
    visibility: r.visibility, isDemo: !!r.is_demo,
    ingredients: ings.map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, unit: i.unit, optional: !!i.optional })),
  };
}

function validate(d: RecipeDraft) {
  if (!d.title.trim()) throw new Error('Title is required');
  if (!(d.servings > 0)) throw new Error('Servings must be at least 1');
}

export function recipeRepo(ctx: RepoContext) {
  const { db } = ctx;

  async function insertIngredients(recipeId: string, ings: RecipeIngredient[]) {
    for (const [i, ing] of ings.entries()) {
      if (!ing.name.trim()) continue;
      await insertRow(ctx, 'recipe_ingredients', {
        id: ctx.newId(), recipe_id: recipeId, name: ing.name.trim(), quantity: ing.quantity, unit: ing.quantity === null ? null : ing.unit ?? 'pcs',
        optional: bool(ing.optional), sort_order: i, ...syncCols(ctx),
      });
    }
  }

  const draftCols = (d: RecipeDraft) => ({
    title: d.title.trim(), description: d.description, image_url: d.imageUrl, instructions: d.instructions,
    prep_minutes: d.prepMinutes, cook_minutes: d.cookMinutes, servings: d.servings, difficulty: d.difficulty,
    category: d.category, dietary_tags: JSON.stringify(d.dietaryTags), allergens: JSON.stringify(d.allergens),
    source: d.source, attribution: d.attribution, visibility: d.visibility,
  });

  /** Recipes visible to this user: their own, those shared with the household, and demos. */
  async function list(householdId: string, userId: string): Promise<Recipe[]> {
    const rows = await db.all<Row>(
      `SELECT * FROM recipes WHERE deleted_at IS NULL
          AND (is_demo = 1 OR owner_id = ? OR (household_id = ? AND visibility = 'household'))
        ORDER BY title COLLATE NOCASE`,
      [userId, householdId],
    );
    if (!rows.length) return [];
    const ings = await db.all<IngRow>(
      `SELECT * FROM recipe_ingredients WHERE deleted_at IS NULL AND recipe_id IN (${rows.map(() => '?').join(',')}) ORDER BY sort_order`,
      rows.map((r) => r.id),
    );
    const by = new Map<string, IngRow[]>();
    for (const i of ings) by.set(i.recipe_id, [...(by.get(i.recipe_id) ?? []), i]);
    return rows.map((r) => toRecipe(r, by.get(r.id) ?? []));
  }

  async function get(id: string): Promise<Recipe | null> {
    const r = await db.first<Row>('SELECT * FROM recipes WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!r) return null;
    const ings = await db.all<IngRow>('SELECT * FROM recipe_ingredients WHERE recipe_id = ? AND deleted_at IS NULL ORDER BY sort_order', [id]);
    return toRecipe(r, ings);
  }

  return {
    list,
    get,
    async create(d: RecipeDraft, householdId: string, ownerId: string, demoKey?: string): Promise<Recipe> {
      validate(d);
      return db.tx(async () => {
        const id = ctx.newId();
        await insertRow(ctx, 'recipes', {
          id, household_id: householdId, owner_id: demoKey ? null : ownerId, ...draftCols(d),
          is_demo: bool(!!demoKey), demo_key: demoKey ?? null, ...syncCols(ctx),
        });
        await insertIngredients(id, d.ingredients);
        return (await get(id))!;
      });
    },
    async update(id: string, d: RecipeDraft): Promise<Recipe> {
      validate(d);
      return db.tx(async () => {
        await updateRow(ctx, 'recipes', id, draftCols(d));
        const old = await db.all<{ id: string }>('SELECT id FROM recipe_ingredients WHERE recipe_id = ? AND deleted_at IS NULL', [id]);
        for (const o of old) await softDelete(ctx, 'recipe_ingredients', o.id);
        await insertIngredients(id, d.ingredients);
        return (await get(id))!;
      });
    },
    remove: (id: string) => softDelete(ctx, 'recipes', id),

    async favourites(userId: string): Promise<Set<string>> {
      const rows = await db.all<{ recipe_id: string }>('SELECT recipe_id FROM recipe_favourites WHERE user_id = ? AND deleted_at IS NULL', [userId]);
      return new Set(rows.map((r) => r.recipe_id));
    },
    async toggleFavourite(recipeId: string, userId: string): Promise<boolean> {
      const row = await db.first<{ id: string; deleted_at: string | null }>(
        'SELECT id, deleted_at FROM recipe_favourites WHERE recipe_id = ? AND user_id = ?',
        [recipeId, userId],
      );
      if (!row) {
        await insertRow(ctx, 'recipe_favourites', { id: ctx.newId(), recipe_id: recipeId, user_id: userId, ...syncCols(ctx) });
        return true;
      }
      if (row.deleted_at) {
        await updateRow(ctx, 'recipe_favourites', row.id, { deleted_at: null });
        return true;
      }
      await softDelete(ctx, 'recipe_favourites', row.id);
      return false;
    },

    async hasDemos(): Promise<boolean> {
      const r = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM recipes WHERE is_demo = 1');
      return (r?.n ?? 0) > 0;
    },
  };
}

export type RecipeRepo = ReturnType<typeof recipeRepo>;
