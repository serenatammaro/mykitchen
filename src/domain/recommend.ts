/**
 * "What shall we cook tonight?" — deterministic, rule-based recommendation engine.
 *
 * Safety rules:
 * - Items past a use-by date are never used.
 * - Items past a best-before / estimated date are not used automatically; they are returned in
 *   `needsReview` so the UI can ask the user.
 * - When several batches match, the earliest-expiring eligible batch is used first.
 */
import { byExpiry, expiryGroup, safetyLevel, urgency, type ExpiryGroup } from './expiry';
import { isStaple, itemMatchesIngredient } from './ingredients';
import type { Allergen, InventoryItem, ISODate, Recipe, RecipeIngredient, Unit } from './types';
import { amountIn } from './units';

export type MatchStatus = 'staple' | 'have' | 'partial' | 'missing';

export interface BatchUse {
  itemId: string;
  name: string;
  expiryDate: ISODate | null;
  group: ExpiryGroup;
  /** Amount taken from this batch in the ingredient's unit; null when not convertible. */
  amount: number | null;
  unit: Unit | null;
}

export interface IngredientMatch {
  ingredient: RecipeIngredient;
  /** Quantity needed for the chosen servings. */
  needed: number | null;
  status: MatchStatus;
  uses: BatchUse[];
  /** False when the inventory quantity could not be compared (e.g. "1 pack" vs "200 g"). */
  quantityKnown: boolean;
  /** Matching items left out because they are past a best-before or estimated date. */
  needsReview: InventoryItem[];
}

export interface RecipeSuggestion {
  recipe: Recipe;
  servings: number;
  matches: IngredientMatch[];
  percent: number;
  available: string[];
  missing: string[];
  expiringUsed: BatchUse[];
  needsReview: InventoryItem[];
  totalMinutes: number | null;
  favourite: boolean;
  score: number;
}

export interface RecommendInput {
  recipes: Recipe[];
  inventory: InventoryItem[];
  staples: string[];
  favourites: Set<string>;
  today: ISODate;
  servings?: Record<string, number>;
  excludeAllergens?: Allergen[];
}

export interface Recommendations {
  haveEverything: RecipeSuggestion[];
  missingFew: RecipeSuggestion[];
  useSoon: RecipeSuggestion[];
  quick: RecipeSuggestion[];
  favourites: RecipeSuggestion[];
  all: RecipeSuggestion[];
}

const QUICK_MINUTES = 30;

export function matchIngredient(
  ing: RecipeIngredient,
  factor: number,
  inventory: InventoryItem[],
  staples: string[],
  today: ISODate,
): IngredientMatch {
  const needed = ing.quantity !== null ? Math.round(ing.quantity * factor * 100) / 100 : null;
  const base = { ingredient: ing, needed, uses: [] as BatchUse[], quantityKnown: true, needsReview: [] as InventoryItem[] };

  if (isStaple(ing.name, staples)) return { ...base, status: 'staple' };

  const candidates = inventory.filter((i) => i.status === 'active' && i.quantity > 0 && itemMatchesIngredient(i.name, ing.name));
  const eligible = candidates
    .filter((i) => {
      const s = safetyLevel(i, today);
      return s === 'ok' || s === 'unknown';
    })
    .sort(byExpiry);
  const needsReview = candidates.filter((i) => safetyLevel(i, today) === 'check');

  if (!eligible.length) return { ...base, status: 'missing', needsReview };

  const toUse = (i: InventoryItem, amount: number | null): BatchUse => ({
    itemId: i.id,
    name: i.name,
    expiryDate: i.expiryDate,
    group: expiryGroup(i, today),
    amount,
    unit: ing.unit,
  });

  if (needed === null || ing.unit === null) {
    return { ...base, status: 'have', uses: [toUse(eligible[0], null)], quantityKnown: needed === null, needsReview };
  }

  let remaining = needed;
  const uses: BatchUse[] = [];
  for (const batch of eligible) {
    const available = amountIn(batch, ing.unit);
    if (available === null) {
      // Can't compare units: assume this batch covers it, but say we don't know.
      uses.push(toUse(batch, null));
      return { ...base, status: 'have', uses, quantityKnown: false, needsReview };
    }
    const take = Math.min(remaining, available);
    if (take > 0) uses.push(toUse(batch, Math.round(take * 100) / 100));
    remaining -= take;
    if (remaining <= 1e-9) break;
  }
  return { ...base, status: remaining > 1e-9 ? 'partial' : 'have', uses, needsReview };
}

