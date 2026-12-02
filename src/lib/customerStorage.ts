import crypto from "node:crypto";
import { hashPasswordScrypt, verifyPasswordScrypt } from "@/lib/adminAuthCore";
import type {
  CustomerAddressRecord,
  CustomerProfile,
} from "@/lib/customerAuth";
import {
  isCustomerEmailDeliveryReady,
  sendTransactionalEmail,
} from "@/lib/emailService";
import {
  renderAccountSecurityEmail,
  renderPasswordResetEmail,
} from "@/lib/emailTemplates";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import { MALAYSIA_STATES } from "@/lib/shippingEngine";
import { getCanonicalSiteUrl } from "@/lib/siteUrl";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+\-\s()]{8,20}$/;
const POSTCODE_RE = /^[0-9]{5}$/;
const VALID_STATE_CODES = new Set<string>(MALAYSIA_STATES.map((s) => s.code));

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}

function hydrateCustomer(row: Record<string, unknown>): CustomerProfile {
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

function hydrateAddress(row: Record<string, unknown>): CustomerAddressRecord {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    label: String(row.label || "Home"),
    recipientName: String(row.recipient_name || ""),
    phone: String(row.phone || ""),
    addressLine1: String(row.address_line1 || ""),
    addressLine2: String(row.address_line2 || ""),
    city: String(row.city || ""),
    state: String(row.state || ""),
    postcode: String(row.postcode || ""),
    isDefault: Boolean(row.is_default),
    createdAt: parseNeonTimestamp(row.created_at) ?? new Date().toISOString(),
    updatedAt: parseNeonTimestamp(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function registerCustomerAccount(input: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}): Promise<
  | { ok: true; customer: CustomerProfile }
  | { ok: false; error: string; status: number }
> {
  const email = cleanText(input.email, 160).toLowerCase();
  const fullName = cleanText(input.fullName, 120);
  const phone = cleanText(input.phone || "", 24).replace(/[^0-9+]/g, "");
  const password = typeof input.password === "string" ? input.password : "";

  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Please enter a valid email address.", status: 400 };
  }
  if (fullName.length < 2) {
    return { ok: false, error: "Please enter your full name.", status: 400 };
  }
  if (phone && !PHONE_RE.test(phone)) {
    return { ok: false, error: "Please enter a valid Malaysian phone number.", status: 400 };
  }
  if (password.length < 8 || password.length > 128) {
    return {
      ok: false,
      error: "Password must be between 8 and 128 characters.",
      status: 400,
    };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const sql = await ensureNeonSchema(neonUrl);

  const existing = (await sql`
    SELECT id FROM customers WHERE LOWER(email) = LOWER(${email}) LIMIT 1
  `) as Array<{ id?: string }>;
  if (existing.length > 0) {
    return {
      ok: false,
      error: "An account with this email already exists. Please sign in instead.",
      status: 409,
    };
  }

  const id = `cus_${crypto.randomBytes(10).toString("hex")}`;
  const passwordHash = hashPasswordScrypt(password);

  await sql`
    INSERT INTO customers (id, email, password_hash, full_name, phone, wishlist_ids, created_at, updated_at)
    VALUES (${id}, ${email}, ${passwordHash}, ${fullName}, ${phone}, '[]'::jsonb, NOW(), NOW())
  `;

  // Security: do NOT auto-claim prior unverified guest orders by email on signup.
  // Guest orders remain lookup-protected via order number + email/phone on /track-order.

  const created = (await sql`
    SELECT id, email, full_name, phone, wishlist_ids, created_at, updated_at
    FROM customers WHERE id = ${id} LIMIT 1
  `) as Record<string, unknown>[];

  return { ok: true, customer: hydrateCustomer(created[0]) };
}

export async function authenticateCustomerAccount(
  rawEmail: string,
  password: string
): Promise<CustomerProfile | null> {
  const email = cleanText(rawEmail, 160).toLowerCase();
  if (!EMAIL_RE.test(email) || !password) return null;
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;
  const sql = await ensureNeonSchema(neonUrl);

  const rows = (await sql`
    SELECT id, email, password_hash, full_name, phone, wishlist_ids, created_at, updated_at
    FROM customers
    WHERE LOWER(email) = LOWER(${email})
    LIMIT 1
  `) as Record<string, unknown>[];

  if (rows.length === 0) return null;
  const hash = String(rows[0].password_hash || "");
  if (!verifyPasswordScrypt(password, hash)) return null;
  return hydrateCustomer(rows[0]);
}

export async function updateCustomerProfile(
  customerId: string,
  input: {
    fullName?: string;
    phone?: string;
    currentPassword?: string;
    newPassword?: string;
    keepSessionId?: string | null;
  }
): Promise<
  | { ok: true; customer: CustomerProfile }
  | { ok: false; error: string; status: number }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return { ok: false, error: "Database unavailable.", status: 503 };
  const sql = await ensureNeonSchema(neonUrl);

  const rows = (await sql`
    SELECT * FROM customers WHERE id = ${customerId} LIMIT 1
  `) as Record<string, unknown>[];
  if (rows.length === 0) {
    return { ok: false, error: "Account not found.", status: 404 };
  }

  const nextName =
    input.fullName !== undefined
      ? cleanText(input.fullName, 120)
      : String(rows[0].full_name || "");
  if (nextName.length < 2) {
    return { ok: false, error: "Full name must be at least 2 characters.", status: 400 };
  }

  const nextPhone =
    input.phone !== undefined
      ? cleanText(input.phone, 24).replace(/[^0-9+]/g, "")
      : String(rows[0].phone || "");
  if (nextPhone && !PHONE_RE.test(nextPhone)) {
    return { ok: false, error: "Invalid phone number format.", status: 400 };
  }

  let nextHash = String(rows[0].password_hash || "");
  if (input.newPassword) {
    if (!input.currentPassword || !verifyPasswordScrypt(input.currentPassword, nextHash)) {
      return { ok: false, error: "Current password is incorrect.", status: 400 };
    }
    if (input.newPassword.length < 8 || input.newPassword.length > 128) {
      return { ok: false, error: "New password must be 8-128 characters.", status: 400 };
    }
    nextHash = hashPasswordScrypt(input.newPassword);
  }

  await sql`
    UPDATE customers
    SET full_name = ${nextName},
        phone = ${nextPhone},
        password_hash = ${nextHash},
        updated_at = NOW()
    WHERE id = ${customerId}
  `;

  if (input.newPassword) {
    if (input.keepSessionId) {
      await sql`
        DELETE FROM customer_sessions
        WHERE customer_id = ${customerId} AND session_id <> ${input.keepSessionId}
      `;
    } else {
      await sql`
        DELETE FROM customer_sessions
        WHERE customer_id = ${customerId}
      `;
    }
  }

  const updated = (await sql`
    SELECT id, email, full_name, phone, wishlist_ids, created_at, updated_at
    FROM customers WHERE id = ${customerId} LIMIT 1
  `) as Record<string, unknown>[];

  const profile = hydrateCustomer(updated[0]);
  if (input.newPassword && profile.email) {
    const siteUrl = getCanonicalSiteUrl();
    const nowIso = new Date().toISOString();
    const secTpl = renderAccountSecurityEmail({
      siteUrl,
      customerName: profile.fullName,
      actionType: "password_changed",
      occurredAtIso: nowIso,
    });
    void sendTransactionalEmail({
      idempotencyKey: `account_security:${customerId}:pw_change:${nowIso.slice(0, 16)}:${crypto.randomBytes(4).toString("hex")}`,
      eventType: "account_security",
      recipientRole: "customer",
      to: profile.email,
      subject: secTpl.subject,
      html: secTpl.html,
      text: secTpl.text,
      referenceId: customerId,
    }).catch(() => {});
  }

  return { ok: true, customer: profile };
}

export async function updateCustomerWishlist(
  customerId: string,
  wishlistIds: string[]
): Promise<string[]> {
  const cleaned = Array.from(
    new Set(
      wishlistIds
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim().slice(0, 64))
        .filter(Boolean)
    )
  ).slice(0, 60);

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return cleaned;
  const sql = await ensureNeonSchema(neonUrl);
  const jsonStr = JSON.stringify(cleaned);
  await sql`
    UPDATE customers
    SET wishlist_ids = ${jsonStr}::jsonb, updated_at = NOW()
    WHERE id = ${customerId}
  `;
  return cleaned;
}

