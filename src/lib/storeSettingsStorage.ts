import { WHATSAPP_URL } from "@/data/content";
import { isMaintenanceModeEnabled } from "@/lib/maintenanceMode";
import { ensureNeonSchema, getNeonConnectionString, parseNeonTimestamp } from "@/lib/neonDb";
import { isAllowedWhatsAppUrl } from "@/lib/publicCmsSanitizer";
import { runUpstashCommand } from "@/lib/upstashClient";

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  whatsappSupportUrl: string;
  businessHoursMs: string;
  businessHoursEn: string;
  maintenanceMode: boolean;
  maintenanceMessageMs: string;
  maintenanceMessageEn: string;
  updatedBy: string;
  updatedAt: string | null;
}

const CACHE_KEY = "bylianiesa:store_settings:v1";
const REDIS_TTL_SECONDS = 30;
const MEMORY_TTL_MS = 10_000;

let memoryCache: { value: StoreSettings; expiresAt: number } | null = null;

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: "Bylianiesa",
  supportEmail: "",
  whatsappSupportUrl: WHATSAPP_URL,
  businessHoursMs: "Setiap hari, 10:00 pagi - 10:00 malam (MYT)",
  businessHoursEn: "Daily, 10:00 AM - 10:00 PM (MYT)",
  maintenanceMode: false,
  maintenanceMessageMs:
    "Laman web Bylianiesa sedang menjalani penyelenggaraan berjadual. Sila kembali sebentar lagi.",
  maintenanceMessageEn:
    "The Bylianiesa storefront is currently undergoing scheduled maintenance. Please check back shortly.",
  updatedBy: "system",
  updatedAt: null,
};

function sanitizeSettingsInput(input: Partial<StoreSettings>): StoreSettings {
  const storeName =
    typeof input.storeName === "string" && input.storeName.trim()
      ? input.storeName.trim().slice(0, 80)
      : DEFAULT_STORE_SETTINGS.storeName;

  const rawEmail = typeof input.supportEmail === "string" ? input.supportEmail.trim().slice(0, 160) : "";
  const supportEmail =
    rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : "";

  const rawWa =
    typeof input.whatsappSupportUrl === "string" ? input.whatsappSupportUrl.trim().slice(0, 260) : "";
  const whatsappSupportUrl =
    rawWa && isAllowedWhatsAppUrl(rawWa)
      ? rawWa
      : DEFAULT_STORE_SETTINGS.whatsappSupportUrl;

  const businessHoursMs =
    typeof input.businessHoursMs === "string" && input.businessHoursMs.trim()
      ? input.businessHoursMs.trim().slice(0, 140)
      : DEFAULT_STORE_SETTINGS.businessHoursMs;

  const businessHoursEn =
    typeof input.businessHoursEn === "string" && input.businessHoursEn.trim()
      ? input.businessHoursEn.trim().slice(0, 140)
      : DEFAULT_STORE_SETTINGS.businessHoursEn;

  const maintenanceMessageMs =
    typeof input.maintenanceMessageMs === "string" && input.maintenanceMessageMs.trim()
      ? input.maintenanceMessageMs.trim().slice(0, 320)
      : DEFAULT_STORE_SETTINGS.maintenanceMessageMs;

  const maintenanceMessageEn =
    typeof input.maintenanceMessageEn === "string" && input.maintenanceMessageEn.trim()
      ? input.maintenanceMessageEn.trim().slice(0, 320)
      : DEFAULT_STORE_SETTINGS.maintenanceMessageEn;

  return {
    storeName,
    supportEmail,
    whatsappSupportUrl,
    businessHoursMs,
    businessHoursEn,
    maintenanceMode: Boolean(input.maintenanceMode),
    maintenanceMessageMs,
    maintenanceMessageEn,
    updatedBy:
      typeof input.updatedBy === "string" && input.updatedBy.trim()
        ? input.updatedBy.trim().slice(0, 80)
        : "system",
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : null,
  };
}

function rowToSettings(row: Record<string, unknown>): StoreSettings {
  return sanitizeSettingsInput({
    storeName: String(row.store_name ?? DEFAULT_STORE_SETTINGS.storeName),
    supportEmail: String(row.support_email ?? ""),
    whatsappSupportUrl: String(
      row.whatsapp_support_url ?? DEFAULT_STORE_SETTINGS.whatsappSupportUrl
    ),
    businessHoursMs: String(
      row.business_hours_ms ?? DEFAULT_STORE_SETTINGS.businessHoursMs
    ),
    businessHoursEn: String(
      row.business_hours_en ?? DEFAULT_STORE_SETTINGS.businessHoursEn
    ),
    maintenanceMode: Boolean(row.maintenance_mode),
    maintenanceMessageMs: String(
      row.maintenance_message_ms ?? DEFAULT_STORE_SETTINGS.maintenanceMessageMs
    ),
    maintenanceMessageEn: String(
      row.maintenance_message_en ?? DEFAULT_STORE_SETTINGS.maintenanceMessageEn
    ),
    updatedBy: String(row.updated_by ?? "system"),
    updatedAt: parseNeonTimestamp(row.updated_at),
  });
}

export function clearStoreSettingsMemoryCache(): void {
  memoryCache = null;
}

