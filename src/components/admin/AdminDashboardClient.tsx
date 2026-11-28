"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BylianiesaLogo } from "@/components/BylianiesaLogo";
import { useCmsContext } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import { ADMIN_LABELS, adminText, type AdminSectionId } from "./adminLabels";
import { AdminBackupSection } from "./AdminBackupSection";
import { AdminContactSection } from "./AdminContactSection";
import { ConfirmDialog } from "./AdminFieldPrimitives";
import { AdminLandingSection } from "./AdminLandingSection";
import { AdminOverviewSection } from "./AdminOverviewSection";
import { AdminPaymentSection } from "./AdminPaymentSection";
import { AdminProductsSection } from "./AdminProductsSection";

function SectionIcon({ id }: { id: AdminSectionId }) {
  switch (id) {
    case "overview":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
          <rect x="9" y="2" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
          <rect x="2" y="9" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
          <rect x="9" y="9" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "landing":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="2.5" width="12" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2 6H14" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "products":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2.5 5.2L8 2.3L13.5 5.2V10.8L8 13.7L2.5 10.8V5.2Z" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2.5 5.2L8 8.1L13.5 5.2M8 8.1V13.7" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "payment":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3.5" width="12" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2 6.8H14" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "contact":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 3.5H13A1.5 1.5 0 0 1 14.5 5V10.5A1.5 1.5 0 0 1 13 12H6.5L3.5 14V12H3A1.5 1.5 0 0 1 1.5 10.5V5A1.5 1.5 0 0 1 3 3.5Z" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "backup":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.5V9.5M8 9.5L5.2 6.8M8 9.5L10.8 6.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 11.5V12.5A1.5 1.5 0 0 0 4.5 14H11.5A1.5 1.5 0 0 0 13 12.5V11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
  }
}

