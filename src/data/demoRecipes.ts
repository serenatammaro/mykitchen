/**
 * Original demonstration recipes written for MyKitchen (not copied from any book or website).
 * Each has an Italian and an English version; the app seeds the one matching its language.
 */
import type { RecipeDraft, Unit } from '@/domain/types';

type Ing = [name: string, quantity: number | null, unit: Unit | null, optional?: boolean];

interface DemoRecipe {
  key: string;
  base: Omit<RecipeDraft, 'title' | 'description' | 'instructions' | 'ingredients' | 'visibility' | 'source' | 'attribution' | 'imageUrl'>;
  it: { title: string; description: string; instructions: string[]; ingredients: Ing[] };
  en: { title: string; description: string; instructions: string[]; ingredients: Ing[] };
}

const DEMO: DemoRecipe[] = [
  {
    key: 'pasta-pomodoro',
    base: { prepMinutes: 5, cookMinutes: 15, servings: 2, difficulty: 'easy', category: 'dinner', dietaryTags: ['vegetarian'], allergens: ['gluten'] },
    it: {
      title: 'Pasta al pomodoro e basilico',
      description: 'Il classico veloce per quando in dispensa c’è poco.',
      ingredients: [['spaghetti', 180, 'g'], ['pomodori pelati', 400, 'g'], ['aglio', 1, 'pcs'], ['basilico', null, null, true], ['olio extravergine di oliva', null, null], ['sale', null, null]],
      instructions: ['Metti a bollire l’acqua salata.', 'Rosola l’aglio nell’olio, aggiungi i pelati e cuoci 10 minuti.', 'Cuoci la pasta, scolala e saltala nel sugo.', 'Finisci con il basilico.'],
    },
    en: {
      title: 'Tomato and basil pasta',
      description: 'The quick classic for when the cupboard is nearly empty.',
      ingredients: [['spaghetti', 180, 'g'], ['tinned tomatoes', 400, 'g'], ['garlic', 1, 'pcs'], ['basil', null, null, true], ['olive oil', null, null], ['salt', null, null]],
      instructions: ['Bring salted water to the boil.', 'Gently fry the garlic in oil, add the tomatoes and simmer for 10 minutes.', 'Cook the pasta, drain and toss it in the sauce.', 'Finish with basil.'],
    },
  },
  {
    key: 'frittata-zucchine',
    base: { prepMinutes: 10, cookMinutes: 15, servings: 2, difficulty: 'easy', category: 'dinner', dietaryTags: ['vegetarian', 'gluten-free'], allergens: ['eggs', 'lactose'] },
    it: {
      title: 'Frittata di zucchine',
      description: 'Ottima per usare uova e verdure prima che scadano.',
      ingredients: [['uova', 4, 'pcs'], ['zucchine', 300, 'g'], ['parmigiano', 30, 'g'], ['cipolla', 1, 'pcs', true], ['olio extravergine di oliva', null, null], ['sale', null, null]],
      instructions: ['Taglia le zucchine a rondelle e cuocile in padella con olio e cipolla.', 'Sbatti le uova con parmigiano e sale.', 'Versa sulle zucchine e cuoci a fuoco basso con coperchio.', 'Gira la frittata e cuoci ancora 3 minuti.'],
    },
    en: {
      title: 'Courgette frittata',
      description: 'Great for using up eggs and vegetables before they expire.',
      ingredients: [['eggs', 4, 'pcs'], ['courgettes', 300, 'g'], ['parmesan', 30, 'g'], ['onion', 1, 'pcs', true], ['olive oil', null, null], ['salt', null, null]],
      instructions: ['Slice the courgettes and cook them in a pan with oil and onion.', 'Beat the eggs with parmesan and salt.', 'Pour over the courgettes and cook on low heat with a lid.', 'Flip the frittata and cook for 3 more minutes.'],
    },
  },
  {
    key: 'insalata-caprese',
    base: { prepMinutes: 10, cookMinutes: 0, servings: 2, difficulty: 'easy', category: 'quick', dietaryTags: ['vegetarian', 'gluten-free'], allergens: ['lactose'] },
    it: {
      title: 'Caprese veloce',
      description: 'Pomodori e mozzarella, niente fornelli.',
      ingredients: [['mozzarella', 250, 'g'], ['pomodori', 300, 'g'], ['basilico', null, null, true], ['olio extravergine di oliva', null, null], ['sale', null, null]],
      instructions: ['Affetta pomodori e mozzarella.', 'Alterna le fette nel piatto.', 'Condisci con olio, sale e basilico.'],
    },
    en: {
      title: 'Quick caprese',
      description: 'Tomatoes and mozzarella, no cooking needed.',
      ingredients: [['mozzarella', 250, 'g'], ['tomatoes', 300, 'g'], ['basil', null, null, true], ['olive oil', null, null], ['salt', null, null]],
      instructions: ['Slice the tomatoes and mozzarella.', 'Alternate the slices on a plate.', 'Dress with oil, salt and basil.'],
    },
  },
  {
    key: 'salmone-spinaci',
    base: { prepMinutes: 5, cookMinutes: 15, servings: 2, difficulty: 'easy', category: 'dinner', dietaryTags: ['gluten-free'], allergens: ['fish'] },
    it: {
      title: 'Salmone in padella con spinaci',
      description: 'Pronto in 20 minuti.',
      ingredients: [['salmone', 300, 'g'], ['spinaci', 200, 'g'], ['limone', 1, 'pcs', true], ['aglio', 1, 'pcs'], ['olio extravergine di oliva', null, null], ['sale', null, null]],
      instructions: ['Cuoci il salmone in padella 4 minuti per lato.', 'Nella stessa padella salta gli spinaci con l’aglio.', 'Servi con una spruzzata di limone.'],
    },
    en: {
      title: 'Pan-fried salmon with spinach',
      description: 'Ready in 20 minutes.',
      ingredients: [['salmon', 300, 'g'], ['spinach', 200, 'g'], ['lemon', 1, 'pcs', true], ['garlic', 1, 'pcs'], ['olive oil', null, null], ['salt', null, null]],
      instructions: ['Cook the salmon in a pan for 4 minutes per side.', 'In the same pan, wilt the spinach with garlic.', 'Serve with a squeeze of lemon.'],
    },
  },
  {
    key: 'risotto-funghi',
    base: { prepMinutes: 10, cookMinutes: 25, servings: 2, difficulty: 'medium', category: 'dinner', dietaryTags: ['vegetarian', 'gluten-free'], allergens: ['lactose'] },
    it: {
      title: 'Risotto ai funghi',
      description: 'Cremoso, con quello che c’è in frigo.',
      ingredients: [['riso', 160, 'g'], ['funghi', 250, 'g'], ['cipolla', 1, 'pcs'], ['burro', 20, 'g'], ['parmigiano', 40, 'g'], ['acqua', null, null], ['sale', null, null]],
      instructions: ['Soffriggi la cipolla nel burro, aggiungi i funghi.', 'Tosta il riso, poi aggiungi acqua calda poco alla volta.', 'Cuoci 18 minuti mescolando.', 'Manteca con parmigiano.'],
    },
    en: {
      title: 'Mushroom risotto',
      description: 'Creamy, made with what’s in the fridge.',
      ingredients: [['rice', 160, 'g'], ['mushrooms', 250, 'g'], ['onion', 1, 'pcs'], ['butter', 20, 'g'], ['parmesan', 40, 'g'], ['water', null, null], ['salt', null, null]],
      instructions: ['Soften the onion in butter, add the mushrooms.', 'Toast the rice, then add hot water a little at a time.', 'Cook for 18 minutes, stirring.', 'Stir in the parmesan.'],
    },
  },
  {
    key: 'yogurt-bowl',
    base: { prepMinutes: 5, cookMinutes: 0, servings: 1, difficulty: 'easy', category: 'breakfast', dietaryTags: ['vegetarian'], allergens: ['lactose', 'gluten'] },
    it: {
      title: 'Bowl di yogurt, avena e frutta',
      description: 'Colazione in 5 minuti.',
      ingredients: [['yogurt', 150, 'g'], ['fiocchi d’avena', 40, 'g'], ['banana', 1, 'pcs'], ['miele', null, null, true]],
      instructions: ['Versa lo yogurt in una ciotola.', 'Aggiungi avena e banana a fette.', 'Completa con un filo di miele.'],
    },
    en: {
      title: 'Yoghurt, oat and fruit bowl',
      description: 'Breakfast in 5 minutes.',
      ingredients: [['yoghurt', 150, 'g'], ['rolled oats', 40, 'g'], ['banana', 1, 'pcs'], ['honey', null, null, true]],
      instructions: ['Spoon the yoghurt into a bowl.', 'Add oats and sliced banana.', 'Finish with a drizzle of honey.'],
    },
  },
  {
    key: 'ceci-spinaci',
    base: { prepMinutes: 5, cookMinutes: 15, servings: 2, difficulty: 'easy', category: 'vegan', dietaryTags: ['vegan', 'gluten-free'], allergens: [] },
    it: {
      title: 'Ceci e spinaci in padella',
      description: 'Piatto vegano con legumi in scatola.',
      ingredients: [['ceci', 400, 'g'], ['spinaci', 200, 'g'], ['pomodori pelati', 200, 'g'], ['aglio', 1, 'pcs'], ['olio extravergine di oliva', null, null], ['sale', null, null]],
      instructions: ['Rosola l’aglio nell’olio.', 'Aggiungi pelati e ceci scolati, cuoci 10 minuti.', 'Unisci gli spinaci e cuoci finché appassiscono.'],
    },
    en: {
      title: 'Chickpeas and spinach',
      description: 'A vegan dish with tinned pulses.',
      ingredients: [['chickpeas', 400, 'g'], ['spinach', 200, 'g'], ['tinned tomatoes', 200, 'g'], ['garlic', 1, 'pcs'], ['olive oil', null, null], ['salt', null, null]],
      instructions: ['Gently fry the garlic in oil.', 'Add the tomatoes and drained chickpeas, simmer for 10 minutes.', 'Stir in the spinach until wilted.'],
    },
  },
  {
    key: 'mele-cannella',
    base: { prepMinutes: 10, cookMinutes: 20, servings: 2, difficulty: 'easy', category: 'dessert', dietaryTags: ['vegetarian', 'gluten-free'], allergens: ['lactose'] },
    it: {
      title: 'Mele al forno',
      description: 'Dolce semplice per le mele un po’ mature.',
      ingredients: [['mele', 2, 'pcs'], ['zucchero', 20, 'g'], ['burro', 15, 'g'], ['limone', 1, 'pcs', true]],
      instructions: ['Taglia le mele a spicchi.', 'Disponile in una teglia con zucchero e fiocchetti di burro.', 'Cuoci a 180 °C per 20 minuti.'],
    },
    en: {
      title: 'Baked apples',
      description: 'A simple dessert for apples that are getting ripe.',
      ingredients: [['apples', 2, 'pcs'], ['sugar', 20, 'g'], ['butter', 15, 'g'], ['lemon', 1, 'pcs', true]],
      instructions: ['Cut the apples into wedges.', 'Arrange them in a dish with sugar and small pieces of butter.', 'Bake at 180 °C for 20 minutes.'],
    },
  },
];

export function demoRecipes(lang: 'it' | 'en'): (RecipeDraft & { demoKey: string })[] {
  return DEMO.map((d) => {
    const l = d[lang];
    return {
      ...d.base,
      demoKey: d.key,
      title: l.title,
      description: l.description,
      imageUrl: null,
      instructions: l.instructions.map((s, i) => `${i + 1}. ${s}`).join('\n'),
      ingredients: l.ingredients.map(([name, quantity, unit, optional]) => ({ name, quantity, unit, optional: !!optional })),
      visibility: 'household',
      source: 'MyKitchen demo',
      attribution: 'Original recipe written for MyKitchen',
    };
  });
}
