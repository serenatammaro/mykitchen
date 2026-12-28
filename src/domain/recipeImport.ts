/**
 * Recipe import: structured JSON (own format or schema.org Recipe) and plain text / Markdown.
 * Every result is a draft that the user reviews and corrects before saving.
 */
import type { Allergen, RecipeCategory, RecipeDraft, RecipeIngredient, Unit } from './types';
import { ALLERGENS, RECIPE_CATEGORIES } from './types';

export interface ImportResult {
  drafts: RecipeDraft[];
  errors: string[];
}

const UNIT_PATTERNS: [RegExp, Unit, number][] = [
  [/^(?:etti|etto|hg)\b\.?/, 'g', 100],
  [/^(?:kg|chili|chilo|kilos?|kilograms?)\b\.?/, 'kg', 1],
  [/^(?:g|gr|grammi|grammo|grams?)\b\.?/, 'g', 1],
  [/^(?:ml|millilitri|millilit(?:re|er)s?)\b\.?/, 'ml', 1],
  [/^(?:cl)\b\.?/, 'ml', 10],
  [/^(?:dl)\b\.?/, 'ml', 100],
  [/^(?:l|lt|litri|litro|lit(?:re|er)s?)\b\.?/, 'l', 1],
  [/^(?:pezzi|pezzo|pz|pieces?|pcs)\b\.?/, 'pcs', 1],
  [/^(?:confezioni|confezione|pacchi|pacco|packs?|packets?)\b/, 'pack', 1],
  [/^(?:vasetti|vasetto|barattoli|barattolo|jars?)\b/, 'jar', 1],
  [/^(?:lattine|lattina|scatolette|scatoletta|cans?|tins?)\b/, 'can', 1],
  [/^(?:bottiglie|bottiglia|bottles?)\b/, 'bottle', 1],
];

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function parseNumber(s: string): number | null {
  if (FRACTIONS[s] !== undefined) return FRACTIONS[s];
  const frac = /^(\d+)\/(\d+)$/.exec(s);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const n = Number(s.replace(',', '.'));
  return Number.isNaN(n) ? null : n;
}

