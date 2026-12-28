import { demoRecipes } from '@/data/demoRecipes';
import { addDays } from '../dates';
import { canonicalIngredient, isStaple, itemMatchesIngredient } from '../ingredients';
import { parseIngredientLine, parseRecipeImport, parseRecipeJson, parseRecipeText } from '../recipeImport';
import { evaluateRecipe, recommend } from '../recommend';
import type { InventoryItem, Recipe } from '../types';
import { amountIn, convert, parsePackageSize } from '../units';

const today = '2026-12-28';
let n = 0;
function item(name: string, quantity: number, unit: InventoryItem['unit'], expiryOffset: number | null, extra: Partial<InventoryItem> = {}): InventoryItem {
  n++;
  return {
    id: `item-${n}`, householdId: 'h', productId: null, name, barcode: null, brand: null, imageUrl: null, category: 'other',
    packageSize: null, unit, quantity, locationId: 'fridge', expiryDate: expiryOffset === null ? null : addDays(today, expiryOffset),
    dateType: expiryOffset === null ? 'unknown' : 'use_by', purchaseDate: null, addedAt: '', opened: false, openedAt: null,
    frozenAt: null, notes: null, addedBy: 'u', updatedBy: 'u', status: 'active', updatedAt: '', ...extra,
  };
}
function recipe(id: string, ingredients: [string, number | null, InventoryItem['unit'] | null, boolean?][], extra: Partial<Recipe> = {}): Recipe {
  return {
    id, householdId: 'h', ownerId: 'u', title: id, description: null, imageUrl: null, instructions: '', prepMinutes: 10, cookMinutes: 30,
    servings: 2, difficulty: null, category: 'dinner', dietaryTags: [], allergens: [], source: null, attribution: null,
    visibility: 'household', isDemo: false,
    ingredients: ingredients.map(([name, quantity, unit, optional]) => ({ name, quantity, unit, optional: !!optional })),
    ...extra,
  };
}

describe('ingredient normalisation and synonyms', () => {
  it.each([
    ['Tomatoes', 'tomato'],
    ['pomodori', 'tomato'],
    ['Mozzarella cheese', 'mozzarella'],
    ['zucchini', 'courgette'],
    ['Courgettes', 'courgette'],
    ['eggplant', 'aubergine'],
    ['Melanzane', 'aubergine'],
    ['uova', 'egg'],
    ['olio extravergine di oliva', 'olive_oil'],
  ])('%s → %s', (input, id) => expect(canonicalIngredient(input)).toBe(id));

  it('matches branded inventory names to recipe ingredients across languages', () => {
    expect(itemMatchesIngredient('Mozzarella di bufala Granarolo', 'mozzarella')).toBe(true);
    expect(itemMatchesIngredient('Pomodorini ciliegino', 'tomatoes')).toBe(true);
    expect(itemMatchesIngredient('Zucchine', 'courgette')).toBe(true);
  });
  it('lets specific items satisfy generic ingredients, not the reverse', () => {
    expect(itemMatchesIngredient('Spaghetti n.5', 'pasta')).toBe(true);
    expect(itemMatchesIngredient('Pasta', 'spaghetti')).toBe(false);
  });
  it('does not confuse different ingredients', () => {
    expect(itemMatchesIngredient('Peperoni rossi', 'black pepper')).toBe(false);
    expect(itemMatchesIngredient('Latte intero', 'yoghurt')).toBe(false);
  });
  it('matches unknown ingredients word by word', () => {
    expect(itemMatchesIngredient('Tahini organic', 'tahini')).toBe(true);
  });
  it('recognises household staples in either language', () => {
    expect(isStaple('sale', ['salt', 'pepper', 'olive oil'])).toBe(true);
    expect(isStaple('olio extravergine di oliva', ['salt', 'olive oil'])).toBe(true);
    expect(isStaple('spinach', ['salt'])).toBe(false);
  });
});

describe('units', () => {
  it('converts within mass and volume only', () => {
    expect(convert(1, 'kg', 'g')).toBe(1000);
    expect(convert(250, 'ml', 'l')).toBe(0.25);
    expect(convert(100, 'g', 'ml')).toBeNull();
    expect(convert(1, 'pack', 'g')).toBeNull();
  });
  it('parses package sizes and uses them for packs', () => {
    expect(parsePackageSize('500 g')).toEqual({ quantity: 500, unit: 'g' });
    expect(parsePackageSize('1,5 L')).toEqual({ quantity: 1.5, unit: 'l' });
    expect(parsePackageSize('6 x 125 g')).toEqual({ quantity: 750, unit: 'g' });
    expect(parsePackageSize('33 cl')).toEqual({ quantity: 330, unit: 'ml' });
    expect(amountIn({ quantity: 2, unit: 'pack', packageSize: '500 g' }, 'g')).toBe(1000);
    expect(amountIn({ quantity: 2, unit: 'pack', packageSize: null }, 'g')).toBeNull();
  });
});

