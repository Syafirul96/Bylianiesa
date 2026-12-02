import type { NeonQueryFunction } from "@neondatabase/serverless";
import { PRODUCTS, type ProductItem } from "@/data/products";
import {
  ensureNeonSchema,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import {
  DEFAULT_LEGACY_TIMESTAMP,
  sanitizeProductTikTokCopy,
  syncProductAliases,
  type BilingualText,
  type CustomOptionType,
  type ProductCategory,
  type ProductCustomOption,
  type ProductImage,
  type ProductPurchaseMode,
  type ProductSpecs,
  type ProductStatus,
  type ProductVariant,
} from "@/lib/productEngine";

const CLEAN_SEED_BY_ID = new Map(PRODUCTS.map((item) => [item.id, item]));

type NeonSqlClient = NeonQueryFunction<false, false>;

interface ProductRow {
  id: string;
  slug: string;
  sku: string;
  name_ms: string;
  name_en: string;
  description_ms: string;
  description_en: string;
  price_sen: number | null;
  compare_at_price_sen: number | null;
  stock_quantity: number;
  low_stock_threshold: number;
  purchase_mode: ProductPurchaseMode;
  status: ProductStatus;
  category_id: ProductCategory;
  subcategory_id?: string | null;
  featured: boolean;
  new_arrival?: boolean;
  best_seller?: boolean;
  popularity_score?: number;
  archived_at?: unknown;
  sort_order: number;
  weight_kg?: number | string | null;
  length_cm?: number | string | null;
  width_cm?: number | string | null;
  height_cm?: number | string | null;
  images: unknown;
  editorial_meta: unknown;
  created_at: unknown;
  updated_at: unknown;
}

interface VariantRow {
  variant_id: string;
  product_id: string;
  variant_name_ms: string;
  variant_name_en: string;
  sku: string;
  price_adjustment_sen: number;
  stock_quantity: number;
  size_label?: string | null;
  color_label?: string | null;
  color_hex?: string | null;
  active: boolean;
  sort_order: number;
}

interface CustomOptionRow {
  option_id: string;
  product_id: string;
  option_type: CustomOptionType;
  label_ms: string;
  label_en: string;
  placeholder_ms: string;
  placeholder_en: string;
  max_length: number;
  required: boolean;
  sort_order: number;
}

interface EditorialMeta {
  launchTag?: BilingualText;
  price?: BilingualText;
  unit?: BilingualText;
  details?: { ms: string[]; en: string[] };
  specs?: ProductSpecs;
}

function parseJsonValue<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function hydrateRowToProduct(
  row: ProductRow,
  variants: ProductVariant[],
  customOptions: ProductCustomOption[]
): ProductItem {
  const imagesRaw = parseJsonValue<ProductImage[]>(row.images, []);
  const images: ProductImage[] =
    Array.isArray(imagesRaw) && imagesRaw.length > 0
      ? imagesRaw
      : [
          {
            url: "/images/products/charms-pack.jpg",
            altMs: row.name_ms,
            altEn: row.name_en,
            width: 1200,
            height: 896,
          },
        ];

  const meta = parseJsonValue<EditorialMeta>(row.editorial_meta, {});
  const firstImg = images[0];
  const createdAt = parseNeonTimestamp(row.created_at) ?? DEFAULT_LEGACY_TIMESTAMP;
  const updatedAt = parseNeonTimestamp(row.updated_at) ?? createdAt;

  const hydrated = syncProductAliases({
    id: row.id,
    slug: row.slug,
    sku: row.sku,
    nameMs: row.name_ms,
    nameEn: row.name_en,
    descriptionMs: row.description_ms,
    descriptionEn: row.description_en,
    priceSen: typeof row.price_sen === "number" ? row.price_sen : null,
    compareAtPriceSen:
      typeof row.compare_at_price_sen === "number" ? row.compare_at_price_sen : null,
    stockQuantity: Number(row.stock_quantity) || 0,
    lowStockThreshold: Number(row.low_stock_threshold) || 0,
    purchaseMode: row.purchase_mode,
    status: row.status,
    categoryId: row.category_id,
    subcategoryId: row.subcategory_id ?? null,
    images,
    variants,
    customOptions,
    featured: Boolean(row.featured),
    newArrival: Boolean(row.new_arrival),
    bestSeller: Boolean(row.best_seller),
    popularityScore: Number(row.popularity_score) || 0,
    archivedAt: parseNeonTimestamp(row.archived_at),
    weightKg:
      row.weight_kg !== null && row.weight_kg !== undefined && Number(row.weight_kg) > 0
        ? Number(row.weight_kg)
        : null,
    lengthCm:
      row.length_cm !== null && row.length_cm !== undefined && Number(row.length_cm) > 0
        ? Number(row.length_cm)
        : null,
    widthCm:
      row.width_cm !== null && row.width_cm !== undefined && Number(row.width_cm) > 0
        ? Number(row.width_cm)
        : null,
    heightCm:
      row.height_cm !== null && row.height_cm !== undefined && Number(row.height_cm) > 0
        ? Number(row.height_cm)
        : null,
    createdAt,
    updatedAt,

    category: row.category_id,
    ...(meta.launchTag ? { launchTag: meta.launchTag } : {}),
    name: { ms: row.name_ms, en: row.name_en },
    price: meta.price ?? {
      ms: "Hubungi Studio untuk Harga",
      en: "Contact Studio for Price",
    },
    unit: meta.unit ?? {
      ms: "Tempahan melalui studio",
      en: "Available by studio inquiry",
    },
    image: firstImg.url,
    imageWidth: firstImg.width || 1200,
    imageHeight: firstImg.height || 896,
    ...(firstImg.position ? { imagePosition: firstImg.position } : {}),
    imageAlt: { ms: firstImg.altMs, en: firstImg.altEn },
    summary: { ms: row.description_ms, en: row.description_en },
    details: meta.details ?? {
      ms: ["Hubungi studio untuk maklumat stok dan pilihan corak"],
      en: ["Contact the studio for current stock and design options"],
    },
    specs: meta.specs ?? {
      material: { ms: "Resin & aloi logam", en: "Resin & metal alloy" },
      minimumOrder: { ms: "1 unit", en: "1 piece" },
      suitableFor: { ms: "Kraf DIY & hadiah", en: "DIY craft & gifts" },
    },
  });

  return sanitizeProductTikTokCopy(hydrated, CLEAN_SEED_BY_ID.get(hydrated.id));
}

function buildEditorialMeta(product: ProductItem): EditorialMeta {
  return {
    ...(product.launchTag ? { launchTag: product.launchTag } : {}),
    price: product.price,
    unit: product.unit,
    details: product.details,
    specs: product.specs,
  };
}

/**
 * Reads all structured products (with variants and custom options) from Neon PostgreSQL.
 * Returns { found: false } if the products table has not been seeded yet.
 */
export async function readProductsFromNeon(
  neonUrl: string,
  options?: { onlyActive?: boolean }
): Promise<{ found: true; products: ProductItem[] } | { found: false }> {
  const sql = await ensureNeonSchema(neonUrl);
  const productRows = options?.onlyActive
    ? ((await sql`
        SELECT *
        FROM products
        WHERE status = 'active'
        ORDER BY sort_order ASC, created_at ASC
      `) as ProductRow[])
    : ((await sql`
        SELECT *
        FROM products
        ORDER BY sort_order ASC, created_at ASC
      `) as ProductRow[]);

  if (productRows.length === 0) {
    if (options?.onlyActive) {
      const countRows = (await sql`SELECT COUNT(*)::int AS total FROM products`) as Array<{
        total?: number;
      }>;
      if ((countRows[0]?.total ?? 0) > 0) {
        return { found: true, products: [] };
      }
    }
    return { found: false };
  }

  const [variantRows, optionRows] = (await Promise.all([
    sql`
      SELECT *
      FROM product_variants
      ORDER BY sort_order ASC, created_at ASC
    `,
    sql`
      SELECT *
      FROM product_custom_options
      ORDER BY sort_order ASC, created_at ASC
    `,
  ])) as [VariantRow[], CustomOptionRow[]];

  const variantsByProduct = new Map<string, ProductVariant[]>();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({
      variantId: v.variant_id,
      variantNameMs: v.variant_name_ms,
      variantNameEn: v.variant_name_en,
      sku: v.sku,
      priceAdjustmentSen: Number(v.price_adjustment_sen) || 0,
      stockQuantity: Number(v.stock_quantity) || 0,
      sizeLabel: v.size_label ?? null,
      colorLabel: v.color_label ?? null,
      colorHex: v.color_hex ?? null,
      active: Boolean(v.active),
    });
    variantsByProduct.set(v.product_id, list);
  }

  const optionsByProduct = new Map<string, ProductCustomOption[]>();
  for (const o of optionRows) {
    const list = optionsByProduct.get(o.product_id) ?? [];
    list.push({
      optionId: o.option_id,
      type: o.option_type,
      labelMs: o.label_ms,
      labelEn: o.label_en,
      placeholderMs: o.placeholder_ms,
      placeholderEn: o.placeholder_en,
      maxLength: Number(o.max_length) || 60,
      required: Boolean(o.required),
    });
    optionsByProduct.set(o.product_id, list);
  }

  const hydrated = productRows.map((row) =>
    hydrateRowToProduct(
      row,
      variantsByProduct.get(row.id) ?? [],
      optionsByProduct.get(row.id) ?? []
    )
  );
  return { found: true, products: hydrated };
}

