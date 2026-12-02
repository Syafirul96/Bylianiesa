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
  const backupPath = path.join(
    backupDir,
    `pre-009-easyparcel-oauth-${stamp}.json`
  );

  const settings = await sql`SELECT * FROM easyparcel_settings LIMIT 5`.catch(() => []);
  const shipmentCount = await sql`SELECT COUNT(*)::int AS total FROM easyparcel_shipments`.catch(() => [{ total: 0 }]);

  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        easyparcelSettingsCount: settings.length,
        easyparcelShipmentsCount: shipmentCount[0]?.total ?? 0,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Pre-009 backup saved to ${path.relative(process.cwd(), backupPath)}`);

  const migrationSql = fs.readFileSync(
    path.join(process.cwd(), "db", "migrations", "009_easyparcel_oauth.sql"),
    "utf8"
  );
  const cleanedSql = migrationSql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  const statements = cleanedSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    await sql.query(stmt);
  }

  console.log(`Migration 009 applied successfully (${statements.length} statement).`);
}

run().catch((err) => {
  console.error("Migration 009 failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
