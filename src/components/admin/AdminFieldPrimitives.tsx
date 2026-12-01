"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import type { BilingualText } from "@/data/products";

export function SectionCard({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[28px] border border-hairline-silver bg-gallery-white p-5 sm:p-7">
      <div className="flex flex-col gap-3 border-b border-hairline-silver pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink sm:text-[22px]">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-[14px] leading-relaxed text-slate">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

export function SingleTextField({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  type = "text",
  hint,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  type?: "text" | "url" | "number";
  hint?: string;
}) {
  const inputId = useId();
  return (
    <div className="min-w-0">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-[13px] font-medium text-ink"
      >
        {label}
      </label>
      {multiline ? (
        <textarea
          id={inputId}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 py-2.5 text-[14px] leading-relaxed text-ink placeholder:text-slate"
        />
      ) : (
        <input
          id={inputId}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink placeholder:text-slate"
        />
      )}
      {hint && <p className="mt-1 text-[12px] text-slate">{hint}</p>}
    </div>
  );
}

/**
 * Single-input bilingual editor for the English Admin Panel.
 * Displays English (`en`) as the active input; admins can type either English
 * or Bahasa Malaysia, and server save auto-detects and syncs both `en` and `ms`.
 */
export function BilingualTextField({
  label,
  value,
  onChange,
  multiline = false,
  rows = 3,
  hint,
}: {
  label: string;
  value: BilingualText;
  onChange: (next: BilingualText) => void;
  multiline?: boolean;
  rows?: number;
  hint?: string;
}) {
  const inputId = useId();
  const displayValue = value.en;
  const showPairedMalay =
    Boolean(value.ms.trim()) && value.ms.trim() !== displayValue.trim();

  return (
    <div className="min-w-0">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-[13px] font-medium text-ink"
      >
        {label}
      </label>
      {multiline ? (
        <textarea
          id={inputId}
          rows={rows}
          value={displayValue}
          onChange={(e) => onChange({ ...value, en: e.target.value })}
          className="w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 py-2.5 text-[14px] leading-relaxed text-ink"
        />
      ) : (
        <input
          id={inputId}
          type="text"
          value={displayValue}
          onChange={(e) => onChange({ ...value, en: e.target.value })}
          className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
        />
      )}
      {showPairedMalay && (
        <p className="mt-1 break-words text-[12px] text-slate">
          {`BM: ${value.ms}`}
        </p>
      )}
      {hint && <p className="mt-1 text-[12px] text-slate">{hint}</p>}
    </div>
  );
}

/**
 * Single-input bilingual list editor for the English Admin Panel.
 * Admins can type items in English or Bahasa Malaysia; save syncs both languages.
 */
export function BilingualListField({
  label,
  value,
  onChange,
  itemLabel,
}: {
  label: string;
  value: { ms: string[]; en: string[] };
  onChange: (next: { ms: string[]; en: string[] }) => void;
  itemLabel: string;
}) {
  const listId = useId();
  const count = Math.max(value.en.length, value.ms.length, 1);

  const updateAt = (idx: number, text: string) => {
    const nextEn = [...value.en];
    const nextMs = [...value.ms];
    while (nextEn.length < count) nextEn.push("");
    while (nextMs.length < count) nextMs.push("");
    nextEn[idx] = text;
    onChange({ ms: nextMs, en: nextEn });
  };

  const addItem = () => {
    onChange({
      ms: [...value.ms, ""],
      en: [...value.en, ""],
    });
  };

  const removeAt = (idx: number) => {
    if (count <= 1) return;
    onChange({
      ms: value.ms.filter((_, i) => i !== idx),
      en: value.en.filter((_, i) => i !== idx),
    });
  };

  return (
    <fieldset className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4">
      <legend className="px-1 text-[13px] font-semibold text-ink">{label}</legend>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={addItem}
          className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
        >
          {`+ Add ${itemLabel}`}
        </button>
      </div>

      <div className="space-y-3">
        {Array.from({ length: count }).map((_, idx) => {
          const itemInputId = `${listId}-item-${idx}`;
          const enText = value.en[idx] ?? "";
          const msText = value.ms[idx] ?? "";
          const showPairedMalay =
            Boolean(msText.trim()) && msText.trim() !== enText.trim();

          return (
            <div
              key={idx}
              className="rounded-[10px] border border-hairline-silver bg-gallery-white p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <label
                  htmlFor={itemInputId}
                  className="text-[12px] font-semibold text-slate"
                >
                  {`${itemLabel} #${idx + 1}`}
                </label>
                {count > 1 && (
                  <button
                    type="button"
                    onClick={() => removeAt(idx)}
                    className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[12px] font-medium text-launch-orange transition-colors hover:bg-studio-mist active:bg-control-gray"
                  >
                    Remove
                  </button>
                )}
              </div>
              <textarea
                id={itemInputId}
                rows={2}
                value={enText}
                onChange={(e) => updateAt(idx, e.target.value)}
                className="w-full rounded-[10px] border border-steel bg-gallery-white px-3 py-2 text-[14px] leading-relaxed text-ink"
              />
              {showPairedMalay && (
                <p className="mt-1.5 break-words text-[12px] text-slate">
                  {`BM: ${msText}`}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ImageUploadField({
  label,
  value,
  onChange,
  prefix = "asset",
  presets,
  allowClear = false,
  aspectClass = "aspect-[4/3]",
}: {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  prefix?: string;
  presets?: Array<{ label: string; url: string }>;
  allowClear?: boolean;
  aspectClass?: string;
}) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("prefix", prefix);

      const response = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };

      if (response.status === 401) {
        setUploadError("Your session expired. Reload the page to sign in again.");
        return;
      }

      if (!response.ok || !payload.url) {
        setUploadError(payload.error || "Image upload failed.");
        return;
      }

      onChange(payload.url);
    } catch {
      setUploadError("Network error while uploading image.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4">
      <label
        htmlFor={inputId}
        className="block text-[13px] font-semibold text-ink"
      >
        {label}
      </label>

      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-start">
        <div className="sm:col-span-4">
          <div
            className={`flex ${aspectClass} w-full items-center justify-center overflow-hidden rounded-[10px] border border-hairline-silver bg-studio-mist`}
          >
            {value ? (
              <img
                src={value}
                alt={label}
                width={400}
                height={300}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="px-3 text-center text-[12px] text-slate">
                No image selected
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3 sm:col-span-8">
          <input
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => {
              setUploadError(null);
              onChange(e.target.value);
            }}
            placeholder="/images/..."
            className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink placeholder:text-slate"
          />

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="sr-only"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray disabled:bg-control-gray disabled:text-disabled-ink"
            >
              {uploading ? "Uploading..." : "Upload Image (JPG/PNG/WebP)"}
            </button>

            {allowClear && value && (
              <button
                type="button"
                onClick={() => {
                  setUploadError(null);
                  onChange("");
                }}
                className="inline-flex min-h-[44px] items-center rounded-full border border-hairline-silver bg-gallery-white px-4 text-[13px] font-medium text-launch-orange transition-colors hover:bg-studio-mist"
              >
                Clear Image
              </button>
            )}
          </div>

          {presets && presets.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => {
                    setUploadError(null);
                    onChange(preset.url);
                  }}
                  className={`min-h-[44px] rounded-full border px-3 text-[12px] font-medium transition-colors ${
                    value === preset.url
                      ? "border-ink bg-ink text-gallery-white"
                      : "border-hairline-silver bg-gallery-white text-ink hover:bg-studio-mist"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          {uploadError && (
            <p role="alert" className="text-[13px] font-medium text-launch-orange">
              {uploadError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy = false,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !panelRef.current) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const focusables = panelRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])'
    );
    focusables[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      } else if (event.key === "Tab" && focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      prevFocus?.focus();
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label={cancelLabel}
        onClick={onCancel}
        className="fixed inset-0 border-0 bg-ink/50 p-0"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[28px] bg-gallery-white p-6 sm:p-7"
      >
        <h2
          id="confirm-dialog-title"
          className="text-[20px] font-semibold tracking-[-0.015em] text-ink"
        >
          {title}
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-slate">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-[44px] rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85 disabled:bg-control-gray disabled:text-disabled-ink"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