/**
 * Atomically replaces the structured products catalog in Neon PostgreSQL inside a single
 * transaction so products, variants, and custom options stay strictly consistent.
 */
export async function saveProductsToNeon(
  sql: NeonSqlClient,
  products: ProductItem[],
  updatedAtIso: string
): Promise<void> {
  // Read live popularity_score and recent paid-order stock deductions so saving a CMS browser draft
  // cannot silently revert popularity increments or stock deducted by orders paid while the editor was open.
  const existingProducts = (await sql`
    SELECT id, popularity_score, stock_quantity, updated_at FROM products
  `.catch(() => [])) as Array<{
    id?: string;
    popularity_score?: number;
    stock_quantity?: number;
    updated_at?: unknown;
  }>;
  const existingPopularity = new Map<string, number>();
  const existingProductRows = new Map<string, { stock: number; updatedAtMs: number }>();
  for (const row of existingProducts) {
    if (!row.id) continue;
    existingPopularity.set(row.id, Number(row.popularity_score ?? 0));
    const ts = row.updated_at instanceof Date
      ? row.updated_at.getTime()
      : typeof row.updated_at === "string"
        ? Date.parse(row.updated_at)
        : 0;
    existingProductRows.set(row.id, {
      stock: Number(row.stock_quantity ?? 0),
      updatedAtMs: Number.isFinite(ts) ? ts : 0,
    });
  }

  const existingVariantRows = (await sql`
    SELECT variant_id, stock_quantity, updated_at FROM product_variants
  `.catch(() => [])) as Array<{
    variant_id?: string;
    stock_quantity?: number;
    updated_at?: unknown;
  }>;
  const existingVariants = new Map<string, { stock: number; updatedAtMs: number }>();
  for (const row of existingVariantRows) {
    if (!row.variant_id) continue;
    const ts = row.updated_at instanceof Date
      ? row.updated_at.getTime()
      : typeof row.updated_at === "string"
        ? Date.parse(row.updated_at)
        : 0;
    existingVariants.set(row.variant_id, {
      stock: Number(row.stock_quantity ?? 0),
      updatedAtMs: Number.isFinite(ts) ? ts : 0,
    });
  }

  await sql.transaction((txn) => {
    const queries = [
      txn`SELECT pg_advisory_xact_lock(72819408)`,
      txn`DELETE FROM product_custom_options`,
      txn`DELETE FROM product_variants`,
      txn`DELETE FROM products`,
    ];

    for (let idx = 0; idx < products.length; idx += 1) {
      const p = syncProductAliases(products[idx]);
      const imagesJson = JSON.stringify(p.images);
      const editorialJson = JSON.stringify(buildEditorialMeta(p));
      const createdAt = p.createdAt || updatedAtIso;
      const incomingUpdatedMs = p.updatedAt ? Date.parse(p.updatedAt) : 0;
      const liveProd = existingProductRows.get(p.id);
      const safeStockQuantity =
        liveProd &&
        Number.isFinite(incomingUpdatedMs) &&
        incomingUpdatedMs > 0 &&
        liveProd.updatedAtMs > incomingUpdatedMs + 1000 &&
        liveProd.stock < p.stockQuantity
          ? liveProd.stock
          : p.stockQuantity;
      const safePopularity = Math.max(
        Number(p.popularityScore) || 0,
        existingPopularity.get(p.id) ?? 0
      );

      queries.push(
        txn`
          INSERT INTO products (
            id, slug, sku, name_ms, name_en, description_ms, description_en,
            price_sen, compare_at_price_sen, stock_quantity, low_stock_threshold,
            purchase_mode, status, category_id, subcategory_id,
            featured, new_arrival, best_seller, popularity_score, archived_at,
            sort_order, weight_kg, length_cm, width_cm, height_cm,
            images, editorial_meta, created_at, updated_at
          ) VALUES (
            ${p.id}, ${p.slug}, ${p.sku}, ${p.nameMs}, ${p.nameEn},
            ${p.descriptionMs}, ${p.descriptionEn},
            ${p.priceSen}, ${p.compareAtPriceSen}, ${safeStockQuantity}, ${p.lowStockThreshold},
            ${p.purchaseMode}, ${p.status}, ${p.categoryId}, ${p.subcategoryId ?? null},
            ${p.featured}, ${Boolean(p.newArrival)}, ${Boolean(p.bestSeller)},
            ${safePopularity}, ${p.archivedAt ?? null}::timestamptz,
            ${idx}, ${p.weightKg ?? null}, ${p.lengthCm ?? null}, ${p.widthCm ?? null}, ${p.heightCm ?? null},
            ${imagesJson}::jsonb, ${editorialJson}::jsonb,
            ${createdAt}::timestamptz, ${updatedAtIso}::timestamptz
          )
        `
      );

      for (let vIdx = 0; vIdx < p.variants.length; vIdx += 1) {
        const v = p.variants[vIdx];
        const liveVar = existingVariants.get(v.variantId);
        const safeVarStock =
          liveVar &&
          Number.isFinite(incomingUpdatedMs) &&
          incomingUpdatedMs > 0 &&
          liveVar.updatedAtMs > incomingUpdatedMs + 1000 &&
          liveVar.stock < v.stockQuantity
            ? liveVar.stock
            : v.stockQuantity;
        queries.push(
          txn`
            INSERT INTO product_variants (
              variant_id, product_id, variant_name_ms, variant_name_en,
              sku, price_adjustment_sen, stock_quantity,
              size_label, color_label, color_hex,
              active, sort_order, created_at, updated_at
            ) VALUES (
              ${v.variantId}, ${p.id}, ${v.variantNameMs}, ${v.variantNameEn},
              ${v.sku}, ${v.priceAdjustmentSen}, ${safeVarStock},
              ${v.sizeLabel ?? null}, ${v.colorLabel ?? null}, ${v.colorHex ?? null},
              ${v.active}, ${vIdx}, ${createdAt}::timestamptz, ${updatedAtIso}::timestamptz
            )
          `
        );
      }

      for (let oIdx = 0; oIdx < p.customOptions.length; oIdx += 1) {
        const o = p.customOptions[oIdx];
        queries.push(
          txn`
            INSERT INTO product_custom_options (
              option_id, product_id, option_type, label_ms, label_en,
              placeholder_ms, placeholder_en, max_length, required, sort_order,
              created_at, updated_at
            ) VALUES (
              ${o.optionId}, ${p.id}, ${o.type}, ${o.labelMs}, ${o.labelEn},
              ${o.placeholderMs}, ${o.placeholderEn}, ${o.maxLength}, ${o.required}, ${oIdx},
              ${createdAt}::timestamptz, ${updatedAtIso}::timestamptz
            )
          `
        );
      }
    }

    return queries;
  });
}

/**
 * Seeds the relational products tables with canonical repository defaults if currently empty.
 */
export async function resetProductsInNeon(neonUrl: string): Promise<void> {
  const sql = await ensureNeonSchema(neonUrl);
  await saveProductsToNeon(sql, PRODUCTS, new Date().toISOString());
}
