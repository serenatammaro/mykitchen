import type { FoodCategory, Unit } from '@/domain/types';

import { insertRow, syncCols, updateRow, type RepoContext } from './context';

export interface Product {
  id: string;
  barcode: string | null;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  category: FoodCategory;
  packageSize: string | null;
  unit: Unit | null;
  ingredientsText: string | null;
  allergens: string[];
  nutriments: Record<string, number> | null;
  source: 'off' | 'manual';
  fetchedAt: string | null;
}

export type ProductInput = Omit<Product, 'id' | 'fetchedAt'>;

interface Row {
  id: string; barcode: string | null; name: string; brand: string | null; image_url: string | null; category: FoodCategory;
  package_size: string | null; unit: Unit | null; ingredients_text: string | null; allergens: string | null;
  nutriments: string | null; source: 'off' | 'manual'; fetched_at: string | null;
}

const toProduct = (r: Row): Product => ({
  id: r.id, barcode: r.barcode, name: r.name, brand: r.brand, imageUrl: r.image_url, category: r.category,
  packageSize: r.package_size, unit: r.unit, ingredientsText: r.ingredients_text,
  allergens: r.allergens ? JSON.parse(r.allergens) : [], nutriments: r.nutriments ? JSON.parse(r.nutriments) : null,
  source: r.source, fetchedAt: r.fetched_at,
});

/** Generic product catalogue (shared facts about a product), separate from household inventory. */
export function productRepo(ctx: RepoContext) {
  const { db } = ctx;

  async function findByBarcode(barcode: string): Promise<Product | null> {
    const r = await db.first<Row>('SELECT * FROM products WHERE barcode = ? AND deleted_at IS NULL', [barcode]);
    return r ? toProduct(r) : null;
  }

  return {
    findByBarcode,
    async get(id: string): Promise<Product | null> {
      const r = await db.first<Row>('SELECT * FROM products WHERE id = ?', [id]);
      return r ? toProduct(r) : null;
    },
    /**
     * Saves a product (from Open Food Facts or entered by the user) so the next scan of the same
     * barcode is instant and works offline. User corrections overwrite cached data.
     */
    async upsert(p: ProductInput): Promise<Product> {
      const existing = p.barcode ? await findByBarcode(p.barcode) : null;
      const cols = {
        barcode: p.barcode, name: p.name, brand: p.brand, image_url: p.imageUrl, category: p.category,
        package_size: p.packageSize, unit: p.unit, ingredients_text: p.ingredientsText,
        allergens: JSON.stringify(p.allergens ?? []), nutriments: p.nutriments ? JSON.stringify(p.nutriments) : null,
        source: p.source, fetched_at: p.source === 'off' ? ctx.now() : null,
      };
      if (existing) {
        await updateRow(ctx, 'products', existing.id, cols);
        return (await findByBarcode(p.barcode!))!;
      }
      const id = ctx.newId();
      await insertRow(ctx, 'products', { id, ...cols, ...syncCols(ctx) });
      const r = await db.first<Row>('SELECT * FROM products WHERE id = ?', [id]);
      return toProduct(r!);
    },
    /** Products previously registered by name, used to enrich quick-add / voice drafts. */
    async searchByName(q: string, limit = 5): Promise<Product[]> {
      const rows = await db.all<Row>("SELECT * FROM products WHERE deleted_at IS NULL AND name LIKE ? ESCAPE '\\' ORDER BY updated_at DESC LIMIT ?", [
        `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`,
        limit,
      ]);
      return rows.map(toProduct);
    },
  };
}

export type ProductRepo = ReturnType<typeof productRepo>;