describe('recommendation engine', () => {
  const staples = ['salt', 'olive oil', 'water'];
  const caprese = recipe('caprese', [['mozzarella', 250, 'g'], ['tomatoes', 300, 'g'], ['basil', null, null, true], ['olive oil', null, null], ['salt', null, null]], { prepMinutes: 10, cookMinutes: 0 });
  const frittata = recipe('frittata', [['eggs', 4, 'pcs'], ['courgettes', 300, 'g'], ['parmesan', 30, 'g']]);
  const salmon = recipe('salmon', [['salmon', 300, 'g'], ['spinach', 200, 'g'], ['lemon', 1, 'pcs']]);

  it('classifies have / partial / missing / staple and computes percentages', () => {
    const inv = [item('Mozzarella', 250, 'g', 2), item('Pomodori', 150, 'g', 5)];
    const s = evaluateRecipe(caprese, { inventory: inv, staples, favourites: new Set(), today });
    const status = Object.fromEntries(s.matches.map((m) => [m.ingredient.name, m.status]));
    expect(status).toEqual({ mozzarella: 'have', tomatoes: 'partial', basil: 'missing', 'olive oil': 'staple', salt: 'staple' });
    expect(s.missing).toEqual([]); // basil is optional
    expect(s.percent).toBe(88); // (3 + 0.5) / 4
  });

  it('never uses items past their use-by date, and asks for review of past best-before', () => {
    const inv = [
      item('Salmone', 300, 'g', -1, { dateType: 'use_by' }),
      item('Spinaci', 200, 'g', -1, { dateType: 'best_before' }),
      item('Limone', 1, 'pcs', 10),
    ];
    const s = evaluateRecipe(salmon, { inventory: inv, staples, favourites: new Set(), today });
    expect(s.missing).toEqual(['salmon', 'spinach']);
    expect(s.needsReview.map((i) => i.name)).toEqual(['Spinaci']);
  });

  it('uses the earliest-expiring batch first and spans batches', () => {
    const later = item('Uova', 6, 'pcs', 10);
    const sooner = item('Uova', 2, 'pcs', 1);
    const s = evaluateRecipe(frittata, { inventory: [later, sooner], staples, favourites: new Set(), today });
    const eggs = s.matches[0];
    expect(eggs.status).toBe('have');
    expect(eggs.uses.map((u) => [u.itemId, u.amount])).toEqual([[sooner.id, 2], [later.id, 2]]);
  });

  it('scales needed quantities with servings', () => {
    const inv = [item('Uova', 6, 'pcs', 10)];
    const s = evaluateRecipe(frittata, { inventory: inv, staples, favourites: new Set(), today, servings: { frittata: 4 } });
    expect(s.matches[0]).toMatchObject({ needed: 8, status: 'partial' });
  });

  it('treats non-comparable units as available but unknown quantity', () => {
    const inv = [item('Zucchine', 1, 'pack', 3)];
    const s = evaluateRecipe(frittata, { inventory: inv, staples, favourites: new Set(), today });
    expect(s.matches[1]).toMatchObject({ status: 'have', quantityKnown: false });
  });

  it('ranks recipes that use expiring food higher and fills the categories', () => {
    const inv = [
      item('Mozzarella', 250, 'g', 0), item('Pomodori', 400, 'g', 1),
      item('Uova', 6, 'pcs', 20), item('Zucchine', 300, 'g', 20), item('Parmigiano', 200, 'g', 60),
    ];
    const r = recommend({ recipes: [frittata, caprese, salmon], inventory: inv, staples, favourites: new Set(['salmon']), today });
    expect(r.haveEverything.map((s) => s.recipe.id)).toEqual(['caprese', 'frittata']);
    expect(r.useSoon[0].recipe.id).toBe('caprese');
    expect(r.quick.map((s) => s.recipe.id)).toEqual(['caprese']);
    expect(r.favourites.map((s) => s.recipe.id)).toEqual(['salmon']);
    expect(r.missingFew).toEqual([]); // salmon misses 3
    expect(r.all[0].recipe.id).toBe('caprese');
  });

  it('excludes recipes with the user’s allergens', () => {
    const r = recommend({ recipes: [caprese, { ...salmon, allergens: ['fish'] }], inventory: [], staples, favourites: new Set(), today, excludeAllergens: ['fish'] });
    expect(r.all.map((s) => s.recipe.id)).toEqual(['caprese']);
  });

  it('matches demo recipes in both languages against the same inventory', () => {
    const inv = [item('Spaghetti', 500, 'g', 200), item('Pelati', 2, 'can', 300, { packageSize: '400 g' }), item('Aglio', 3, 'pcs', 20)];
    for (const lang of ['it', 'en'] as const) {
      const drafts = demoRecipes(lang);
      const pasta = drafts.find((d) => d.demoKey === 'pasta-pomodoro')!;
      const s = evaluateRecipe({ ...pasta, id: 'p', householdId: 'h', ownerId: null, isDemo: true }, { inventory: inv, staples, favourites: new Set(), today });
      expect(s.missing).toEqual([]);
      expect(s.percent).toBe(100);
    }
  });
});

