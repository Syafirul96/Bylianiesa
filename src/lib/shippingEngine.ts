import { formatSenToMyr, MAX_PRICE_SEN } from "./productEngine.ts";

export type MalaysiaStateCode =
  | "JHR"
  | "KDH"
  | "KTN"
  | "MLK"
  | "NSN"
  | "PHG"
  | "PNG"
  | "PRK"
  | "PLS"
  | "SGR"
  | "TRG"
  | "KUL"
  | "PJY"
  | "SBH"
  | "SWK"
  | "LBN";

export type ShippingZoneKey = "semenanjung" | "sabah_sarawak" | "custom";

export interface MalaysiaStateInfo {
  code: MalaysiaStateCode;
  nameMs: string;
  nameEn: string;
  region: "semenanjung" | "sabah_sarawak";
}

export const MALAYSIA_STATES: MalaysiaStateInfo[] = [
  { code: "JHR", nameMs: "Johor", nameEn: "Johor", region: "semenanjung" },
  { code: "KDH", nameMs: "Kedah", nameEn: "Kedah", region: "semenanjung" },
  { code: "KTN", nameMs: "Kelantan", nameEn: "Kelantan", region: "semenanjung" },
  { code: "KUL", nameMs: "WP Kuala Lumpur", nameEn: "WP Kuala Lumpur", region: "semenanjung" },
  { code: "MLK", nameMs: "Melaka", nameEn: "Melaka", region: "semenanjung" },
  { code: "NSN", nameMs: "Negeri Sembilan", nameEn: "Negeri Sembilan", region: "semenanjung" },
  { code: "PHG", nameMs: "Pahang", nameEn: "Pahang", region: "semenanjung" },
  { code: "PNG", nameMs: "Pulau Pinang", nameEn: "Penang", region: "semenanjung" },
  { code: "PRK", nameMs: "Perak", nameEn: "Perak", region: "semenanjung" },
  { code: "PLS", nameMs: "Perlis", nameEn: "Perlis", region: "semenanjung" },
  { code: "PJY", nameMs: "WP Putrajaya", nameEn: "WP Putrajaya", region: "semenanjung" },
  { code: "SGR", nameMs: "Selangor", nameEn: "Selangor", region: "semenanjung" },
  { code: "TRG", nameMs: "Terengganu", nameEn: "Terengganu", region: "semenanjung" },
  { code: "SBH", nameMs: "Sabah", nameEn: "Sabah", region: "sabah_sarawak" },
  { code: "SWK", nameMs: "Sarawak", nameEn: "Sarawak", region: "sabah_sarawak" },
  { code: "LBN", nameMs: "WP Labuan", nameEn: "WP Labuan", region: "sabah_sarawak" },
];

export const VALID_MALAYSIA_STATES = new Set<MalaysiaStateCode>(
  MALAYSIA_STATES.map((s) => s.code)
);

export const SEMENANJUNG_STATES: MalaysiaStateCode[] = MALAYSIA_STATES.filter(
  (s) => s.region === "semenanjung"
).map((s) => s.code);

export const SABAH_SARAWAK_STATES: MalaysiaStateCode[] = MALAYSIA_STATES.filter(
  (s) => s.region === "sabah_sarawak"
).map((s) => s.code);

export const MAX_SHIPPING_RATE_SEN = 10_000_000; // RM 100,000.00 ceiling

export interface ShippingRateRule {
  rateId: string;
  zoneId: string;
  nameMs: string;
  nameEn: string;
  rateSen: number;
  freeShippingThresholdSen: number | null;
  minOrderSen: number;
  maxOrderSen: number | null;
  active: boolean;
}

export interface ShippingZone {
  zoneId: string;
  zoneKey: ShippingZoneKey;
  nameMs: string;
  nameEn: string;
  states: MalaysiaStateCode[];
  active: boolean;
  rates: ShippingRateRule[];
}

export interface ShippingConfig {
  zones: ShippingZone[];
  updatedAt: string | null;
}

