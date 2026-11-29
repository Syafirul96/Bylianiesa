import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getCachedJson,
  getCatalogCacheVersion,
  setCachedJson,
} from "@/lib/catalogCache";
import {
  parseCatalogSearchParams,
  queryCatalogProducts,
} from "@/lib/catalogQuery";
import { getCatalogCategories } from "@/lib/categoryStorage";
import { getCatalogProducts } from "@/lib/cmsStorage";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsedParams = parseCatalogSearchParams(url.searchParams);
  const hasFilterParams = url.searchParams.toString().length > 0;

  const cacheVer = await getCatalogCacheVersion();
  const queryDigest = crypto
    .createHash("sha256")
    .update(JSON.stringify(parsedParams))
    .digest("hex")
    .slice(0, 16);
  const cacheKey = `bylianiesa:api:products:v${cacheVer}:${queryDigest}`;

  const cached = await getCachedJson<Record<string, unknown>>(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        "X-Catalog-Cache": "HIT",
      },
    });
  }

  const [allActiveProducts, categories] = await Promise.all([
    getCatalogProducts({ includeInactive: false }),
    getCatalogCategories({ includeInactive: false }),
  ]);

  // Preserve full backward compatibility when called without query params
  const effectiveParams = hasFilterParams
    ? parsedParams
    : { ...parsedParams, pageSize: Math.max(parsedParams.pageSize, allActiveProducts.length || 12) };

  const result = queryCatalogProducts(allActiveProducts, effectiveParams, categories);

  const payload = {
    ok: true,
    count: result.items.length,
    products: result.items,
    totalItems: result.totalItems,
    totalPages: result.totalPages,
    page: result.page,
    pageSize: result.pageSize,
    categories,
  };

  await setCachedJson(cacheKey, payload, 60);

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      "X-Catalog-Cache": "MISS",
    },
  });
}
