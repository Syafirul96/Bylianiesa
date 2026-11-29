import {
  buildDefaultCatalogCategories,
  validateCatalogCategories,
  type CatalogCategoryRecord,
} from "@/lib/categoryEngine";
import {
  getCachedJson,
  getCatalogCacheVersion,
  invalidateCatalogCache,
  setCachedJson,
} from "@/lib/catalogCache";
import { ensureNeonSchema, getNeonConnectionString } from "@/lib/neonDb";

interface CategoryRow {
  category_id: string;
  parent_id: string | null;
  name_ms: string;
  name_en: string;
  sort_order: number;
  active: boolean;
}

export async function getCatalogCategories(options?: {
  includeInactive?: boolean;
  preferPrimary?: boolean;
}): Promise<CatalogCategoryRecord[]> {
  const includeInactive = Boolean(options?.includeInactive);
  const preferPrimary = Boolean(options?.preferPrimary);

  if (!preferPrimary) {
    const ver = await getCatalogCacheVersion();
    const cacheKey = `bylianiesa:categories:v${ver}:${includeInactive ? "all" : "active"}`;
    const cached = await getCachedJson<CatalogCategoryRecord[]>(cacheKey);
    if (Array.isArray(cached) && cached.length > 0) {
      return cached;
    }
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    const defaults = buildDefaultCatalogCategories();
    return includeInactive ? defaults : defaults.filter((c) => c.active);
  }

  try {
    const sql = await ensureNeonSchema(neonUrl);
    const rows = (await sql`
      SELECT category_id, parent_id, name_ms, name_en, sort_order, active
      FROM catalog_categories
      ORDER BY (CASE WHEN parent_id IS NULL THEN 0 ELSE 1 END) ASC, sort_order ASC, category_id ASC
    `) as CategoryRow[];

    const mapped: CatalogCategoryRecord[] =
      rows.length > 0
        ? rows.map((r) => ({
            categoryId: r.category_id,
            parentId: r.parent_id ?? null,
            nameMs: r.name_ms,
            nameEn: r.name_en,
            sortOrder: Number(r.sort_order) || 0,
            active: Boolean(r.active),
          }))
        : buildDefaultCatalogCategories();

    const filtered = includeInactive ? mapped : mapped.filter((c) => c.active);

    if (!preferPrimary) {
      const ver = await getCatalogCacheVersion();
      const cacheKey = `bylianiesa:categories:v${ver}:${includeInactive ? "all" : "active"}`;
      await setCachedJson(cacheKey, filtered, 120);
    }

    return filtered;
  } catch {
    const defaults = buildDefaultCatalogCategories();
    return includeInactive ? defaults : defaults.filter((c) => c.active);
  }
}

export async function saveCatalogCategories(
  rawCategories: unknown
): Promise<
  | { ok: true; categories: CatalogCategoryRecord[] }
  | { ok: false; error: string; status: number }
> {
  const validated = validateCatalogCategories(rawCategories);
  if (!validated.ok) {
    return { ok: false, error: validated.error, status: 400 };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      error: "Neon PostgreSQL database is not configured.",
      status: 503,
    };
  }

  const sql = await ensureNeonSchema(neonUrl);
  const nowIso = new Date().toISOString();

  await sql.transaction((txn) => {
    const queries = [
      txn`SELECT pg_advisory_xact_lock(72819406)`,
      txn`DELETE FROM catalog_categories`,
    ];

    for (let i = 0; i < validated.categories.length; i += 1) {
      const cat = validated.categories[i];
      queries.push(
        txn`
          INSERT INTO catalog_categories (
            category_id, parent_id, name_ms, name_en, sort_order, active, created_at, updated_at
          ) VALUES (
            ${cat.categoryId}, ${cat.parentId}, ${cat.nameMs}, ${cat.nameEn},
            ${i}, ${cat.active}, ${nowIso}::timestamptz, ${nowIso}::timestamptz
          )
        `
      );
    }
    return queries;
  });

  await invalidateCatalogCache();
  return { ok: true, categories: validated.categories };
}
