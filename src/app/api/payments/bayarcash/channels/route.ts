import { noStoreJson } from "@/lib/adminAuth";
import { resolveEnabledBayarcashChannels } from "@/lib/bayarcashChannelsServer";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await resolveEnabledBayarcashChannels();
  return noStoreJson(
    {
      ok: true,
      configured: result.configured,
      sandbox: result.sandbox,
      channels: result.channels,
    },
    200
  );
}
