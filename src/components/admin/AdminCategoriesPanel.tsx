"use client";

import { useState } from "react";
import {
  getTopLevelCategories,
  type CatalogCategoryRecord,
} from "@/lib/categoryEngine";
import { normalizeSlug } from "@/lib/productEngine";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

export function AdminCategoriesPanel({
  categories,
  onCategoriesSaved,
}: {
  categories: CatalogCategoryRecord[];
  onCategoriesSaved: (next: CatalogCategoryRecord[]) => void;
}) {
  const [draft, setDraft] = useState<CatalogCategoryRecord[]>(categories);
  const [saving, setSaving] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<CatalogCategoryRecord | null>(null);
  const [notice, setNotice] = useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  const topLevel = getTopLevelCategories(draft, false);
  const subcategories = draft.filter((c) => c.parentId !== null);

  const addTopCategory = () => {
    const idx = topLevel.length + 1;
    const nextId = `category-${idx}`;
    setDraft((prev) => [
      ...prev,
      {
        categoryId: nextId,
        parentId: null,
        nameMs: `Kategori Baharu ${idx}`,
        nameEn: `New Category ${idx}`,
        sortOrder: prev.length,
        active: true,
      },
    ]);
    setNotice(null);
  };

  const addSubcategory = () => {
    const firstParent = topLevel[0]?.categoryId;
    if (!firstParent) return;
    const idx = subcategories.length + 1;
    const nextId = `sub-${firstParent}-${idx}`;
    setDraft((prev) => [
      ...prev,
      {
        categoryId: nextId,
        parentId: firstParent,
        nameMs: `Subkategori ${idx}`,
        nameEn: `Subcategory ${idx}`,
        sortOrder: prev.length,
        active: true,
      },
    ]);
    setNotice(null);
  };

  const updateItem = (index: number, patch: Partial<CatalogCategoryRecord>) => {
    setDraft((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
    setNotice(null);
  };

  const removeItem = (categoryId: string) => {
    setDraft((prev) =>
      prev.filter(
        (item) => item.categoryId !== categoryId && item.parentId !== categoryId
      )
    );
    setNotice(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categories: draft }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        categories?: CatalogCategoryRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.categories) {
        setNotice({
          type: "error",
          message: data.error || "Failed to save categories.",
        });
        return;
      }
      setDraft(data.categories);
      onCategoriesSaved(data.categories);
      setNotice({
        type: "ok",
        message: "Categories and subcategories saved to Neon PostgreSQL.",
      });
    } catch {
      setNotice({
        type: "error",
        message: "Network error while saving categories.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Categories & Subcategories"
      description="Organize your storefront catalog into top-level categories and optional subcategories. Changes are persisted to Neon PostgreSQL and immediately reflected in filters and product editors."
      actions={
        <>
          <button
            type="button"
            onClick={addTopCategory}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
          >
            + Category
          </button>
          <button
            type="button"
            disabled={topLevel.length === 0}
            onClick={addSubcategory}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist disabled:opacity-45"
          >
            + Subcategory
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Categories"}
          </button>
        </>
      }
    >
      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`rounded-[14px] border px-4 py-3 text-[13px] font-medium ${
            notice.type === "ok"
              ? "border-hairline-silver bg-studio-mist text-ink"
              : "border-launch-orange bg-studio-mist text-launch-orange"
          }`}
        >
          {notice.message}
        </div>
      )}

      <div className="space-y-4">
        <p className="text-[13px] font-semibold text-ink">
          {`Top-Level Categories (${topLevel.length})`}
        </p>

        {draft.map((cat, idx) => {
          if (cat.parentId !== null) return null;
          return (
            <div
              key={`top-${idx}`}
              className="grid grid-cols-1 gap-3 rounded-[16px] border border-hairline-silver bg-studio-mist p-4 md:grid-cols-[1fr_1fr_1fr_auto]"
            >
              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate">
                  Slug ID
                </label>
                <input
                  type="text"
                  value={cat.categoryId}
                  onChange={(e) =>
                    updateItem(idx, {
                      categoryId: normalizeSlug(e.target.value) || e.target.value.toLowerCase(),
                    })
                  }
                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate">
                  Name (English)
                </label>
                <input
                  type="text"
                  value={cat.nameEn}
                  onChange={(e) => updateItem(idx, { nameEn: e.target.value })}
                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate">
                  Name (Bahasa Malaysia)
                </label>
                <input
                  type="text"
                  value={cat.nameMs}
                  onChange={(e) => updateItem(idx, { nameMs: e.target.value })}
                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                />
              </div>
              <div className="flex items-end gap-2">
                <label className="inline-flex min-h-[44px] items-center gap-1.5 text-[12px] font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={cat.active}
                    onChange={(e) => updateItem(idx, { active: e.target.checked })}
                    className="h-4 w-4 accent-ink"
                  />
                  Active
                </label>
                <button
                  type="button"
                  onClick={() => setPendingRemove(cat)}
                  className="min-h-[44px] rounded-full px-3 text-[12px] font-medium text-launch-orange hover:bg-gallery-white"
                >
                  Remove
                </button>
              </div>
            </div>
          );
        })}

        <div className="border-t border-hairline-silver pt-4">
          <p className="mb-3 text-[13px] font-semibold text-ink">
            {`Subcategories (${subcategories.length})`}
          </p>
          {subcategories.length === 0 ? (
            <p className="text-[13px] text-slate">
              No subcategories configured yet. Click &quot;+ Subcategory&quot; to group items under a category.
            </p>
          ) : (
            <div className="space-y-3">
              {draft.map((sub, idx) => {
                if (sub.parentId === null) return null;
                return (
                  <div
                    key={`sub-${idx}`}
                    className="grid grid-cols-1 gap-3 rounded-[16px] border border-hairline-silver bg-studio-mist p-4 md:grid-cols-[1fr_1fr_1fr_1fr_auto]"
                  >
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-slate">
                        Parent Category
                      </label>
                      <select
                        value={sub.parentId}
                        onChange={(e) =>
                          updateItem(idx, { parentId: e.target.value })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                      >
                        {topLevel.map((parent) => (
                          <option key={parent.categoryId} value={parent.categoryId}>
                            {parent.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-slate">
                        Subcategory Slug
                      </label>
                      <input
                        type="text"
                        value={sub.categoryId}
                        onChange={(e) =>
                          updateItem(idx, {
                            categoryId:
                              normalizeSlug(e.target.value) ||
                              e.target.value.toLowerCase(),
                          })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-slate">
                        Name (English)
                      </label>
                      <input
                        type="text"
                        value={sub.nameEn}
                        onChange={(e) => updateItem(idx, { nameEn: e.target.value })}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-slate">
                        Name (Bahasa Malaysia)
                      </label>
                      <input
                        type="text"
                        value={sub.nameMs}
                        onChange={(e) => updateItem(idx, { nameMs: e.target.value })}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <label className="inline-flex min-h-[44px] items-center gap-1.5 text-[12px] font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={sub.active}
                          onChange={(e) =>
                            updateItem(idx, { active: e.target.checked })
                          }
                          className="h-4 w-4 accent-ink"
                        />
                        Active
                      </label>
                      <button
                        type="button"
                        onClick={() => setPendingRemove(sub)}
                        className="min-h-[44px] rounded-full px-3 text-[12px] font-medium text-launch-orange hover:bg-gallery-white"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={pendingRemove !== null}
        title={`Remove category "${pendingRemove?.nameEn || pendingRemove?.categoryId || ""}"?`}
        description={
          pendingRemove?.parentId === null
            ? "Removing a top-level category also removes any subcategories assigned under it in this draft. Click Save Categories to apply."
            : "This removes the subcategory from this draft. Click Save Categories to apply."
        }
        confirmLabel="Remove Category"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (!pendingRemove) return;
          removeItem(pendingRemove.categoryId);
          setPendingRemove(null);
        }}
        onCancel={() => setPendingRemove(null)}
      />
    </SectionCard>
  );
}