/** "200 g spaghetti", "2 uova", "sale q.b.", "1/2 cipolla", "spinach 150 g", "basil (optional)". */
export function parseIngredientLine(line: string): RecipeIngredient | null {
  let s = line.trim().replace(/^[-*•·]\s*|^\d+[.)]\s+/, '').trim();
  if (!s) return null;
  let optional = false;
  const opt = /\s*\((?:optional|facoltativo|facoltativa|a piacere)\)\s*|\s*,?\s*\b(?:optional|facoltativo|a piacere)\s*$/i;
  if (opt.test(s)) {
    optional = true;
    s = s.replace(opt, ' ').trim();
  }
  s = s.replace(/\s*,?\s*\b(?:q\.?\s?b\.?|qb|to taste|quanto basta)\s*$/i, '').trim();

  let quantity: number | null = null;
  let unit: Unit | null = null;
  let mult = 1;
  let rest = s;
  const lead = /^(\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])\s*/.exec(rest);
  if (lead) {
    quantity = parseNumber(lead[1]);
    rest = rest.slice(lead[0].length);
    const lower = rest.toLowerCase();
    for (const [re, u, k] of UNIT_PATTERNS) {
      const m = re.exec(lower);
      if (m) {
        unit = u;
        mult = k;
        rest = rest.slice(m[0].length).trim();
        break;
      }
    }
    rest = rest.replace(/^(?:di|d'|of)\s+/i, '');
    if (!unit) unit = 'pcs';
  } else {
    const tail = /\s(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|l|cl)\.?$/i.exec(` ${rest}`);
    if (tail) {
      quantity = parseNumber(tail[1]);
      for (const [re, u, k] of UNIT_PATTERNS) if (re.test(tail[2].toLowerCase())) { unit = u; mult = k; break; }
      rest = ` ${rest}`.slice(0, tail.index).trim();
    }
  }
  const name = rest.replace(/[,;:.]+$/, '').trim();
  if (!name) return null;
  return {
    name,
    quantity: quantity === null ? null : Math.round(quantity * mult * 1000) / 1000,
    unit: quantity === null ? null : unit,
    optional,
  };
}

/** ISO 8601 duration (PT1H15M) or plain number of minutes. */
function minutes(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  if (typeof v !== 'string') return null;
  const iso = /^P(?:T(?:(\d+)H)?(?:(\d+)M)?)$/i.exec(v.trim());
  if (iso) return Number(iso[1] ?? 0) * 60 + Number(iso[2] ?? 0);
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

function servingsOf(v: unknown): number | null {
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return servingsOf(v[0]);
  if (typeof v === 'string') {
    const n = parseInt(v.replace(/\D+/g, ' ').trim(), 10);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function toCategory(v: unknown): RecipeCategory {
  const s = (Array.isArray(v) ? v[0] : v)?.toString().toLowerCase() ?? '';
  const map: Record<string, RecipeCategory> = {
    colazione: 'breakfast', pranzo: 'lunch', cena: 'dinner', spuntino: 'snack', merenda: 'snack',
    dolce: 'dessert', dolci: 'dessert', vegetariano: 'vegetarian', vegano: 'vegan', veloce: 'quick',
    snacks: 'snack', desserts: 'dessert', 'main course': 'dinner', primo: 'lunch', secondo: 'dinner',
  };
  if ((RECIPE_CATEGORIES as string[]).includes(s)) return s as RecipeCategory;
  return map[s] ?? 'dinner';
}

function instructionsOf(v: unknown): string {
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) {
    return v
      .map((step) => (typeof step === 'string' ? step : (step as { text?: string })?.text ?? ''))
      .filter(Boolean)
      .map((t, i) => `${i + 1}. ${t.trim()}`)
      .join('\n');
  }
  return '';
}

function draftFromObject(o: Record<string, any>, idx: number, errors: string[]): RecipeDraft | null {
  const title = (o.title ?? o.name ?? '').toString().trim();
  if (!title) {
    errors.push(`Recipe ${idx + 1}: missing title`);
    return null;
  }
  const rawIngredients: unknown[] = o.ingredients ?? o.recipeIngredient ?? [];
  const ingredients: RecipeIngredient[] = [];
  for (const ri of rawIngredients) {
    if (typeof ri === 'string') {
      const p = parseIngredientLine(ri);
      if (p) ingredients.push(p);
    } else if (ri && typeof ri === 'object' && (ri as any).name) {
      const r = ri as any;
      ingredients.push({
        name: String(r.name),
        quantity: typeof r.quantity === 'number' ? r.quantity : null,
        unit: typeof r.quantity === 'number' ? (r.unit ?? 'pcs') : null,
        optional: !!r.optional,
      });
    }
  }
  if (!ingredients.length) errors.push(`"${title}": no ingredients found`);
  const allergens = (Array.isArray(o.allergens) ? o.allergens : []).filter((a: string) => (ALLERGENS as string[]).includes(a)) as Allergen[];
  const author = typeof o.author === 'string' ? o.author : o.author?.name;
  return {
    title,
    description: o.description ?? null,
    imageUrl: null, // remote images are not downloaded from imports
    instructions: instructionsOf(o.instructions ?? o.recipeInstructions),
    prepMinutes: minutes(o.prepMinutes ?? o.prepTime),
    cookMinutes: minutes(o.cookMinutes ?? o.cookTime),
    servings: servingsOf(o.servings ?? o.recipeYield) ?? 2,
    difficulty: ['easy', 'medium', 'hard'].includes(o.difficulty) ? o.difficulty : null,
    category: toCategory(o.category ?? o.recipeCategory),
    dietaryTags: Array.isArray(o.dietaryTags) ? o.dietaryTags.map(String) : [],
    allergens,
    source: o.source ?? o.url ?? null,
    attribution: o.attribution ?? author ?? null,
    visibility: 'private',
    ingredients,
  };
}

export function parseRecipeJson(text: string): ImportResult {
  const errors: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { drafts: [], errors: [`Invalid JSON: ${(e as Error).message}`] };
  }
  const list: unknown[] = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as any).recipes)
      ? (data as any).recipes
      : data && typeof data === 'object' && Array.isArray((data as any)['@graph'])
        ? (data as any)['@graph'].filter((n: any) => n['@type'] === 'Recipe' || n['@type']?.includes?.('Recipe'))
        : [data];
  const drafts = list
    .map((o, i) => (o && typeof o === 'object' ? draftFromObject(o as Record<string, any>, i, errors) : null))
    .filter((d): d is RecipeDraft => d !== null);
  return { drafts, errors };
}