export async function listCustomerAddresses(
  customerId: string
): Promise<CustomerAddressRecord[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT * FROM customer_addresses
    WHERE customer_id = ${customerId}
    ORDER BY is_default DESC, created_at DESC
  `) as Record<string, unknown>[];
  return rows.map(hydrateAddress);
}

export async function saveCustomerAddress(
  customerId: string,
  input: {
    id?: string;
    label?: string;
    recipientName: string;
    phone: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    postcode: string;
    isDefault?: boolean;
  }
): Promise<
  | { ok: true; addresses: CustomerAddressRecord[] }
  | { ok: false; error: string; status: number }
> {
  const label = cleanText(input.label || "Home", 40) || "Home";
  const recipientName = cleanText(input.recipientName, 120);
  const phone = cleanText(input.phone, 24).replace(/[^0-9+]/g, "");
  const addressLine1 = cleanText(input.addressLine1, 200);
  const addressLine2 = cleanText(input.addressLine2 || "", 200);
  const city = cleanText(input.city, 100);
  const state = cleanText(input.state, 40).toUpperCase();
  const postcode = cleanText(input.postcode, 10).replace(/\D/g, "");
  const isDefault = Boolean(input.isDefault);

  if (recipientName.length < 2) {
    return { ok: false, error: "Recipient name is required.", status: 400 };
  }
  if (!PHONE_RE.test(phone)) {
    return { ok: false, error: "Valid Malaysian phone number is required.", status: 400 };
  }
  if (addressLine1.length < 5 || city.length < 2) {
    return { ok: false, error: "Street address and city are required.", status: 400 };
  }
  if (!POSTCODE_RE.test(postcode)) {
    return { ok: false, error: "Postcode must be 5 digits.", status: 400 };
  }
  if (!VALID_STATE_CODES.has(state)) {
    return { ok: false, error: "Please select a valid Malaysian state.", status: 400 };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return { ok: false, error: "Database unavailable.", status: 503 };
  const sql = await ensureNeonSchema(neonUrl);

  const existing = await listCustomerAddresses(customerId);
  if (!input.id && existing.length >= 10) {
    return { ok: false, error: "Maximum of 10 saved addresses reached.", status: 400 };
  }

  const makeDefault = isDefault || existing.length === 0;
  const addrId =
    input.id && existing.some((a) => a.id === input.id)
      ? input.id
      : `addr_${crypto.randomBytes(8).toString("hex")}`;

  await sql.transaction((txn) => {
    const queries = [];
    if (makeDefault) {
      queries.push(
        txn`UPDATE customer_addresses SET is_default = FALSE WHERE customer_id = ${customerId}`
      );
    }
    queries.push(
      txn`
        INSERT INTO customer_addresses (
          id, customer_id, label, recipient_name, phone,
          address_line1, address_line2, city, state, postcode, is_default, created_at, updated_at
        ) VALUES (
          ${addrId}, ${customerId}, ${label}, ${recipientName}, ${phone},
          ${addressLine1}, ${addressLine2}, ${city}, ${state}, ${postcode}, ${makeDefault}, NOW(), NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          label = EXCLUDED.label,
          recipient_name = EXCLUDED.recipient_name,
          phone = EXCLUDED.phone,
          address_line1 = EXCLUDED.address_line1,
          address_line2 = EXCLUDED.address_line2,
          city = EXCLUDED.city,
          state = EXCLUDED.state,
          postcode = EXCLUDED.postcode,
          is_default = EXCLUDED.is_default,
          updated_at = NOW()
      `
    );
    return queries;
  });

  const updated = await listCustomerAddresses(customerId);
  return { ok: true, addresses: updated };
}

export async function deleteCustomerAddress(
  customerId: string,
  addressId: string
): Promise<CustomerAddressRecord[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  await sql`
    DELETE FROM customer_addresses
    WHERE id = ${addressId} AND customer_id = ${customerId}
  `;
  return listCustomerAddresses(customerId);
}

export async function setDefaultCustomerAddress(
  customerId: string,
  addressId: string
): Promise<
  | { ok: true; addresses: CustomerAddressRecord[] }
  | { ok: false; error: string; status: number }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return { ok: false, error: "Database unavailable.", status: 503 };
  const sql = await ensureNeonSchema(neonUrl);
  const owned = (await sql`
    SELECT id FROM customer_addresses
    WHERE id = ${addressId} AND customer_id = ${customerId}
    LIMIT 1
  `) as Array<{ id?: string }>;
  if (owned.length === 0) {
    return { ok: false, error: "Address not found.", status: 404 };
  }

  await sql.transaction((txn) => [
    txn`UPDATE customer_addresses SET is_default = FALSE WHERE customer_id = ${customerId}`,
    txn`UPDATE customer_addresses SET is_default = TRUE, updated_at = NOW() WHERE id = ${addressId} AND customer_id = ${customerId}`,
  ]);

  const addresses = await listCustomerAddresses(customerId);
  return { ok: true, addresses };
}

/**
 * Creates a single-use password reset token hash (valid 30 minutes).
 * Does not claim to send email unless an email provider is actually configured.
 */
export async function createPasswordResetRequest(rawEmail: string): Promise<{
  accountFound: boolean;
  emailProviderConfigured: boolean;
}> {
  const email = cleanText(rawEmail, 160).toLowerCase();
  const emailProviderConfigured = isCustomerEmailDeliveryReady();
  if (!EMAIL_RE.test(email)) {
    return { accountFound: false, emailProviderConfigured };
  }
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { accountFound: false, emailProviderConfigured };
  }
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT id, full_name FROM customers WHERE LOWER(email) = LOWER(${email}) LIMIT 1
  `) as Array<{ id?: string; full_name?: string }>;
  if (rows.length === 0 || !rows[0].id) {
    return { accountFound: false, emailProviderConfigured };
  }

  const customerId = rows[0].id;
  const customerName = String(rows[0].full_name || "Pelanggan");
  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
  const expiresIso = new Date(Date.now() + 30 * 60_000).toISOString();

  await sql.transaction((txn) => [
    txn`
      UPDATE customer_password_resets
      SET used_at = NOW()
      WHERE customer_id = ${customerId} AND used_at IS NULL
    `,
    txn`
      INSERT INTO customer_password_resets (token_hash, customer_id, expires_at, created_at)
      VALUES (${tokenHash}, ${customerId}, ${expiresIso}::timestamptz, NOW())
    `,
  ]);

  if (emailProviderConfigured) {
    const siteUrl = getCanonicalSiteUrl();
    const resetUrl = `${siteUrl}/account?resetToken=${encodeURIComponent(rawToken)}`;
    const tpl = renderPasswordResetEmail({
      siteUrl,
      customerName,
      resetUrl,
    });
    await sendTransactionalEmail({
      idempotencyKey: `password_reset:${customerId}:${tokenHash.slice(0, 16)}`,
      eventType: "password_reset",
      recipientRole: "customer",
      to: email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      referenceId: customerId,
    });
  }

  return { accountFound: true, emailProviderConfigured };
}

