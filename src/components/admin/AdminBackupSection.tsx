"use client";

import { useRef, useState, type ChangeEvent } from "react";
import type {
  CmsContent,
  CmsStorageStatus,
  StorageProviderHealth,
} from "@/lib/cmsTypes";
import { normalizeCmsContent } from "@/lib/cmsValidation";
import { ADMIN_LABELS } from "./adminLabels";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

function formatTimestamp(ts: string | null): string {
  if (!ts) return "Default source content";
  return new Date(ts).toLocaleString("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function ProviderStatusCard({
  title,
  envHint,
  health,
}: {
  title: string;
  envHint: string;
  health: StorageProviderHealth;
}) {
  const roleLabel =
    health.role === "primary"
      ? "Primary Database"
      : health.role === "cache"
        ? "Fast Cache & Mirror"
        : "Not Configured";

  const statusText = !health.configured
    ? "Not configured"
    : health.connected
      ? "Connected (Writable)"
      : "Connection failed";

  return (
    <div className="min-w-0 rounded-[20px] border border-hairline-silver bg-gallery-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-hairline-silver pb-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          <p className="mt-0.5 text-[12px] text-slate">{roleLabel}</p>
        </div>
        <span
          className={`text-[12px] font-semibold ${
            !health.configured
              ? "text-slate"
              : health.connected
                ? "text-ink"
                : "text-launch-orange"
          }`}
        >
          {statusText}
        </span>
      </div>

      <dl className="mt-3 space-y-2 text-[13px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-slate">Env Source</dt>
          <dd className="break-all font-medium text-ink">
            {health.source ?? envHint}
          </dd>
        </div>
        {health.host && (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="text-slate">Host</dt>
            <dd className="break-all text-ink">{health.host}</dd>
          </div>
        )}
        {typeof health.latencyMs === "number" && (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="text-slate">Ping Latency</dt>
            <dd className="font-medium text-ink tabular-nums">
              {`${health.latencyMs} ms`}
            </dd>
          </div>
        )}
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-slate">Stored Record</dt>
          <dd className="text-ink">
            {health.hasCustomData
              ? formatTimestamp(health.updatedAt)
              : "Empty (using defaults)"}
          </dd>
        </div>
      </dl>

      {health.error && (
        <p
          role="alert"
          className="mt-3 break-words rounded-[10px] border border-launch-orange bg-studio-mist px-3 py-2 text-[12px] font-medium text-launch-orange"
        >
          {health.error}
        </p>
      )}
    </div>
  );
}