const ING_HEADING = /^(?:#+\s*)?(?:ingredienti|ingredients)\s*(?:\(.*\))?\s*:?\s*$/i;
const STEP_HEADING = /^(?:#+\s*)?(?:preparazione|procedimento|istruzioni|instructions|method|directions|steps)\s*:?\s*$/i;
const SERVINGS = /^(?:porzioni|persone|dosi per|per|servings|serves|yield)\s*:?\s*(\d+)/i;
const PREP = /^(?:tempo di preparazione|preparazione|prep(?:aration)? time|prep)\s*:\s*(\d+)/i;
const COOK = /^(?:tempo di cottura|cottura|cook(?:ing)? time|cook)\s*:\s*(\d+)/i;

/** Plain text or Markdown. Several recipes can be separated by a line of --- or ===. */
export function parseRecipeText(text: string): ImportResult {
  const errors: string[] = [];
  const blocks = text.split(/^\s*(?:-{3,}|={3,})\s*$/m).map((b) => b.trim()).filter(Boolean);
  const drafts: RecipeDraft[] = [];
  blocks.forEach((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim());
    const titleIdx = lines.findIndex(Boolean);
    const title = lines[titleIdx]?.replace(/^#+\s*/, '').trim();
    if (!title) return;
    let section: 'desc' | 'ing' | 'steps' = 'desc';
    const desc: string[] = [];
    const ingredients: RecipeIngredient[] = [];
    const steps: string[] = [];
    let servings: number | null = null;
    let prep: number | null = null;
    let cook: number | null = null;
    for (const line of lines.slice(titleIdx + 1)) {
      if (!line) continue;
      if (ING_HEADING.test(line)) { section = 'ing'; continue; }
      if (STEP_HEADING.test(line)) { section = 'steps'; continue; }
      const sv = SERVINGS.exec(line);
      if (sv && section !== 'steps') { servings = Number(sv[1]); continue; }
      const pp = PREP.exec(line);
      if (pp) { prep = Number(pp[1]); continue; }
      const ck = COOK.exec(line);
      if (ck) { cook = Number(ck[1]); continue; }
      if (section === 'ing') {
        const p = parseIngredientLine(line);
        if (p) ingredients.push(p);
      } else if (section === 'steps') {
        steps.push(line.replace(/^(?:\d+[.)]|[-*•])\s*/, ''));
      } else {
        desc.push(line);
      }
    }
    if (!ingredients.length) errors.push(`"${title}": no "Ingredients" / "Ingredienti" section found`);
    drafts.push({
      title,
      description: desc.join(' ') || null,
      imageUrl: null,
      instructions: steps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
      prepMinutes: prep,
      cookMinutes: cook,
      servings: servings ?? 2,
      difficulty: null,
      category: 'dinner',
      dietaryTags: [],
      allergens: [],
      source: null,
      attribution: null,
      visibility: 'private',
      ingredients,
    });
    if (idx === 0 && !title) errors.push('Missing title');
  });
  if (!drafts.length) errors.push('No recipe found');
  return { drafts, errors };
}

/** Picks JSON or text parsing from the content. */
export function parseRecipeImport(text: string): ImportResult {
  const t = text.trim();
  return t.startsWith('{') || t.startsWith('[') ? parseRecipeJson(t) : parseRecipeText(t);
}
