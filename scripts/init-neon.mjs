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

function validatePostgresUrl(raw) {
  try {
    const match = raw.match(/^(postgres|postgresql):\/\//i);
    if (!match) return false;
    const normalized = new URL(`http://${raw.slice(match[0].length)}`);
    return Boolean(
      normalized.username &&
        normalized.hostname &&
        normalized.hostname !== "-" &&
        normalized.pathname &&
        normalized.pathname !== "/"
    );
  } catch {
    return false;
  }
}

function splitSchemaStatements(sqlText) {
  const withoutLineComments = sqlText
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  return withoutLineComments
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(Boolean);
}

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
    console.error(
      "Missing DATABASE_URL (or NEON_DATABASE_URL / POSTGRES_URL). Add it to .env.local or your environment first."
    );
    process.exit(1);
  }

  if (!validatePostgresUrl(connectionString)) {
    console.error(
      "Invalid Postgres connection string format. Expected postgresql://user:pass@host/db."
    );
    process.exit(1);
  }

  const schemaPath = path.join(cwd, "db", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  const statements = splitSchemaStatements(schemaSql);
  if (statements.length === 0) {
    console.error("db/schema.sql contains no SQL statements.");
    process.exit(1);
  }

  const sql = neon(connectionString, { fetchOptions: { cache: "no-store" } });
  await sql.transaction((txn) => statements.map((stmt) => txn.query(stmt)));

  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN (
        'cms_documents',
        'cms_media',
        'products',
        'product_variants',
        'product_custom_options',
        'shipping_zones',
        'shipping_rates',
        'catalog_categories',
        'orders',
        'order_items',
        'payment_transactions',
        'admin_activity_logs'
      )
    ORDER BY table_name
  `;

  const names = tables.map((row) => row.table_name).join(", ");
  console.log(`Neon PostgreSQL schema ready. Verified tables: ${names}`);
}

main().catch((err) => {
  const message =
    err instanceof Error
      ? err.message.replace(/postgres(?:ql)?:\/\/[^\s)"']+/gi, "postgresql://[redacted]")
      : "Unknown error";
  console.error(`Failed to initialize Neon PostgreSQL schema: ${message}`);
  process.exit(1);
});
