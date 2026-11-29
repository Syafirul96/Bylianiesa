import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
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

function splitSqlStatements(sqlText) {
  const withoutComments = sqlText
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  return withoutComments
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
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

  const [
    cmsDocs,
    products,
    variants,
    customOptions,
    shippingZones,
    shippingRates,
  ] = await Promise.all([
    sql`SELECT doc_key, schema_version, content, updated_at FROM cms_documents`,
    sql`SELECT * FROM products ORDER BY sort_order ASC, created_at ASC`,
    sql`SELECT * FROM product_variants ORDER BY sort_order ASC, created_at ASC`,
    sql`SELECT * FROM product_custom_options ORDER BY sort_order ASC, created_at ASC`,
    sql`SELECT * FROM shipping_zones ORDER BY sort_order ASC, created_at ASC`,
    sql`SELECT * FROM shipping_rates ORDER BY sort_order ASC, min_order_sen ASC`,
  ]);

  const backupPath = path.join(backupDir, `pre-003-catalog2-${timestamp}.json`);
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        migration: "003_catalog2_bayarcash_orders.sql",
        counts: {
          cms_documents: cmsDocs.length,
          products: products.length,
          product_variants: variants.length,
          product_custom_options: customOptions.length,
          shipping_zones: shippingZones.length,
          shipping_rates: shippingRates.length,
        },
        cms_documents: cmsDocs,
        products,
        product_variants: variants,
        product_custom_options: customOptions,
        shipping_zones: shippingZones,
        shipping_rates: shippingRates,
      },
      null,
      2
    ),
    { encoding: "utf8", mode: 0o600 }
  );
  console.log(`Backup written to ${path.relative(process.cwd(), backupPath)}`);

  const migrationPath = path.resolve(
    process.cwd(),
    "db/migrations/003_catalog2_bayarcash_orders.sql"
  );
  const statements = splitSqlStatements(fs.readFileSync(migrationPath, "utf8"));
  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log("Applied db/migrations/003_catalog2_bayarcash_orders.sql");

  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;
  const categories = await sql`
    SELECT category_id, parent_id, active
    FROM catalog_categories
    ORDER BY sort_order ASC, category_id ASC
  `;
  const afterProducts = await sql`SELECT COUNT(*)::int AS count FROM products`;

  console.log(
    `Verified tables (${tables.length}): ${tables.map((r) => r.table_name).join(", ")}`
  );
  console.log(
    `Categories seeded (${categories.length}): ${categories
      .map((c) => `${c.category_id}(active=${c.active})`)
      .join(", ")}`
  );
  console.log(
    `Existing products preserved: ${afterProducts[0]?.count ?? 0} (before: ${products.length})`
  );
}

main().catch((err) => {
  console.error("Catalog 2.0 migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
