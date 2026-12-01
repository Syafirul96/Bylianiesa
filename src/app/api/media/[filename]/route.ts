import { NextResponse } from "next/server";
import { readUploadedMedia } from "@/lib/cmsStorage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const media = await readUploadedMedia(filename);
  if (!media) {
    return new NextResponse("Not found", { status: 404 });
  }

  const safeHeaderFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "");

  return new NextResponse(new Uint8Array(media.bytes), {
    status: 200,
    headers: {
      "Content-Type": media.mime,
      "Content-Length": String(media.bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": `inline; filename="${safeHeaderFilename}"`,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
