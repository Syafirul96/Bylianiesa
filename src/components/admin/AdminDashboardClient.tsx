"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BylianiesaLogo } from "@/components/BylianiesaLogo";
import { useCmsContext } from "@/context/CmsContext";
import type { BayarcashChannelsDiscoveryResult } from "@/lib/bayarcashChannelsServer";
import type { CatalogCategoryRecord } from "@/lib/categoryEngine";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import type { ShippingConfig } from "@/lib/shippingEngine";
import { ADMIN_LABELS, type AdminSectionId } from "./adminLabels";
import { AdminBackupSection } from "./AdminBackupSection";
import { AdminContactSection } from "./AdminContactSection";
import { ConfirmDialog } from "./AdminFieldPrimitives";
import { AdminLandingSection } from "./AdminLandingSection";
import { AdminOrdersSection } from "./AdminOrdersSection";
import { AdminOverviewSection } from "./AdminOverviewSection";
import { AdminPaymentSection } from "./AdminPaymentSection";
import { AdminProductsSection } from "./AdminProductsSection";
import { AdminShippingSection } from "./AdminShippingSection";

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
    case "orders":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.5" y="2" width="11" height="12" rx="1.8" stroke="currentColor" strokeWidth="1.4" />
          <path d="M5 5.5H11M5 8.5H11M5 11.5H8.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case "shipping":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M1.75 4H10V11H1.75V4Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M10 6.2H12.6L14.25 8.4V11H10V6.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="4.5" cy="11.5" r="1.4" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="12" cy="11.5" r="1.4" stroke="currentColor" strokeWidth="1.3" />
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
  initialShipping,
  initialCategories,
  initialBayarcash,
}: {
  username: string;
  initialContent: CmsContent;
  initialStorage: CmsStorageStatus;
  initialShipping: ShippingConfig;
  initialCategories?: CatalogCategoryRecord[];
  initialBayarcash?: BayarcashChannelsDiscoveryResult;
}) {
  const router = useRouter();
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

  useEffect(() => {
    document.documentElement.lang = "en";
  }, []);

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
    title: string;
    items: AdminSectionId[];
  }> = [
    {
      title: ADMIN_LABELS.navGroups.storefront,
      items: ["overview", "landing", "products", "orders", "shipping", "payment", "contact"],
    },
    {
      title: ADMIN_LABELS.navGroups.system,
      items: ["backup"],
    },
  ];

  const navigateSection = (sectionId: AdminSectionId) => {
    setActiveSection(sectionId);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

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
        translation?: {
          translatedCount: number;
          toEnglishCount?: number;
          toMalayCount?: number;
          fallbackCount: number;
        };
        error?: string;
      };

      if (response.status === 401) {
        setStatusNotice({
          type: "error",
          message: "Your session expired. Please sign in again.",
        });
        router.refresh();
        return;
      }

      if (!response.ok || !payload.content || !payload.storage) {
        setStatusNotice({
          type: "error",
          message: payload.error || "Failed to save changes.",
        });
        return;
      }

      setSavedSnapshot(payload.content);
      setDraft(payload.content);
      setStorage(payload.storage);
      syncGlobalCms(payload.content);
      router.refresh();

      const storageNote = payload.storage.syncWarning
        ? ` Saved to Neon PostgreSQL, but Upstash Redis sync warning: ${payload.storage.syncWarning}`
        : payload.storage.backend === "neon+kv"
          ? " Synced to Neon PostgreSQL and Upstash Redis."
          : "";

      if (payload.translation && payload.translation.fallbackCount > 0) {
        setStatusNotice({
          type: "ok",
          message: `Changes published.${storageNote} Some auto-translations used the original text as a temporary fallback.`,
        });
      } else if (payload.translation && payload.translation.translatedCount > 0) {
        setStatusNotice({
          type: "ok",
          message: `Changes published and auto-synced ${payload.translation.translatedCount} field(s) between English and Bahasa Malaysia.${storageNote}`,
        });
      } else {
        setStatusNotice({
          type: "ok",
          message: `Changes saved and published to the storefront.${storageNote}`,
        });
      }
    } catch {
      setStatusNotice({
        type: "error",
        message: "Network error while saving changes.",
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

      if (response.status === 401) {
        setStatusNotice({
          type: "error",
          message: "Your session expired. Please sign in again.",
        });
        router.refresh();
        return;
      }

      if (!response.ok || !payload.content || !payload.storage) {
        setStatusNotice({
          type: "error",
          message: payload.error || "Failed to restore default content.",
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
        message: payload.storage.syncWarning
          ? `Content restored to defaults in Neon PostgreSQL. Upstash Redis warning: ${payload.storage.syncWarning}`
          : "Content has been restored to repository defaults.",
      });
    } catch {
      setStatusNotice({
        type: "error",
        message: "Network error while restoring default content.",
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
        <div key={group.title}>
          {(!sidebarCollapsed || isMobileDrawer) && (
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-[0.02em] text-slate uppercase">
              {group.title}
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
                  aria-label={meta.label}
                  onClick={() => {
                    navigateSection(sectionId);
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
                    <span className="truncate">{meta.label}</span>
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
        {ADMIN_LABELS.skipToContent}
      </a>

      {/* Top workspace header */}
      <header className="sticky top-0 z-40 border-b border-hairline-silver bg-gallery-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-mobile-drawer"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-steel bg-gallery-white px-3 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist sm:px-3.5 lg:hidden"
            >
              <span>Menu</span>
            </button>

            <Link
              href="/admin"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[10px] pr-1"
            >
              <BylianiesaLogo compact />
            </Link>
            <span className="hidden border-l border-hairline-silver pl-3 text-[13px] font-medium text-slate sm:inline">
              {`${ADMIN_LABELS.brandTitle} · ${username}`}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden text-[12px] font-medium md:inline ${
                isDirty ? "text-launch-orange" : "text-slate"
              }`}
            >
              {isDirty ? ADMIN_LABELS.unsavedBadge : ADMIN_LABELS.savedBadge}
            </span>

            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist sm:inline-flex"
            >
              {ADMIN_LABELS.viewStorefront}
            </Link>

            <button
              type="button"
              disabled={saving || !isDirty}
              onClick={handleSave}
              className="min-h-[44px] whitespace-nowrap rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90 disabled:bg-control-gray disabled:text-disabled-ink sm:px-5"
            >
              {saving ? (
                ADMIN_LABELS.saving
              ) : (
                <>
                  <span className="sm:hidden">{ADMIN_LABELS.saveShort}</span>
                  <span className="hidden sm:inline">{ADMIN_LABELS.saveChanges}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              className="hidden min-h-[44px] items-center whitespace-nowrap rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist lg:inline-flex"
            >
              {ADMIN_LABELS.logout}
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
            aria-label="Close admin menu"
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
            aria-label="Admin navigation"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto bg-paper-frost p-4"
          >
            <div>
              <div className="mb-4 flex items-center justify-between border-b border-hairline-silver pb-3">
                <span className="text-[14px] font-semibold text-ink">
                  {ADMIN_LABELS.brandTitle}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    mobileMenuTriggerRef.current?.focus();
                  }}
                  className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink"
                >
                  Close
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
                {ADMIN_LABELS.viewStorefront}
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleLogout}
                className="min-h-[44px] w-full rounded-full border border-hairline-silver bg-gallery-white px-4 text-[13px] font-medium text-launch-orange"
              >
                {ADMIN_LABELS.logout}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Desktop navigation rail */}
        <aside
          aria-label="Admin menu"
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
                  sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
                }
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                className="min-h-[44px] rounded-[10px] border border-hairline-silver bg-gallery-white px-3 text-[12px] font-medium text-ink transition-colors hover:bg-paper-frost"
              >
                {sidebarCollapsed ? ">>" : "Collapse"}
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
                {currentMeta.label}
              </h1>
              <p className="mt-1 text-[14px] text-slate">
                {currentMeta.description}
              </p>
            </div>

            {isDirty && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDiscardConfirmOpen(true)}
                  className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-paper-frost"
                >
                  {ADMIN_LABELS.discardChanges}
                </button>
              </div>
            )}
          </div>

          <p className="rounded-[20px] border border-hairline-silver bg-paper-frost px-4 py-3 text-[13px] leading-relaxed text-slate">
            {ADMIN_LABELS.autoSyncNotice}
          </p>

          {statusNotice && (
            <div
              role={statusNotice.type === "error" ? "alert" : "status"}
              className={`break-words rounded-[20px] border px-5 py-3.5 text-[14px] font-medium ${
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
              onNavigate={navigateSection}
            />
          )}

          {activeSection === "landing" && (
            <AdminLandingSection
              draft={draft}
              previousSavedTiktokUrl={savedSnapshot.links.tiktokUrl}
              previousSavedWhatsappUrl={savedSnapshot.links.whatsappUrl}
              onChange={setDraft}
            />
          )}

          {activeSection === "products" && (
            <AdminProductsSection
              draft={draft}
              onChange={setDraft}
              initialCategories={initialCategories}
            />
          )}

          {activeSection === "orders" && <AdminOrdersSection />}

          {activeSection === "shipping" && (
            <AdminShippingSection initialConfig={initialShipping} />
          )}

          {activeSection === "payment" && (
            <AdminPaymentSection
              draft={draft}
              onChange={setDraft}
              bayarcashStatus={initialBayarcash}
            />
          )}

          {activeSection === "contact" && (
            <AdminContactSection draft={draft} onChange={setDraft} />
          )}

          {activeSection === "backup" && (
            <AdminBackupSection
              draft={draft}
              storage={storage}
              onStorageChange={setStorage}
              onImportDraft={(next) => {
                setDraft(next);
                setStatusNotice({
                  type: "ok",
                  message:
                    "JSON backup loaded into draft. Click Save Changes to publish.",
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
        title="Discard all draft changes?"
        description="All unsaved edits will revert to the last saved version."
        confirmLabel="Yes, Discard Draft"
        cancelLabel="Keep Editing"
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
