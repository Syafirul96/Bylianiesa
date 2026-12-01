"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { MediaLibraryItem } from "@/app/api/admin/media/route";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminMediaSection({ canDelete }: { canDelete: boolean }) {
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "upload" | "studio">("all");
  const [notice, setNotice] = useState<{ type: "ok" | "error"; text: string } | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MediaLibraryItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/media", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        items?: MediaLibraryItem[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice({
          type: "error",
          text: data.error || "Unable to load media library.",
        });
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setNotice({
        type: "error",
        text: "Network error while loading media library.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(true);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("prefix", "media");

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        setNotice({
          type: "error",
          text: data.error || "Image upload failed.",
        });
        return;
      }
      setNotice({
        type: "ok",
        text: `Uploaded image ready at ${data.url}`,
      });
      await loadMedia();
    } catch {
      setNotice({
        type: "error",
        text: "Network error while uploading image.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleCopyUrl = async (item: MediaLibraryItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2500);
    } catch {
      setNotice({
        type: "error",
        text: `Could not copy automatically. Copy path manually: ${item.url}`,
      });
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/media?filename=${encodeURIComponent(pendingDelete.filename)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setNotice({
          type: "error",
          text: data.error || "Failed to delete uploaded media item.",
        });
        return;
      }
      setNotice({
        type: "ok",
        text: `Deleted ${pendingDelete.filename} from uploaded media storage.`,
      });
      setPendingDelete(null);
      await loadMedia();
    } catch {
      setNotice({
        type: "error",
        text: "Network error while deleting media item.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (sourceFilter !== "all" && item.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        item.filename.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q)
      );
    });
  }, [items, search, sourceFilter]);

  return (
    <div className="space-y-6">
      <SectionCard
        title="Media Library"
        description="Upload verified JPG, PNG, or WebP assets (up to 2.5 MB) and copy asset URLs for products, banners, and CMS content."
        actions={
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUpload}
              className="sr-only"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white hover:bg-ink/85 disabled:opacity-50"
            >
              {uploading ? "Uploading..." : "+ Upload Image"}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadMedia()}
              className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist disabled:opacity-50"
            >
              Refresh
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="media-search" className="sr-only">
              Search media files
            </label>
            <input
              id="media-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename or path..."
              className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink placeholder:text-slate"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "all", label: `All (${items.length})` },
                {
                  id: "upload",
                  label: `Uploaded (${items.filter((i) => i.source === "upload").length})`,
                },
                {
                  id: "studio",
                  label: `Studio Assets (${items.filter((i) => i.source === "studio").length})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={sourceFilter === opt.id}
                onClick={() => setSourceFilter(opt.id)}
                className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium transition-colors ${
                  sourceFilter === opt.id
                    ? "bg-ink text-gallery-white"
                    : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div
            role={notice.type === "error" ? "alert" : "status"}
            className={`rounded-[16px] border px-4 py-3 text-[13px] font-medium ${
              notice.type === "error"
                ? "border-launch-orange bg-studio-mist text-launch-orange"
                : "border-hairline-silver bg-studio-mist text-ink"
            }`}
          >
            {notice.text}
          </div>
        )}

        {loading ? (
          <div aria-busy="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4"
              >
                <div className="aspect-[4/3] w-full rounded-[12px] bg-control-gray" />
                <div className="mt-3 h-4 w-2/3 rounded bg-control-gray" />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-[20px] border border-hairline-silver bg-studio-mist px-6 py-10 text-center">
            <p className="text-[15px] font-semibold text-ink">No media assets found</p>
            <p className="mt-1 text-[13px] text-slate">
              Upload a JPG, PNG, or WebP image or clear the search filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-[20px] border border-hairline-silver bg-studio-mist"
              >
                <div>
                  <div className="aspect-[4/3] w-full overflow-hidden bg-gallery-white">
                    <img
                      src={item.url}
                      alt={item.filename}
                      width={400}
                      height={300}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <p className="truncate font-mono text-[12px] font-semibold text-ink">
                      {item.filename}
                    </p>
                    <p className="mt-1 text-[12px] text-slate">
                      {`${item.source === "upload" ? "Uploaded" : "Studio asset"} · ${formatBytes(
                        item.byteSize
                      )}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-hairline-silver bg-gallery-white p-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(item)}
                    className="min-h-[44px] flex-1 rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                  >
                    {copiedId === item.id ? "URL Copied" : "Copy URL"}
                  </button>
                  {canDelete && item.source === "upload" && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(item)}
                      className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </SectionCard>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete uploaded image?"
        description={
          pendingDelete
            ? `This permanently deletes ${pendingDelete.filename}. Make sure no active product or banner still references ${pendingDelete.url}.`
            : ""
        }
        confirmLabel="Yes, Delete Image"
        cancelLabel="Cancel"
        busy={deleting}
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
