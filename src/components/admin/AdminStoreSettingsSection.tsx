"use client";

import { useCallback, useEffect, useState } from "react";
import type { StoreSettings } from "@/lib/storeSettingsStorage";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

export function AdminStoreSettingsSection({
  mode = "settings",
  canEdit,
}: {
  mode?: "settings" | "maintenance";
  canEdit: boolean;
}) {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [envOverride, setEnvOverride] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      const json = (await res.json()) as {
        ok?: boolean;
        settings?: StoreSettings;
        envMaintenanceOverride?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.settings) {
        setError(json.error || "Unable to load store settings.");
        return;
      }
      setSettings(json.settings);
      setEnvOverride(Boolean(json.envMaintenanceOverride));
    } catch {
      setError("Network error while loading store settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const saveChanges = async (overrideMaintenance?: boolean) => {
    if (!settings || !canEdit) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload =
        overrideMaintenance !== undefined
          ? { ...settings, maintenanceMode: overrideMaintenance }
          : settings;
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        settings?: StoreSettings;
        envMaintenanceOverride?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.settings) {
        setError(json.error || "Unable to save settings.");
        return;
      }
      setSettings(json.settings);
      setEnvOverride(Boolean(json.envMaintenanceOverride));
      setNotice("Store settings saved to Neon PostgreSQL and synced to cache.");
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
      setConfirmToggle(null);
    }
  };

  if (loading && !settings) {
    return (
      <SectionCard
        title={mode === "maintenance" ? "Maintenance Mode" : "Store Settings"}
        description="Loading persisted configuration from Neon PostgreSQL..."
      >
        <div role="status" aria-busy="true" className="space-y-3">
          <div className="h-12 rounded-[14px] bg-studio-mist animate-pulse" />
          <div className="h-12 rounded-[14px] bg-studio-mist animate-pulse" />
        </div>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-[16px] border border-launch-orange bg-gallery-white px-4 py-3 text-[13px] font-medium text-launch-orange"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-[16px] border border-hairline-silver bg-gallery-white px-4 py-3 text-[13px] font-medium text-ink"
        >
          {notice}
        </div>
      )}

      {settings && (
        <>
          <SectionCard
            title="Storefront Maintenance Mode"
            description="Temporarily route public storefront traffic to /maintenance while keeping /admin, payment callbacks, and health endpoints accessible."
          >
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-5">
              <div>
                <p className="text-[15px] font-semibold text-ink">
                  {envOverride || settings.maintenanceMode
                    ? "Maintenance Mode is ACTIVE"
                    : "Storefront is LIVE"}
                </p>
                <p className="mt-1 text-[13px] text-slate">
                  {envOverride
                    ? "Environment variable MAINTENANCE_MODE=true is currently forcing maintenance mode. Update Vercel environment variables to disable the override."
                    : settings.maintenanceMode
                      ? "Public storefront routes are redirecting to /maintenance (HTTP 307). Admin and Bayarcash callbacks remain accessible."
                      : "Customers can browse the catalog, add to bag, and check out normally."}
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={saving || envOverride}
                  onClick={() => setConfirmToggle(!settings.maintenanceMode)}
                  className={`min-h-[44px] rounded-full px-5 text-[13px] font-medium transition-colors disabled:bg-control-gray disabled:text-disabled-ink ${
                    settings.maintenanceMode
                      ? "bg-pricing-blue text-gallery-white hover:bg-apple-blue"
                      : "border border-launch-orange bg-gallery-white text-launch-orange hover:bg-paper-frost"
                  }`}
                >
                  {settings.maintenanceMode
                    ? "Disable Maintenance Mode"
                    : "Enable Maintenance Mode"}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="maint-ms"
                  className="mb-1.5 block text-[12px] font-medium text-ink"
                >
                  Maintenance Notice (Bahasa Melayu)
                </label>
                <textarea
                  id="maint-ms"
                  rows={3}
                  disabled={!canEdit}
                  value={settings.maintenanceMessageMs}
                  onChange={(e) =>
                    setSettings({ ...settings, maintenanceMessageMs: e.target.value })
                  }
                  className="w-full rounded-[12px] border border-steel bg-gallery-white p-3 text-[13px] text-ink disabled:bg-control-gray disabled:text-disabled-ink"
                />
              </div>
              <div>
                <label
                  htmlFor="maint-en"
                  className="mb-1.5 block text-[12px] font-medium text-ink"
                >
                  Maintenance Notice (English)
                </label>
                <textarea
                  id="maint-en"
                  rows={3}
                  disabled={!canEdit}
                  value={settings.maintenanceMessageEn}
                  onChange={(e) =>
                    setSettings({ ...settings, maintenanceMessageEn: e.target.value })
                  }
                  className="w-full rounded-[12px] border border-steel bg-gallery-white p-3 text-[13px] text-ink disabled:bg-control-gray disabled:text-disabled-ink"
                />
              </div>
            </div>
          </SectionCard>

          {mode === "settings" && (
            <SectionCard
              title="Store Identity & Customer Service Settings"
              description="Operational settings persisted in Neon PostgreSQL. WhatsApp is strictly reserved for customer service support."
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="store-name"
                    className="mb-1.5 block text-[12px] font-medium text-ink"
                  >
                    Store Display Name
                  </label>
                  <input
                    id="store-name"
                    type="text"
                    disabled={!canEdit}
                    value={settings.storeName}
                    onChange={(e) =>
                      setSettings({ ...settings, storeName: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-[12px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink disabled:bg-control-gray disabled:text-disabled-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="support-email"
                    className="mb-1.5 block text-[12px] font-medium text-ink"
                  >
                    Customer Support Email (optional)
                  </label>
                  <input
                    id="support-email"
                    type="email"
                    disabled={!canEdit}
                    value={settings.supportEmail}
                    onChange={(e) =>
                      setSettings({ ...settings, supportEmail: e.target.value })
                    }
                    placeholder="support@bylianiesa.com"
                    className="min-h-[44px] w-full rounded-[12px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink disabled:bg-control-gray disabled:text-disabled-ink"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="wa-support-url"
                    className="mb-1.5 block text-[12px] font-medium text-ink"
                  >
                    WhatsApp Customer Service URL (HTTPS wa.me only)
                  </label>
                  <input
                    id="wa-support-url"
                    type="url"
                    disabled={!canEdit}
                    value={settings.whatsappSupportUrl}
                    onChange={(e) =>
                      setSettings({ ...settings, whatsappSupportUrl: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-[12px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink disabled:bg-control-gray disabled:text-disabled-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="hours-ms"
                    className="mb-1.5 block text-[12px] font-medium text-ink"
                  >
                    Customer Service Hours (BM)
                  </label>
                  <input
                    id="hours-ms"
                    type="text"
                    disabled={!canEdit}
                    value={settings.businessHoursMs}
                    onChange={(e) =>
                      setSettings({ ...settings, businessHoursMs: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-[12px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink disabled:bg-control-gray disabled:text-disabled-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="hours-en"
                    className="mb-1.5 block text-[12px] font-medium text-ink"
                  >
                    Customer Service Hours (EN)
                  </label>
                  <input
                    id="hours-en"
                    type="text"
                    disabled={!canEdit}
                    value={settings.businessHoursEn}
                    onChange={(e) =>
                      setSettings({ ...settings, businessHoursEn: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-[12px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink disabled:bg-control-gray disabled:text-disabled-ink"
                  />
                </div>
              </div>
            </SectionCard>
          )}

          {canEdit && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-slate">
                {settings.updatedAt
                  ? `Last updated by ${settings.updatedBy} on ${new Date(settings.updatedAt).toLocaleString("en-MY")}`
                  : "Using default store settings"}
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveChanges()}
                className="min-h-[44px] rounded-full bg-pricing-blue px-6 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:bg-control-gray disabled:text-disabled-ink"
              >
                {saving ? "Saving..." : "Save Store Settings"}
              </button>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmToggle !== null}
        title={
          confirmToggle
            ? "Enable Maintenance Mode?"
            : "Disable Maintenance Mode?"
        }
        description={
          confirmToggle
            ? "All public storefront visitors will be redirected to /maintenance until you turn it off. Admin, APIs, and Bayarcash callbacks will remain active."
            : "The public storefront will immediately resume accepting customer traffic."
        }
        confirmLabel={confirmToggle ? "Enable Maintenance" : "Resume Live Storefront"}
        cancelLabel="Cancel"
        onConfirm={() => void saveChanges(Boolean(confirmToggle))}
        onCancel={() => setConfirmToggle(null)}
      />
    </div>
  );
}
