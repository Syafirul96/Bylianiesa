"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BylianiesaLogo } from "@/components/BylianiesaLogo";
import { useCmsContext } from "@/context/CmsContext";
import type { AdminPermission, AdminRole } from "@/lib/adminRbac";
import { roleHasPermission } from "@/lib/adminRbac";
import type { BayarcashChannelsDiscoveryResult } from "@/lib/bayarcashChannelsServer";
import {
  buildDefaultCatalogCategories,
  type CatalogCategoryRecord,
} from "@/lib/categoryEngine";
import type { CmsContent, CmsStorageStatus } from "@/lib/cmsTypes";
import type { AdminAnalyticsOverview } from "@/lib/orderStorage";
import type { ShippingConfig } from "@/lib/shippingEngine";
import { ADMIN_LABELS, type AdminSectionId } from "./adminLabels";
import { AdminActivitySection } from "./AdminActivitySection";
import { AdminAnalyticsSection } from "./AdminAnalyticsSection";
import { AdminBackupSection } from "./AdminBackupSection";
import { AdminCategoriesPanel } from "./AdminCategoriesPanel";
import { AdminContactSection } from "./AdminContactSection";
import { AdminCustomersSection } from "./AdminCustomersSection";
import { ConfirmDialog } from "./AdminFieldPrimitives";
import { AdminInventorySection } from "./AdminInventorySection";
import { AdminLandingSection } from "./AdminLandingSection";
import { AdminMediaSection } from "./AdminMediaSection";
import { AdminOrdersSection } from "./AdminOrdersSection";
import { AdminOverviewSection } from "./AdminOverviewSection";
import { AdminPaymentSection } from "./AdminPaymentSection";
import { AdminProductsSection } from "./AdminProductsSection";
import { AdminPromotionsSection } from "./AdminPromotionsSection";
import { AdminEasyParcelSection } from "./AdminEasyParcelSection";
import { AdminReportsSection } from "./AdminReportsSection";
import { AdminShippingSection } from "./AdminShippingSection";
import { AdminStoreSettingsSection } from "./AdminStoreSettingsSection";
import { AdminSystemHealthSection } from "./AdminSystemHealthSection";
import { AdminTransactionsSection } from "./AdminTransactionsSection";
import { AdminUsersSection } from "./AdminUsersSection";

const SECTION_REQUIRED_PERMISSION: Record<AdminSectionId, AdminPermission> = {
  overview: "dashboard:read",
  analytics: "analytics:read",
  orders: "orders:read",
  products: "products:write",
  categories: "categories:write",
  inventory: "inventory:write",
  customers: "customers:read",
  transactions: "transactions:read",
  payment: "payment_settings:read",
  easyparcel: "shipping:write",
  shipping: "shipping:write",
  promotions: "promotions:write",
  website: "content:write",
  media: "products:write",
  "reports-sales": "analytics:read",
  "reports-orders": "analytics:read",
  "reports-inventory": "analytics:read",
  "reports-payments": "analytics:read",
  "reports-shipping": "analytics:read",
  health: "system:read",
  users: "users:manage",
  activity: "system:read",
  settings: "system:read",
  maintenance: "system:read",
  backup: "storage:manage",
};