export function AdminDashboardClient({
  username,
  initialContent,
  initialStorage,
}: {
  username: string;
  initialContent: CmsContent;
  initialStorage: CmsStorageStatus;
}) {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const { setContent: syncGlobalCms } = useCmsContext();

  const [savedSnapshot, setSavedSnapshot] = useState<CmsContent>(initialContent);
  const [draft, setDraft] = useState<CmsContent>(initialContent);
  const [storage, setStorage] = useState<CmsStorageStatus>(initialStorage);
  const [activeSection, setActiveSection] = useState<AdminSectionId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const firstMobileNavBtnRef = useRef<HTMLButtonElement>(null);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedSnapshot),
    [draft, savedSnapshot]
  );

  // Warn before leaving tab with unsaved edits
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // Mobile sheet drawer accessibility (Escape, focus movement, scroll lock)
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const rafId = window.requestAnimationFrame(() => {
      firstMobileNavBtnRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileMenuOpen(false);
        mobileMenuTriggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !mobileDrawerRef.current) return;
      const focusables = mobileDrawerRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const navGroups: Array<{
    title: { ms: string; en: string };
    items: AdminSectionId[];
  }> = [
    {
      title: ADMIN_LABELS.navGroups.storefront,
      items: ["overview", "landing", "products", "payment", "contact"],
    },
    {
      title: ADMIN_LABELS.navGroups.system,
      items: ["backup"],
    },
  ];

  const handleSave = async () => {
    setSaving(true);
    setStatusNotice(null);
    try {
      const response = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        content?: CmsContent;
        storage?: CmsStorageStatus;
        error?: string;
      };

      if (response.status === 401) {
        setStatusNotice({
          type: "error",
          message:
            lang === "ms"
              ? "Sesi anda telah tamat. Sila log masuk semula."
              : "Your session expired. Please sign in again.",
        });
        router.refresh();
        return;
      }

      if (!response.ok || !payload.content || !payload.storage) {
        setStatusNotice({
          type: "error",
          message:
            payload.error ||
            (lang === "ms"
              ? "Gagal menyimpan perubahan."
              : "Could not save changes."),
        });
        return;
      }

      setSavedSnapshot(payload.content);
      setDraft(payload.content);
      setStorage(payload.storage);
      syncGlobalCms(payload.content);
      router.refresh();
      setStatusNotice({
        type: "ok",
        message:
          lang === "ms"
            ? "Perubahan disimpan dan diterbitkan ke laman web."
            : "Changes saved and published to the storefront.",
      });
    } catch {
      setStatusNotice({
        type: "error",
        message:
          lang === "ms"
            ? "Ralat rangkaian semasa menyimpan perubahan."
            : "Network error while saving changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefaults = async () => {
    setResetting(true);
    setStatusNotice(null);
    try {
      const response = await fetch("/api/admin/content/reset", {
        method: "POST",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        content?: CmsContent;
        storage?: CmsStorageStatus;
        error?: string;
      };
      if (!response.ok || !payload.content || !payload.storage) {
        setStatusNotice({
          type: "error",
          message:
            payload.error ||
            (lang === "ms"
              ? "Gagal memulihkan tetapan asal."
              : "Could not restore defaults."),
        });
        return;
      }

      setSavedSnapshot(payload.content);
      setDraft(payload.content);
      setStorage(payload.storage);
      syncGlobalCms(payload.content);
      router.refresh();
      setStatusNotice({
        type: "ok",
        message:
          lang === "ms"
            ? "Kandungan telah dipulihkan kepada nilai asal."
            : "Content restored to source defaults.",
      });
    } catch {
      setStatusNotice({
        type: "error",
        message:
          lang === "ms"
            ? "Ralat rangkaian semasa memulihkan kandungan asal."
            : "Network error while restoring defaults.",
      });
    } finally {
      setResetting(false);
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
    } finally {
      router.refresh();
    }
  };

  const renderSidebarLinks = (isMobileDrawer: boolean) => (
    <div className="space-y-5">
      {navGroups.map((group, groupIdx) => (
        <div key={group.title.en}>
          {(!sidebarCollapsed || isMobileDrawer) && (
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-[0.02em] text-slate uppercase">
              {adminText(group.title, lang)}
            </p>
          )}
          <div className="space-y-1">
            {group.items.map((sectionId, itemIdx) => {
              const meta = ADMIN_LABELS.sections[sectionId];
              const isActive = activeSection === sectionId;
              const isFirstItem = isMobileDrawer && groupIdx === 0 && itemIdx === 0;
              return (
                <button
                  key={sectionId}
                  ref={isFirstItem ? firstMobileNavBtnRef : undefined}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  aria-label={adminText(meta.label, lang)}
                  onClick={() => {
                    setActiveSection(sectionId);
                    if (isMobileDrawer) {
                      setMobileMenuOpen(false);
                    }
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-[10px] px-3 text-left text-[14px] transition-colors ${
                    isActive
                      ? "border border-hairline-silver bg-gallery-white font-semibold text-ink"
                      : "border border-transparent font-normal text-ink/80 hover:bg-gallery-white/75 hover:text-ink active:bg-control-gray"
                  } ${sidebarCollapsed && !isMobileDrawer ? "justify-center px-2" : ""}`}
                >
                  <SectionIcon id={sectionId} />
                  {(!sidebarCollapsed || isMobileDrawer) && (
                    <span className="truncate">{adminText(meta.label, lang)}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  const currentMeta = ADMIN_LABELS.sections[activeSection];

  return (
    <div className="min-h-screen bg-studio-mist text-ink">
      <a href="#admin-main" className="skip-link">
        {adminText(ADMIN_LABELS.skipToContent, lang)}
      </a>

      {/* Top workspace header */}
      <header className="sticky top-0 z-40 border-b border-hairline-silver bg-gallery-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-mobile-drawer"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-steel bg-gallery-white px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist lg:hidden"
            >
              <span>{lang === "ms" ? "Menu" : "Menu"}</span>
            </button>

            <Link
              href="/admin"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[10px] pr-1"
            >
              <BylianiesaLogo compact />
            </Link>
            <span className="hidden border-l border-hairline-silver pl-3 text-[13px] font-medium text-slate sm:inline">
              {adminText(ADMIN_LABELS.brandTitle, lang)} · {username}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden text-[12px] font-medium md:inline ${
                isDirty ? "text-launch-orange" : "text-slate"
              }`}
            >
              {isDirty
                ? adminText(ADMIN_LABELS.unsavedBadge, lang)
                : adminText(ADMIN_LABELS.savedBadge, lang)}
            </span>

            <button
              type="button"
              onClick={() => setLang(lang === "ms" ? "en" : "ms")}
              aria-label={
                lang === "ms" ? "Switch to English" : "Tukar ke Bahasa Malaysia"
              }
              className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[12px] font-medium text-ink transition-colors hover:bg-studio-mist"
            >
              {lang === "ms" ? "EN" : "BM"}
            </button>

            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist sm:inline-flex"
            >
              {adminText(ADMIN_LABELS.viewStorefront, lang)}
            </Link>

            <button
              type="button"
              disabled={saving || !isDirty}
              onClick={handleSave}
              className="min-h-[44px] rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90 disabled:bg-control-gray disabled:text-disabled-ink sm:px-5"
            >
              {saving
                ? adminText(ADMIN_LABELS.saving, lang)
                : adminText(ADMIN_LABELS.saveChanges, lang)}
            </button>

            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              className="hidden min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist lg:inline-flex lg:items-center"
            >
              {adminText(ADMIN_LABELS.logout, lang)}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile slide-over navigation sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label={lang === "ms" ? "Tutup menu admin" : "Close admin menu"}
            onClick={() => {
              setMobileMenuOpen(false);
              mobileMenuTriggerRef.current?.focus();
            }}
            className="fixed inset-0 border-0 bg-ink/40 p-0"
          />
          <div
            ref={mobileDrawerRef}
            id="admin-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={lang === "ms" ? "Navigasi Admin" : "Admin Navigation"}
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto bg-paper-frost p-4"
          >
            <div>
              <div className="mb-4 flex items-center justify-between border-b border-hairline-silver pb-3">
                <span className="text-[14px] font-semibold text-ink">
                  {adminText(ADMIN_LABELS.brandTitle, lang)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    mobileMenuTriggerRef.current?.focus();
                  }}
                  className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink"
                >
                  {lang === "ms" ? "Tutup" : "Close"}
                </button>
              </div>
              {renderSidebarLinks(true)}
            </div>

            <div className="mt-6 space-y-2 border-t border-hairline-silver pt-4">
              <Link
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink"
              >
                {adminText(ADMIN_LABELS.viewStorefront, lang)}
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleLogout}
                className="min-h-[44px] w-full rounded-full border border-hairline-silver bg-gallery-white px-4 text-[13px] font-medium text-launch-orange"
              >
                {adminText(ADMIN_LABELS.logout, lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Desktop designed navigation rail */}
        <aside
          aria-label={lang === "ms" ? "Menu admin" : "Admin menu"}
          className={`hidden shrink-0 flex-col justify-between lg:flex ${
            sidebarCollapsed ? "w-16" : "w-64"
          }`}
        >
          <div className="sticky top-20 space-y-4">
            <div className="flex items-center justify-between px-1">
              {!sidebarCollapsed && (
                <span className="text-[12px] font-medium text-slate">
                  {username}
                </span>
              )}
              <button
                type="button"
                aria-expanded={!sidebarCollapsed}
                aria-label={
                  sidebarCollapsed
                    ? lang === "ms"
                      ? "Kembangkan bar sisi"
                      : "Expand sidebar"
                    : lang === "ms"
                      ? "Kecilkan bar sisi"
                      : "Collapse sidebar"
                }
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                className="min-h-[44px] rounded-[10px] border border-hairline-silver bg-gallery-white px-3 text-[12px] font-medium text-ink transition-colors hover:bg-paper-frost"
              >
                {sidebarCollapsed ? ">>" : lang === "ms" ? "Lipat" : "Collapse"}
              </button>
            </div>

            {renderSidebarLinks(false)}
          </div>
        </aside>

        {/* Main admin workspace */}
        <main id="admin-main" tabIndex={-1} className="min-w-0 flex-1 space-y-6 pb-16">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[34px]">
                {adminText(currentMeta.label, lang)}
              </h1>
              <p className="mt-1 text-[14px] text-slate">
                {adminText(currentMeta.description, lang)}
              </p>
            </div>

            {isDirty && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDiscardConfirmOpen(true)}
                  className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-paper-frost"
                >
                  {adminText(ADMIN_LABELS.discardChanges, lang)}
                </button>
              </div>
            )}
          </div>

          {statusNotice && (
            <div
              role={statusNotice.type === "error" ? "alert" : "status"}
              className={`rounded-[20px] border px-5 py-3.5 text-[14px] font-medium ${
                statusNotice.type === "error"
                  ? "border-launch-orange bg-gallery-white text-launch-orange"
                  : "border-hairline-silver bg-gallery-white text-ink"
              }`}
            >
              {statusNotice.message}
            </div>
          )}

          {activeSection === "overview" && (
            <AdminOverviewSection
              draft={draft}
              storage={storage}
              lang={lang}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === "landing" && (
            <AdminLandingSection
              draft={draft}
              previousSavedTiktokUrl={savedSnapshot.links.tiktokUrl}
              previousSavedWhatsappUrl={savedSnapshot.links.whatsappUrl}
              lang={lang}
              onChange={setDraft}
            />
          )}

          {activeSection === "products" && (
            <AdminProductsSection draft={draft} lang={lang} onChange={setDraft} />
          )}

          {activeSection === "payment" && (
            <AdminPaymentSection draft={draft} lang={lang} onChange={setDraft} />
          )}

          {activeSection === "contact" && (
            <AdminContactSection draft={draft} lang={lang} onChange={setDraft} />
          )}

          {activeSection === "backup" && (
            <AdminBackupSection
              draft={draft}
              storage={storage}
              lang={lang}
              onImportDraft={(next) => {
                setDraft(next);
                setStatusNotice({
                  type: "ok",
                  message:
                    lang === "ms"
                      ? "Sandaran JSON dimuatkan ke draf. Klik Simpan Perubahan untuk menyimpan."
                      : "JSON backup loaded into draft. Click Save Changes to persist.",
                });
              }}
              onResetToDefaults={handleResetToDefaults}
              resetting={resetting}
            />
          )}
        </main>
      </div>

      <ConfirmDialog
        open={discardConfirmOpen}
        title={
          lang === "ms"
            ? "Batalkan semua perubahan draf?"
            : "Discard all unsaved draft edits?"
        }
        description={
          lang === "ms"
            ? "Semua suntingan yang belum disimpan akan dikembalikan kepada versi terakhir yang disimpan."
            : "All unsaved changes will be reverted to the last saved version."
        }
        confirmLabel={lang === "ms" ? "Ya, Batalkan Draf" : "Yes, Discard"}
        cancelLabel={lang === "ms" ? "Terus Menyunting" : "Keep Editing"}
        onConfirm={() => {
          setDraft(savedSnapshot);
          setDiscardConfirmOpen(false);
          setStatusNotice(null);
        }}
        onCancel={() => setDiscardConfirmOpen(false)}
      />
    </div>
  );
}
