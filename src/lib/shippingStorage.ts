import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import {
  ensureNeonSchema,
  formatSafeNeonError,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import {
  buildDefaultUnconfiguredShipping,
  validateShippingConfig,
  type MalaysiaStateCode,
  type ShippingConfig,
  type ShippingRateRule,
  type ShippingZone,
  type ShippingZoneKey,
} from "@/lib/shippingEngine";

const DATA_DIR = path.join(process.cwd(), "data");
const SHIPPING_FILE_PATH = path.join(DATA_DIR, "shipping-config.json");
const KV_SHIPPING_KEY = "bylianiesa:shipping:config:v1";
const KV_TIMEOUT_MS = 4000;

interface ZoneRow {
  zone_id: string;
  zone_key: ShippingZoneKey;
  name_ms: string;
  name_en: string;
  states: unknown;
  active: boolean;
  sort_order: number;
  updated_at: unknown;
}

interface RateRow {
  rate_id: string;
  zone_id: string;
  name_ms: string;
  name_en: string;
  rate_sen: number;
  free_shipping_threshold_sen: number | null;
  min_order_sen: number;
  max_order_sen: number | null;
  active: boolean;
  sort_order: number;
}

function cleanEnvValue(raw: string | undefined, keyName: string): string {
  let value = (raw || "").trim();
  if (!value) return "";
  const keyPrefixRe = new RegExp(`^${keyName}\\s*=\\s*`, "i");
  if (keyPrefixRe.test(value)) {
    value = value.replace(keyPrefixRe, "").trim();
  }
  return value.replace(/^["']+|["']+$/g, "").replace(/[\r\n]+/g, "").trim();
}

function resolveUpstashRest(): { url: string; token: string } | null {
  const candidates = [
    {
      url: cleanEnvValue(process.env.UPSTASH_REDIS_REST_URL, "UPSTASH_REDIS_REST_URL").replace(
        /\/+$/,
        ""
      ),
      token: cleanEnvValue(
        process.env.UPSTASH_REDIS_REST_TOKEN,
        "UPSTASH_REDIS_REST_TOKEN"
      )
        .replace(/^Bearer\s+/i, "")
        .replace(/\s+/g, ""),
    },
    {
      url: cleanEnvValue(
        process.env.BYLIANIESA_KV_REST_API_URL,
        "BYLIANIESA_KV_REST_API_URL"
      ).replace(/\/+$/, ""),
      token: cleanEnvValue(
        process.env.BYLIANIESA_KV_REST_API_TOKEN,
        "BYLIANIESA_KV_REST_API_TOKEN"
      )
        .replace(/^Bearer\s+/i, "")
        .replace(/\s+/g, ""),
    },
    {
      url: cleanEnvValue(process.env.KV_REST_API_URL, "KV_REST_API_URL").replace(
        /\/+$/,
        ""
      ),
      token: cleanEnvValue(process.env.KV_REST_API_TOKEN, "KV_REST_API_TOKEN")
        .replace(/^Bearer\s+/i, "")
        .replace(/\s+/g, ""),
    },
  ];
  for (const item of candidates) {
    if (!item.url || !item.token) continue;
    try {
      const u = new URL(item.url);
      if (
        u.protocol === "https:" ||
        (u.protocol === "http:" &&
          (u.hostname === "127.0.0.1" || u.hostname === "localhost"))
      ) {
        return item;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function kvExec(
  kv: { url: string; token: string },
  command: string[]
): Promise<unknown> {
  const res = await fetch(kv.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${kv.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(KV_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`KV error ${res.status}`);
  const payload = (await res.json()) as { result?: unknown; error?: string };
  if (payload.error) throw new Error(payload.error);
  return payload.result ?? null;
}

function parseStates(raw: unknown): MalaysiaStateCode[] {
  const parsed = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
  return Array.isArray(parsed)
    ? parsed.filter((s): s is MalaysiaStateCode => typeof s === "string")
    : [];
}

async function readShippingFromNeon(
  neonUrl: string
): Promise<{ found: true; config: ShippingConfig } | { found: false }> {
  const sql = await ensureNeonSchema(neonUrl);
  const [zoneRows, rateRows] = (await Promise.all([
    sql`
      SELECT zone_id, zone_key, name_ms, name_en, states, active, sort_order, updated_at
      FROM shipping_zones
      ORDER BY sort_order ASC, created_at ASC
    `,
    sql`
      SELECT rate_id, zone_id, name_ms, name_en, rate_sen, free_shipping_threshold_sen,
             min_order_sen, max_order_sen, active, sort_order
      FROM shipping_rates
      ORDER BY sort_order ASC, min_order_sen ASC, created_at ASC
    `,
  ])) as [ZoneRow[], RateRow[]];

  if (zoneRows.length === 0) {
    return { found: false };
  }

  const ratesByZone = new Map<string, ShippingRateRule[]>();
  for (const r of rateRows) {
    const list = ratesByZone.get(r.zone_id) ?? [];
    list.push({
      rateId: r.rate_id,
      zoneId: r.zone_id,
      nameMs: r.name_ms,
      nameEn: r.name_en,
      rateSen: Number(r.rate_sen) || 0,
      freeShippingThresholdSen:
        typeof r.free_shipping_threshold_sen === "number"
          ? r.free_shipping_threshold_sen
          : null,
      minOrderSen: Number(r.min_order_sen) || 0,
      maxOrderSen:
        typeof r.max_order_sen === "number" ? r.max_order_sen : null,
      active: Boolean(r.active),
    });
    ratesByZone.set(r.zone_id, list);
  }

  let latestUpdated: string | null = null;
  const zones: ShippingZone[] = zoneRows.map((z) => {
    const ts = parseNeonTimestamp(z.updated_at);
    if (ts && (!latestUpdated || ts > latestUpdated)) {
      latestUpdated = ts;
    }
    return {
      zoneId: z.zone_id,
      zoneKey: z.zone_key,
      nameMs: z.name_ms,
      nameEn: z.name_en,
      states: parseStates(z.states),
      active: Boolean(z.active),
      rates: ratesByZone.get(z.zone_id) ?? [],
    };
  });

  return {
    found: true,
    config: {
      zones,
      updatedAt: latestUpdated,
    },
  };
}

export async function getShippingConfig(options?: {
  preferPrimary?: boolean;
}): Promise<ShippingConfig> {
  const neonUrl = getNeonConnectionString();
  const kv = resolveUpstashRest();

  if (neonUrl && kv && !options?.preferPrimary) {
    try {
      const cached = await kvExec(kv, ["GET", KV_SHIPPING_KEY]);
      if (typeof cached === "string" && cached.trim()) {
        const parsed = validateShippingConfig(JSON.parse(cached));
        if (parsed.ok) {
          return parsed.config;
        }
      }
    } catch {
      // Fall back cleanly to Neon primary.
    }
  }

  if (neonUrl) {
    try {
      const neonRes = await readShippingFromNeon(neonUrl);
      if (neonRes.found) {
        if (kv && !options?.preferPrimary) {
          await kvExec(kv, [
            "SET",
            KV_SHIPPING_KEY,
            JSON.stringify(neonRes.config),
          ]).catch(() => {
            // Non-fatal cache backfill error.
          });
        }
        return neonRes.config;
      }
      return buildDefaultUnconfiguredShipping();
    } catch (err) {
      console.error("Neon shipping read fallback:", formatSafeNeonError(err));
    }
  }

  try {
    const raw = await fs.readFile(SHIPPING_FILE_PATH, "utf8");
    const parsed = validateShippingConfig(JSON.parse(raw));
    if (parsed.ok) {
      return parsed.config;
    }
  } catch {
    // Return unconfigured baseline.
  }

  return buildDefaultUnconfiguredShipping();
}

export async function saveShippingConfig(
  input: unknown
): Promise<
  | { ok: true; config: ShippingConfig; syncWarning?: string }
  | { ok: false; status: number; error: string }
> {
  const validated = validateShippingConfig(input);
  if (!validated.ok) {
    return { ok: false, status: 400, error: validated.error };
  }

  const nowIso = new Date().toISOString();
  const configToSave: ShippingConfig = {
    ...validated.config,
    updatedAt: nowIso,
  };

  const neonUrl = getNeonConnectionString();
  const kv = resolveUpstashRest();

  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      await sql.transaction((txn) => {
        const queries = [
          txn`SELECT pg_advisory_xact_lock(72819405)`,
          txn`DELETE FROM shipping_rates`,
          txn`DELETE FROM shipping_zones`,
        ];

        for (let zIdx = 0; zIdx < configToSave.zones.length; zIdx += 1) {
          const z = configToSave.zones[zIdx];
          queries.push(
            txn`
              INSERT INTO shipping_zones (
                zone_id, zone_key, name_ms, name_en, states, active, sort_order,
                created_at, updated_at
              ) VALUES (
                ${z.zoneId}, ${z.zoneKey}, ${z.nameMs}, ${z.nameEn},
                ${JSON.stringify(z.states)}::jsonb, ${z.active}, ${zIdx},
                ${nowIso}::timestamptz, ${nowIso}::timestamptz
              )
            `
          );

          for (let rIdx = 0; rIdx < z.rates.length; rIdx += 1) {
            const r = z.rates[rIdx];
            queries.push(
              txn`
                INSERT INTO shipping_rates (
                  rate_id, zone_id, name_ms, name_en, rate_sen,
                  free_shipping_threshold_sen, min_order_sen, max_order_sen,
                  active, sort_order, created_at, updated_at
                ) VALUES (
                  ${r.rateId}, ${z.zoneId}, ${r.nameMs}, ${r.nameEn}, ${r.rateSen},
                  ${r.freeShippingThresholdSen}, ${r.minOrderSen}, ${r.maxOrderSen},
                  ${r.active}, ${rIdx}, ${nowIso}::timestamptz, ${nowIso}::timestamptz
                )
              `
            );
          }
        }
        return queries;
      });
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Failed to save shipping settings to Neon PostgreSQL: ${formatSafeNeonError(err)}`,
      };
    }

    let syncWarning: string | undefined;
    if (kv) {
      try {
        await kvExec(kv, ["SET", KV_SHIPPING_KEY, JSON.stringify(configToSave)]);
      } catch {
        syncWarning = "Saved to Neon PostgreSQL, but Upstash Redis shipping cache refresh failed.";
      }
    }

    return {
      ok: true,
      config: configToSave,
      ...(syncWarning ? { syncWarning } : {}),
    };
  }

  if (kv) {
    try {
      await kvExec(kv, ["SET", KV_SHIPPING_KEY, JSON.stringify(configToSave)]);
      return { ok: true, config: configToSave };
    } catch {
      return {
        ok: false,
        status: 500,
        error: "Failed to save shipping settings to Upstash Redis.",
      };
    }
  }

  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${SHIPPING_FILE_PATH}.${crypto.randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(configToSave, null, 2), "utf8");
    await fs.rename(tmp, SHIPPING_FILE_PATH);
    return { ok: true, config: configToSave };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      return {
        ok: false,
        status: 503,
        error: "Server filesystem is read-only. Configure DATABASE_URL (Neon PostgreSQL).",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Failed to save shipping settings locally.",
    };
  }
}