export async function getStoreSettings(options?: {
  bypassCache?: boolean;
}): Promise<StoreSettings> {
  const now = Date.now();
  if (!options?.bypassCache && memoryCache && memoryCache.expiresAt > now) {
    return memoryCache.value;
  }

  if (!options?.bypassCache) {
    const cached = await runUpstashCommand<string | null>(["GET", CACHE_KEY], {
      timeoutMs: 1_500,
    });
    if (cached.ok && typeof cached.result === "string" && cached.result.trim()) {
      try {
        const parsed = sanitizeSettingsInput(
          JSON.parse(cached.result) as Partial<StoreSettings>
        );
        memoryCache = { value: parsed, expiresAt: now + MEMORY_TTL_MS };
        return parsed;
      } catch {
        // Ignore malformed cache payload and read primary DB
      }
    }
  }

  const connectionString = getNeonConnectionString();
  if (!connectionString) {
    return { ...DEFAULT_STORE_SETTINGS };
  }

  try {
    const sql = await ensureNeonSchema(connectionString);
    const rows = await sql`
      SELECT
        store_name,
        support_email,
        whatsapp_support_url,
        business_hours_ms,
        business_hours_en,
        maintenance_mode,
        maintenance_message_ms,
        maintenance_message_en,
        updated_by,
        updated_at
      FROM store_settings
      WHERE config_key = 'default'
      LIMIT 1
    `;
    const settings =
      rows.length > 0
        ? rowToSettings(rows[0] as Record<string, unknown>)
        : { ...DEFAULT_STORE_SETTINGS };

    memoryCache = { value: settings, expiresAt: now + MEMORY_TTL_MS };
    void runUpstashCommand(
      ["SET", CACHE_KEY, JSON.stringify(settings), "EX", String(REDIS_TTL_SECONDS)],
      { timeoutMs: 1_500 }
    );
    return settings;
  } catch {
    return memoryCache?.value ?? { ...DEFAULT_STORE_SETTINGS };
  }
}

export async function saveStoreSettings(
  patch: Partial<StoreSettings>,
  actor: string
): Promise<StoreSettings> {
  const connectionString = getNeonConnectionString();
  if (!connectionString) {
    throw new Error("Neon PostgreSQL DATABASE_URL is required to save store settings.");
  }

  const current = await getStoreSettings({ bypassCache: true });
  const merged = sanitizeSettingsInput({
    ...current,
    ...patch,
    updatedBy: actor,
  });

  const sql = await ensureNeonSchema(connectionString);
  const rows = await sql`
    INSERT INTO store_settings (
      config_key,
      store_name,
      support_email,
      whatsapp_support_url,
      business_hours_ms,
      business_hours_en,
      maintenance_mode,
      maintenance_message_ms,
      maintenance_message_en,
      updated_by,
      updated_at
    ) VALUES (
      'default',
      ${merged.storeName},
      ${merged.supportEmail},
      ${merged.whatsappSupportUrl},
      ${merged.businessHoursMs},
      ${merged.businessHoursEn},
      ${merged.maintenanceMode},
      ${merged.maintenanceMessageMs},
      ${merged.maintenanceMessageEn},
      ${actor},
      NOW()
    )
    ON CONFLICT (config_key) DO UPDATE SET
      store_name = EXCLUDED.store_name,
      support_email = EXCLUDED.support_email,
      whatsapp_support_url = EXCLUDED.whatsapp_support_url,
      business_hours_ms = EXCLUDED.business_hours_ms,
      business_hours_en = EXCLUDED.business_hours_en,
      maintenance_mode = EXCLUDED.maintenance_mode,
      maintenance_message_ms = EXCLUDED.maintenance_message_ms,
      maintenance_message_en = EXCLUDED.maintenance_message_en,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW()
    RETURNING
      store_name,
      support_email,
      whatsapp_support_url,
      business_hours_ms,
      business_hours_en,
      maintenance_mode,
      maintenance_message_ms,
      maintenance_message_en,
      updated_by,
      updated_at
  `;

  const saved = rowToSettings(rows[0] as Record<string, unknown>);
  memoryCache = { value: saved, expiresAt: Date.now() + MEMORY_TTL_MS };
  await runUpstashCommand(
    ["SET", CACHE_KEY, JSON.stringify(saved), "EX", String(REDIS_TTL_SECONDS)],
    { timeoutMs: 2_000 }
  );
  return saved;
}

export async function getEffectiveMaintenanceState(): Promise<{
  enabled: boolean;
  source: "env" | "database" | "off";
  messageMs: string;
  messageEn: string;
}> {
  const settings = await getStoreSettings();
  if (isMaintenanceModeEnabled()) {
    return {
      enabled: true,
      source: "env",
      messageMs: settings.maintenanceMessageMs,
      messageEn: settings.maintenanceMessageEn,
    };
  }
  if (settings.maintenanceMode) {
    return {
      enabled: true,
      source: "database",
      messageMs: settings.maintenanceMessageMs,
      messageEn: settings.maintenanceMessageEn,
    };
  }
  return {
    enabled: false,
    source: "off",
    messageMs: settings.maintenanceMessageMs,
    messageEn: settings.maintenanceMessageEn,
  };
}
