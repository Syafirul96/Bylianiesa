"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminRole } from "@/lib/adminRbac";
import type { AdminUserRecord } from "@/lib/adminUsersStorage";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

const ROLE_OPTIONS: Array<{ value: AdminRole; label: string; scope: string }> = [
  {
    value: "super_admin",
    label: "Super Admin",
    scope: "Full access to all commerce, payments, users, and storage actions",
  },
  {
    value: "operations",
    label: "Operations",
    scope: "Products, categories, inventory, orders, customers, shipping, promotions",
  },
  {
    value: "finance",
    label: "Finance",
    scope: "Analytics, orders read-only, Bayarcash transactions & reconciliation",
  },
  {
    value: "content_editor",
    label: "Content Editor",
    scope: "Products, categories, promotions, homepage & SEO copy",
  },
];

export function AdminUsersSection({
  currentUsername,
}: {
  currentUsername?: string;
}) {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [envAdmin, setEnvAdmin] = useState<{ username: string; role: string } | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AdminUserRecord | null>(null);
  const [resetPasswordTarget, setResetPasswordTarget] = useState<AdminUserRecord | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [roleTarget, setRoleTarget] = useState<{
    user: AdminUserRecord;
    nextRole: AdminRole;
  } | null>(null);

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AdminRole>("operations");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        users?: AdminUserRecord[];
        envBootstrapAdmin?: { username: string; role: string };
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to load admin users.");
        return;
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
      setEnvAdmin(data.envBootstrapAdmin ?? null);
    } catch {
      setError("Network error while loading admin users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          displayName: displayName.trim() || username.trim(),
          password,
          role,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to create admin user.");
        return;
      }
      setUsername("");
      setDisplayName("");
      setPassword("");
      setNotice("Admin user created and saved to Neon PostgreSQL.");
      await loadUsers();
    } catch {
      setError("Network error while creating admin user.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (u: AdminUserRecord) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, active: !u.active }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to update user.");
        return;
      }
      setNotice(`Admin user "${u.username}" is now ${u.active ? "disabled" : "active"}.`);
      await loadUsers();
    } catch {
      setError("Network error while updating user status.");
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (u: AdminUserRecord, nextRole: AdminRole) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, role: nextRole }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to change role.");
        return;
      }
      setNotice(`Updated role for "${u.username}" to ${nextRole.replace("_", " ")}.`);
      await loadUsers();
    } catch {
      setError("Network error while updating role.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetPasswordTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: resetPasswordTarget.id,
          password: resetPasswordValue,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to reset password.");
        return;
      }
      setNotice(
        `Password updated for "${resetPasswordTarget.username}". All existing sessions for this user have been revoked.`
      );
      setResetPasswordTarget(null);
      setResetPasswordValue("");
      await loadUsers();
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/users?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Unable to delete admin user.");
        return;
      }
      setDeleteTarget(null);
      setNotice("Admin user deleted.");
      await loadUsers();
    } catch {
      setError("Network error while deleting admin user.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Role-Based Access Control (RBAC)"
        description="Every admin endpoint checks role permissions server-side. Sign-out revokes active session tokens in Neon PostgreSQL."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-[12px]">
          {ROLE_OPTIONS.map((r) => (
            <div
              key={r.value}
              className="rounded-[16px] border border-hairline-silver bg-studio-mist p-3.5"
            >
              <p className="font-semibold text-ink">{r.label}</p>
              <p className="mt-1 leading-relaxed text-slate">{r.scope}</p>
            </div>
          ))}
        </div>

        {envAdmin && (
          <div className="rounded-[16px] border border-hairline-silver bg-studio-mist p-4 text-[13px]">
            <p className="font-semibold text-ink">
              {`Environment Bootstrap Super Admin: ${envAdmin.username}`}
            </p>
            <p className="mt-0.5 text-[12px] text-slate">
              Configured via server environment variables (ADMIN_USERNAME / ADMIN_PASSWORD). Always retains super_admin recovery access.
            </p>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Add Admin User"
        description="Passwords are stored as salted scrypt hashes in Neon PostgreSQL (minimum 10 characters)."
      >
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="adm-new-user" className="mb-1 block text-[12px] font-medium text-ink">
              Username *
            </label>
            <input
              id="adm-new-user"
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ops.manager"
              className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            />
          </div>
          <div>
            <label htmlFor="adm-new-name" className="mb-1 block text-[12px] font-medium text-ink">
              Display Name
            </label>
            <input
              id="adm-new-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Operations Lead"
              className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            />
          </div>
          <div>
            <label htmlFor="adm-new-pw" className="mb-1 block text-[12px] font-medium text-ink">
              Password (10+ chars) *
            </label>
            <input
              id="adm-new-pw"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            />
          </div>
          <div>
            <label htmlFor="adm-new-role" className="mb-1 block text-[12px] font-medium text-ink">
              Role *
            </label>
            <select
              id="adm-new-role"
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
              className="min-h-[42px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:opacity-50"
            >
              {busy ? "Creating..." : "Create Admin User"}
            </button>
          </div>
        </form>
        {error && (
          <p role="alert" className="text-[13px] font-medium text-launch-orange">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-[13px] font-medium text-ink">
            {notice}
          </p>
        )}
      </SectionCard>

      <SectionCard title="Database Admin Accounts">
        {loading ? (
          <p className="text-[13px] text-slate">Loading admin users...</p>
        ) : users.length === 0 ? (
          <p className="text-[13px] text-slate">
            No additional database admin users created yet. Only the environment super_admin account is active.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
            <table className="w-full min-w-[660px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-silver bg-gallery-white">
                {users.map((u) => {
                  const isSelf =
                    Boolean(currentUsername) &&
                    u.username.toLowerCase() === currentUsername!.toLowerCase();
                  return (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">
                        {u.username}
                        {isSelf && (
                          <span className="ml-2 text-[11px] font-medium text-slate">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="text-[12px] text-slate">{u.displayName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Role for ${u.username}`}
                        value={u.role}
                        disabled={busy || isSelf}
                        onChange={(e) =>
                          setRoleTarget({
                            user: u,
                            nextRole: e.target.value as AdminRole,
                          })
                        }
                        className="min-h-[44px] rounded-[10px] border border-steel bg-gallery-white px-2.5 text-[12px] text-ink disabled:opacity-50"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[12px] font-semibold ${
                          u.active ? "text-ink" : "text-launch-orange"
                        }`}
                      >
                        {u.active ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[12px] tabular-nums text-slate">
                      {u.lastLoginAt
                        ? new Date(u.lastLoginAt).toLocaleString("en-MY")
                        : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setResetPasswordTarget(u);
                            setResetPasswordValue("");
                            setError(null);
                            setNotice(null);
                          }}
                          className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                        >
                          Reset Password
                        </button>
                        <button
                          type="button"
                          disabled={busy || isSelf}
                          onClick={() => setToggleTarget(u)}
                          className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                        >
                          {u.active ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          disabled={busy || isSelf}
                          onClick={() => setDeleteTarget(u)}
                          className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-launch-orange hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {resetPasswordTarget && (
        <SectionCard
          title={`Reset Password: ${resetPasswordTarget.username}`}
          description="Setting a new password immediately increments the user's token version and revokes all active sessions."
          actions={
            <button
              type="button"
              onClick={() => {
                setResetPasswordTarget(null);
                setResetPasswordValue("");
              }}
              className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[12px] font-medium text-ink"
            >
              Cancel
            </button>
          }
        >
          <form onSubmit={handleResetPassword} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[260px] flex-1">
              <label
                htmlFor="adm-reset-pw"
                className="mb-1 block text-[12px] font-medium text-ink"
              >
                New Password (minimum 10 characters)
              </label>
              <input
                id="adm-reset-pw"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={128}
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
              />
            </div>
            <button
              type="submit"
              disabled={busy || resetPasswordValue.length < 10}
              className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:bg-control-gray disabled:text-disabled-ink"
            >
              {busy ? "Updating..." : "Update Password & Revoke Sessions"}
            </button>
          </form>
        </SectionCard>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.active
            ? `Disable admin user "${toggleTarget.username}"?`
            : `Re-enable admin user "${toggleTarget?.username ?? ""}"?`
        }
        description={
          toggleTarget?.active
            ? "Disabling immediately blocks this account from accessing the Admin Panel on their next request."
            : "This restores Admin Panel sign-in access for this account."
        }
        confirmLabel={toggleTarget?.active ? "Yes, Disable User" : "Yes, Enable User"}
        cancelLabel="Cancel"
        busy={busy}
        onConfirm={() => {
          if (!toggleTarget) return;
          const target = toggleTarget;
          setToggleTarget(null);
          void handleToggleActive(target);
        }}
        onCancel={() => setToggleTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(roleTarget)}
        title={`Change role for "${roleTarget?.user.username ?? ""}"?`}
        description={
          roleTarget
            ? `Assign role "${roleTarget.nextRole.replace("_", " ")}" to ${roleTarget.user.username}. Their active permissions update immediately server-side.`
            : ""
        }
        confirmLabel="Confirm Role Change"
        cancelLabel="Cancel"
        busy={busy}
        onConfirm={() => {
          if (!roleTarget) return;
          const target = roleTarget;
          setRoleTarget(null);
          void handleRoleChange(target.user, target.nextRole);
        }}
        onCancel={() => setRoleTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete admin user "${deleteTarget?.username ?? ""}"?`}
        description="This immediately removes database login access for this user. Audit logs referencing their past actions remain intact."
        confirmLabel="Yes, Delete User"
        cancelLabel="Cancel"
        busy={busy}
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
