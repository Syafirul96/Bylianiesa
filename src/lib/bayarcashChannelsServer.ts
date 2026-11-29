import {
  APPROVED_BAYARCASH_CHANNEL_IDS,
  fetchMerchantPortalEnabledChannels,
  filterApprovedBayarcashChannels,
  getBayarcashServerConfig,
  type ApprovedBayarcashChannelId,
  type BayarcashChannelInfo,
} from "@/lib/bayarcash";
import { getCachedJson, setCachedJson } from "@/lib/catalogCache";

export interface BayarcashChannelsDiscoveryResult {
  configured: boolean;
  sandbox: boolean;
  channels: BayarcashChannelInfo[];
  source: "bayarcash_portal_api" | "env_allowlist" | "unconfigured";
}

/**
 * Resolves ONLY the Bayarcash payment channels that are BOTH:
 * 1) Merchant-approved by Bylianiesa (FPX Personal Banking = 1, DuitNow Online Banking/Wallets = 5, DuitNow QR = 6)
 * 2) Actually enabled on the configured merchant Bayarcash account.
 * Never returns channels when Bayarcash credentials are not configured on the server.
 */
export async function resolveEnabledBayarcashChannels(): Promise<BayarcashChannelsDiscoveryResult> {
  const config = getBayarcashServerConfig();
  if (!config.configured) {
    return {
      configured: false,
      sandbox: config.sandbox,
      channels: [],
      source: "unconfigured",
    };
  }

  const cacheKey = `bylianiesa:bayarcash:channels:${config.sandbox ? "sb" : "live"}:${config.portalKey.slice(0, 8)}`;
  const cached = await getCachedJson<ApprovedBayarcashChannelId[]>(cacheKey);

  let portalChannels: ApprovedBayarcashChannelId[] | null = Array.isArray(cached)
    ? cached
    : null;

  if (!portalChannels) {
    portalChannels = await fetchMerchantPortalEnabledChannels(config);
    if (portalChannels) {
      await setCachedJson(cacheKey, portalChannels, 300);
    }
  }

  if (portalChannels) {
    // Intersect portal-enabled channels with optional env override (if admin explicitly restricted channels)
    const finalIds = config.envEnabledChannels
      ? portalChannels.filter((id) => config.envEnabledChannels!.includes(id))
      : portalChannels;
    return {
      configured: true,
      sandbox: config.sandbox,
      channels: filterApprovedBayarcashChannels(finalIds),
      source: "bayarcash_portal_api",
    };
  }

  // Fallback only to explicitly configured BAYARCASH_ENABLED_CHANNELS if portal API temporarily unreachable
  if (config.envEnabledChannels) {
    return {
      configured: true,
      sandbox: config.sandbox,
      channels: filterApprovedBayarcashChannels(config.envEnabledChannels),
      source: "env_allowlist",
    };
  }

  // Default to the 3 merchant-approved channels only when credentials are configured
  return {
    configured: true,
    sandbox: config.sandbox,
    channels: filterApprovedBayarcashChannels(APPROVED_BAYARCASH_CHANNEL_IDS),
    source: "env_allowlist",
  };
}
