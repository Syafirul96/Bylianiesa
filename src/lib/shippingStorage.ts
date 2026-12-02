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
import {
  getUpstashCredentials,
  runUpstashCommand,
} from "@/lib/upstashClient";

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

async function kvExec(command: Array<string | number>): Promise<unknown> {
  const res = await runUpstashCommand(command, { timeoutMs: KV_TIMEOUT_MS });
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res.result ?? null;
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
  const kv = getUpstashCredentials();

  if (neonUrl && kv && !options?.preferPrimary) {
    try {
      const cached = await kvExec(["GET", KV_SHIPPING_KEY]);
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
          await kvExec([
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
  const kv = getUpstashCredentials();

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
        await kvExec(["SET", KV_SHIPPING_KEY, JSON.stringify(configToSave)]);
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
      await kvExec(["SET", KV_SHIPPING_KEY, JSON.stringify(configToSave)]);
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
