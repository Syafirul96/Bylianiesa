import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const databaseUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL;

if (!databaseUrl) {
  console.error("DATABASE_URL is not configured.");
  process.exit(1);
}

const sql = neon(databaseUrl);

async function run() {
  const backupDir = path.join(process.cwd(), "db", "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `pre-010-platform-hardening-${stamp}.json`);

  const counts = {
    products: (await sql`SELECT COUNT(*)::int AS c FROM products`.catch(() => [{ c: 0 }]))[0]?.c ?? 0,
    orders: (await sql`SELECT COUNT(*)::int AS c FROM orders`.catch(() => [{ c: 0 }]))[0]?.c ?? 0,
    customers: (await sql`SELECT COUNT(*)::int AS c FROM customers`.catch(() => [{ c: 0 }]))[0]?.c ?? 0,
    adminUsers: (await sql`SELECT COUNT(*)::int AS c FROM admin_users`.catch(() => [{ c: 0 }]))[0]?.c ?? 0,
  };

  fs.writeFileSync(
    backupPath,
    JSON.stringify({ capturedAt: new Date().toISOString(), counts }, null, 2),
    "utf8"
  );
  console.log(`Pre-010 backup saved to ${path.relative(process.cwd(), backupPath)}`);

  await sql`
    CREATE TABLE IF NOT EXISTS store_settings (
      config_key TEXT PRIMARY KEY DEFAULT 'default',
      store_name TEXT NOT NULL DEFAULT 'Bylianiesa',
      support_email TEXT NOT NULL DEFAULT '',
      whatsapp_support_url TEXT NOT NULL DEFAULT '',
      business_hours_ms TEXT NOT NULL DEFAULT 'Setiap hari, 10:00 pagi - 10:00 malam (MYT)',
      business_hours_en TEXT NOT NULL DEFAULT 'Daily, 10:00 AM - 10:00 PM (MYT)',
      maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
      maintenance_message_ms TEXT NOT NULL DEFAULT 'Laman web Bylianiesa sedang menjalani penyelenggaraan berjadual. Sila kembali sebentar lagi.',
      maintenance_message_en TEXT NOT NULL DEFAULT 'The Bylianiesa storefront is currently undergoing scheduled maintenance. Please check back shortly.',
      updated_by TEXT NOT NULL DEFAULT 'system',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT store_settings_key_check CHECK (config_key = 'default')
    )
  `;

  await sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'`;
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_status_check') THEN
        ALTER TABLE customers ADD CONSTRAINT customers_status_check CHECK (status IN ('active', 'vip', 'suspended'));
      END IF;
    END $$
  `;

  await sql`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1`;
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_users_token_version_check') THEN
        ALTER TABLE admin_users ADD CONSTRAINT admin_users_token_version_check CHECK (token_version >= 1);
      END IF;
    END $$
  `;

  await sql`CREATE INDEX IF NOT EXISTS customer_sessions_expires_idx ON customer_sessions (expires_at)`;
  await sql`CREATE INDEX IF NOT EXISTS customer_password_resets_customer_idx ON customer_password_resets (customer_id, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS customer_password_resets_expires_idx ON customer_password_resets (expires_at)`;
  await sql`CREATE INDEX IF NOT EXISTS orders_pending_expires_idx ON orders (payment_expires_at) WHERE payment_status IN ('unpaid', 'pending')`;

  console.log("Migration 010 applied successfully.");
}

run().catch((err) => {
  console.error("Migration 010 failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
