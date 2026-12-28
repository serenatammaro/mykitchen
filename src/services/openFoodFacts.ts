/**
 * Open Food Facts product lookup (free, no API key).
 * Data licence: Open Database License (ODbL) — attribution shown in the app.
 * Usage rules: descriptive User-Agent, ≤100 product reads/min, cache results locally.
 * No personal data is sent: only the barcode.
 */
import Constants from 'expo-constants';

import { BRAND } from '@/config/branding';
import { categoryFromOffTags } from '@/domain/categories';
import type { ProductInput } from '@/repositories/products';

const FIELDS = [
  'code', 'product_name', 'product_name_it', 'product_name_en', 'generic_name', 'brands', 'quantity', 'categories_tags',
  'image_front_url', 'image_front_small_url', 'ingredients_text', 'ingredients_text_it', 'ingredients_text_en', 'allergens_tags', 'nutriments',
].join(',');

export type OffResult =
  | { status: 'found'; product: ProductInput }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

export async function lookupBarcode(code: string, lang: 'it' | 'en', timeoutMs = 8000): Promise<OffResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, {
      headers: { 'User-Agent': `${BRAND.appName}/${Constants.expoConfig?.version ?? '0'} (prototype; ${BRAND.organisation})` },
      signal: controller.signal,
    });
    if (res.status === 404) return { status: 'not_found' };
    if (!res.ok) return { status: 'error', message: `HTTP ${res.status}` };
    const json = await res.json();
    if (json.status !== 1 || !json.product) return { status: 'not_found' };
    const p = json.product;
    const name = (lang === 'it' ? p.product_name_it : p.product_name_en) || p.product_name || p.generic_name || '';
    if (!name) return { status: 'not_found' };
    const n = p.nutriments ?? {};
    const nutriments: Record<string, number> = {};
    for (const k of ['energy-kcal_100g', 'fat_100g', 'carbohydrates_100g', 'sugars_100g', 'proteins_100g', 'salt_100g']) {
      if (typeof n[k] === 'number') nutriments[k] = n[k];
    }
    return {
      status: 'found',
      product: {
        barcode: code,
        name: String(name).trim(),
        brand: p.brands ? String(p.brands).split(',')[0].trim() : null,
        imageUrl: p.image_front_small_url || p.image_front_url || null,
        category: categoryFromOffTags(p.categories_tags),
        packageSize: p.quantity || null,
        unit: 'pcs',
        ingredientsText: (lang === 'it' ? p.ingredients_text_it : p.ingredients_text_en) || p.ingredients_text || null,
        allergens: Array.isArray(p.allergens_tags) ? p.allergens_tags : [],
        nutriments: Object.keys(nutriments).length ? nutriments : null,
        source: 'off',
      },
    };
  } catch (e) {
    return { status: 'error', message: (e as Error).name === 'AbortError' ? 'timeout' : (e as Error).message };
  } finally {
    clearTimeout(timer);
  }
}
