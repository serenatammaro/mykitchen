/**
 * Ingredient name normalisation and matching (Italian + English).
 *
 * Every known ingredient has a canonical id (English, singular). Synonyms in both languages map
 * to it. Hypernyms let a specific item satisfy a generic ingredient (spaghetti → pasta), never the
 * other way round.
 */

const SYNONYMS: Record<string, string[]> = {
  tomato: ['tomato', 'tomatoes', 'pomodoro', 'pomodori', 'pomodorino', 'pomodorini', 'cherry tomato', 'cherry tomatoes', 'pelati', 'pomodori pelati'],
  mozzarella: ['mozzarella', 'mozzarella cheese', 'mozzarelle', 'fior di latte', 'mozzarella di bufala'],
  courgette: ['courgette', 'courgettes', 'zucchini', 'zucchina', 'zucchine', 'zucchino'],
  aubergine: ['aubergine', 'aubergines', 'eggplant', 'eggplants', 'melanzana', 'melanzane'],
  pepper_veg: ['bell pepper', 'bell peppers', 'peperone', 'peperoni', 'capsicum'],
  black_pepper: ['pepper', 'black pepper', 'pepe', 'pepe nero'],
  egg: ['egg', 'eggs', 'uovo', 'uova'],
  milk: ['milk', 'latte'],
  butter: ['butter', 'burro'],
  cream: ['cream', 'panna', 'panna da cucina', 'single cream', 'double cream'],
  yoghurt: ['yoghurt', 'yogurt', 'yoghurts', 'yogurts', 'yogurt bianco', 'plain yogurt'],
  parmesan: ['parmesan', 'parmigiano', 'parmigiano reggiano', 'grana', 'grana padano'],
  ricotta: ['ricotta'],
  cheese: ['cheese', 'formaggio', 'formaggi'],
  pasta: ['pasta'],
  spaghetti: ['spaghetti'],
  penne: ['penne'],
  fusilli: ['fusilli'],
  rice: ['rice', 'riso', 'arborio', 'carnaroli'],
  flour: ['flour', 'farina', 'farina 00'],
  bread: ['bread', 'pane'],
  sugar: ['sugar', 'zucchero'],
  salt: ['salt', 'sale'],
  olive_oil: ['olive oil', 'oil', 'olio', "olio d'oliva", 'olio di oliva', 'olio extravergine', 'olio extravergine di oliva', 'extra virgin olive oil', 'evo'],
  water: ['water', 'acqua'],
  garlic: ['garlic', 'aglio', 'garlic clove', 'garlic cloves', 'spicchio d aglio', 'spicchi d aglio'],
  onion: ['onion', 'onions', 'cipolla', 'cipolle', 'red onion', 'cipolla rossa'],
  carrot: ['carrot', 'carrots', 'carota', 'carote'],
  celery: ['celery', 'sedano'],
  potato: ['potato', 'potatoes', 'patata', 'patate'],
  spinach: ['spinach', 'spinaci', 'baby spinach'],
  lettuce: ['lettuce', 'lattuga', 'insalata', 'salad'],
  basil: ['basil', 'basilico'],
  parsley: ['parsley', 'prezzemolo'],
  lemon: ['lemon', 'lemons', 'limone', 'limoni'],
  apple: ['apple', 'apples', 'mela', 'mele'],
  banana: ['banana', 'bananas', 'banane'],
  mushroom: ['mushroom', 'mushrooms', 'fungo', 'funghi', 'champignon'],
  chickpea: ['chickpea', 'chickpeas', 'ceci', 'garbanzo beans'],
  bean: ['bean', 'beans', 'fagiolo', 'fagioli', 'cannellini'],
  lentil: ['lentil', 'lentils', 'lenticchia', 'lenticchie'],
  pea: ['pea', 'peas', 'pisello', 'piselli'],
  salmon: ['salmon', 'salmone'],
  tuna: ['tuna', 'tonno'],
  chicken: ['chicken', 'pollo', 'petto di pollo', 'chicken breast'],
  minced_meat: ['minced meat', 'mince', 'ground beef', 'macinato', 'carne macinata', 'carne trita'],
  ham: ['ham', 'prosciutto', 'prosciutto cotto', 'prosciutto crudo'],
  bacon: ['bacon', 'pancetta', 'guanciale'],
  oats: ['oats', 'oat', 'rolled oats', 'fiocchi d avena', 'avena'],
  honey: ['honey', 'miele'],
  cocoa: ['cocoa', 'cacao', 'cocoa powder'],
  chocolate: ['chocolate', 'cioccolato', 'dark chocolate', 'cioccolato fondente'],
  vinegar: ['vinegar', 'aceto', 'aceto balsamico'],
  breadcrumbs: ['breadcrumbs', 'pangrattato'],
  pesto: ['pesto', 'pesto alla genovese'],
};