export function AdminDashboardClient({
  username,
  role,
  initialContent,
  initialStorage,
  initialShipping,
  initialCategories,
  initialBayarcash,
  initialAnalytics,
}: {
  username: string;
  role: AdminRole;
  initialContent: CmsContent;
  initialStorage: CmsStorageStatus;
  initialShipping: ShippingConfig;
  initialCategories?: CatalogCategoryRecord[];
  initialBayarcash?: BayarcashChannelsDiscoveryResult;
  initialAnalytics?: AdminAnalyticsOverview;
}) {
  const router = useRouter();
  const { setContent: syncGlobalCms } = useCmsContext();

  const [savedSnapshot, setSavedSnapshot] = useState<CmsContent>(initialContent);
  const [draft, setDraft] = useState<CmsContent>(initialContent);
  const [storage, setStorage] = useState<CmsStorageStatus>(initialStorage);
  const [categories, setCategories] = useState<CatalogCategoryRecord[]>(() =>
    initialCategories && initialCategories.length > 0
      ? initialCategories
      : buildDefaultCatalogCategories()
  );
  const [activeSection, setActiveSection] = useState<AdminSectionId>("overview");
  const [websiteSubTab, setWebsiteSubTab] = useState<"home" | "contact">("home");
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
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get("tab") as AdminSectionId | null;
    if (
      requestedTab &&
      requestedTab in SECTION_REQUIRED_PERMISSION &&
      roleHasPermission(role, SECTION_REQUIRED_PERMISSION[requestedTab])
    ) {
      setActiveSection(requestedTab);
    }
  }, [role]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedSnapshot),
    [draft, savedSnapshot]
  );

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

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

  const allNavGroups: Array<{
    title: string;
    items: AdminSectionId[];
  }> = [
    {
      title: ADMIN_LABELS.navGroups.overview,
      items: ["overview", "analytics"],
    },
    {
      title: ADMIN_LABELS.navGroups.commerce,
      items: ["orders", "products", "categories", "inventory", "customers"],
    },
    {
      title: ADMIN_LABELS.navGroups.payments,
      items: ["transactions", "payment"],
    },
    {
      title: ADMIN_LABELS.navGroups.shipping,
      items: ["easyparcel", "shipping"],
    },
    {
      title: ADMIN_LABELS.navGroups.marketing,
      items: ["promotions"],
    },
    {
      title: ADMIN_LABELS.navGroups.content,
      items: ["website", "media"],
    },
    {
      title: ADMIN_LABELS.navGroups.reports,
      items: [
        "reports-sales",
        "reports-orders",
        "reports-inventory",
        "reports-payments",
        "reports-shipping",
      ],
    },
    {
      title: ADMIN_LABELS.navGroups.system,
      items: ["health", "users", "activity", "settings", "maintenance", "backup"],
    },
  ];

  const navGroups = allNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((sec) =>
        roleHasPermission(role, SECTION_REQUIRED_PERMISSION[sec])
      ),
    }))
    .filter((group) => group.items.length > 0);

  const canAccessSection = (sec: AdminSectionId) =>
    roleHasPermission(role, SECTION_REQUIRED_PERMISSION[sec]);

  const navigateSection = (sectionId: AdminSectionId) => {
    if (!canAccessSection(sectionId)) return;
    setActiveSection(sectionId);
    setMobileMenuOpen(false);
    try {
      const url = new URL(window.location.href);
      if (sectionId === "overview") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", sectionId);
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    } catch {
      // Ignore history errors in restricted environments
    }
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
      setStatusNotice({
        type: "ok",
        message: "Changes saved and synced to Neon PostgreSQL.",
      });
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
        message: "Content restored to repository defaults.",
      });
    } catch {
      setStatusNotice({
        type: "error",
        message: "Network error while restoring defaults.",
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

  const activeMeta = ADMIN_LABELS.sections[activeSection];

  const renderSidebarNav = (isMobileDrawer: boolean) => (
    <div className="space-y-5">
      {navGroups.map((group, gIdx) => (
        <div key={group.title}>
          <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-slate">
            {group.title}
          </p>
          <div className="space-y-0.5">
            {group.items.map((sectionId, iIdx) => {
              const meta = ADMIN_LABELS.sections[sectionId];
              const isActive = activeSection === sectionId;
              const isFirst = isMobileDrawer && gIdx === 0 && iIdx === 0;
              return (
                <button
                  key={sectionId}
                  ref={isFirst ? firstMobileNavBtnRef : undefined}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => navigateSection(sectionId)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-[10px] px-3 text-left text-[13px] transition-colors ${
                    isActive
                      ? "bg-ink font-semibold text-gallery-white"
                      : "font-medium text-ink hover:bg-studio-mist"
                  }`}
                >
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-studio-mist text-ink">
      <a href="#admin-workspace" className="skip-link">
        {ADMIN_LABELS.skipToContent}
      </a>

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-hairline-silver bg-gallery-white/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-[56px] max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-mobile-drawer"
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-steel bg-gallery-white px-3.5 text-[13px] font-medium text-ink lg:hidden"
            >
              {mobileMenuOpen ? "Close" : "Menu"}
            </button>

            <Link
              href="/admin"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2.5"
            >
              <BylianiesaLogo compact />
              <span className="hidden border-l border-hairline-silver pl-2.5 text-[13px] font-semibold text-slate sm:inline">
                {ADMIN_LABELS.brandTitle}
              </span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[12px] font-medium text-slate xl:inline">
              {`${username} (${role.replace(/_/g, " ")})`}
            </span>
            {isDirty && (
              <>
                <button
                  type="button"
                  onClick={() => setDiscardConfirmOpen(true)}
                  className="hidden min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist sm:inline-flex"
                >
                  {ADMIN_LABELS.discardChanges}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="hidden min-h-[44px] items-center rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:bg-control-gray disabled:text-disabled-ink sm:inline-flex"
                >
                  {saving ? ADMIN_LABELS.saving : ADMIN_LABELS.saveChanges}
                </button>
              </>
            )}

            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden min-h-[44px] items-center rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist sm:inline-flex"
            >
              {ADMIN_LABELS.viewStorefront}
            </Link>

            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
            >
              {ADMIN_LABELS.logout}
            </button>
          </div>
        </div>

        {/* Mobile Unsaved Draft Bar (ensures Discard & Save stay accessible on 360px phones) */}
        {isDirty && (
          <div className="flex items-center justify-between gap-2 border-t border-hairline-silver bg-paper-frost px-4 py-2 sm:hidden">
            <span className="text-[12px] font-medium text-launch-orange">
              {ADMIN_LABELS.unsavedBadge}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(true)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-4 text-[12px] font-medium text-gallery-white disabled:opacity-50"
              >
                {saving ? ADMIN_LABELS.saving : ADMIN_LABELS.saveShort}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close admin menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 border-0 bg-ink/40 p-0"
          />
          <aside
            id="admin-mobile-drawer"
            ref={mobileDrawerRef}
            aria-label="Admin navigation"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto border-r border-hairline-silver bg-gallery-white p-4"
          >
            <div>
              <div className="mb-4 border-b border-hairline-silver pb-3">
                <p className="text-[12px] font-semibold text-ink">{username}</p>
                <p className="text-[11px] capitalize text-slate">
                  {role.replace("_", " ")}
                </p>
              </div>
              {renderSidebarNav(true)}
            </div>
            <div className="mt-6 border-t border-hairline-silver pt-4">
              <Link
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-hairline-silver bg-studio-mist px-4 text-[13px] font-medium text-ink"
              >
                {ADMIN_LABELS.viewStorefront}
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Layout: Persistent Flat Sidebar + Main Workspace */}
      <div className="mx-auto flex max-w-[1440px]">
        <aside
          aria-label="Admin navigation"
          className="hidden w-60 shrink-0 border-r border-hairline-silver bg-gallery-white px-3 py-5 lg:block"
        >
          <div className="sticky top-[76px]">{renderSidebarNav(false)}</div>
        </aside>

        <main
          id="admin-workspace"
          className="min-w-0 flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8"
        >
          {/* Breadcrumb & Page Title */}
          <div className="border-b border-hairline-silver pb-4">
            <nav
              aria-label="Admin breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate"
            >
              <button
                type="button"
                onClick={() => navigateSection("overview")}
                className="hover:text-ink hover:underline"
              >
                Admin
              </button>
              <span aria-hidden="true">/</span>
              <span>{activeMeta.group}</span>
              <span aria-hidden="true">/</span>
              <span aria-current="page" className="font-medium text-ink">
                {activeMeta.label}
              </span>
            </nav>
            <h1 className="mt-1.5 text-[24px] font-semibold tracking-[-0.02em] text-ink sm:text-[28px]">
              {activeMeta.label}
            </h1>
            <p className="mt-1 text-[14px] text-slate">{activeMeta.description}</p>
          </div>

          {statusNotice && (
            <div
              role={statusNotice.type === "error" ? "alert" : "status"}
              className={`rounded-[16px] border px-4 py-3 text-[13px] font-medium ${
                statusNotice.type === "error"
                  ? "border-launch-orange bg-gallery-white text-launch-orange"
                  : "border-hairline-silver bg-gallery-white text-ink"
              }`}
            >
              {statusNotice.message}
            </div>
          )}

          {activeSection === "overview" && canAccessSection("overview") && (
            <AdminOverviewSection
              role={role}
              draft={draft}
              storage={storage}
              initialAnalytics={initialAnalytics}
              onNavigate={navigateSection}
            />
          )}

          {activeSection === "analytics" && canAccessSection("analytics") && (
            <AdminAnalyticsSection initialAnalytics={initialAnalytics} />
          )}

          {activeSection === "health" && canAccessSection("health") && (
            <AdminSystemHealthSection />
          )}

          {activeSection === "products" && canAccessSection("products") && (
            <AdminProductsSection
              draft={draft}
              onChange={setDraft}
              initialCategories={categories}
              canEditContent={roleHasPermission(role, "content:write")}
            />
          )}

          {activeSection === "categories" && canAccessSection("categories") && (
            <AdminCategoriesPanel
              categories={categories}
              onCategoriesSaved={setCategories}
            />
          )}

          {activeSection === "inventory" && canAccessSection("inventory") && (
            <AdminInventorySection
              draft={draft}
              onChange={setDraft}
              onStockCommitted={(next) => {
                setDraft(next);
                setSavedSnapshot(next);
                syncGlobalCms(next);
              }}
            />
          )}

          {activeSection === "orders" && canAccessSection("orders") && (
            <AdminOrdersSection canWrite={roleHasPermission(role, "orders:write")} />
          )}

          {activeSection === "customers" && canAccessSection("customers") && (
            <AdminCustomersSection />
          )}

          {activeSection === "transactions" && canAccessSection("transactions") && (
            <AdminTransactionsSection
              canReconcile={roleHasPermission(role, "transactions:reconcile")}
            />
          )}

          {activeSection === "payment" && canAccessSection("payment") && (
            <AdminPaymentSection bayarcashStatus={initialBayarcash} />
          )}

          {activeSection === "shipping" && canAccessSection("shipping") && (
            <AdminShippingSection initialConfig={initialShipping} />
          )}

          {activeSection === "easyparcel" && canAccessSection("easyparcel") && (
            <AdminEasyParcelSection />
          )}

          {activeSection === "promotions" && canAccessSection("promotions") && (
            <AdminPromotionsSection draft={draft} onChange={setDraft} />
          )}

          {activeSection === "website" && canAccessSection("website") && (
            <div className="space-y-5">
              <div
                role="tablist"
                aria-label="CMS content tabs"
                className="flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={websiteSubTab === "home"}
                  onClick={() => setWebsiteSubTab("home")}
                  className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium ${
                    websiteSubTab === "home"
                      ? "bg-ink text-gallery-white"
                      : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                  }`}
                >
                  Home &amp; SEO
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={websiteSubTab === "contact"}
                  onClick={() => setWebsiteSubTab("contact")}
                  className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium ${
                    websiteSubTab === "contact"
                      ? "bg-ink text-gallery-white"
                      : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                  }`}
                >
                  Contact &amp; Channels
                </button>
              </div>

              {websiteSubTab === "home" ? (
                <AdminLandingSection
                  draft={draft}
                  previousSavedTiktokUrl={savedSnapshot.links.tiktokUrl}
                  previousSavedWhatsappUrl={savedSnapshot.links.whatsappUrl}
                  onChange={setDraft}
                />
              ) : (
                <AdminContactSection draft={draft} onChange={setDraft} />
              )}
            </div>
          )}

          {activeSection === "media" && canAccessSection("media") && (
            <AdminMediaSection
              canDelete={roleHasPermission(role, "content:write")}
            />
          )}

          {activeSection === "reports-sales" && canAccessSection("reports-sales") && (
            <AdminReportsSection initialType="sales" />
          )}

          {activeSection === "reports-orders" && canAccessSection("reports-orders") && (
            <AdminReportsSection initialType="orders" />
          )}

          {activeSection === "reports-inventory" &&
            canAccessSection("reports-inventory") && (
              <AdminReportsSection initialType="inventory" />
            )}

          {activeSection === "reports-payments" &&
            canAccessSection("reports-payments") && (
              <AdminReportsSection initialType="payments" />
            )}

          {activeSection === "reports-shipping" &&
            canAccessSection("reports-shipping") && (
              <AdminReportsSection initialType="shipping" />
            )}

          {activeSection === "users" && canAccessSection("users") && (
            <AdminUsersSection currentUsername={username} />
          )}

          {activeSection === "activity" && canAccessSection("activity") && (
            <AdminActivitySection />
          )}

          {activeSection === "settings" && canAccessSection("settings") && (
            <AdminStoreSettingsSection
              mode="settings"
              canEdit={roleHasPermission(role, "storage:manage")}
            />
          )}

          {activeSection === "maintenance" && canAccessSection("maintenance") && (
            <AdminStoreSettingsSection
              mode="maintenance"
              canEdit={roleHasPermission(role, "storage:manage")}
            />
          )}

          {activeSection === "backup" && canAccessSection("backup") && (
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