export interface ShippingQuoteResult {
  zoneId: string;
  zoneNameMs: string;
  zoneNameEn: string;
  rateId: string;
  rateNameMs: string;
  rateNameEn: string;
  stateCode: MalaysiaStateCode;
  postcode: string | null;
  subtotalSen: number;
  baseRateSen: number;
  shippingSen: number;
  freeShippingApplied: boolean;
  freeShippingThresholdSen: number | null;
  amountToFreeShippingSen: number | null;
  totalWithShippingSen: number;
  explanationMs: string;
  explanationEn: string;
}

export type ShippingQuoteErrorCode =
  | "SHIPPING_NOT_CONFIGURED"
  | "UNSUPPORTED_DESTINATION"
  | "INVALID_POSTCODE"
  | "POSTCODE_STATE_MISMATCH"
  | "NO_MATCHING_RATE";

/**
 * Unconfigured baseline shipping settings: defines the two Malaysian zones
 * (Semenanjung Malaysia and Sabah/Sarawak) as inactive with zero invented rates
 * until an administrator configures actual postage rates.
 */
export function buildDefaultUnconfiguredShipping(): ShippingConfig {
  return {
    zones: [
      {
        zoneId: "semenanjung",
        zoneKey: "semenanjung",
        nameMs: "Semenanjung Malaysia",
        nameEn: "Peninsular Malaysia",
        states: [...SEMENANJUNG_STATES],
        active: false,
        rates: [],
      },
      {
        zoneId: "sabah-sarawak",
        zoneKey: "sabah_sarawak",
        nameMs: "Sabah & Sarawak",
        nameEn: "Sabah & Sarawak",
        states: [...SABAH_SARAWAK_STATES],
        active: false,
        rates: [],
      },
    ],
    updatedAt: null,
  };
}

/**
 * Resolves a valid Malaysian 5-digit postcode to its canonical Malaysian state code.
 * Returns null for invalid or non-Malaysian postcodes (such as 00000, 92000, 99999).
 */
export function resolveStateFromMalaysiaPostcode(
  rawPostcode: string
): MalaysiaStateCode | null {
  const clean = rawPostcode.trim();
  if (!/^\d{5}$/.test(clean)) return null;
  const num = Number.parseInt(clean, 10);

  if (num >= 1000 && num <= 2999) return "PLS";
  if (num >= 5000 && num <= 9999) return "KDH";
  if (num >= 10000 && num <= 14999) return "PNG";
  if (num >= 15000 && num <= 18999) return "KTN";
  if (num >= 20000 && num <= 24999) return "TRG";
  if (num >= 25000 && num <= 28999) return "PHG";
  if (num >= 30000 && num <= 36999) return "PRK";
  if (num >= 39000 && num <= 39999) return "PHG"; // Cameron Highlands
  if (num >= 40000 && num <= 48999) return "SGR";
  if (num >= 49000 && num <= 49999) return "PHG"; // Fraser's Hill
  if (num >= 50000 && num <= 60000) return "KUL";
  if (num >= 62000 && num <= 62999) return "PJY";
  if (num >= 63000 && num <= 68199) return "SGR";
  if (num >= 69000 && num <= 69999) return "PHG"; // Genting Highlands
  if (num >= 70000 && num <= 73999) return "NSN";
  if (num >= 75000 && num <= 78999) return "MLK";
  if (num >= 79000 && num <= 86999) return "JHR";
  if (num >= 87000 && num <= 87999) return "LBN";
  if (num >= 88000 && num <= 91999) return "SBH";
  if (num >= 93000 && num <= 98859) return "SWK";

  return null;
}

