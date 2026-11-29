import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

function splitSqlStatements(sqlText) {
  return sqlText
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

loadEnvLocal();
const dbUrl = (
  process.env.DATABASE_URL ||
  process.env.NEON_DATABASE_URL ||
  process.env.POSTGRES_URL ||
  ""
).trim();

if (!dbUrl) {
  console.error("DATABASE_URL is not configured.");
  process.exit(1);
}

const sql = neon(dbUrl);

async function main() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.resolve(process.cwd(), "db/backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const [products, categories, orders, transactions, shippingZones] =
    await Promise.all([
      sql`SELECT * FROM products ORDER BY sort_order ASC, created_at ASC`,
      sql`SELECT * FROM catalog_categories ORDER BY sort_order ASC, category_id ASC`,
      sql`SELECT * FROM orders ORDER BY created_at DESC`,
      sql`SELECT * FROM payment_transactions ORDER BY created_at DESC`,
      sql`SELECT * FROM shipping_zones ORDER BY sort_order ASC`,
    ]);

  const backupPath = path.join(backupDir, `pre-004-bayarcash-admin-${timestamp}.json`);
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        migration: "004_bayarcash_idempotency_and_admin_logs.sql",
        counts: {
          products: products.length,
          catalog_categories: categories.length,
          orders: orders.length,
          payment_transactions: transactions.length,
          shipping_zones: shippingZones.length,
        },
        products,
        catalog_categories: categories,
        orders,
        payment_transactions: transactions,
        shipping_zones: shippingZones,
      },
      null,
      2
    ),
    { encoding: "utf8", mode: 0o600 }
  );
  console.log(`Backup written to ${path.relative(process.cwd(), backupPath)}`);

  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/migrations/004_bayarcash_idempotency_and_admin_logs.sql"),
    "utf8"
  );
  for (const stmt of splitSqlStatements(migrationSql)) {
    await sql.query(stmt);
  }
  console.log("Applied db/migrations/004_bayarcash_idempotency_and_admin_logs.sql");

  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;
  const afterProducts = await sql`SELECT COUNT(*)::int AS count FROM products`;
  console.log(
    `Verified tables (${tables.length}): ${tables.map((r) => r.table_name).join(", ")}`
  );
  console.log(
    `Existing products preserved: ${afterProducts[0]?.count ?? 0} (before: ${products.length})`
  );
}

main().catch((err) => {
  console.error("Migration 004 failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
