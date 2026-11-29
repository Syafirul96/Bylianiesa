export type DiscountType = "percentage" | "fixed_sen";

export interface DiscountCodeRecord {
  code: string;
  descriptionMs: string;
  descriptionEn: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderSen: number;
  maxDiscountSen: number | null;
  usageLimit: number | null;
  usedCount: number;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CouponEvaluationSuccess {
  ok: true;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  discountSen: number;
  discountedSubtotalSen: number;
  descriptionMs: string;
  descriptionEn: string;
}

export interface CouponEvaluationFailure {
  ok: false;
  code:
    | "INVALID_CODE"
    | "NOT_FOUND"
    | "INACTIVE"
    | "NOT_STARTED"
    | "EXPIRED"
    | "USAGE_EXCEEDED"
    | "MIN_ORDER_NOT_MET";
  messageMs: string;
  messageEn: string;
}

export type CouponEvaluationResult =
  | CouponEvaluationSuccess
  | CouponEvaluationFailure;

export const COUPON_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

export function normalizeCouponCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function validateDiscountCodePayload(
  raw: unknown
):
  | {
      ok: true;
      data: {
        code: string;
        descriptionMs: string;
        descriptionEn: string;
        discountType: DiscountType;
        discountValue: number;
        minOrderSen: number;
        maxDiscountSen: number | null;
        usageLimit: number | null;
        startsAt: string | null;
        endsAt: string | null;
        active: boolean;
      };
    }
  | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Invalid discount code payload." };
  }
  const rec = raw as Record<string, unknown>;
  const code = normalizeCouponCode(rec.code);
  if (!COUPON_CODE_RE.test(code)) {
    return {
      ok: false,
      error:
        "Coupon code must be 3 to 32 uppercase letters, numbers, hyphens, or underscores.",
    };
  }

  const discountType =
    rec.discountType === "percentage" || rec.discountType === "fixed_sen"
      ? rec.discountType
      : null;
  if (!discountType) {
    return {
      ok: false,
      error: "discountType must be 'percentage' or 'fixed_sen'.",
    };
  }

  const discountValue = Number(rec.discountValue);
  if (!Number.isInteger(discountValue)) {
    return { ok: false, error: "discountValue must be a whole integer." };
  }
  if (discountType === "percentage" && (discountValue < 1 || discountValue > 90)) {
    return {
      ok: false,
      error: "Percentage discount must be between 1% and 90%.",
    };
  }
  if (
    discountType === "fixed_sen" &&
    (discountValue < 1 || discountValue > 10_000_000)
  ) {
    return {
      ok: false,
      error: "Fixed MYR discount must be greater than RM0.00.",
    };
  }

  const minOrderSen =
    rec.minOrderSen === undefined || rec.minOrderSen === null
      ? 0
      : Number(rec.minOrderSen);
  if (
    !Number.isInteger(minOrderSen) ||
    minOrderSen < 0 ||
    minOrderSen > 100_000_000
  ) {
    return { ok: false, error: "Minimum order amount must be >= 0 sen." };
  }

  let maxDiscountSen: number | null = null;
  if (
    rec.maxDiscountSen !== undefined &&
    rec.maxDiscountSen !== null &&
    rec.maxDiscountSen !== ""
  ) {
    const val = Number(rec.maxDiscountSen);
    if (!Number.isInteger(val) || val <= 0 || val > 100_000_000) {
      return { ok: false, error: "Maximum discount cap must be > 0 sen." };
    }
    maxDiscountSen = val;
  }

  let usageLimit: number | null = null;
  if (
    rec.usageLimit !== undefined &&
    rec.usageLimit !== null &&
    rec.usageLimit !== ""
  ) {
    const val = Number(rec.usageLimit);
    if (!Number.isInteger(val) || val < 1 || val > 1_000_000) {
      return { ok: false, error: "Usage limit must be at least 1." };
    }
    usageLimit = val;
  }

  const parseIso = (val: unknown): string | null | "invalid" => {
    if (val === undefined || val === null || val === "") return null;
    if (typeof val !== "string") return "invalid";
    const ms = Date.parse(val);
    if (Number.isNaN(ms)) return "invalid";
    return new Date(ms).toISOString();
  };

  const startsAt = parseIso(rec.startsAt);
  const endsAt = parseIso(rec.endsAt);
  if (startsAt === "invalid" || endsAt === "invalid") {
    return { ok: false, error: "Invalid start or end date format." };
  }
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    return { ok: false, error: "End date must be after start date." };
  }

  const cleanText = (val: unknown) =>
    typeof val === "string"
      ? val.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 180)
      : "";

  const descriptionEn = cleanText(rec.descriptionEn);
  const descriptionMs = cleanText(rec.descriptionMs) || descriptionEn;

  return {
    ok: true,
    data: {
      code,
      descriptionMs,
      descriptionEn: descriptionEn || descriptionMs,
      discountType,
      discountValue,
      minOrderSen,
      maxDiscountSen,
      usageLimit,
      startsAt,
      endsAt,
      active: rec.active !== false,
    },
  };
}

