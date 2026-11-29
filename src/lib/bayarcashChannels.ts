/**
 * Shared client/server Bayarcash channel metadata.
 * Contains zero credentials, zero Node.js builtins, and strictly enforces the
 * 3 merchant-approved channels: FPX Personal Banking (1), DuitNow Online Banking/Wallets (5), DuitNow QR (6).
 */
export type ApprovedBayarcashChannelId = 1 | 5 | 6;

export interface BayarcashChannelInfo {
  id: ApprovedBayarcashChannelId;
  code: "FPX" | "DUITNOW_DOBW" | "DUITNOW_QR";
  nameMs: string;
  nameEn: string;
  descriptionMs: string;
  descriptionEn: string;
  requiresPhone: boolean;
}

export const APPROVED_BAYARCASH_CHANNELS: Record<
  ApprovedBayarcashChannelId,
  BayarcashChannelInfo
> = {
  1: {
    id: 1,
    code: "FPX",
    nameMs: "FPX Perbankan Peribadi",
    nameEn: "FPX Personal Banking",
    descriptionMs:
      "Bayar terus melalui perbankan internet bank utama Malaysia (Maybank2u, CIMB Clicks, RHB, Public Bank, dan lain-lain).",
    descriptionEn:
      "Pay directly via Malaysian personal internet banking (Maybank2u, CIMB Clicks, RHB, Public Bank, and more).",
    requiresPhone: false,
  },
  5: {
    id: 5,
    code: "DUITNOW_DOBW",
    nameMs: "DuitNow Perbankan Dalam Talian / E-Dompet",
    nameEn: "DuitNow Online Banking / Wallets",
    descriptionMs:
      "Bayaran masa nyata terus daripada aplikasi bank atau e-dompet yang menyokong DuitNow Online Banking.",
    descriptionEn:
      "Real-time payment directly from Malaysian banking apps or DuitNow-enabled e-wallets.",
    requiresPhone: true,
  },
  6: {
    id: 6,
    code: "DUITNOW_QR",
    nameMs: "DuitNow QR",
    nameEn: "DuitNow QR",
    descriptionMs:
      "Imbas kod DuitNow QR dinamik menggunakan mana-mana aplikasi perbankan atau e-dompet Malaysia.",
    descriptionEn:
      "Scan a dynamic DuitNow QR code with any Malaysian banking app or e-wallet.",
    requiresPhone: false,
  },
};

export const APPROVED_BAYARCASH_CHANNEL_IDS: ApprovedBayarcashChannelId[] = [1, 5, 6];

export function isApprovedBayarcashChannelId(
  value: unknown
): value is ApprovedBayarcashChannelId {
  return value === 1 || value === 5 || value === 6;
}

export function filterApprovedBayarcashChannels(
  candidateIds: Iterable<number>
): BayarcashChannelInfo[] {
  const allowed = new Set<ApprovedBayarcashChannelId>();
  for (const id of candidateIds) {
    if (isApprovedBayarcashChannelId(id)) {
      allowed.add(id);
    }
  }
  return APPROVED_BAYARCASH_CHANNEL_IDS.filter((id) => allowed.has(id)).map(
    (id) => APPROVED_BAYARCASH_CHANNELS[id]
  );
}