export function AdminBackupSection({
  draft,
  storage,
  onStorageChange,
  onImportDraft,
  onResetToDefaults,
  resetting,
}: {
  draft: CmsContent;
  storage: CmsStorageStatus;
  onStorageChange: (next: CmsStorageStatus) => void;
  onImportDraft: (next: CmsContent) => void;
  onResetToDefaults: () => Promise<void>;
  resetting: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [storageBusy, setStorageBusy] = useState<string | null>(null);
  const [storageFeedback, setStorageFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleTestConnections = async () => {
    setStorageBusy("test");
    setStorageFeedback(null);
    try {
      const response = await fetch("/api/admin/storage", {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        storage?: CmsStorageStatus;
        error?: string;
      };
      if (!response.ok || !payload.storage) {
        setStorageFeedback({
          type: "error",
          text: payload.error || "Storage connection test failed.",
        });
        return;
      }
      onStorageChange(payload.storage);
      if (payload.storage.connectionError) {
        setStorageFeedback({
          type: "error",
          text: payload.storage.connectionError,
        });
      } else if (payload.storage.syncWarning) {
        setStorageFeedback({
          type: "error",
          text: `Neon connected, but Upstash Redis reported an issue: ${payload.storage.syncWarning}`,
        });
      } else {
        setStorageFeedback({
          type: "ok",
          text:
            payload.storage.backend === "neon+kv"
              ? `Both Neon PostgreSQL (${payload.storage.neon.latencyMs ?? 0} ms) and Upstash Redis (${payload.storage.upstash.latencyMs ?? 0} ms) are connected.`
              : `Storage connection verified (${ADMIN_LABELS.storageLabel[payload.storage.backend]}).`,
        });
      }
    } catch {
      setStorageFeedback({
        type: "error",
        text: "Network error while checking cloud storage connections.",
      });
    } finally {
      setStorageBusy(null);
    }
  };

  const handleStorageAction = async (
    action: "sync-neon-to-upstash" | "purge-upstash-cache" | "init-neon-schema"
  ) => {
    setStorageBusy(action);
    setStorageFeedback(null);
    try {
      const response = await fetch("/api/admin/storage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        storage?: CmsStorageStatus;
      };
      if (payload.storage) {
        onStorageChange(payload.storage);
      }
      if (!response.ok || !payload.ok) {
        setStorageFeedback({
          type: "error",
          text: payload.error || "Storage action failed.",
        });
        return;
      }
      setStorageFeedback({
        type: "ok",
        text: payload.message || "Storage action completed.",
      });
    } catch {
      setStorageFeedback({
        type: "error",
        text: "Network error while running storage action.",
      });
    } finally {
      setStorageBusy(null);
    }
  };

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
        text: "JSON file exceeds the 1 MB size limit.",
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
        text: "JSON backup loaded into draft. Click Save Changes to publish to the storefront.",
      });
    } catch {
      setImportFeedback({
        type: "error",
        text: "Could not read file as valid JSON.",
      });
    }
  };

  const dualActive = storage.neon.configured && storage.upstash.configured;

  const syncStateLabel = dualActive
    ? storage.neon.connected && storage.upstash.connected
      ? storage.inSync
        ? "In Sync (Neon + Upstash)"
        : "Needs Sync"
      : storage.neon.connected
        ? "Neon Active, Upstash Degraded"
        : "Connection Error"
    : storage.writable
      ? "Writable (Active)"
      : storage.backend === "neon" || storage.backend === "kv"
        ? "Connection Error"
        : "Read-Only";

  return (
    <div className="space-y-6">
      <SectionCard
        title="Cloud Storage Settings (Neon PostgreSQL + Upstash Redis)"
        description="Neon PostgreSQL stores durable CMS records and uploaded media. Upstash Redis operates alongside Neon as a synced fast read-through cache and fallback mirror."
        actions={
          <button
            type="button"
            disabled={Boolean(storageBusy)}
            onClick={handleTestConnections}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
          >
            {storageBusy === "test" ? "Testing..." : "Test Connections"}
          </button>
        }
      >
        <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="text-[12px] font-semibold text-slate">
                Active Storage Mode
              </dt>
              <dd className="mt-1 text-[14px] font-semibold text-ink">
                {ADMIN_LABELS.storageLabel[storage.backend]}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[12px] font-semibold text-slate">
                Sync &amp; Write Status
              </dt>
              <dd
                className={`mt-1 text-[14px] font-semibold ${
                  storage.connectionError || storage.syncWarning
                    ? "text-launch-orange"
                    : "text-ink"
                }`}
              >
                {syncStateLabel}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[12px] font-semibold text-slate">
                Last Updated
              </dt>
              <dd className="mt-1 text-[14px] text-ink">
                {formatTimestamp(storage.updatedAt)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <ProviderStatusCard
              title="Neon PostgreSQL"
              envHint="DATABASE_URL"
              health={storage.neon}
            />
            <ProviderStatusCard
              title="Upstash Redis / KV"
              envHint="UPSTASH_REDIS_REST_* / BYLIANIESA_KV_REST_API_*"
              health={storage.upstash}
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5 border-t border-hairline-silver pt-4">
            {dualActive && (
              <>
                <button
                  type="button"
                  disabled={Boolean(storageBusy)}
                  onClick={() => handleStorageAction("sync-neon-to-upstash")}
                  className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-ink/85 disabled:bg-control-gray disabled:text-disabled-ink"
                >
                  {storageBusy === "sync-neon-to-upstash"
                    ? "Syncing..."
                    : "Sync Neon to Upstash"}
                </button>
                <button
                  type="button"
                  disabled={Boolean(storageBusy)}
                  onClick={() => handleStorageAction("purge-upstash-cache")}
                  className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-paper-frost disabled:bg-control-gray disabled:text-disabled-ink"
                >
                  {storageBusy === "purge-upstash-cache"
                    ? "Clearing..."
                    : "Clear Upstash Cache"}
                </button>
              </>
            )}
            {storage.neon.configured && (
              <button
                type="button"
                disabled={Boolean(storageBusy)}
                onClick={() => handleStorageAction("init-neon-schema")}
                className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-paper-frost disabled:bg-control-gray disabled:text-disabled-ink"
              >
                {storageBusy === "init-neon-schema"
                  ? "Verifying..."
                  : "Verify Neon Tables"}
              </button>
            )}
          </div>

          {storageFeedback && (
            <p
              role={storageFeedback.type === "error" ? "alert" : "status"}
              className={`mt-3 break-words text-[13px] font-medium ${
                storageFeedback.type === "error"
                  ? "text-launch-orange"
                  : "text-ink"
              }`}
            >
              {storageFeedback.text}
            </p>
          )}

          {storage.backend === "read-only" && (
            <p
              role="alert"
              className="mt-4 border-t border-hairline-silver pt-3 text-[13px] font-medium text-launch-orange"
            >
              This server runs on a read-only filesystem. Configure DATABASE_URL (Neon PostgreSQL) and UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN in Vercel Project Settings to enable live cloud saves.
            </p>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title="Export & Import JSON Configuration"
        description="Download a full backup of all storefront copy, products, and CMS settings in a single JSON file."
      >
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85"
          >
            Download JSON Backup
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
            Import JSON into Draft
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
        title="Restore Default Content"
        description="Delete saved CMS overrides in Neon PostgreSQL and Upstash Redis, restoring the storefront back to its original repository defaults."
      >
        <button
          type="button"
          disabled={resetting}
          onClick={() => setConfirmResetOpen(true)}
          className="min-h-[44px] rounded-full border border-launch-orange bg-gallery-white px-5 text-[14px] font-medium text-launch-orange transition-colors hover:bg-studio-mist disabled:border-hairline-silver disabled:bg-control-gray disabled:text-disabled-ink"
        >
          {resetting ? "Restoring..." : "Reset to Defaults"}
        </button>
      </SectionCard>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Restore all content to defaults?"
        description="This removes saved CMS overrides from Neon PostgreSQL and Upstash Redis and restores the default storefront content. Download a JSON backup first if you want a copy."
        confirmLabel="Yes, Restore Defaults"
        cancelLabel="Cancel"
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
