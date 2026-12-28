import type { FoodCategory, LocationKind } from './types';

export const FOOD_CATEGORIES: FoodCategory[] = [
  'dairy', 'meat', 'fish', 'eggs', 'fruit', 'vegetables', 'bakery', 'grains',
  'frozen', 'canned', 'condiments', 'snacks', 'beverages', 'leftovers', 'other',
];

/** Icon names from MaterialCommunityIcons. */
export const CATEGORY_ICON: Record<FoodCategory, string> = {
  dairy: 'cheese',
  meat: 'food-steak',
  fish: 'fish',
  eggs: 'egg-outline',
  fruit: 'food-apple-outline',
  vegetables: 'carrot',
  bakery: 'baguette',
  grains: 'pasta',
  frozen: 'snowflake',
  canned: 'food-variant',
  condiments: 'bottle-tonic-outline',
  snacks: 'cookie-outline',
  beverages: 'cup-outline',
  leftovers: 'pot-steam-outline',
  other: 'basket-outline',
};

export const LOCATION_ICON: Record<LocationKind, string> = {
  fridge: 'fridge-outline',
  freezer: 'snowflake',
  pantry: 'cupboard-outline',
  custom: 'archive-outline',
};

/** Suggested storage for a category. The user can always change it. */
export function suggestLocation(category: FoodCategory): LocationKind | null {
  switch (category) {
    case 'dairy':
    case 'meat':
    case 'fish':
    case 'eggs':
    case 'vegetables':
    case 'leftovers':
      return 'fridge';
    case 'frozen':
      return 'freezer';
    case 'bakery':
    case 'grains':
    case 'canned':
    case 'condiments':
    case 'snacks':
    case 'beverages':
    case 'fruit':
      return 'pantry';
    default:
      return null;
  }
}

/** Maps Open Food Facts category tags (e.g. "en:yogurts") to our categories. */
export function categoryFromOffTags(tags: string[] | undefined): FoodCategory {
  if (!tags?.length) return 'other';
  const s = tags.join(' ').toLowerCase();
  const rules: [RegExp, FoodCategory][] = [
    [/frozen|surgel/, 'frozen'],
    [/eggs\b|:egg/, 'eggs'],
    [/fish|seafood|salmon|tuna|pesce/, 'fish'],
    [/meat|sausage|ham|salami|poultry|chicken|carne/, 'meat'],
    [/dair|milk|yogurt|yoghurt|cheese|butter|cream|latte|formagg/, 'dairy'],
    [/breads|bakery|biscuit-bread|pane/, 'bakery'],
    [/pasta|rice|cereals|flour|grains|legume/, 'grains'],
    [/canned|tinned|conserv/, 'canned'],
    [/fruit-juice|beverage|drinks|water|coffee|tea|wine|beer/, 'beverages'],
    [/fruits|:fruit/, 'fruit'],
    [/vegetable/, 'vegetables'],
    [/sauce|condiment|oil|vinegar|spice|salt|sugar|honey|jam/, 'condiments'],
    [/snack|chocolate|confection|crisps|chips|biscuit|cookie|sweet/, 'snacks'],
  ];
  for (const [re, cat] of rules) if (re.test(s)) return cat;
  return 'other';
}
