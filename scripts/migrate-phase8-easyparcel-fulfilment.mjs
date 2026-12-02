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
  const backupPath = path.join(backupDir, `pre-008-easyparcel-fulfilment-${stamp}.json`);

  const [products, settings, ordersCount, shipmentsCount] = await Promise.all([
    sql`SELECT id, slug, sku, status FROM products ORDER BY sort_order ASC`,
    sql`SELECT * FROM easyparcel_settings`,
    sql`SELECT COUNT(*)::int AS count FROM orders`,
    sql`SELECT COUNT(*)::int AS count FROM easyparcel_shipments`,
  ]);

  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        tables: {
          products,
          easyparcelSettings: settings,
          ordersCount: ordersCount[0]?.count ?? 0,
          shipmentsCount: shipmentsCount[0]?.count ?? 0,
        },
      },
      null,
      2
    )
  );
  console.log(`Pre-008 backup saved to ${path.relative(process.cwd(), backupPath)}`);

  const migrationPath = path.join(
    process.cwd(),
    "db",
    "migrations",
    "008_easyparcel_live_fulfilment.sql"
  );
  const rawSql = fs.readFileSync(migrationPath, "utf8");
  const statements = splitSqlStatements(rawSql);

  for (const stmt of statements) {
    await sql.query(stmt);
  }

  console.log(`Migration 008 applied successfully (${statements.length} statements).`);
}

run().catch((err) => {
  console.error("Migration 008 failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