describe('recipe import', () => {
  it('parses ingredient lines', () => {
    expect(parseIngredientLine('200 g spaghetti')).toEqual({ name: 'spaghetti', quantity: 200, unit: 'g', optional: false });
    expect(parseIngredientLine('- 2 uova')).toEqual({ name: 'uova', quantity: 2, unit: 'pcs', optional: false });
    expect(parseIngredientLine('sale q.b.')).toEqual({ name: 'sale', quantity: null, unit: null, optional: false });
    expect(parseIngredientLine('1/2 cipolla')).toMatchObject({ name: 'cipolla', quantity: 0.5 });
    expect(parseIngredientLine('spinaci 150 g')).toMatchObject({ name: 'spinaci', quantity: 150, unit: 'g' });
    expect(parseIngredientLine('basilico (facoltativo)')).toMatchObject({ name: 'basilico', optional: true });
    expect(parseIngredientLine('2 etti di prosciutto')).toMatchObject({ name: 'prosciutto', quantity: 200, unit: 'g' });
  });

  it('imports the MyKitchen JSON format', () => {
    const r = parseRecipeJson(JSON.stringify({ recipes: [{ title: 'Toast', servings: 1, ingredients: ['2 slices bread', { name: 'butter', quantity: 10, unit: 'g' }], instructions: ['Toast', 'Butter'] }] }));
    expect(r.errors).toEqual([]);
    expect(r.drafts[0]).toMatchObject({ title: 'Toast', servings: 1, visibility: 'private', instructions: '1. Toast\n2. Butter' });
    expect(r.drafts[0].ingredients[1]).toEqual({ name: 'butter', quantity: 10, unit: 'g', optional: false });
  });

  it('imports schema.org Recipe JSON-LD', () => {
    const r = parseRecipeJson(JSON.stringify({ '@type': 'Recipe', name: 'Soup', recipeYield: '4 servings', prepTime: 'PT15M', cookTime: 'PT1H', recipeIngredient: ['1 kg potatoes'], recipeInstructions: [{ '@type': 'HowToStep', text: 'Boil' }], author: { name: 'Me' } }));
    expect(r.drafts[0]).toMatchObject({ title: 'Soup', servings: 4, prepMinutes: 15, cookMinutes: 60, attribution: 'Me' });
    expect(r.drafts[0].ingredients[0]).toMatchObject({ name: 'potatoes', quantity: 1, unit: 'kg' });
  });

  it('reports invalid JSON and missing titles', () => {
    expect(parseRecipeJson('{oops').errors[0]).toMatch(/Invalid JSON/);
    expect(parseRecipeJson('[{"ingredients":[]}]').errors[0]).toMatch(/missing title/);
  });

  it('imports plain text / markdown with several recipes', () => {
    const text = `# Pasta e ceci
Ricetta della nonna.
Porzioni: 4
Tempo di cottura: 25
## Ingredienti
- 250 g pasta
- 400 g ceci
- sale q.b.
## Preparazione
1. Scalda i ceci.
2. Cuoci la pasta nei ceci.
---
Toast
Ingredients
2 slices bread
Method
Toast it.`;
    const r = parseRecipeText(text);
    expect(r.drafts).toHaveLength(2);
    expect(r.drafts[0]).toMatchObject({ title: 'Pasta e ceci', description: 'Ricetta della nonna.', servings: 4, cookMinutes: 25 });
    expect(r.drafts[0].ingredients.map((i) => i.name)).toEqual(['pasta', 'ceci', 'sale']);
    expect(r.drafts[0].instructions).toBe('1. Scalda i ceci.\n2. Cuoci la pasta nei ceci.');
    expect(r.drafts[1].title).toBe('Toast');
    expect(parseRecipeImport('[]').drafts).toEqual([]);
  });
});