export async function completePasswordReset(
  rawToken: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const token = rawToken.trim();
  if (!/^[a-f0-9]{48}$/.test(token)) {
    return { ok: false, error: "Invalid or expired reset token.", status: 400 };
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return { ok: false, error: "Password must be 8-128 characters.", status: 400 };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return { ok: false, error: "Database unavailable.", status: 503 };
  const sql = await ensureNeonSchema(neonUrl);
  const tokenHash = crypto.createHash("sha256").update(token, "utf8").digest("hex");

  const consumed = (await sql`
    UPDATE customer_password_resets
    SET used_at = NOW()
    WHERE token_hash = ${tokenHash}
      AND used_at IS NULL
      AND expires_at > NOW()
    RETURNING customer_id
  `) as Array<{ customer_id?: string }>;

  if (consumed.length === 0 || !consumed[0].customer_id) {
    return { ok: false, error: "Reset token is invalid or has expired.", status: 400 };
  }

  const customerId = consumed[0].customer_id;
  const custRows = (await sql`
    SELECT email, full_name FROM customers WHERE id = ${customerId} LIMIT 1
  `) as Array<{ email?: string; full_name?: string }>;

  const nextHash = hashPasswordScrypt(newPassword);
  const customerEmail = String(custRows[0]?.email || "");
  const customerName = String(custRows[0]?.full_name || "Pelanggan");

  await sql.transaction((txn) => [
    txn`UPDATE customers SET password_hash = ${nextHash}, updated_at = NOW() WHERE id = ${customerId}`,
    txn`DELETE FROM customer_sessions WHERE customer_id = ${customerId}`,
  ]);

  if (customerEmail) {
    const siteUrl = getCanonicalSiteUrl();
    const nowIso = new Date().toISOString();
    const secTpl = renderAccountSecurityEmail({
      siteUrl,
      customerName,
      actionType: "password_reset",
      occurredAtIso: nowIso,
    });
    void sendTransactionalEmail({
      idempotencyKey: `account_security:${customerId}:pw_reset:${tokenHash.slice(0, 16)}`,
      eventType: "account_security",
      recipientRole: "customer",
      to: customerEmail,
      subject: secTpl.subject,
      html: secTpl.html,
      text: secTpl.text,
      referenceId: customerId,
    }).catch(() => {});
  }

  return { ok: true };
}

export async function getCustomerNotesMap(): Promise<Map<string, { note: string; updatedBy: string; updatedAt: string }>> {
  const map = new Map<string, { note: string; updatedBy: string; updatedAt: string }>();
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return map;
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`SELECT customer_email, note, updated_by, updated_at FROM customer_notes`) as Record<string, unknown>[];
  for (const r of rows) {
    const email = String(r.customer_email || "").toLowerCase();
    if (email) {
      map.set(email, {
        note: String(r.note || ""),
        updatedBy: String(r.updated_by || ""),
        updatedAt: parseNeonTimestamp(r.updated_at) ?? new Date().toISOString(),
      });
    }
  }
  return map;
}

