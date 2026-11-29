export type AdminSectionId =
  | "overview"
  | "landing"
  | "products"
  | "orders"
  | "shipping"
  | "payment"
  | "contact"
  | "backup";

export const ADMIN_LABELS = {
  brandTitle: "Admin Panel",
  skipToContent: "Skip to admin workspace",
  autoSyncNotice:
    "Admin Panel runs in English. You can type storefront copy in either English or Bahasa Malaysia. When you save, changed fields are auto-detected and synced into both English and Bahasa Malaysia for visitors.",
  viewStorefront: "View Site",
  logout: "Sign Out",
  saveChanges: "Save Changes",
  saveShort: "Save",
  saving: "Saving...",
  discardChanges: "Discard Draft",
  unsavedBadge: "Unsaved changes",
  savedBadge: "All changes saved",
  navGroups: {
    storefront: "Content Management",
    system: "Storage & Backup",
  },
  sections: {
    overview: {
      label: "Overview",
      description:
        "Live storefront status, product inventory, cloud storage health, and quick links.",
    },
    landing: {
      label: "Home & SEO",
      description:
        "Edit Hero, TikTok Live Highlights, Studio Story, Material Tabs, Global Links, and SEO.",
    },
    products: {
      label: "Products & Categories",
      description:
        "Manage products, categories, subcategories, variants, promotional prices, badges, and stock.",
    },
    orders: {
      label: "Orders",
      description:
        "Track Bayarcash orders, verified payment transactions, delivery addresses, and fulfillment progress.",
    },
    shipping: {
      label: "Shipping Rates",
      description:
        "Configure Malaysian shipping zones (Semenanjung Malaysia, Sabah & Sarawak), postage rates, and free-shipping thresholds.",
    },
    payment: {
      label: "Bayarcash Payment",
      description:
        "Monitor Bayarcash gateway configuration (FPX Personal Banking, DuitNow Online Banking/Wallets, DuitNow QR) and payment reference info.",
    },
    contact: {
      label: "Contact & Channels",
      description:
        "Edit TikTok Live, WhatsApp, postage channel cards, and inquiry form labels.",
    },
    backup: {
      label: "Storage & Backup",
      description:
        "Monitor Neon PostgreSQL and Upstash Redis sync, export or import JSON, and restore defaults.",
    },
  },
  login: {
    kicker: "Administrator Access",
    heading: "Sign in to Bylianiesa Admin.",
    subtitle:
      "Manage products, payment QR codes, TikTok Live links, and storefront copy without editing source code.",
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
