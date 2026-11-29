export type AdminRole =
  | "super_admin"
  | "operations"
  | "finance"
  | "content_editor";

export type AdminPermission =
  | "dashboard:read"
  | "analytics:read"
  | "products:write"
  | "categories:write"
  | "inventory:write"
  | "orders:read"
  | "orders:write"
  | "customers:read"
  | "customers:write"
  | "transactions:read"
  | "transactions:reconcile"
  | "shipping:write"
  | "promotions:write"
  | "content:write"
  | "payment_settings:read"
  | "system:read"
  | "users:manage"
  | "storage:manage";

export const ADMIN_ROLE_PERMISSIONS: Record<
  AdminRole,
  readonly AdminPermission[]
> = {
  super_admin: [
    "dashboard:read",
    "analytics:read",
    "products:write",
    "categories:write",
    "inventory:write",
    "orders:read",
    "orders:write",
    "customers:read",
    "customers:write",
    "transactions:read",
    "transactions:reconcile",
    "shipping:write",
    "promotions:write",
    "content:write",
    "payment_settings:read",
    "system:read",
    "users:manage",
    "storage:manage",
  ],
  operations: [
    "dashboard:read",
    "analytics:read",
    "products:write",
    "categories:write",
    "inventory:write",
    "orders:read",
    "orders:write",
    "customers:read",
    "customers:write",
    "shipping:write",
    "promotions:write",
  ],
  finance: [
    "dashboard:read",
    "analytics:read",
    "orders:read",
    "customers:read",
    "transactions:read",
    "transactions:reconcile",
    "payment_settings:read",
    "system:read",
  ],
  content_editor: [
    "dashboard:read",
    "products:write",
    "categories:write",
    "promotions:write",
    "content:write",
  ],
};

export function isAdminRole(raw: unknown): raw is AdminRole {
  return (
    raw === "super_admin" ||
    raw === "operations" ||
    raw === "finance" ||
    raw === "content_editor"
  );
}

export function roleHasPermission(
  role: AdminRole,
  permission: AdminPermission
): boolean {
  return ADMIN_ROLE_PERMISSIONS[role].includes(permission);
}
