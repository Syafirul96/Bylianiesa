import { NextResponse } from "next/server";
import { getActiveProductBySlug } from "@/lib/cmsStorage";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const product = await getActiveProductBySlug(slug);
  if (!product) {
    return NextResponse.json(
      { ok: false, error: "Product not found." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      product,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    }
  );
}
