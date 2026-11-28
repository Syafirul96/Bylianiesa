"use client";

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
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
}) {
  return (
    <div className="space-y-6">
      <SectionCard
        title="Payment QR Channels"
        description="Update Maybank and Touch 'n Go eWallet QR images, recipient name, and account number. Clearing a QR image automatically switches that card to a WhatsApp QR request button."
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
