"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  formatSenToDecimalInput,
  formatSenToMyr,
  parseMyrStringToSen,
} from "@/lib/productEngine";
import {
  isShippingConfigured,
  MALAYSIA_STATES,
  SABAH_SARAWAK_STATES,
  SEMENANJUNG_STATES,
  validateShippingConfig,
  type MalaysiaStateCode,
  type ShippingConfig,
  type ShippingRateRule,
  type ShippingZone,
  type ShippingZoneKey,
} from "@/lib/shippingEngine";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

function ShippingMyrInput({
  label,
  valueSen,
  onChangeSen,
  allowZero = false,
  placeholder = "e.g. 8.00",
  hint,
}: {
  label: string;
  valueSen: number | null;
  onChangeSen: (nextSen: number | null) => void;
  allowZero?: boolean;
  placeholder?: string;
  hint?: string;
}) {
  const inputId = useId();
  const [text, setText] = useState(() => formatSenToDecimalInput(valueSen));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const parsed = parseMyrStringToSen(text, { allowZero });
    if (!parsed.ok || parsed.value !== valueSen) {
      setText(formatSenToDecimalInput(valueSen));
      setError(null);
    }
  }, [valueSen, allowZero]);

  const handleChange = (raw: string) => {
    setText(raw);
    if (raw.trim() === "") {
      setError(null);
      onChangeSen(allowZero ? 0 : null);
      return;
    }
    const parsed = parseMyrStringToSen(raw, { allowZero });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    onChangeSen(parsed.value);
  };

  const handleBlur = () => {
    if (text.trim() === "") {
      setText(allowZero ? "0.00" : "");
      setError(null);
      return;
    }
    const parsed = parseMyrStringToSen(text, { allowZero });
    if (parsed.ok) {
      setText(formatSenToDecimalInput(parsed.value));
      setError(null);
    }
  };

  return (
    <div className="min-w-0">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-[13px] font-medium text-ink"
      >
        {label}
      </label>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[13px] font-medium text-slate"
        >
          RM
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-err` : undefined}
          className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white pl-11 pr-3.5 text-[14px] tabular-nums text-ink placeholder:text-slate"
        />
      </div>
      {error ? (
        <p
          id={`${inputId}-err`}
          role="alert"
          className="mt-1 text-[12px] font-medium text-launch-orange"
        >
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[12px] text-slate">{hint}</p>
      ) : null}
    </div>
  );
}

export function AdminShippingSection({
  initialConfig,
}: {
  initialConfig: ShippingConfig;
}) {
  const router = useRouter();
  const [savedConfig, setSavedConfig] = useState<ShippingConfig>(initialConfig);
  const [draft, setDraft] = useState<ShippingConfig>(initialConfig);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(
    initialConfig.zones[0]?.zoneId ?? null
  );
  const [saving, setSaving] = useState(false);
  const [pendingDeleteZone, setPendingDeleteZone] = useState<ShippingZone | null>(
    null
  );
  const [notice, setNotice] = useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(draft.zones) !== JSON.stringify(savedConfig.zones),
    [draft.zones, savedConfig.zones]
  );

  const validation = useMemo(() => validateShippingConfig(draft), [draft]);
  const configuredNow = useMemo(() => isShippingConfigured(draft), [draft]);

  const activeZone =
    draft.zones.find((z) => z.zoneId === selectedZoneId) ??
    draft.zones[0] ??
    null;

  const updateZone = (updated: ShippingZone) => {
    setDraft((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.zoneId === updated.zoneId ? updated : z)),
    }));
  };

  const addZone = () => {
    const stamp = Date.now().toString(36).slice(-4);
    const zoneId = `zone-${stamp}`;
    const newZone: ShippingZone = {
      zoneId,
      zoneKey: "custom",
      nameMs: "Zon Baharu",
      nameEn: "New Zone",
      states: [],
      active: false,
      rates: [],
    };
    setDraft((prev) => ({ ...prev, zones: [...prev.zones, newZone] }));
    setSelectedZoneId(zoneId);
  };

  const toggleState = (zone: ShippingZone, stateCode: MalaysiaStateCode) => {
    const exists = zone.states.includes(stateCode);
    const nextStates = exists
      ? zone.states.filter((s) => s !== stateCode)
      : [...zone.states, stateCode];
    updateZone({ ...zone, states: nextStates });
  };

  const addRate = (zone: ShippingZone) => {
    const nextIdx = zone.rates.length + 1;
    const rateId = `${zone.zoneId}-r${nextIdx}-${Date.now().toString(36).slice(-3)}`.slice(
      0,
      64
    );
    const newRate: ShippingRateRule = {
      rateId,
      zoneId: zone.zoneId,
      nameMs: "Pos Standard",
      nameEn: "Standard Postage",
      rateSen: 0,
      freeShippingThresholdSen: null,
      minOrderSen: 0,
      maxOrderSen: null,
      active: true,
    };
    updateZone({
      ...zone,
      rates: [...zone.rates, newRate],
    });
  };

  const updateRate = (
    zone: ShippingZone,
    idx: number,
    patch: Partial<ShippingRateRule>
  ) => {
    updateZone({
      ...zone,
      rates: zone.rates.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    });
  };

  const removeRate = (zone: ShippingZone, idx: number) => {
    updateZone({
      ...zone,
      rates: zone.rates.filter((_, i) => i !== idx),
    });
  };

  const confirmDeleteZone = () => {
    if (!pendingDeleteZone) return;
    const remaining = draft.zones.filter(
      (z) => z.zoneId !== pendingDeleteZone.zoneId
    );
    setDraft((prev) => ({ ...prev, zones: remaining }));
    if (selectedZoneId === pendingDeleteZone.zoneId) {
      setSelectedZoneId(remaining[0]?.zoneId ?? null);
    }
    setPendingDeleteZone(null);
  };

  const handleSave = async () => {
    setNotice(null);
    if (!validation.ok) {
      setNotice({ type: "error", message: validation.error });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/shipping", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        config?: ShippingConfig;
        syncWarning?: string;
        error?: string;
      };

      if (response.status === 401) {
        setNotice({
          type: "error",
          message: "Your admin session expired. Please sign in again.",
        });
        router.refresh();
        return;
      }

      if (!response.ok || !payload.ok || !payload.config) {
        setNotice({
          type: "error",
          message: payload.error || "Failed to save shipping settings.",
        });
        return;
      }

      setSavedConfig(payload.config);
      setDraft(payload.config);
      setNotice({
        type: "ok",
        message: payload.syncWarning
          ? payload.syncWarning
          : "Shipping zones and rates saved to Neon PostgreSQL.",
      });
    } catch {
      setNotice({
        type: "error",
        message: "Network error while saving shipping settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const activeZoneCount = draft.zones.filter((z) => z.active).length;
  const activeRateCount = draft.zones.reduce(
    (sum, z) => sum + (z.active ? z.rates.filter((r) => r.active).length : 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[12px] font-semibold text-launch-orange">
              Shipping Engine Status
            </p>
            <p className="mt-1 text-[18px] font-semibold text-ink">
              {configuredNow
                ? `Active · ${activeZoneCount} zone(s), ${activeRateCount} active rate(s)`
                : "Unconfigured (no active shipping rates yet)"}
            </p>
            <p className="mt-1 text-[13px] text-slate">
              {configuredNow
                ? "Customers can estimate shipping in the shopping bag using these authoritative MYR rates."
                : "Add real MYR postage rates for Semenanjung Malaysia and Sabah & Sarawak, then activate each zone to enable live shipping quotes."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={() => {
                  setDraft(savedConfig);
                  setNotice(null);
                }}
                className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              disabled={saving || !isDirty || !validation.ok}
              onClick={() => void handleSave()}
              className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue disabled:bg-control-gray disabled:text-disabled-ink"
            >
              {saving ? "Saving..." : "Save Shipping Settings"}
            </button>
          </div>
        </div>
      </div>

      {!validation.ok && (
        <div
          role="alert"
          className="rounded-[20px] border border-launch-orange bg-gallery-white px-5 py-3.5 text-[14px] font-medium text-launch-orange"
        >
          {`Validation error: ${validation.error}`}
        </div>
      )}

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`rounded-[20px] border px-5 py-3.5 text-[14px] font-medium ${
            notice.type === "error"
              ? "border-launch-orange bg-gallery-white text-launch-orange"
              : "border-hairline-silver bg-gallery-white text-ink"
          }`}
        >
          {notice.message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Zones List */}
        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-ink">
                {`Shipping Zones (${draft.zones.length})`}
              </h2>
              <button
                type="button"
                onClick={addZone}
                className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
              >
                + Add Zone
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {draft.zones.map((zone) => {
                const isSelected = activeZone?.zoneId === zone.zoneId;
                const enabledRates = zone.rates.filter((r) => r.active).length;
                return (
                  <div
                    key={zone.zoneId}
                    className={`rounded-[20px] border p-3.5 transition-colors ${
                      isSelected
                        ? "border-ink bg-paper-frost"
                        : "border-hairline-silver bg-gallery-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span
                        className={
                          zone.active ? "text-ink" : "text-launch-orange"
                        }
                      >
                        {zone.active ? "Active" : "Inactive"}
                      </span>
                      <span className="text-slate tabular-nums">
                        {`${zone.states.length} state(s) · ${enabledRates} rate(s)`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedZoneId(zone.zoneId)}
                      className="flex min-h-[44px] w-full items-center py-1 text-left text-[15px] font-semibold text-ink hover:text-apple-blue"
                    >
                      {zone.nameEn}
                    </button>
                    <p className="text-[12px] text-slate">{`BM: ${zone.nameMs}`}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Active Zone Editor */}
        <div className="xl:col-span-8">
          {activeZone ? (
            <SectionCard
              title={activeZone.nameEn}
              description={`Zone ID: ${activeZone.zoneId} · Assign Malaysian states and MYR postage rates.`}
              actions={
                <>
                  <label className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={activeZone.active}
                      onChange={(e) =>
                        updateZone({ ...activeZone, active: e.target.checked })
                      }
                      className="h-4 w-4 accent-ink"
                    />
                    Zone Active
                  </label>
                  {draft.zones.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteZone(activeZone)}
                      className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-4 text-[13px] font-medium text-launch-orange hover:bg-studio-mist"
                    >
                      Delete Zone
                    </button>
                  )}
                </>
              }
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="zone-name-en"
                    className="mb-1.5 block text-[13px] font-medium text-ink"
                  >
                    Zone Name (English)
                  </label>
                  <input
                    id="zone-name-en"
                    type="text"
                    value={activeZone.nameEn}
                    onChange={(e) =>
                      updateZone({ ...activeZone, nameEn: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="zone-name-ms"
                    className="mb-1.5 block text-[13px] font-medium text-ink"
                  >
                    Zone Name (Bahasa Malaysia)
                  </label>
                  <input
                    id="zone-name-ms"
                    type="text"
                    value={activeZone.nameMs}
                    onChange={(e) =>
                      updateZone({ ...activeZone, nameMs: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="zone-key"
                    className="mb-1.5 block text-[13px] font-medium text-ink"
                  >
                    Region Group
                  </label>
                  <select
                    id="zone-key"
                    value={activeZone.zoneKey}
                    onChange={(e) =>
                      updateZone({
                        ...activeZone,
                        zoneKey: e.target.value as ShippingZoneKey,
                      })
                    }
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                  >
                    <option value="semenanjung">Semenanjung Malaysia</option>
                    <option value="sabah_sarawak">Sabah &amp; Sarawak</option>
                    <option value="custom">Custom Region</option>
                  </select>
                </div>
              </div>

              {/* State Selection */}
              <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">
                    {`Covered Malaysian States (${activeZone.states.length})`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateZone({
                          ...activeZone,
                          states: [...SEMENANJUNG_STATES],
                        })
                      }
                      className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-3 text-[12px] font-medium text-ink hover:bg-studio-mist"
                    >
                      Select Semenanjung
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateZone({
                          ...activeZone,
                          states: [...SABAH_SARAWAK_STATES],
                        })
                      }
                      className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-3 text-[12px] font-medium text-ink hover:bg-studio-mist"
                    >
                      Select Sabah &amp; Sarawak
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {MALAYSIA_STATES.map((st) => {
                    const checked = activeZone.states.includes(st.code);
                    return (
                      <label
                        key={st.code}
                        className={`flex min-h-[44px] items-center gap-2 rounded-[10px] border px-3 text-[13px] transition-colors ${
                          checked
                            ? "border-ink bg-gallery-white font-medium text-ink"
                            : "border-hairline-silver bg-gallery-white/60 text-slate hover:bg-gallery-white"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleState(activeZone, st.code)}
                          className="h-4 w-4 accent-ink"
                        />
                        <span className="truncate">{st.nameMs}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Rates List */}
              <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-ink">
                      {`Shipping Rates (${activeZone.rates.length})`}
                    </p>
                    <p className="mt-0.5 text-[12px] text-slate">
                      Set actual courier prices in integer MYR sen and optional free-shipping thresholds.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addRate(activeZone)}
                    className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
                  >
                    + Add Shipping Rate
                  </button>
                </div>

                {activeZone.rates.length === 0 ? (
                  <p className="rounded-[10px] border border-dashed border-steel bg-gallery-white p-5 text-center text-[13px] text-slate">
                    No shipping rates configured for this zone yet. Add a rate and enter your real postage fee before activating the zone.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeZone.rates.map((rate, rIdx) => (
                      <div
                        key={rate.rateId}
                        className="rounded-[10px] border border-hairline-silver bg-gallery-white p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-slate tabular-nums">
                            {`Rate #${rIdx + 1} · ${formatSenToMyr(rate.rateSen)} (${rate.rateSen} sen)`}
                          </span>
                          <div className="flex items-center gap-3">
                            <label className="inline-flex min-h-[44px] items-center gap-2 text-[13px] font-medium text-ink">
                              <input
                                type="checkbox"
                                checked={rate.active}
                                onChange={(e) =>
                                  updateRate(activeZone, rIdx, {
                                    active: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 accent-ink"
                              />
                              Enabled
                            </label>
                            <button
                              type="button"
                              onClick={() => removeRate(activeZone, rIdx)}
                              className="min-h-[44px] rounded-full px-3 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor={`rate-en-${rate.rateId}`}
                              className="mb-1.5 block text-[13px] font-medium text-ink"
                            >
                              Rate Name (English)
                            </label>
                            <input
                              id={`rate-en-${rate.rateId}`}
                              type="text"
                              value={rate.nameEn}
                              onChange={(e) =>
                                updateRate(activeZone, rIdx, {
                                  nameEn: e.target.value,
                                })
                              }
                              className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`rate-ms-${rate.rateId}`}
                              className="mb-1.5 block text-[13px] font-medium text-ink"
                            >
                              Rate Name (Bahasa Malaysia)
                            </label>
                            <input
                              id={`rate-ms-${rate.rateId}`}
                              type="text"
                              value={rate.nameMs}
                              onChange={(e) =>
                                updateRate(activeZone, rIdx, {
                                  nameMs: e.target.value,
                                })
                              }
                              className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <ShippingMyrInput
                            key={`${rate.rateId}-rate`}
                            label="Postage Fee (MYR)"
                            valueSen={rate.rateSen}
                            allowZero
                            placeholder="0.00"
                            onChangeSen={(nextSen) =>
                              updateRate(activeZone, rIdx, {
                                rateSen: nextSen ?? 0,
                              })
                            }
                            hint="Stored as integer sen (RM 8.00 = 800 sen)."
                          />

                          <ShippingMyrInput
                            key={`${rate.rateId}-thresh`}
                            label="Free-Shipping Threshold (MYR, optional)"
                            valueSen={rate.freeShippingThresholdSen}
                            placeholder="Leave blank for none"
                            onChangeSen={(nextSen) =>
                              updateRate(activeZone, rIdx, {
                                freeShippingThresholdSen: nextSen,
                              })
                            }
                            hint="Orders at or above this MYR amount ship free."
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <ShippingMyrInput
                            key={`${rate.rateId}-min`}
                            label="Min Order Subtotal (MYR)"
                            valueSen={rate.minOrderSen}
                            allowZero
                            placeholder="0.00"
                            onChangeSen={(nextSen) =>
                              updateRate(activeZone, rIdx, {
                                minOrderSen: nextSen ?? 0,
                              })
                            }
                          />

                          <ShippingMyrInput
                            key={`${rate.rateId}-max`}
                            label="Max Order Subtotal (MYR, optional)"
                            valueSen={rate.maxOrderSen}
                            placeholder="No upper limit"
                            onChangeSen={(nextSen) =>
                              updateRate(activeZone, rIdx, {
                                maxOrderSen: nextSen,
                              })
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </SectionCard>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteZone)}
        title="Delete this shipping zone?"
        description={
          pendingDeleteZone
            ? `"${pendingDeleteZone.nameEn}" and its rates will be removed from your draft. Click Save Shipping Settings to apply.`
            : ""
        }
        confirmLabel="Yes, Delete Zone"
        cancelLabel="Cancel"
        onConfirm={confirmDeleteZone}
        onCancel={() => setPendingDeleteZone(null)}
      />
    </div>
  );
}
