"use client";

import type { BayarcashChannelsDiscoveryResult } from "@/lib/bayarcashChannelsServer";
import type { CmsContent } from "@/lib/cmsTypes";
import {
  BilingualListField,
  BilingualTextField,
  ImageUploadField,
  SectionCard,
  SingleTextField,
} from "./AdminFieldPrimitives";

const QR_IMAGE_PRESETS = [
  { label: "Default Maybank QR", url: "/images/payment/maybank-qr.jpg" },
  { label: "Default TnG eWallet QR", url: "/images/payment/tng-qr.jpg" },
];

export function AdminPaymentSection({
  draft,
  onChange,
  bayarcashStatus,
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
  bayarcashStatus?: BayarcashChannelsDiscoveryResult;
}) {
  return (
    <div className="space-y-6">
      <SectionCard
        title="Bayarcash Payment Gateway Status"
        description="Online website checkout uses Bayarcash API v3 with server-side credentials. Only merchant-approved channels enabled on your account (FPX Personal Banking, DuitNow Online Banking / Wallets, DuitNow QR) are exposed to customers."
      >
        <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-5 space-y-3 text-[14px]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${
                bayarcashStatus?.configured
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                  : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
              }`}
            >
              {bayarcashStatus?.configured
                ? `Configured (${bayarcashStatus.sandbox ? "Sandbox" : "Live Production"})`
                : "Not Configured on Server"}
            </span>
          </div>

          {bayarcashStatus?.configured ? (
            <div>
              <p className="font-medium text-ink">
                {`Enabled merchant-approved channels (${bayarcashStatus.channels.length}):`}
              </p>
              <ul className="mt-1.5 list-disc pl-5 text-[13px] text-slate">
                {bayarcashStatus.channels.map((ch) => (
                  <li key={ch.id}>{`${ch.nameEn} (Channel ID: ${ch.id})`}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-[13px] text-slate">
              Set <code className="font-mono text-ink">BAYARCASH_API_TOKEN</code>,{" "}
              <code className="font-mono text-ink">BAYARCASH_API_SECRET_KEY</code>,{" "}
              <code className="font-mono text-ink">BAYARCASH_PORTAL_KEY</code>, and optionally{" "}
              <code className="font-mono text-ink">BAYARCASH_SANDBOX</code> /{" "}
              <code className="font-mono text-ink">BAYARCASH_ENABLED_CHANNELS</code> in Vercel Production Environment Variables.
            </p>
          )}

          <p className="border-t border-hairline-silver pt-3 text-[12px] text-slate">
            Server-to-server callback URL:{" "}
            <code className="font-mono text-ink">/api/payments/bayarcash/callback</code>
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title="Legacy QR Reference (TikTok Live)"
        description="Optional reference QR slots preserved for manual TikTok Live deposits or inquiries."
      >
        <div className="space-y-6">
          {draft.paymentQrSlots.map((slot, idx) => (
            <div
              key={slot.id}
              className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
            >
              <p className="text-[14px] font-semibold text-launch-orange">
                {`${slot.name.en || slot.name.ms} (${slot.id.toUpperCase()})`}
              </p>

              <ImageUploadField
                label="QR Code Image"
                value={slot.qrImage ?? ""}
                onChange={(url) => {
                  const nextSlots = draft.paymentQrSlots.map((s, i) =>
                    i === idx ? { ...s, qrImage: url.trim() || null } : s
                  );
                  onChange({ ...draft, paymentQrSlots: nextSlots });
                }}
                prefix={`qr-${slot.id}`}
                presets={QR_IMAGE_PRESETS}
                allowClear
                aspectClass="aspect-[4/5]"
              />

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <BilingualTextField
                  label="Channel Tag"
                  value={slot.slotTag}
                  onChange={(val) => {
                    const nextSlots = draft.paymentQrSlots.map((s, i) =>
                      i === idx ? { ...s, slotTag: val } : s
                    );
                    onChange({ ...draft, paymentQrSlots: nextSlots });
                  }}
                />
                <BilingualTextField
                  label="Display Name"
                  value={slot.name}
                  onChange={(val) => {
                    const nextSlots = draft.paymentQrSlots.map((s, i) =>
                      i === idx ? { ...s, name: val } : s
                    );
                    onChange({ ...draft, paymentQrSlots: nextSlots });
                  }}
                />
              </div>

              <BilingualTextField
                label="Method Note"
                value={slot.methodNote}
                onChange={(val) => {
                  const nextSlots = draft.paymentQrSlots.map((s, i) =>
                    i === idx ? { ...s, methodNote: val } : s
                  );
                  onChange({ ...draft, paymentQrSlots: nextSlots });
                }}
              />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <SingleTextField
                  label="Recipient Name"
                  value={slot.accountHolder ?? ""}
                  onChange={(val) => {
                    const nextSlots = draft.paymentQrSlots.map((s, i) =>
                      i === idx
                        ? { ...s, accountHolder: val.trim() ? val : null }
                        : s
                    );
                    onChange({ ...draft, paymentQrSlots: nextSlots });
                  }}
                />
                <SingleTextField
                  label="Account Number (leave empty for eWallet without an account number)"
                  value={slot.accountNumber ?? ""}
                  onChange={(val) => {
                    const nextSlots = draft.paymentQrSlots.map((s, i) =>
                      i === idx
                        ? { ...s, accountNumber: val.trim() ? val : null }
                        : s
                    );
                    onChange({ ...draft, paymentQrSlots: nextSlots });
                  }}
                />
              </div>

              <BilingualTextField
                label="Channel Detail (shown when account number is empty)"
                value={slot.channelDetail ?? { ms: "", en: "" }}
                onChange={(val) => {
                  const nextSlots = draft.paymentQrSlots.map((s, i) =>
                    i === idx
                      ? {
                          ...s,
                          channelDetail: val.en.trim() ? val : null,
                        }
                      : s
                  );
                  onChange({ ...draft, paymentQrSlots: nextSlots });
                }}
              />

              <BilingualTextField
                label="QR Image Alt Text"
                value={slot.qrAlt}
                onChange={(val) => {
                  const nextSlots = draft.paymentQrSlots.map((s, i) =>
                    i === idx ? { ...s, qrAlt: val } : s
                  );
                  onChange({ ...draft, paymentQrSlots: nextSlots });
                }}
              />
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Payment Scope & Purposes">
        <BilingualTextField
          label="Payment Page Kicker"
          value={draft.paymentCopy.kicker}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, kicker: val },
            })
          }
        />
        <BilingualTextField
          label="Payment Page Heading"
          value={draft.paymentCopy.heading}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, heading: val },
            })
          }
        />
        <BilingualTextField
          label="Scope Notice Title"
          value={draft.paymentCopy.scopeNoticeTitle}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, scopeNoticeTitle: val },
            })
          }
        />
        <BilingualTextField
          label="Scope Notice Body"
          multiline
          rows={2}
          value={draft.paymentCopy.scopeNoticeBody}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, scopeNoticeBody: val },
            })
          }
        />
        <BilingualTextField
          label="QR Section Heading"
          value={draft.paymentCopy.slotsHeading}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, slotsHeading: val },
            })
          }
        />
        <BilingualTextField
          label="QR Section Intro"
          multiline
          rows={2}
          value={draft.paymentCopy.slotsIntro}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, slotsIntro: val },
            })
          }
        />
        <BilingualTextField
          label="Mobile Scan Tip"
          multiline
          rows={2}
          value={draft.paymentCopy.mobileScanTip}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, mobileScanTip: val },
            })
          }
        />

        <div className="space-y-4">
          {draft.paymentCopy.purposes.map((purpose, idx) => (
            <div
              key={purpose.id}
              className="space-y-3 rounded-[20px] border border-hairline-silver bg-studio-mist p-4"
            >
              <p className="text-[12px] font-semibold text-slate">
                {`Purpose: ${purpose.id}`}
              </p>
              <BilingualTextField
                label="Purpose Title"
                value={purpose.title}
                onChange={(val) => {
                  const next = draft.paymentCopy.purposes.map((p, i) =>
                    i === idx ? { ...p, title: val } : p
                  );
                  onChange({
                    ...draft,
                    paymentCopy: { ...draft.paymentCopy, purposes: next },
                  });
                }}
              />
              <BilingualTextField
                label="Purpose Description"
                multiline
                rows={2}
                value={purpose.description}
                onChange={(val) => {
                  const next = draft.paymentCopy.purposes.map((p, i) =>
                    i === idx ? { ...p, description: val } : p
                  );
                  onChange({
                    ...draft,
                    paymentCopy: { ...draft.paymentCopy, purposes: next },
                  });
                }}
              />
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Receipt Confirmation Section">
        <BilingualTextField
          label="Receipt Section Heading"
          value={draft.paymentCopy.receiptSection.heading}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: {
                ...draft.paymentCopy,
                receiptSection: {
                  ...draft.paymentCopy.receiptSection,
                  heading: val,
                },
              },
            })
          }
        />
        <BilingualTextField
          label="Receipt Section Intro"
          multiline
          rows={2}
          value={draft.paymentCopy.receiptSection.intro}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: {
                ...draft.paymentCopy,
                receiptSection: {
                  ...draft.paymentCopy.receiptSection,
                  intro: val,
                },
              },
            })
          }
        />
        <BilingualListField
          label="Receipt Checklist"
          value={draft.paymentCopy.receiptSection.checklist}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: {
                ...draft.paymentCopy,
                receiptSection: {
                  ...draft.paymentCopy.receiptSection,
                  checklist: val,
                },
              },
            })
          }
          itemLabel="Step"
        />
      </SectionCard>
    </div>
  );
}