/**
 * Pure, server-authoritative integer-sen coupon discount calculation.
 * Never allows discount to exceed subtotal or go negative.
 */
export function evaluateCouponAgainstSubtotal(
  coupon: DiscountCodeRecord | null,
  subtotalSen: number,
  nowMs: number = Date.now()
): CouponEvaluationResult {
  if (!coupon) {
    return {
      ok: false,
      code: "NOT_FOUND",
      messageMs: "Kod diskaun tidak ditemui.",
      messageEn: "Discount code was not found.",
    };
  }

  if (!coupon.active) {
    return {
      ok: false,
      code: "INACTIVE",
      messageMs: "Kod diskaun ini tidak aktif buat masa ini.",
      messageEn: "This discount code is currently inactive.",
    };
  }

  if (coupon.startsAt && nowMs < Date.parse(coupon.startsAt)) {
    return {
      ok: false,
      code: "NOT_STARTED",
      messageMs: "Kod diskaun ini belum bermula tempoh sahnya.",
      messageEn: "This discount code is not active yet.",
    };
  }

  if (coupon.endsAt && nowMs > Date.parse(coupon.endsAt)) {
    return {
      ok: false,
      code: "EXPIRED",
      messageMs: "Tempoh sah kod diskaun ini telah tamat.",
      messageEn: "This discount code has expired.",
    };
  }

  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return {
      ok: false,
      code: "USAGE_EXCEEDED",
      messageMs: "Had penggunaan kod diskaun ini telah penuh.",
      messageEn: "This discount code has reached its usage limit.",
    };
  }

  const safeSubtotal = Math.max(0, Math.trunc(subtotalSen));
  if (safeSubtotal < coupon.minOrderSen) {
    const minMyr = `RM${(coupon.minOrderSen / 100).toFixed(2)}`;
    return {
      ok: false,
      code: "MIN_ORDER_NOT_MET",
      messageMs: `Perbelanjaan minimum ${minMyr} diperlukan untuk kod ini.`,
      messageEn: `Minimum order of ${minMyr} is required for this code.`,
    };
  }

  let rawDiscount = 0;
  if (coupon.discountType === "percentage") {
    rawDiscount = Math.round((safeSubtotal * coupon.discountValue) / 100);
    if (coupon.maxDiscountSen !== null) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscountSen);
    }
  } else {
    rawDiscount = coupon.discountValue;
  }

  // Never discount below RM1.00 (100 sen) if subtotal > 100 sen, or cap at subtotal
  const discountSen = Math.max(0, Math.min(safeSubtotal, rawDiscount));
  const discountedSubtotalSen = Math.max(0, safeSubtotal - discountSen);

  return {
    ok: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountSen,
    discountedSubtotalSen,
    descriptionMs: coupon.descriptionMs,
    descriptionEn: coupon.descriptionEn,
  };
}