/** specific → generic it can stand in for */
const HYPERNYMS: Record<string, string[]> = {
  spaghetti: ['pasta'],
  penne: ['pasta'],
  fusilli: ['pasta'],
  mozzarella: ['cheese'],
  parmesan: ['cheese'],
  ricotta: ['cheese'],
};

const LOOKUP = new Map<string, string>();
let MAX_WORDS = 1;
for (const [id, names] of Object.entries(SYNONYMS)) {
  for (const n of names) {
    const key = normaliseText(n);
    LOOKUP.set(key, id);
    MAX_WORDS = Math.max(MAX_WORDS, key.split(' ').length);
  }
}

/** Lowercase, strip accents, apostrophes and punctuation, collapse spaces. */
export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP = new Set([
  'di', 'del', 'della', 'dei', 'delle', 'degli', 'il', 'lo', 'la', 'i', 'gli', 'le', 'l', 'un', 'una', 'uno', 'e', 'con',
  'fresco', 'fresca', 'freschi', 'fresche', 'bio', 'biologico', 'biologica',
  'of', 'the', 'a', 'an', 'and', 'with', 'fresh', 'organic', 'some',
]);

/** Very small English singulariser for unknown words. */
function singular(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.endsWith('oes')) return w.slice(0, -2);
  if (/(ss|sh|ch|x)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/**
 * All canonical ingredient ids found in a free-text name (longest phrase first), plus their
 * hypernyms. Unknown words are kept as singularised tokens prefixed with "~".
 */
export function canonicalIds(name: string): Set<string> {
  const words = normaliseText(name).split(' ').filter(Boolean);
  const ids = new Set<string>();
  let i = 0;
  while (i < words.length) {
    let matched = false;
    for (let n = Math.min(MAX_WORDS, words.length - i); n >= 1; n--) {
      const phrase = words.slice(i, i + n).join(' ');
      const id = LOOKUP.get(phrase) ?? (n === 1 ? LOOKUP.get(singular(phrase)) : undefined);
      if (id) {
        ids.add(id);
        for (const h of HYPERNYMS[id] ?? []) ids.add(h);
        i += n;
        matched = true;
        break;
      }
    }
    if (!matched) {
      if (!STOP.has(words[i]) && !/^\d/.test(words[i])) ids.add(`~${singular(words[i])}`);
      i++;
    }
  }
  return ids;
}

/** The single canonical id that best represents a recipe ingredient name. */
export function canonicalIngredient(name: string): string {
  const ids = [...canonicalIds(name)];
  const known = ids.filter((i) => !i.startsWith('~') && !Object.values(HYPERNYMS).some((h) => h.includes(i) && ids.length > 1));
  if (known.length) return known[0];
  const all = ids.filter((i) => !i.startsWith('~') );
  if (all.length) return all[0];
  return ids.map((i) => i.slice(1)).join(' ') || normaliseText(name);
}

/** True when an inventory item called `itemName` can be used for ingredient `ingredientName`. */
export function itemMatchesIngredient(itemName: string, ingredientName: string): boolean {
  const target = canonicalIngredient(ingredientName);
  const itemIds = canonicalIds(itemName);
  if (itemIds.has(target)) return true;
  // Unknown ingredient: every significant word must appear in the item name.
  if (!LOOKUP.has(target) && !SYNONYMS[target]) {
    const words = target.split(' ');
    return words.length > 0 && words.every((w) => itemIds.has(`~${w}`));
  }
  return false;
}

export function isStaple(ingredientName: string, staples: string[]): boolean {
  const target = canonicalIngredient(ingredientName);
  return staples.some((s) => canonicalIngredient(s) === target);
}
