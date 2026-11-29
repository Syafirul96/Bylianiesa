import { CATEGORY_SLUG_PATTERN, normalizeSlug } from "./productEngine.ts";

export interface CatalogCategoryRecord {
  categoryId: string;
  parentId: string | null;
  nameMs: string;
  nameEn: string;
  sortOrder: number;
  active: boolean;
}

export function buildDefaultCatalogCategories(): CatalogCategoryRecord[] {
  return [
    {
      categoryId: "charms",
      parentId: null,
      nameMs: "Charm & Pek Borong",
      nameEn: "Charms & Bulk Packs",
      sortOrder: 0,
      active: true,
    },
    {
      categoryId: "keychain",
      parentId: null,
      nameMs: "Keychain",
      nameEn: "Keychains",
      sortOrder: 1,
      active: true,
    },
    {
      categoryId: "diy-hardware",
      parentId: null,
      nameMs: "Alat & Komponen DIY",
      nameEn: "DIY Hardware & Beads",
      sortOrder: 2,
      active: true,
    },
    {
      categoryId: "custom",
      parentId: null,
      nameMs: "Tempahan Custom",
      nameEn: "Custom Orders",
      sortOrder: 3,
      active: true,
    },
  ];
}

export function validateCatalogCategories(
  rawInput: unknown
): { ok: true; categories: CatalogCategoryRecord[] } | { ok: false; error: string } {
  if (!Array.isArray(rawInput)) {
    return { ok: false, error: "Categories payload must be an array." };
  }
  if (rawInput.length === 0) {
    return { ok: false, error: "At least one top-level category is required." };
  }
  if (rawInput.length > 100) {
    return { ok: false, error: "Maximum 100 categories and subcategories are allowed." };
  }

  const seenIds = new Set<string>();
  const normalized: CatalogCategoryRecord[] = [];

  for (let i = 0; i < rawInput.length; i += 1) {
    const item = rawInput[i];
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return { ok: false, error: `Category #${i + 1} must be an object.` };
    }
    const rec = item as Record<string, unknown>;
    const nameEn = typeof rec.nameEn === "string" ? rec.nameEn.trim().slice(0, 80) : "";
    const nameMs = typeof rec.nameMs === "string" ? rec.nameMs.trim().slice(0, 80) : "";
    const resolvedEn = nameEn || nameMs;
    const resolvedMs = nameMs || nameEn;
    if (!resolvedEn) {
      return { ok: false, error: `Category #${i + 1} requires a name.` };
    }

    const rawId = typeof rec.categoryId === "string" ? rec.categoryId.trim().toLowerCase() : "";
    const categoryId = rawId || normalizeSlug(resolvedEn);
    if (!categoryId || categoryId.length > 64 || !CATEGORY_SLUG_PATTERN.test(categoryId)) {
      return {
        ok: false,
        error: `Invalid category slug "${rawId || categoryId}" for "${resolvedEn}". Use lowercase letters, numbers, and hyphens only.`,
      };
    }
    if (seenIds.has(categoryId)) {
      return {
        ok: false,
        error: `Duplicate category slug "${categoryId}". Category slugs must be unique.`,
      };
    }
    seenIds.add(categoryId);

    const rawParent =
      typeof rec.parentId === "string" && rec.parentId.trim() !== ""
        ? rec.parentId.trim().toLowerCase()
        : null;
    if (rawParent && rawParent === categoryId) {
      return {
        ok: false,
        error: `Category "${resolvedEn}" cannot be its own parent.`,
      };
    }

    normalized.push({
      categoryId,
      parentId: rawParent,
      nameMs: resolvedMs,
      nameEn: resolvedEn,
      sortOrder:
        typeof rec.sortOrder === "number" && Number.isInteger(rec.sortOrder)
          ? rec.sortOrder
          : i,
      active: rec.active !== false,
    });
  }

  // Validate parent references and prevent nested depth > 2 (Category -> Subcategory)
  const byId = new Map(normalized.map((c) => [c.categoryId, c]));
  for (const cat of normalized) {
    if (!cat.parentId) continue;
    const parent = byId.get(cat.parentId);
    if (!parent) {
      return {
        ok: false,
        error: `Subcategory "${cat.nameEn}" references unknown parent "${cat.parentId}".`,
      };
    }
    if (parent.parentId !== null) {
      return {
        ok: false,
        error: `Subcategory "${cat.nameEn}" must belong to a top-level category (maximum 2 levels).`,
      };
    }
  }

  const hasTopLevel = normalized.some((c) => c.parentId === null && c.active);
  if (!hasTopLevel) {
    return { ok: false, error: "Keep at least one active top-level category." };
  }

  // Sort parents before children so foreign-key inserts always succeed
  const ordered = [
    ...normalized.filter((c) => c.parentId === null),
    ...normalized.filter((c) => c.parentId !== null),
  ];
  return { ok: true, categories: ordered };
}

export function getTopLevelCategories(
  categories: CatalogCategoryRecord[],
  onlyActive = true
): CatalogCategoryRecord[] {
  return categories
    .filter((c) => c.parentId === null && (!onlyActive || c.active))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.categoryId.localeCompare(b.categoryId));
}

export function getSubcategoriesFor(
  categories: CatalogCategoryRecord[],
  parentCategoryId: string,
  onlyActive = true
): CatalogCategoryRecord[] {
  return categories
    .filter(
      (c) =>
        c.parentId === parentCategoryId && (!onlyActive || c.active)
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || a.categoryId.localeCompare(b.categoryId));
}

export function getCategoryLabel(
  categories: CatalogCategoryRecord[],
  categoryId: string | null | undefined,
  lang: "ms" | "en"
): string {
  if (!categoryId) return "";
  const match = categories.find((c) => c.categoryId === categoryId);
  if (match) {
    return lang === "ms" ? match.nameMs : match.nameEn;
  }
  return categoryId
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}