export function normalizeStateCode(raw: string | undefined | null): MalaysiaStateCode | null {
  if (!raw || typeof raw !== "string") return null;
  const upper = raw.trim().toUpperCase();
  if (VALID_MALAYSIA_STATES.has(upper as MalaysiaStateCode)) {
    return upper as MalaysiaStateCode;
  }
  const lower = raw.trim().toLowerCase();
  const match = MALAYSIA_STATES.find(
    (s) =>
      s.nameMs.toLowerCase() === lower ||
      s.nameEn.toLowerCase() === lower ||
      s.nameEn.toLowerCase().replace(/^wp\s+/, "") === lower
  );
  return match?.code ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeIdentifier(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

/**
 * Strictly validates an entire admin shipping configuration:
 * - Unique zone IDs and rate IDs
 * - Valid Malaysian state codes
 * - No conflicting state assignment across active zones
 * - Non-negative integer sen rates
 * - No overlapping order-value brackets within the same zone
 */
export function validateShippingConfig(
  input: unknown
): { ok: true; config: ShippingConfig } | { ok: false; error: string } {
  const rawZones =
    isRecord(input) && Array.isArray(input.zones)
      ? input.zones
      : Array.isArray(input)
        ? input
        : null;

  if (!rawZones) {
    return { ok: false, error: "Shipping configuration must contain a zones array." };
  }
  if (rawZones.length > 20) {
    return { ok: false, error: "Maximum 20 shipping zones are allowed." };
  }

  const seenZoneIds = new Set<string>();
  const seenRateIds = new Set<string>();
  const activeStateOwners = new Map<MalaysiaStateCode, string>();
  const zones: ShippingZone[] = [];

  for (let zIdx = 0; zIdx < rawZones.length; zIdx += 1) {
    const rawZone = rawZones[zIdx];
    if (!isRecord(rawZone)) {
      return { ok: false, error: `Shipping zone #${zIdx + 1} must be an object.` };
    }

    const zoneId = sanitizeIdentifier(rawZone.zoneId, `zone-${zIdx + 1}`);
    if (seenZoneIds.has(zoneId)) {
      return { ok: false, error: `Duplicate shipping zone ID "${zoneId}".` };
    }
    seenZoneIds.add(zoneId);

    const nameEn =
      typeof rawZone.nameEn === "string" ? rawZone.nameEn.trim().slice(0, 120) : "";
    const nameMs =
      typeof rawZone.nameMs === "string" ? rawZone.nameMs.trim().slice(0, 120) : "";
    const resolvedNameEn = nameEn || nameMs;
    const resolvedNameMs = nameMs || nameEn;
    if (!resolvedNameEn) {
      return {
        ok: false,
        error: `Shipping zone #${zIdx + 1} requires a zone name.`,
      };
    }

    const zoneKey: ShippingZoneKey =
      rawZone.zoneKey === "semenanjung" ||
      rawZone.zoneKey === "sabah_sarawak" ||
      rawZone.zoneKey === "custom"
        ? rawZone.zoneKey
        : "custom";

    if (!Array.isArray(rawZone.states) || rawZone.states.length === 0) {
      return {
        ok: false,
        error: `Shipping zone "${resolvedNameEn}" must include at least one Malaysian state.`,
      };
    }

    const states: MalaysiaStateCode[] = [];
    const seenZoneStates = new Set<MalaysiaStateCode>();
    for (const rawState of rawZone.states) {
      const code = normalizeStateCode(typeof rawState === "string" ? rawState : null);
      if (!code) {
        return {
          ok: false,
          error: `Unsupported state "${String(rawState)}" in shipping zone "${resolvedNameEn}".`,
        };
      }
      if (!seenZoneStates.has(code)) {
        seenZoneStates.add(code);
        states.push(code);
      }
    }

    const active = Boolean(rawZone.active);
    if (active) {
      for (const state of states) {
        const existingOwner = activeStateOwners.get(state);
        if (existingOwner) {
          return {
            ok: false,
            error: `Conflicting shipping zones: state "${state}" is assigned to both active zone "${existingOwner}" and "${resolvedNameEn}".`,
          };
        }
        activeStateOwners.set(state, resolvedNameEn);
      }
    }

    const rawRates = Array.isArray(rawZone.rates) ? rawZone.rates : [];
    if (rawRates.length > 20) {
      return {
        ok: false,
        error: `Maximum 20 rates are allowed per shipping zone ("${resolvedNameEn}").`,
      };
    }

    const rates: ShippingRateRule[] = [];
    for (let rIdx = 0; rIdx < rawRates.length; rIdx += 1) {
      const rawRate = rawRates[rIdx];
      if (!isRecord(rawRate)) {
        return {
          ok: false,
          error: `Shipping rate #${rIdx + 1} in "${resolvedNameEn}" must be an object.`,
        };
      }

      const rateId = sanitizeIdentifier(rawRate.rateId, `${zoneId}-rate-${rIdx + 1}`);
      if (seenRateIds.has(rateId)) {
        return { ok: false, error: `Duplicate shipping rate ID "${rateId}".` };
      }
      seenRateIds.add(rateId);

      const rNameEn =
        typeof rawRate.nameEn === "string" ? rawRate.nameEn.trim().slice(0, 120) : "";
      const rNameMs =
        typeof rawRate.nameMs === "string" ? rawRate.nameMs.trim().slice(0, 120) : "";
      const resolvedRNameEn = rNameEn || rNameMs;
      const resolvedRNameMs = rNameMs || rNameEn;
      if (!resolvedRNameEn) {
        return {
          ok: false,
          error: `Shipping rate #${rIdx + 1} in "${resolvedNameEn}" requires a rate name.`,
        };
      }

      const rateSen = rawRate.rateSen;
      if (
        typeof rateSen !== "number" ||
        !Number.isInteger(rateSen) ||
        rateSen < 0 ||
        rateSen > MAX_SHIPPING_RATE_SEN
      ) {
        return {
          ok: false,
          error: `Shipping rate "${resolvedRNameEn}" must have a non-negative integer MYR sen price.`,
        };
      }

      let freeShippingThresholdSen: number | null = null;
      if (
        rawRate.freeShippingThresholdSen !== undefined &&
        rawRate.freeShippingThresholdSen !== null &&
        rawRate.freeShippingThresholdSen !== ""
      ) {
        const thresh = rawRate.freeShippingThresholdSen;
        if (
          typeof thresh !== "number" ||
          !Number.isInteger(thresh) ||
          thresh <= 0 ||
          thresh > MAX_PRICE_SEN
        ) {
          return {
            ok: false,
            error: `Free-shipping threshold for "${resolvedRNameEn}" must be a positive integer MYR sen amount.`,
          };
        }
        freeShippingThresholdSen = thresh;
      }

      const minOrderSen =
        rawRate.minOrderSen === undefined || rawRate.minOrderSen === null
          ? 0
          : rawRate.minOrderSen;
      if (
        typeof minOrderSen !== "number" ||
        !Number.isInteger(minOrderSen) ||
        minOrderSen < 0 ||
        minOrderSen > MAX_PRICE_SEN
      ) {
        return {
          ok: false,
          error: `Minimum order value for "${resolvedRNameEn}" must be a non-negative integer sen value.`,
        };
      }

      let maxOrderSen: number | null = null;
      if (
        rawRate.maxOrderSen !== undefined &&
        rawRate.maxOrderSen !== null &&
        rawRate.maxOrderSen !== ""
      ) {
        const maxVal = rawRate.maxOrderSen;
        if (
          typeof maxVal !== "number" ||
          !Number.isInteger(maxVal) ||
          maxVal < minOrderSen ||
          maxVal > MAX_PRICE_SEN
        ) {
          return {
            ok: false,
            error: `Maximum order value for "${resolvedRNameEn}" must be greater than or equal to minimum order value.`,
          };
        }
        maxOrderSen = maxVal;
      }

      rates.push({
        rateId,
        zoneId,
        nameMs: resolvedRNameMs,
        nameEn: resolvedRNameEn,
        rateSen,
        freeShippingThresholdSen,
        minOrderSen,
        maxOrderSen,
        active: rawRate.active !== false,
      });
    }

    // Check overlapping order-value ranges among active rates within the same zone
    const activeRates = rates
      .filter((r) => r.active)
      .sort((a, b) => a.minOrderSen - b.minOrderSen);
    for (let i = 1; i < activeRates.length; i += 1) {
      const prev = activeRates[i - 1];
      const curr = activeRates[i];
      const prevEnd = prev.maxOrderSen ?? Number.MAX_SAFE_INTEGER;
      if (curr.minOrderSen <= prevEnd) {
        return {
          ok: false,
          error: `Overlapping active shipping rate brackets in "${resolvedNameEn}": "${prev.nameEn}" and "${curr.nameEn}".`,
        };
      }
    }

    if (active && activeRates.length === 0) {
      return {
        ok: false,
        error: `Active shipping zone "${resolvedNameEn}" must have at least one active shipping rate.`,
      };
    }

    zones.push({
      zoneId,
      zoneKey,
      nameMs: resolvedNameMs,
      nameEn: resolvedNameEn,
      states,
      active,
      rates,
    });
  }

  return {
    ok: true,
    config: {
      zones,
      updatedAt:
        isRecord(input) && typeof input.updatedAt === "string"
          ? input.updatedAt
          : null,
    },
  };
}

export function isShippingConfigured(config: ShippingConfig): boolean {
  return config.zones.some(
    (zone) => zone.active && zone.rates.some((rate) => rate.active)
  );
}

/**
 * Resolves destination state/postcode and computes an authoritative integer MYR sen
 * shipping quote against admin-configured zones and rates.
 */
export function calculateShippingQuote(params: {
  config: ShippingConfig;
  state?: string | null;
  postcode?: string | null;
  subtotalSen: number;
}):
  | { ok: true; quote: ShippingQuoteResult }
  | { ok: false; code: ShippingQuoteErrorCode; messageMs: string; messageEn: string } {
  const { config, subtotalSen } = params;

  if (!Number.isInteger(subtotalSen) || subtotalSen < 0) {
    return {
      ok: false,
      code: "NO_MATCHING_RATE",
      messageMs: "Jumlah troli tidak sah untuk pengiraan penghantaran.",
      messageEn: "Invalid cart subtotal for shipping calculation.",
    };
  }

  if (!isShippingConfigured(config)) {
    return {
      ok: false,
      code: "SHIPPING_NOT_CONFIGURED",
      messageMs:
        "Kadar penghantaran belum ditetapkan oleh admin. Sila hubungi kami atau semak semula sebentar lagi.",
      messageEn:
        "Shipping rates have not been configured by the store admin yet. Please check back soon or contact us.",
    };
  }

  const rawPostcode = typeof params.postcode === "string" ? params.postcode.trim() : "";
  const rawState = typeof params.state === "string" ? params.state.trim() : "";

  let resolvedState: MalaysiaStateCode | null = null;
  let validatedPostcode: string | null = null;

  if (rawPostcode) {
    const postcodeState = resolveStateFromMalaysiaPostcode(rawPostcode);
    if (!postcodeState) {
      return {
        ok: false,
        code: "INVALID_POSTCODE",
        messageMs:
          "Poskod tidak sah atau di luar kawasan penghantaran Malaysia (5 digit, contoh: 43000 atau 88000).",
        messageEn:
          "Invalid or unsupported Malaysian postcode (enter a valid 5-digit postcode, e.g. 43000 or 88000).",
      };
    }
    validatedPostcode = rawPostcode;
    resolvedState = postcodeState;

    if (rawState) {
      const explicitState = normalizeStateCode(rawState);
      if (!explicitState) {
        return {
          ok: false,
          code: "UNSUPPORTED_DESTINATION",
          messageMs: "Negeri destinasi tidak disokong.",
          messageEn: "Destination state is not supported.",
        };
      }
      if (explicitState !== postcodeState) {
        return {
          ok: false,
          code: "POSTCODE_STATE_MISMATCH",
          messageMs: `Poskod ${rawPostcode} tidak sepadan dengan negeri yang dipilih.`,
          messageEn: `Postcode ${rawPostcode} does not match the selected state.`,
        };
      }
    }
  } else if (rawState) {
    resolvedState = normalizeStateCode(rawState);
    if (!resolvedState) {
      return {
        ok: false,
        code: "UNSUPPORTED_DESTINATION",
        messageMs: "Negeri destinasi tidak disokong untuk penghantaran.",
        messageEn: "Destination state is not supported for shipping.",
      };
    }
  } else {
    return {
      ok: false,
      code: "UNSUPPORTED_DESTINATION",
      messageMs: "Sila pilih negeri atau masukkan poskod Malaysia.",
      messageEn: "Please select a Malaysian state or enter a valid postcode.",
    };
  }

  const matchedZone = config.zones.find(
    (zone) => zone.active && zone.states.includes(resolvedState!)
  );

  if (!matchedZone) {
    return {
      ok: false,
      code: "UNSUPPORTED_DESTINATION",
      messageMs: "Penghantaran ke destinasi ini belum diaktifkan.",
      messageEn: "Shipping to this destination is currently unavailable.",
    };
  }

  const matchedRate = matchedZone.rates.find((rate) => {
    if (!rate.active) return false;
    if (subtotalSen < rate.minOrderSen) return false;
    if (rate.maxOrderSen !== null && subtotalSen > rate.maxOrderSen) return false;
    return true;
  });

  if (!matchedRate) {
    return {
      ok: false,
      code: "NO_MATCHING_RATE",
      messageMs: `Tiada kadar penghantaran aktif untuk jumlah pesanan ini di ${matchedZone.nameMs}.`,
      messageEn: `No active shipping rate applies to this order total in ${matchedZone.nameEn}.`,
    };
  }

  const threshold = matchedRate.freeShippingThresholdSen;
  const freeShippingApplied =
    threshold !== null && subtotalSen >= threshold;
  const shippingSen = freeShippingApplied ? 0 : matchedRate.rateSen;
  const amountToFreeShippingSen =
    threshold !== null && !freeShippingApplied
      ? Math.max(0, threshold - subtotalSen)
      : null;

  const explanationMs = freeShippingApplied
    ? `Penghantaran percuma layak untuk ${matchedZone.nameMs} (pesanan ${formatSenToMyr(threshold!)} ke atas).`
    : amountToFreeShippingSen !== null && amountToFreeShippingSen > 0
      ? `${matchedRate.nameMs} (${matchedZone.nameMs}): ${formatSenToMyr(shippingSen)}. Tambah ${formatSenToMyr(amountToFreeShippingSen)} lagi untuk penghantaran percuma.`
      : `${matchedRate.nameMs} (${matchedZone.nameMs}): ${formatSenToMyr(shippingSen)}.`;

  const explanationEn = freeShippingApplied
    ? `Free shipping unlocked for ${matchedZone.nameEn} (orders ${formatSenToMyr(threshold!)} and above).`
    : amountToFreeShippingSen !== null && amountToFreeShippingSen > 0
      ? `${matchedRate.nameEn} (${matchedZone.nameEn}): ${formatSenToMyr(shippingSen)}. Add ${formatSenToMyr(amountToFreeShippingSen)} more for free shipping.`
      : `${matchedRate.nameEn} (${matchedZone.nameEn}): ${formatSenToMyr(shippingSen)}.`;

  return {
    ok: true,
    quote: {
      zoneId: matchedZone.zoneId,
      zoneNameMs: matchedZone.nameMs,
      zoneNameEn: matchedZone.nameEn,
      rateId: matchedRate.rateId,
      rateNameMs: matchedRate.nameMs,
      rateNameEn: matchedRate.nameEn,
      stateCode: resolvedState,
      postcode: validatedPostcode,
      subtotalSen,
      baseRateSen: matchedRate.rateSen,
      shippingSen,
      freeShippingApplied,
      freeShippingThresholdSen: threshold,
      amountToFreeShippingSen,
      totalWithShippingSen: subtotalSen + shippingSen,
      explanationMs,
      explanationEn,
    },
  };
}
