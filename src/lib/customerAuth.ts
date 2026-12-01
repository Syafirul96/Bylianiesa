import crypto from "node:crypto";
import { cookies } from "next/headers";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";

export const CUSTOMER_SESSION_COOKIE = "bylianiesa_customer_session";
export const CUSTOMER_SESSION_MAX_AGE = 60 * 60 * 24 * 14; // 14 days

export interface CustomerProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  wishlistIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddressRecord {
  id: string;
  customerId: string;
  label: string;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postcode: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

function getCustomerSecret(): string {
  const dedicated = (process.env.CUSTOMER_SESSION_SECRET || "").trim();
  if (dedicated.length >= 16) return dedicated;
  const fallback = (process.env.ADMIN_SESSION_SECRET || "").trim();
  if (fallback.length >= 16) {
    return crypto
      .createHmac("sha256", fallback)
      .update("bylianiesa:customer_session:v1", "utf8")
      .digest("hex");
  }
  return "";
}

export function isCustomerAuthConfigured(): boolean {
  return Boolean(getNeonConnectionString() && getCustomerSecret().length >= 16);
}

export function signCustomerSessionId(sessionId: string): string {
  const secret = getCustomerSecret();
  if (!secret) throw new Error("Customer session secret unavailable.");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(sessionId, "utf8")
    .digest("base64url");
  return `${sessionId}.${sig}`;
}

export function verifySignedCustomerSessionCookie(
  rawCookie: string | undefined | null
): string | null {
  if (!rawCookie) return null;
  const secret = getCustomerSecret();
  if (!secret) return null;
  const parts = rawCookie.split(".");
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!sessionId || !sig || !/^[a-f0-9]{48}$/.test(sessionId)) return null;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(sessionId, "utf8")
    .digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return sessionId;
}

export async function createCustomerSession(customerId: string): Promise<string> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) throw new Error("Database unavailable.");
  const sql = await ensureNeonSchema(neonUrl);
  const sessionId = crypto.randomBytes(24).toString("hex");
  const expiresIso = new Date(
    Date.now() + CUSTOMER_SESSION_MAX_AGE * 1000
  ).toISOString();

  await sql`
    INSERT INTO customer_sessions (session_id, customer_id, expires_at, created_at)
    VALUES (${sessionId}, ${customerId}, ${expiresIso}::timestamptz, NOW())
  `;
  return signCustomerSessionId(sessionId);
}

export async function revokeCustomerSession(
  rawCookie: string | undefined | null
): Promise<void> {
  const sessionId = verifySignedCustomerSessionCookie(rawCookie);
  if (!sessionId) return;
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return;
  const sql = await ensureNeonSchema(neonUrl);
  await sql`DELETE FROM customer_sessions WHERE session_id = ${sessionId}`;
}

function hydrateCustomerProfile(row: Record<string, unknown>): CustomerProfile {
  let wishlistIds: string[] = [];
  if (Array.isArray(row.wishlist_ids)) {
    wishlistIds = row.wishlist_ids.filter(
      (id): id is string => typeof id === "string"
    );
  } else if (typeof row.wishlist_ids === "string") {
    try {
      const parsed = JSON.parse(row.wishlist_ids) as unknown;
      if (Array.isArray(parsed)) {
        wishlistIds = parsed.filter((id): id is string => typeof id === "string");
      }
    } catch {
      wishlistIds = [];
    }
  }
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name || ""),
    phone: String(row.phone || ""),
    wishlistIds,
    createdAt: parseNeonTimestamp(row.created_at) ?? new Date().toISOString(),
    updatedAt: parseNeonTimestamp(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function getCurrentCustomerSessionId(): Promise<string | null> {
  if (!isCustomerAuthConfigured()) return null;
  const cookieStore = await cookies();
  const raw = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  return verifySignedCustomerSessionCookie(raw);
}

export async function getAuthenticatedCustomer(): Promise<CustomerProfile | null> {
  if (!isCustomerAuthConfigured()) return null;
  const cookieStore = await cookies();
  const raw = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  const sessionId = verifySignedCustomerSessionCookie(raw);
  if (!sessionId) return null;

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;

  try {
    const sql = await ensureNeonSchema(neonUrl);
    const rows = (await sql`
      SELECT c.id, c.email, c.full_name, c.phone, c.wishlist_ids, c.created_at, c.updated_at
      FROM customer_sessions s
      INNER JOIN customers c ON c.id = s.customer_id
      WHERE s.session_id = ${sessionId}
        AND s.expires_at > NOW()
      LIMIT 1
    `) as Record<string, unknown>[];
    if (rows.length === 0) return null;
    return hydrateCustomerProfile(rows[0]);
  } catch {
    return null;
  }
}
