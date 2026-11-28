"use client";

import { useRef, useState, type ChangeEvent } from "react";
import type { Locale } from "@/data/products";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import { normalizeCmsContent } from "@/lib/cmsValidation";
import { ADMIN_LABELS, adminText } from "./adminLabels";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

export function AdminBackupSection({
  draft,
  storage,
  lang,
  onImportDraft,
  onResetToDefaults,
  resetting,
}: {
  draft: CmsContent;
  storage: CmsStorageStatus;
  lang: Locale;
  onImportDraft: (next: CmsContent) => void;
  onResetToDefaults: () => Promise<void>;
  resetting: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleExportJson = () => {
    const json = JSON.stringify(draft, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `bylianiesa-cms-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setImportFeedback(null);
    if (!file) return;

    if (file.size > 1_000_000) {
      setImportFeedback({
        type: "error",
        text:
          lang === "ms"
            ? "Fail JSON melebihi had 1 MB."
            : "JSON file exceeds the 1 MB limit.",
      });
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as unknown;
      const validated = normalizeCmsContent(parsed);
      if (!validated.ok) {
        setImportFeedback({ type: "error", text: validated.error });
        return;
      }

      onImportDraft(validated.data);
      setImportFeedback({
        type: "ok",
        text:
          lang === "ms"
            ? "Fail JSON berjaya dimuatkan ke draf. Tekan Simpan Perubahan untuk menerbitkannya ke laman web."
            : "JSON imported into draft. Click Save Changes to publish it to the storefront.",
      });
    } catch {
      setImportFeedback({
        type: "error",
        text:
          lang === "ms"
            ? "Fail tidak dapat dibaca sebagai JSON yang sah."
            : "Could not parse the selected file as valid JSON.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title={lang === "ms" ? "Persekitaran Simpanan" : "Storage Environment"}
        description={
          lang === "ms"
            ? "Maklumat tempat kandungan CMS disimpan oleh pelayan."
            : "Where the server persists saved CMS content."
        }
      >
        <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-[12px] font-semibold text-slate">
                {lang === "ms" ? "Mod Simpanan" : "Storage Backend"}
              </dt>
              <dd className="mt-1 text-[14px] font-semibold text-ink">
                {adminText(ADMIN_LABELS.storageLabel[storage.backend], lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold text-slate">
                {lang === "ms" ? "Status Penulisan" : "Write Capability"}
              </dt>
              <dd className="mt-1 text-[14px] font-semibold text-ink">
                {storage.writable
                  ? lang === "ms"
                    ? "Boleh Tulis (Aktif)"
                    : "Writable (Active)"
                  : lang === "ms"
                    ? "Read-Only"
                    : "Read-Only"}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold text-slate">
                {lang === "ms" ? "Kemaskini Terakhir" : "Last Updated"}
              </dt>
              <dd className="mt-1 text-[14px] text-ink">
                {storage.updatedAt
                  ? new Date(storage.updatedAt).toLocaleString(
                      lang === "ms" ? "ms-MY" : "en-MY",
                      { dateStyle: "medium", timeStyle: "short" }
                    )
                  : lang === "ms"
                    ? "Belum diubah suai"
                    : "Not customized yet"}
              </dd>
            </div>
          </dl>

          {storage.backend === "read-only" && (
            <p
              role="alert"
              className="mt-4 border-t border-hairline-silver pt-3 text-[13px] font-medium text-launch-orange"
            >
              {lang === "ms"
                ? "Pelayan ini berjalan di atas sistem fail read-only. Untuk menyimpan perubahan terus di Vercel, tetapkan pemboleh ubah persekitaran KV_REST_API_URL dan KV_REST_API_TOKEN (atau UPSTASH_REDIS_REST_URL dan UPSTASH_REDIS_REST_TOKEN)."
                : "This server runs on a read-only filesystem. To save changes directly on Vercel, set KV_REST_API_URL and KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN)."}
            </p>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title={lang === "ms" ? "Eksport & Import Konfigurasi JSON" : "Export & Import JSON Configuration"}
        description={
          lang === "ms"
            ? "Simpan salinan sandaran penuh semua teks, produk, dan tetapan QR anda dalam satu fail JSON."
            : "Download a complete backup of your storefront copy, products, and QR settings or restore from JSON."
        }
      >
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85"
          >
            {lang === "ms" ? "Muat Turun Sandaran JSON" : "Download JSON Backup"}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist"
          >
            {lang === "ms" ? "Import Fail JSON ke Draf" : "Import JSON into Draft"}
          </button>
        </div>

        {importFeedback && (
          <p
            role={importFeedback.type === "error" ? "alert" : "status"}
            className={`text-[13px] font-medium ${
              importFeedback.type === "error" ? "text-launch-orange" : "text-ink"
            }`}
          >
            {importFeedback.text}
          </p>
        )}
      </SectionCard>

      <SectionCard
        title={lang === "ms" ? "Pulihkan Kandungan Asal" : "Restore Source Defaults"}
        description={
          lang === "ms"
            ? "Padam semua ubah suai CMS tersimpan dan kembalikan halaman utama, produk, pembayaran QR, dan hubungi kepada kandungan asal repositori."
            : "Clear saved CMS overrides and restore the homepage, products, payment QR, and contact pages to original repository defaults."
        }
      >
        <button
          type="button"
          disabled={resetting}
          onClick={() => setConfirmResetOpen(true)}
          className="min-h-[44px] rounded-full border border-launch-orange bg-gallery-white px-5 text-[14px] font-medium text-launch-orange transition-colors hover:bg-studio-mist disabled:border-hairline-silver disabled:bg-control-gray disabled:text-disabled-ink"
        >
          {resetting
            ? lang === "ms"
              ? "Memulihkan..."
              : "Restoring..."
            : lang === "ms"
              ? "Tetapkan Semula ke Asal"
              : "Reset to Defaults"}
        </button>
      </SectionCard>

      <ConfirmDialog
        open={confirmResetOpen}
        title={
          lang === "ms"
            ? "Pulihkan semua kandungan ke asal?"
            : "Restore all content to defaults?"
        }
        description={
          lang === "ms"
            ? "Tindakan ini akan memadam konfigurasi tersimpan dan mengembalikan laman web kepada kandungan asal. Muat turun sandaran JSON terlebih dahulu jika anda ingin menyimpannya."
            : "This removes saved overrides and restores the storefront to its original content. Download a JSON backup first if you want to keep your edits."
        }
        confirmLabel={lang === "ms" ? "Ya, Pulihkan Asal" : "Yes, Restore Defaults"}
        cancelLabel={lang === "ms" ? "Batal" : "Cancel"}
        busy={resetting}
        onConfirm={async () => {
          await onResetToDefaults();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
