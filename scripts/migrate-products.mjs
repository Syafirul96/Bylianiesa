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

function normalizeSlug(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function buildLegacySku(id) {
  const cleaned = String(id || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
  return (cleaned.startsWith("BYL-") ? cleaned : `BYL-${cleaned || "ITEM"}`).slice(0, 64);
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
    console.error("Missing DATABASE_URL. Configure .env.local before running migration.");
    process.exit(1);
  }

  const sql = neon(connectionString, { fetchOptions: { cache: "no-store" } });

  // 1. Create a pre-migration backup of existing cms_documents & products (if present)
  const backupDir = path.join(cwd, "db", "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `pre-001-products-${stamp}.json`);

  const existingDocs = await sql`
    SELECT doc_key, schema_version, content, updated_at
    FROM cms_documents
  `.catch(() => []);

  const existingProducts = await sql`
    SELECT *
    FROM products
    ORDER BY sort_order ASC
  `.catch(() => []);

  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        cmsDocuments: existingDocs,
        existingProductsCount: existingProducts.length,
        existingProducts,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Backup written to ${path.relative(cwd, backupPath)}`);

  // 2. Apply idempotent migration 001_structured_products.sql
  const migrationPath = path.join(cwd, "db", "migrations", "001_structured_products.sql");
  const migrationSql = fs.readFileSync(migrationPath, "utf8");
  const statements = splitSqlStatements(migrationSql);
  await sql.transaction((txn) => statements.map((stmt) => txn.query(stmt)));
  console.log("Applied db/migrations/001_structured_products.sql");

  // 3. Migrate legacy products from cms_documents only if products table is empty
  const countRows = await sql`SELECT COUNT(*)::int AS total FROM products`;
  const existingCount = Number(countRows[0]?.total ?? 0);
  if (existingCount > 0) {
    console.log(
      `products table already has ${existingCount} row(s); skipping initial legacy seed to avoid overwriting admin data.`
    );
    return;
  }

  const liveDoc = existingDocs.find((doc) => doc.doc_key === "live");
  const liveContent =
    liveDoc && typeof liveDoc.content === "string"
      ? JSON.parse(liveDoc.content)
      : liveDoc?.content;

  const sourceProducts = Array.isArray(liveContent?.products)
    ? liveContent.products
    : [];

  if (sourceProducts.length === 0) {
    console.log(
      "No custom cms_documents products found in Neon. Storefront defaults will seed safely on first admin save or catalog load."
    );
    return;
  }

  const nowIso = new Date().toISOString();
  const seenSlugs = new Set();
  const seenSkus = new Set();

  await sql.transaction((txn) => {
    const queries = [txn`SELECT pg_advisory_xact_lock(72819404)`];

    for (let idx = 0; idx < sourceProducts.length; idx += 1) {
      const p = sourceProducts[idx];
      if (!p || typeof p !== "object") continue;

      const id = normalizeSlug(p.id || `product-${idx + 1}`) || `product-${idx + 1}`;
      let slug = normalizeSlug(p.slug || id) || id;
      let slugSuffix = 2;
      while (seenSlugs.has(slug)) {
        slug = `${id}-${slugSuffix}`;
        slugSuffix += 1;
      }
      seenSlugs.add(slug);

      let sku = buildLegacySku(p.sku || id);
      let skuSuffix = 2;
      while (seenSkus.has(sku.toLowerCase())) {
        sku = `${buildLegacySku(id).slice(0, 58)}-${skuSuffix}`;
        skuSuffix += 1;
      }
      seenSkus.add(sku.toLowerCase());

      const nameMs = p.nameMs || p.name?.ms || p.name?.en || "Produk Bylianiesa";
      const nameEn = p.nameEn || p.name?.en || p.name?.ms || "Bylianiesa Product";
      const descMs = p.descriptionMs || p.summary?.ms || p.summary?.en || "";
      const descEn = p.descriptionEn || p.summary?.en || p.summary?.ms || "";
      const categoryId = ["charms", "keychain", "diy-hardware", "custom"].includes(
        p.categoryId || p.category
      )
        ? p.categoryId || p.category
        : "charms";

      const images =
        Array.isArray(p.images) && p.images.length > 0
          ? p.images
          : [
              {
                url: p.image || "/images/products/charms-pack.jpg",
                altMs: p.imageAlt?.ms || nameMs,
                altEn: p.imageAlt?.en || nameEn,
                width: Number(p.imageWidth) || 1200,
                height: Number(p.imageHeight) || 896,
                ...(p.imagePosition ? { position: p.imagePosition } : {}),
              },
            ];

      const editorialMeta = {
        ...(p.launchTag ? { launchTag: p.launchTag } : {}),
        price: p.price || { ms: "Harga di TikTok Live", en: "Live Price on TikTok" },
        unit: p.unit || { ms: "Pilih di TikTok Live", en: "Pick in TikTok Live" },
        details: p.details || { ms: [], en: [] },
        specs: p.specs || {
          material: { ms: "Resin & aloi logam", en: "Resin & metal alloy" },
          minimumOrder: { ms: "1 unit", en: "1 piece" },
          suitableFor: { ms: "Kraf DIY & hadiah", en: "DIY craft & gifts" },
        },
      };

      // Safe explicit mapping: never invent priceSen or stockQuantity
      const priceSen =
        typeof p.priceSen === "number" && Number.isInteger(p.priceSen) && p.priceSen > 0
          ? p.priceSen
          : null;
      const compareAtPriceSen =
        typeof p.compareAtPriceSen === "number" &&
        Number.isInteger(p.compareAtPriceSen) &&
        priceSen !== null &&
        p.compareAtPriceSen > priceSen
          ? p.compareAtPriceSen
          : null;
      const stockQuantity =
        typeof p.stockQuantity === "number" &&
        Number.isInteger(p.stockQuantity) &&
        p.stockQuantity >= 0
          ? p.stockQuantity
          : 0;
      const lowStockThreshold =
        typeof p.lowStockThreshold === "number" &&
        Number.isInteger(p.lowStockThreshold) &&
        p.lowStockThreshold >= 0
          ? p.lowStockThreshold
          : 5;
      const purchaseMode = ["direct_buy", "live_only", "both"].includes(p.purchaseMode)
        ? p.purchaseMode
        : "live_only";
      const status = ["active", "draft", "inactive"].includes(p.status)
        ? p.status
        : "active";

      queries.push(
        txn`
          INSERT INTO products (
            id, slug, sku, name_ms, name_en, description_ms, description_en,
            price_sen, compare_at_price_sen, stock_quantity, low_stock_threshold,
            purchase_mode, status, category_id, featured, sort_order,
            images, editorial_meta, created_at, updated_at
          ) VALUES (
            ${id}, ${slug}, ${sku}, ${nameMs}, ${nameEn}, ${descMs}, ${descEn},
            ${priceSen}, ${compareAtPriceSen}, ${stockQuantity}, ${lowStockThreshold},
            ${purchaseMode}, ${status}, ${categoryId}, ${Boolean(p.featured)}, ${idx},
            ${JSON.stringify(images)}::jsonb, ${JSON.stringify(editorialMeta)}::jsonb,
            ${nowIso}::timestamptz, ${nowIso}::timestamptz
          )
          ON CONFLICT (id) DO NOTHING
        `
      );
    }

    return queries;
  });

  const finalCountRows = await sql`SELECT COUNT(*)::int AS total FROM products`;
  console.log(
    `Migration complete. Verified ${finalCountRows[0]?.total ?? 0} structured product(s) in Neon PostgreSQL.`
  );
}

main().catch((err) => {
  const message =
    err instanceof Error
      ? err.message.replace(/postgres(?:ql)?:\/\/[^\s)"']+/gi, "postgresql://[redacted]")
      : "Unknown error";
  console.error(`Product migration failed: ${message}`);
  process.exit(1);
});