export function evaluateRecipe(
  recipe: Recipe,
  input: Omit<RecommendInput, 'recipes'>,
): RecipeSuggestion {
  const servings = input.servings?.[recipe.id] ?? recipe.servings;
  const factor = recipe.servings > 0 ? servings / recipe.servings : 1;
  const matches = recipe.ingredients.map((ing) => matchIngredient(ing, factor, input.inventory, input.staples, input.today));

  const required = matches.filter((m) => !m.ingredient.optional);
  const haveCount = required.filter((m) => m.status === 'have' || m.status === 'staple').length;
  const partialCount = required.filter((m) => m.status === 'partial').length;
  const missingReq = required.filter((m) => m.status === 'missing');
  const percent = required.length ? Math.round((100 * (haveCount + partialCount * 0.5)) / required.length) : 100;

  const expiringUsed = matches.flatMap((m) => m.uses).filter((u) => ['today', 'tomorrow', 'within3', 'within7'].includes(u.group));
  const urgencySum = matches
    .flatMap((m) => m.uses)
    .reduce((sum, u) => sum + urgency({ expiryDate: u.expiryDate, dateType: 'best_before' }, input.today), 0);
  const totalMinutes =
    recipe.prepMinutes === null && recipe.cookMinutes === null ? null : (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);
  const favourite = input.favourites.has(recipe.id);

  const score =
    percent +
    urgencySum -
    8 * missingReq.length -
    4 * partialCount +
    (favourite ? 10 : 0) +
    (totalMinutes !== null && totalMinutes <= QUICK_MINUTES ? 3 : 0);

  return {
    recipe,
    servings,
    matches,
    percent,
    available: matches.filter((m) => m.status !== 'missing').map((m) => m.ingredient.name),
    missing: missingReq.map((m) => m.ingredient.name),
    expiringUsed,
    needsReview: [...new Map(matches.flatMap((m) => m.needsReview).map((i) => [i.id, i])).values()],
    totalMinutes,
    favourite,
    score,
  };
}

export function recommend(input: RecommendInput): Recommendations {
  const excluded = new Set(input.excludeAllergens ?? []);
  const all = input.recipes
    .filter((r) => !r.allergens.some((a) => excluded.has(a)))
    .map((r) => evaluateRecipe(r, input))
    .sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title));

  const partial = (s: RecipeSuggestion) => s.matches.some((m) => !m.ingredient.optional && m.status === 'partial');
  return {
    all,
    haveEverything: all.filter((s) => s.missing.length === 0 && !partial(s)),
    missingFew: all.filter((s) => s.missing.length >= 1 && s.missing.length <= 2),
    useSoon: all
      .filter((s) => s.expiringUsed.length > 0 && s.percent >= 50)
      .sort((a, b) => urgencyOf(b, input.today) - urgencyOf(a, input.today) || b.score - a.score),
    quick: all.filter((s) => s.totalMinutes !== null && s.totalMinutes <= QUICK_MINUTES && s.percent >= 50),
    favourites: all.filter((s) => s.favourite),
  };
}

function urgencyOf(s: RecipeSuggestion, today: ISODate): number {
  return s.expiringUsed.reduce((sum, u) => sum + urgency({ expiryDate: u.expiryDate, dateType: 'best_before' }, today), 0);
}
