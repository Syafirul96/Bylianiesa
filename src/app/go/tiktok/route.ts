import { NextResponse } from "next/server";
import { getCmsContent } from "@/lib/cmsStorage";
import { isAllowedTikTokUrl } from "@/lib/cmsValidation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const cms = await getCmsContent();
  const rawUrl = (cms.links.tiktokUrl || "").trim();

  if (rawUrl && isAllowedTikTokUrl(rawUrl)) {
    return NextResponse.redirect(rawUrl, {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    });
  }

  return NextResponse.redirect(new URL("/contact", req.url), {
    status: 302,
    headers: {
      "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
