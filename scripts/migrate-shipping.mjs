import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvFileIfPresent(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function splitSqlStatements(sqlText) {
  const withoutLineComments = sqlText
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  return withoutLineComments
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(Boolean);
}

const SEMENANJUNG_STATES = [
  "JHR",
  "KDH",
  "KTN",
  "KUL",
  "MLK",
  "NSN",
  "PHG",
  "PNG",
  "PRK",
  "PLS",
  "PJY",
  "SGR",
  "TRG",
];

const SABAH_SARAWAK_STATES = ["SBH", "SWK", "LBN"];

async function main() {
  const cwd = process.cwd();
  loadEnvFileIfPresent(path.join(cwd, ".env.local"));
  loadEnvFileIfPresent(path.join(cwd, ".env"));

  const connectionString = (
    process.env.DATABASE_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.POSTGRES_URL ||
    ""
  ).trim();

  if (!connectionString) {
    console.error("Missing DATABASE_URL. Configure .env.local before running shipping migration.");
    process.exit(1);
  }

  const sql = neon(connectionString, { fetchOptions: { cache: "no-store" } });

  // 1. Pre-migration backup of existing database tables
  const backupDir = path.join(cwd, "db", "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `pre-002-shipping-${stamp}.json`);

  const [docs, products, variants, customOptions, existingZones, existingRates] =
    await Promise.all([
      sql`SELECT doc_key, schema_version, content, updated_at FROM cms_documents`.catch(
        () => []
      ),
      sql`SELECT * FROM products ORDER BY sort_order ASC`.catch(() => []),
      sql`SELECT * FROM product_variants ORDER BY sort_order ASC`.catch(() => []),
      sql`SELECT * FROM product_custom_options ORDER BY sort_order ASC`.catch(() => []),
      sql`SELECT * FROM shipping_zones ORDER BY sort_order ASC`.catch(() => []),
      sql`SELECT * FROM shipping_rates ORDER BY sort_order ASC`.catch(() => []),
    ]);

  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        cmsDocumentsCount: docs.length,
        productsCount: products.length,
        variantsCount: variants.length,
        customOptionsCount: customOptions.length,
        shippingZonesCount: existingZones.length,
        shippingRatesCount: existingRates.length,
        cmsDocuments: docs,
        products,
        productVariants: variants,
        productCustomOptions: customOptions,
        shippingZones: existingZones,
        shippingRates: existingRates,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Backup written to ${path.relative(cwd, backupPath)}`);

  // 2. Apply idempotent migration 002_shipping_engine.sql
  const migrationPath = path.join(cwd, "db", "migrations", "002_shipping_engine.sql");
  const migrationSql = fs.readFileSync(migrationPath, "utf8");
  const statements = splitSqlStatements(migrationSql);
  await sql.transaction((txn) => statements.map((stmt) => txn.query(stmt)));
  console.log("Applied db/migrations/002_shipping_engine.sql");

  // 3. Seed ONLY unconfigured zone skeletons (active=FALSE, 0 invented rates) if table is empty
  const countRows = await sql`SELECT COUNT(*)::int AS total FROM shipping_zones`;
  const existingCount = Number(countRows[0]?.total ?? 0);
  if (existingCount > 0) {
    console.log(
      `shipping_zones already has ${existingCount} row(s); skipping baseline zone skeleton seed.`
    );
    return;
  }

  const nowIso = new Date().toISOString();
  await sql.transaction((txn) => [
    txn`SELECT pg_advisory_xact_lock(72819405)`,
    txn`
      INSERT INTO shipping_zones (
        zone_id, zone_key, name_ms, name_en, states, active, sort_order, created_at, updated_at
      ) VALUES (
        'semenanjung', 'semenanjung', 'Semenanjung Malaysia', 'Peninsular Malaysia',
        ${JSON.stringify(SEMENANJUNG_STATES)}::jsonb, FALSE, 0,
        ${nowIso}::timestamptz, ${nowIso}::timestamptz
      )
      ON CONFLICT (zone_id) DO NOTHING
    `,
    txn`
      INSERT INTO shipping_zones (
        zone_id, zone_key, name_ms, name_en, states, active, sort_order, created_at, updated_at
      ) VALUES (
        'sabah-sarawak', 'sabah_sarawak', 'Sabah & Sarawak', 'Sabah & Sarawak',
        ${JSON.stringify(SABAH_SARAWAK_STATES)}::jsonb, FALSE, 1,
        ${nowIso}::timestamptz, ${nowIso}::timestamptz
      )
      ON CONFLICT (zone_id) DO NOTHING
    `,
  ]);

  const finalZones = await sql`SELECT zone_id, active FROM shipping_zones ORDER BY sort_order ASC`;
  const finalRates = await sql`SELECT COUNT(*)::int AS total FROM shipping_rates`;
  console.log(
    `Shipping migration complete. Zones: ${finalZones
      .map((z) => `${z.zone_id}(active=${z.active})`)
      .join(", ")} | Rates: ${finalRates[0]?.total ?? 0} (unconfigured until admin sets real prices).`
  );
}

main().catch((err) => {
  const message =
    err instanceof Error
      ? err.message.replace(/postgres(?:ql)?:\/\/[^\s)"']+/gi, "postgresql://[redacted]")
      : "Unknown error";
  console.error(`Shipping migration failed: ${message}`);
  process.exit(1);
});
