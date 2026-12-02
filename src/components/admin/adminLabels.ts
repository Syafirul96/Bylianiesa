export type AdminSectionId =
  | "overview"
  | "analytics"
  | "orders"
  | "products"
  | "categories"
  | "inventory"
  | "customers"
  | "transactions"
  | "payment"
  | "easyparcel"
  | "shipping"
  | "promotions"
  | "website"
  | "media"
  | "reports-sales"
  | "reports-orders"
  | "reports-inventory"
  | "reports-payments"
  | "reports-shipping"
  | "health"
  | "users"
  | "activity"
  | "settings"
  | "maintenance"
  | "backup";

export const ADMIN_LABELS = {
  brandTitle: "Admin Control Center",
  skipToContent: "Skip to admin workspace",
  autoSyncNotice:
    "Admin Control Center runs in English. Storefront copy changes are auto-synced into both Bahasa Melayu and English on save.",
  viewStorefront: "View Site",
  logout: "Sign Out",
  saveChanges: "Save Changes",
  saveShort: "Save",
  saving: "Saving...",
  discardChanges: "Discard Draft",
  unsavedBadge: "Unsaved changes",
  savedBadge: "All changes saved",
  navGroups: {
    overview: "Overview",
    commerce: "Commerce",
    payments: "Payments",
    shipping: "Shipping",
    marketing: "Marketing",
    content: "Content",
    reports: "Reports",
    system: "System",
  },
  sections: {
    overview: {
      group: "Overview",
      label: "Dashboard",
      description:
        "Real-time sales, order lifecycle counts, inventory alerts, best sellers, and recent activities.",
    },
    analytics: {
      group: "Overview",
      label: "Analytics",
      description:
        "Verified revenue trends, average order value, payment success rate, and product performance.",
    },
    orders: {
      group: "Commerce",
      label: "Orders",
      description:
        "Search and filter orders, inspect custom options and customer notes, and manage verified fulfillment.",
    },
    products: {
      group: "Commerce",
      label: "Products",
      description:
        "Create, edit, archive, and manage pricing, variants, custom options, parcel dimensions, and images.",
    },
    categories: {
      group: "Commerce",
      label: "Categories",
      description:
        "Manage storefront top-level categories and subcategories persisted in Neon PostgreSQL.",
    },
    inventory: {
      group: "Commerce",
      label: "Inventory",
      description:
        "Transactional stock in, stock out, and stock count adjustments with immutable movement logs.",
    },
    customers: {
      group: "Commerce",
      label: "Customers",
      description:
        "Role-protected customer directory, order history summary, account status, and internal notes.",
    },
    transactions: {
      group: "Payments",
      label: "Bayarcash Transactions",
      description:
        "Inspect Bayarcash transaction references, HMAC/API verification proof, and reconcile pending records.",
    },
    payment: {
      group: "Payments",
      label: "Reconciliation & Gateway",
      description:
        "Bayarcash API v3 configuration status, merchant-approved channels, and callback verification rules.",
    },
    easyparcel: {
      group: "Shipping",
      label: "EasyParcel & Shipments",
      description:
        "OAuth 2.0 connection, live quotations, shipment bookings, AWB labels, tracking sync, and cancellations.",
    },
    shipping: {
      group: "Shipping",
      label: "Shipping Zones",
      description:
        "Configure fallback Semenanjung Malaysia and Sabah & Sarawak zones, rates, and free-shipping thresholds.",
    },
    promotions: {
      group: "Marketing",
      label: "Promotions & Coupons",
      description:
        "Create and manage server-validated coupons, usage limits, validity dates, and product sale pricing.",
    },
    website: {
      group: "Content",
      label: "Homepage & CMS Pages",
      description:
        "Edit homepage copy, SEO metadata, customer service contact channels, and storefront content.",
    },
    media: {
      group: "Content",
      label: "Media Library",
      description:
        "Upload verified JPG, PNG, or WebP images and manage studio photography across the storefront.",
    },
    "reports-sales": {
      group: "Reports",
      label: "Sales Report",
      description:
        "Daily verified revenue, discounts, shipping collected, and CSV export in Malaysia Time (UTC+8).",
    },
    "reports-orders": {
      group: "Reports",
      label: "Orders Report",
      description:
        "Date-filtered order summary with payment status, courier tracking, and CSV export.",
    },
    "reports-inventory": {
      group: "Reports",
      label: "Inventory Report",
      description:
        "Current stock levels, low-stock and out-of-stock SKUs across all active products with CSV export.",
    },
    "reports-payments": {
      group: "Reports",
      label: "Payments Report",
      description:
        "Bayarcash settlement log with HMAC/API verification proof and CSV export.",
    },
    "reports-shipping": {
      group: "Reports",
      label: "Shipping Report",
      description:
        "EasyParcel shipment bookings, courier costs, AWB references, and delivery status with CSV export.",
    },
    health: {
      group: "System",
      label: "Infrastructure Health",
      description:
        "Independent health monitoring for Vercel, Neon PostgreSQL, Upstash Redis, Bayarcash, and EasyParcel.",
    },
    users: {
      group: "System",
      label: "Admin Users",
      description:
        "Manage role-based admin accounts (Super Admin, Operations, Finance, Content Editor) and password resets.",
    },
    activity: {
      group: "System",
      label: "Activity Logs",
      description:
        "Immutable audit trail of admin actions, stock adjustments, order updates, reconciliations, and role changes.",
    },
    settings: {
      group: "System",
      label: "Store Settings",
      description:
        "Manage store identity, customer support channels, operating hours, and maintenance configuration.",
    },
    maintenance: {
      group: "System",
      label: "Maintenance Mode",
      description:
        "Control storefront maintenance routing and bilingual customer maintenance notices.",
    },
    backup: {
      group: "System",
      label: "Storage & Backup",
      description:
        "Neon PostgreSQL and Upstash Redis synchronization, cache controls, and JSON backup/restore.",
    },
  },
  login: {
    kicker: "Administrator Access",
    heading: "Sign in to Bylianiesa Admin.",
    subtitle:
      "Manage products, Bayarcash orders, EasyParcel shipments, and storefront operations.",
    notConfiguredTitle: "Admin environment setup required",
    notConfiguredBody:
      "Set ADMIN_PASSWORD_HASH (recommended) or ADMIN_PASSWORD and ADMIN_SESSION_SECRET in .env.local or Vercel Project Settings before signing in.",
    usernameLabel: "Username",
    passwordLabel: "Password",
    showPassword: "Show",
    hidePassword: "Hide",
    submitIdle: "Sign In",
    submitBusy: "Verifying...",
    backToSite: "Back to storefront",
  },
  storageLabel: {
    "neon+kv": "Neon PostgreSQL + Upstash Redis (Cloud Sync)",
    neon: "Neon PostgreSQL (Cloud)",
    kv: "Upstash Redis / KV (Cloud)",
    "local-file": "Local JSON File (data/cms-content.json)",
    "read-only": "Read-Only Filesystem (Configure Neon / Upstash or Export JSON)",
  },
} as const;
