import crypto from "node:crypto";
import {
  hashPasswordScrypt,
  isAdminRole,
  verifyAdminCredentials,
  verifyPasswordScrypt,
  type AdminRole,
} from "@/lib/adminAuthCore";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";

export interface AdminUserRecord {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,64}$/;

function hydrateAdminUser(row: Record<string, unknown>): AdminUserRecord {
  const role: AdminRole = isAdminRole(row.role) ? row.role : "content_editor";
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name || row.username),
    role,
    active: Boolean(row.active),
    lastLoginAt: parseNeonTimestamp(row.last_login_at),
    createdAt: parseNeonTimestamp(row.created_at) ?? new Date().toISOString(),
    updatedAt: parseNeonTimestamp(row.updated_at) ?? new Date().toISOString(),
  };
}

/**
 * Authenticates an admin against Neon admin_users table first, then falls back
 * to the configured environment super_admin credentials.
 */
export async function authenticateAdminAccount(
  username: string,
  password: string
): Promise<
  | {
      ok: true;
      username: string;
      role: AdminRole;
      source: "db" | "env";
      tokenVersion: number;
    }
  | { ok: false }
> {
  const cleanUser = username.trim();
  if (!cleanUser || !password) return { ok: false };

  // 1. Check Neon admin_users table
  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const rows = (await sql`
        SELECT id, username, password_hash, role, active, COALESCE(token_version, 1) AS token_version
        FROM admin_users
        WHERE LOWER(username) = LOWER(${cleanUser})
        LIMIT 1
      `) as Array<{
        id?: string;
        username?: string;
        password_hash?: string;
        role?: string;
        active?: boolean;
        token_version?: number;
      }>;

      if (rows.length > 0) {
        const rec = rows[0];
        if (
          rec.active &&
          typeof rec.password_hash === "string" &&
          verifyPasswordScrypt(password, rec.password_hash) &&
          isAdminRole(rec.role)
        ) {
          await sql`
            UPDATE admin_users SET last_login_at = NOW(), updated_at = NOW()
            WHERE id = ${String(rec.id)}
          `;
          return {
            ok: true,
            username: String(rec.username || cleanUser),
            role: rec.role,
            source: "db",
            tokenVersion: Math.max(1, Number(rec.token_version ?? 1)),
          };
        }
        // Username exists in DB: block login immediately if inactive or password mismatches
        return { ok: false };
      }
    } catch {
      // Fall through to env credentials only if DB is unavailable
    }
  }

  // 2. Environment super_admin bootstrap account
  if (verifyAdminCredentials(cleanUser, password)) {
    return {
      ok: true,
      username: cleanUser,
      role: "super_admin",
      source: "env",
      tokenVersion: 1,
    };
  }

  return { ok: false };
}

export async function listAdminUsers(): Promise<AdminUserRecord[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT id, username, display_name, role, active, last_login_at, created_at, updated_at
    FROM admin_users
    ORDER BY created_at ASC
  `) as Record<string, unknown>[];
  return rows.map(hydrateAdminUser);
}

export async function createAdminUser(input: {
  username: string;
  displayName: string;
  password: string;
  role: AdminRole;
}): Promise<
  | { ok: true; user: AdminUserRecord }
  | { ok: false; error: string; status: number }
> {
  const username = input.username.trim();
  const displayName = input.displayName.trim().slice(0, 80) || username;
  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      error: "Username must be 3-64 letters, numbers, dots, hyphens, or underscores.",
      status: 400,
    };
  }
  if (!input.password || input.password.length < 10 || input.password.length > 128) {
    return {
      ok: false,
      error: "Admin password must be between 10 and 128 characters.",
      status: 400,
    };
  }
  if (!isAdminRole(input.role)) {
    return { ok: false, error: "Invalid admin role.", status: 400 };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }

  const sql = await ensureNeonSchema(neonUrl);
  const existing = (await sql`
    SELECT id FROM admin_users WHERE LOWER(username) = LOWER(${username}) LIMIT 1
  `) as Array<{ id?: string }>;
  if (existing.length > 0) {
    return { ok: false, error: "Username already exists.", status: 409 };
  }

  const id = `adm_${crypto.randomBytes(8).toString("hex")}`;
  const passwordHash = hashPasswordScrypt(input.password);
  await sql`
    INSERT INTO admin_users (id, username, display_name, password_hash, role, active, created_at, updated_at)
    VALUES (${id}, ${username}, ${displayName}, ${passwordHash}, ${input.role}, TRUE, NOW(), NOW())
  `;

  const created = (await sql`
    SELECT id, username, display_name, role, active, last_login_at, created_at, updated_at
    FROM admin_users WHERE id = ${id} LIMIT 1
  `) as Record<string, unknown>[];

  return { ok: true, user: hydrateAdminUser(created[0]) };
}

export async function updateAdminUser(input: {
  id: string;
  role?: AdminRole;
  active?: boolean;
  displayName?: string;
  password?: string;
}): Promise<
  | { ok: true; user: AdminUserRecord }
  | { ok: false; error: string; status: number }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const sql = await ensureNeonSchema(neonUrl);
  const existing = (await sql`
    SELECT id, username, display_name, role, active, password_hash
    FROM admin_users WHERE id = ${input.id} LIMIT 1
  `) as Record<string, unknown>[];
  if (existing.length === 0) {
    return { ok: false, error: "Admin user not found.", status: 404 };
  }

  const nextRole =
    input.role && isAdminRole(input.role)
      ? input.role
      : (existing[0].role as AdminRole);
  const nextActive =
    typeof input.active === "boolean" ? input.active : Boolean(existing[0].active);
  const nextDisplay =
    typeof input.displayName === "string" && input.displayName.trim()
      ? input.displayName.trim().slice(0, 80)
      : String(existing[0].display_name || "");

  let nextHash = String(existing[0].password_hash);
  let bumpTokenVersion = nextActive === false && Boolean(existing[0].active);
  if (typeof input.password === "string" && input.password.length > 0) {
    if (input.password.length < 10 || input.password.length > 128) {
      return {
        ok: false,
        error: "New password must be between 10 and 128 characters.",
        status: 400,
      };
    }
    nextHash = hashPasswordScrypt(input.password);
    bumpTokenVersion = true;
  }

  await sql`
    UPDATE admin_users
    SET role = ${nextRole},
        active = ${nextActive},
        display_name = ${nextDisplay},
        password_hash = ${nextHash},
        token_version = CASE WHEN ${bumpTokenVersion} THEN COALESCE(token_version, 1) + 1 ELSE COALESCE(token_version, 1) END,
        updated_at = NOW()
    WHERE id = ${input.id}
  `;

  const updated = (await sql`
    SELECT id, username, display_name, role, active, last_login_at, created_at, updated_at
    FROM admin_users WHERE id = ${input.id} LIMIT 1
  `) as Record<string, unknown>[];

  return { ok: true, user: hydrateAdminUser(updated[0]) };
}

export async function deleteAdminUser(
  id: string
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const sql = await ensureNeonSchema(neonUrl);
  const deleted = (await sql`
    DELETE FROM admin_users WHERE id = ${id} RETURNING id
  `) as Array<{ id?: string }>;
  if (deleted.length === 0) {
    return { ok: false, error: "Admin user not found.", status: 404 };
  }
  return { ok: true };
}