export async function saveAdminCustomerNote(input: {
  customerEmail: string;
  note: string;
  actor: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const email = cleanText(input.customerEmail, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Invalid customer email.", status: 400 };
  }
  const note = cleanText(input.note, 600);
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return { ok: false, error: "Database unavailable.", status: 503 };
  const sql = await ensureNeonSchema(neonUrl);
  await sql`
    INSERT INTO customer_notes (customer_email, note, updated_by, updated_at)
    VALUES (${email}, ${note}, ${input.actor}, NOW())
    ON CONFLICT (customer_email) DO UPDATE SET
      note = EXCLUDED.note,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW()
  `;
  return { ok: true };
}

export type CustomerAccountStatus = "active" | "vip" | "suspended";

export async function updateAdminCustomerStatus(input: {
  customerEmail: string;
  status: CustomerAccountStatus;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const email = cleanText(input.customerEmail, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Invalid customer email.", status: 400 };
  }
  if (
    input.status !== "active" &&
    input.status !== "vip" &&
    input.status !== "suspended"
  ) {
    return { ok: false, error: "Invalid customer status.", status: 400 };
  }
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return { ok: false, error: "Database unavailable.", status: 503 };
  const sql = await ensureNeonSchema(neonUrl);
  const updated = (await sql`
    UPDATE customers
    SET status = ${input.status}, updated_at = NOW()
    WHERE LOWER(email) = LOWER(${email})
    RETURNING id
  `) as Array<{ id?: string }>;
  if (updated.length === 0) {
    return {
      ok: false,
      error: "Only registered customer accounts have an account status.",
      status: 404,
    };
  }
  if (input.status === "suspended" && updated[0].id) {
    await sql`DELETE FROM customer_sessions WHERE customer_id = ${String(updated[0].id)}`;
  }
  return { ok: true };
}
