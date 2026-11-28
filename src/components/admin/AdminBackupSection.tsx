"use client";

import { useRef, useState, type ChangeEvent } from "react";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import { normalizeCmsContent } from "@/lib/cmsValidation";
import { ADMIN_LABELS } from "./adminLabels";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

export function AdminBackupSection({
  draft,
  storage,
  onImportDraft,
  onResetToDefaults,
  resetting,
}: {
  draft: CmsContent;
  storage: CmsStorageStatus;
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
        text: "Fail JSON melebihi had 1 MB.",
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
        text: "Fail JSON berjaya dimuatkan ke draf. Tekan Simpan Perubahan untuk menerbitkannya ke laman web.",
      });
    } catch {
      setImportFeedback({
        type: "error",
        text: "Fail tidak dapat dibaca sebagai JSON yang sah.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Persekitaran Simpanan"
        description="Maklumat tempat kandungan CMS disimpan oleh pelayan."
      >
        <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-[12px] font-semibold text-slate">
                Mod Simpanan
              </dt>
              <dd className="mt-1 text-[14px] font-semibold text-ink">
                {ADMIN_LABELS.storageLabel[storage.backend]}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold text-slate">
                Status Penulisan
              </dt>
              <dd className="mt-1 text-[14px] font-semibold text-ink">
                {storage.writable
                  ? "Boleh Tulis (Aktif)"
                  : storage.backend === "neon" || storage.backend === "kv"
                    ? "Ralat Sambungan"
                    : "Read-Only"}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold text-slate">
                Kemas Kini Terakhir
              </dt>
              <dd className="mt-1 text-[14px] text-ink">
                {storage.updatedAt
                  ? new Date(storage.updatedAt).toLocaleString("ms-MY", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "Belum diubah suai"}
              </dd>
            </div>
          </dl>

          {storage.connectionError && (
            <p
              role="alert"
              className="mt-4 border-t border-hairline-silver pt-3 text-[13px] font-medium text-launch-orange"
            >
              {storage.backend === "kv"
                ? `Sambungan Upstash Redis / KV gagal: ${storage.connectionError} Semak pemboleh ubah UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN (atau KV_REST_API_*) dalam .env.local atau Tetapan Vercel.`
                : `Sambungan Neon gagal: ${storage.connectionError} Semak pemboleh ubah DATABASE_URL dalam .env.local atau Tetapan Vercel.`}
            </p>
          )}

          {storage.backend === "read-only" && (
            <p
              role="alert"
              className="mt-4 border-t border-hairline-silver pt-3 text-[13px] font-medium text-launch-orange"
            >
              Pelayan ini berjalan di atas sistem fail read-only. Untuk menyimpan perubahan terus di Vercel, tetapkan DATABASE_URL (Neon PostgreSQL) atau pemboleh ubah KV_REST_API_URL dan KV_REST_API_TOKEN (atau UPSTASH_REDIS_REST_URL dan UPSTASH_REDIS_REST_TOKEN).
            </p>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title="Eksport & Import Konfigurasi JSON"
        description="Simpan salinan sandaran penuh semua teks, produk, dan tetapan QR anda dalam satu fail JSON."
      >
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85"
          >
            Muat Turun Sandaran JSON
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
            Import Fail JSON ke Draf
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
        title="Pulihkan Kandungan Asal"
        description="Padam semua ubah suai CMS tersimpan dan kembalikan halaman utama, produk, pembayaran QR, dan hubungi kepada kandungan asal repositori."
      >
        <button
          type="button"
          disabled={resetting}
          onClick={() => setConfirmResetOpen(true)}
          className="min-h-[44px] rounded-full border border-launch-orange bg-gallery-white px-5 text-[14px] font-medium text-launch-orange transition-colors hover:bg-studio-mist disabled:border-hairline-silver disabled:bg-control-gray disabled:text-disabled-ink"
        >
          {resetting ? "Memulihkan..." : "Tetapkan Semula ke Asal"}
        </button>
      </SectionCard>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Pulihkan semua kandungan ke asal?"
        description="Tindakan ini akan memadam konfigurasi tersimpan dan mengembalikan laman web kepada kandungan asal. Muat turun sandaran JSON terlebih dahulu jika anda ingin menyimpannya."
        confirmLabel="Ya, Pulihkan Asal"
        cancelLabel="Batal"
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
