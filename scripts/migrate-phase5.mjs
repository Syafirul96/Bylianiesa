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
  const migrationPath = path.join(
    process.cwd(),
    "db",
    "migrations",
    "005_full_ecommerce_upgrade.sql"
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
    `Migration 005 applied successfully (${statements.length} statements). Public tables: ${tables
      .map((t) => t.table_name)
      .join(", ")}`
  );
}

run().catch((err) => {
  console.error("Migration 005 failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
