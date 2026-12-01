import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

for (const envFile of [".env.local", ".env.development.local"]) {
  const fullPath = path.join(process.cwd(), envFile);
  if (fs.existsSync(fullPath)) {
    const raw = fs.readFileSync(fullPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  }
}

const databaseUrl = (
  process.env.DATABASE_URL ||
  process.env.NEON_DATABASE_URL ||
  process.env.POSTGRES_URL ||
  ""
).trim();

if (!databaseUrl) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const sql = neon(databaseUrl);

function splitSqlStatements(sqlText) {
  return sqlText
    .split(/;\s*(?:\r?\n|$)/)
    .map((chunk) =>
      chunk
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim()
    )
    .filter(Boolean);
}

async function run() {
  const backupDir = path.join(process.cwd(), "db", "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `pre-006-transactional-email-${stamp}.json`);

  const [products, categories, shippingZones, shippingRates, cmsDocs] = await Promise.all([
    sql`SELECT id, slug, sku, status FROM products ORDER BY sort_order ASC`,
    sql`SELECT category_id, name_ms, name_en FROM catalog_categories ORDER BY sort_order ASC`,
    sql`SELECT zone_id, active FROM shipping_zones ORDER BY zone_id ASC`,
    sql`SELECT rate_id, zone_id, rate_sen, active FROM shipping_rates ORDER BY rate_id ASC`,
    sql`SELECT doc_key, schema_version, updated_at FROM cms_documents ORDER BY doc_key ASC`,
  ]);

  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        tables: {
          products,
          categories,
          shippingZones,
          shippingRates,
          cmsDocs,
        },
      },
      null,
      2
    )
  );
  console.log(`Pre-006 backup saved to ${path.relative(process.cwd(), backupPath)}`);

  const migrationPath = path.join(
    process.cwd(),
    "db",
    "migrations",
    "006_transactional_email.sql"
  );
  const rawSql = fs.readFileSync(migrationPath, "utf8");
  const statements = splitSqlStatements(rawSql);

  for (const stmt of statements) {
    await sql.query(stmt);
  }

  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;
  console.log(
    `Migration 006 applied successfully (${statements.length} statements). Public tables (${tables.length}): ${tables
      .map((t) => t.table_name)
      .join(", ")}`
  );
}

run().catch((err) => {
  console.error("Migration 006 failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
