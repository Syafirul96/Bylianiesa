import { NextResponse } from "next/server";
import { getCatalogCategories } from "@/lib/categoryStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const categories = await getCatalogCategories({ includeInactive: false });
  return NextResponse.json(
    {
      ok: true,
      count: categories.length,
      categories,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      },
    }
  );
}
