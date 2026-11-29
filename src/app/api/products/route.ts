import { NextResponse } from "next/server";
import { getCatalogProducts } from "@/lib/cmsStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = await getCatalogProducts({ includeInactive: false });
  return NextResponse.json(
    {
      ok: true,
      count: products.length,
      products,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    }
  );
}
