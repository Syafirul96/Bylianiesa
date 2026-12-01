export type AdminSectionId =
  | "overview"
  | "analytics"
  | "products"
  | "categories"
  | "inventory"
  | "orders"
  | "customers"
  | "transactions"
  | "shipping"
  | "promotions"
  | "website"
  | "payment"
  | "users"
  | "health"
  | "activity";

export const ADMIN_LABELS = {
  brandTitle: "Admin Panel",
  skipToContent: "Skip to admin workspace",
  autoSyncNotice:
    "Admin Panel runs in English. Storefront copy changes are auto-synced into both Bahasa Melayu and English on save.",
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
    operations: "Operations",
    system: "System",
  },
  sections: {
    overview: {
      group: "Overview",
      label: "Dashboard",
      description:
        "Real-time revenue, orders, payment health, best sellers, and recent Bayarcash transactions.",
    },
    analytics: {
      group: "Overview",
      label: "Analytics",
      description:
        "Verified revenue trends, average order value, payment success rate, and product performance.",
    },
    products: {
      group: "Commerce",
      label: "Products",
      description:
        "Add, edit, archive, and manage pricing, variants, images, and badges across the catalog.",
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
        "Monitor product and variant stock levels, low-stock alerts, and out-of-stock SKUs.",
    },
    orders: {
      group: "Commerce",
      label: "Orders",
      description:
        "Search and filter orders, inspect timelines, and manage fulfillment for verified paid orders.",
    },
    customers: {
      group: "Commerce",
      label: "Customers",
      description:
        "Role-protected customer directory aggregated from Neon PostgreSQL order history.",
    },
    transactions: {
      group: "Payments",
      label: "Bayarcash Transactions",
      description:
        "Inspect Bayarcash transaction references, HMAC/API verification proof, and reconcile pending records.",
    },
    shipping: {
      group: "Operations",
      label: "Shipping",
      description:
        "Configure Semenanjung Malaysia and Sabah & Sarawak zones, rates, and free-shipping thresholds.",
    },
    promotions: {
      group: "Operations",
      label: "Promotions",
      description:
        "Manage promotional MYR pricing and compare-at discount percentages across products.",
    },
    website: {
      group: "System",
      label: "Website Settings",
      description:
        "Edit Home & SEO content, storefront banners, WhatsApp support, and Contact social channels.",
    },
    payment: {
      group: "System",
      label: "Payment Settings",
      description:
        "Bayarcash API v3 configuration status, merchant-approved channels, and callback security.",
    },
    users: {
      group: "System",
      label: "Admin Users & Roles",
      description:
        "Manage role-based admin accounts (super_admin, operations, finance, content_editor).",
    },
    health: {
      group: "System",
      label: "System & API Health",
      description:
        "Live connectivity and row-count diagnostics for Neon PostgreSQL, Upstash Redis, Bayarcash, and storefront services.",
    },
    activity: {
      group: "System",
      label: "Activity Logs & Backup",
      description:
        "Admin audit trail, Neon PostgreSQL and Upstash Redis health, and JSON backup/restore.",
    },
  },
  login: {
    kicker: "Administrator Access",
    heading: "Sign in to Bylianiesa Admin.",
    subtitle:
      "Manage products, Bayarcash orders, shipping rates, and storefront settings.",
    notConfiguredTitle: "Admin environment setup required",
    notConfiguredBody:
      "Set ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH) and ADMIN_SESSION_SECRET in .env.local or Vercel Project Settings before signing in.",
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
