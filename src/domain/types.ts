/** Calendar date without time zone: 'YYYY-MM-DD'. */
export type ISODate = string;

export type LocationKind = 'fridge' | 'freezer' | 'pantry' | 'custom';

export type DateType =
  | 'use_by' // "da consumarsi entro"
  | 'best_before' // "da consumarsi preferibilmente entro"
  | 'estimated' // user-estimated
  | 'unknown' // product probably has a date, but we don't know it
  | 'none'; // no expiry date applicable (salt, sugar…)

export type ItemStatus = 'active' | 'consumed' | 'discarded';

export type Unit = 'pcs' | 'g' | 'kg' | 'ml' | 'l' | 'pack' | 'jar' | 'can' | 'bottle';

export const UNITS: Unit[] = ['pcs', 'g', 'kg', 'ml', 'l', 'pack', 'jar', 'can', 'bottle'];

export type FoodCategory =
  | 'dairy'
  | 'meat'
  | 'fish'
  | 'eggs'
  | 'fruit'
  | 'vegetables'
  | 'bakery'
  | 'grains'
  | 'frozen'
  | 'canned'
  | 'condiments'
  | 'snacks'
  | 'beverages'
  | 'leftovers'
  | 'other';

export interface InventoryItem {
  id: string;
  householdId: string;
  productId: string | null;
  name: string;
  barcode: string | null;
  brand: string | null;
  imageUrl: string | null;
  category: FoodCategory;
  packageSize: string | null;
  unit: Unit;
  quantity: number;
  locationId: string;
  expiryDate: ISODate | null;
  dateType: DateType;
  purchaseDate: ISODate | null;
  addedAt: string;
  opened: boolean;
  openedAt: string | null;
  frozenAt: string | null;
  notes: string | null;
  addedBy: string;
  updatedBy: string;
  status: ItemStatus;
  updatedAt: string;
}

export interface StorageLocation {
  id: string;
  householdId: string;
  kind: LocationKind;
  name: string;
  sortOrder: number;
}

export interface RecipeIngredient {
  id?: string;
  name: string;
  quantity: number | null;
  unit: Unit | null;
  optional: boolean;
}

export type RecipeCategory =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'dessert'
  | 'vegetarian'
  | 'vegan'
  | 'quick';

export const RECIPE_CATEGORIES: RecipeCategory[] = [
  'breakfast',
  'lunch',
  'dinner',
  'snack',
  'dessert',
  'vegetarian',
  'vegan',
  'quick',
];

export type Difficulty = 'easy' | 'medium' | 'hard';

export type Allergen = 'gluten' | 'lactose' | 'eggs' | 'nuts' | 'fish' | 'shellfish' | 'soy' | 'celery' | 'sesame';

export const ALLERGENS: Allergen[] = ['gluten', 'lactose', 'eggs', 'nuts', 'fish', 'shellfish', 'soy', 'celery', 'sesame'];

export interface Recipe {
  id: string;
  householdId: string | null;
  ownerId: string | null;
  title: string;
  description: string | null;
  imageUrl: string | null;
  instructions: string;
  prepMinutes: number | null;
  cookMinutes: number | null;
  servings: number;
  difficulty: Difficulty | null;
  category: RecipeCategory;
  dietaryTags: string[];
  allergens: Allergen[];
  source: string | null;
  attribution: string | null;
  visibility: 'private' | 'household';
  isDemo: boolean;
  ingredients: RecipeIngredient[];
}

/** A recipe as produced by import / editing, before it gets an id. */
export type RecipeDraft = Omit<Recipe, 'id' | 'householdId' | 'ownerId' | 'isDemo'>;
