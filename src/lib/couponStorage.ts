import {
  COUPON_CODE_RE,
  normalizeCouponCode,
  validateDiscountCodePayload,
  type DiscountCodeRecord,
  type DiscountType,
} from "@/lib/couponEngine";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";

function hydrateCouponRow(row: Record<string, unknown>): DiscountCodeRecord {
  return {
    code: String(row.code),
    descriptionMs: String(row.description_ms || ""),
    descriptionEn: String(row.description_en || ""),
    discountType: row.discount_type as DiscountType,
    discountValue: Number(row.discount_value) || 0,
    minOrderSen: Number(row.min_order_sen) || 0,
    maxDiscountSen:
      typeof row.max_discount_sen === "number" ? row.max_discount_sen : null,
    usageLimit: typeof row.usage_limit === "number" ? row.usage_limit : null,
    usedCount: Number(row.used_count) || 0,
    startsAt: parseNeonTimestamp(row.starts_at),
    endsAt: parseNeonTimestamp(row.ends_at),
    active: Boolean(row.active),
    createdAt: parseNeonTimestamp(row.created_at) ?? new Date().toISOString(),
    updatedAt: parseNeonTimestamp(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function listDiscountCodes(): Promise<DiscountCodeRecord[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT * FROM discount_codes ORDER BY active DESC, created_at DESC
  `) as Record<string, unknown>[];
  return rows.map(hydrateCouponRow);
}

export async function getDiscountCodeByCode(
  rawCode: string
): Promise<DiscountCodeRecord | null> {
  const code = normalizeCouponCode(rawCode);
  if (!COUPON_CODE_RE.test(code)) return null;
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT * FROM discount_codes WHERE code = ${code} LIMIT 1
  `) as Record<string, unknown>[];
  return rows.length > 0 ? hydrateCouponRow(rows[0]) : null;
}

export async function upsertDiscountCode(
  raw: unknown
): Promise<
  | { ok: true; coupon: DiscountCodeRecord }
  | { ok: false; error: string; status: number }
> {
  const validated = validateDiscountCodePayload(raw);
  if (!validated.ok) {
    return { ok: false, error: validated.error, status: 400 };
  }
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const d = validated.data;
  const sql = await ensureNeonSchema(neonUrl);
  await sql`
    INSERT INTO discount_codes (
      code, description_ms, description_en, discount_type, discount_value,
      min_order_sen, max_discount_sen, usage_limit, starts_at, ends_at,
      active, created_at, updated_at
    ) VALUES (
      ${d.code}, ${d.descriptionMs}, ${d.descriptionEn}, ${d.discountType}, ${d.discountValue},
      ${d.minOrderSen}, ${d.maxDiscountSen}, ${d.usageLimit},
      ${d.startsAt}::timestamptz, ${d.endsAt}::timestamptz,
      ${d.active}, NOW(), NOW()
    )
    ON CONFLICT (code) DO UPDATE SET
      description_ms = EXCLUDED.description_ms,
      description_en = EXCLUDED.description_en,
      discount_type = EXCLUDED.discount_type,
      discount_value = EXCLUDED.discount_value,
      min_order_sen = EXCLUDED.min_order_sen,
      max_discount_sen = EXCLUDED.max_discount_sen,
      usage_limit = EXCLUDED.usage_limit,
      starts_at = EXCLUDED.starts_at,
      ends_at = EXCLUDED.ends_at,
      active = EXCLUDED.active,
      updated_at = NOW()
  `;
  const saved = await getDiscountCodeByCode(d.code);
  if (!saved) {
    return { ok: false, error: "Failed to reload saved coupon.", status: 500 };
  }
  return { ok: true, coupon: saved };
}

export async function deleteDiscountCode(
  rawCode: string
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const code = normalizeCouponCode(rawCode);
  if (!COUPON_CODE_RE.test(code)) {
    return { ok: false, error: "Invalid coupon code.", status: 400 };
  }
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return { ok: false, error: "Database unavailable.", status: 503 };
  }
  const sql = await ensureNeonSchema(neonUrl);
  await sql`DELETE FROM discount_codes WHERE code = ${code}`;
  return { ok: true };
}
