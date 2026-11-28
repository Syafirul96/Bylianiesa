"use client";

import type { Locale } from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";
import {
  BilingualListField,
  BilingualTextField,
  ImageUploadField,
  SectionCard,
  SingleTextField,
} from "./AdminFieldPrimitives";

const QR_IMAGE_PRESETS = [
  { label: "Maybank QR Asal", url: "/images/payment/maybank-qr.jpg" },
  { label: "TnG eWallet QR Asal", url: "/images/payment/tng-qr.jpg" },
];

export function AdminPaymentSection({
  draft,
  lang,
  onChange,
}: {
  draft: CmsContent;
  lang: Locale;
  onChange: (next: CmsContent) => void;
}) {
  return (
    <div className="space-y-6">
      <SectionCard
        title={lang === "ms" ? "Saluran QR Pembayaran" : "Payment QR Channels"}
        description={
          lang === "ms"
            ? "Kemaskini gambar QR Maybank dan Touch 'n Go eWallet, nama penerima, dan nombor akaun. Jika gambar QR dikosongkan, kad akan memaparkan butang minta QR ke WhatsApp secara automatik."
            : "Update Maybank and Touch 'n Go eWallet QR images, recipient name, and account numbers. Clearing a QR image automatically displays the WhatsApp QR request fallback."
        }
      >
        <div className="space-y-6">
          {draft.paymentQrSlots.map((slot, idx) => (
            <div
              key={slot.id}
              className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
            >
              <p className="text-[14px] font-semibold text-launch-orange">
                {slot.name[lang]} ({slot.id.toUpperCase()})
              </p>

              <ImageUploadField
                label={lang === "ms" ? "Gambar Kod QR" : "QR Code Image"}
                value={slot.qrImage ?? ""}
                onChange={(url) => {
                  const nextSlots = draft.paymentQrSlots.map((s, i) =>
                    i === idx ? { ...s, qrImage: url.trim() || null } : s
                  );
                  onChange({ ...draft, paymentQrSlots: nextSlots });
                }}
                lang={lang}
                prefix={`qr-${slot.id}`}
                presets={QR_IMAGE_PRESETS}
                allowClear
                aspectClass="aspect-[4/5]"
              />

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <BilingualTextField
                  label={lang === "ms" ? "Tag Saluran" : "Channel Tag"}
                  value={slot.slotTag}
                  onChange={(val) => {
                    const nextSlots = draft.paymentQrSlots.map((s, i) =>
                      i === idx ? { ...s, slotTag: val } : s
                    );
                    onChange({ ...draft, paymentQrSlots: nextSlots });
                  }}
                />
                <BilingualTextField
                  label={lang === "ms" ? "Nama Paparan" : "Display Name"}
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
                label={lang === "ms" ? "Nota Kaedah" : "Method Note"}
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
                  label={lang === "ms" ? "Nama Penerima" : "Account Holder Name"}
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
                  label={
                    lang === "ms"
                      ? "Nombor Akaun (kosongkan jika eWallet tanpa no. akaun)"
                      : "Account Number (blank if eWallet)"
                  }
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
                label={
                  lang === "ms"
                    ? "Butiran Saluran (digunakan jika tiada no. akaun)"
                    : "Channel Detail (shown when no account number)"
                }
                value={slot.channelDetail ?? { ms: "", en: "" }}
                onChange={(val) => {
                  const nextSlots = draft.paymentQrSlots.map((s, i) =>
                    i === idx
                      ? {
                          ...s,
                          channelDetail:
                            val.ms.trim() || val.en.trim() ? val : null,
                        }
                      : s
                  );
                  onChange({ ...draft, paymentQrSlots: nextSlots });
                }}
              />

              <BilingualTextField
                label={lang === "ms" ? "Teks Alt Gambar QR" : "QR Image Alt Text"}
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

      <SectionCard
        title={lang === "ms" ? "Skop & Tujuan Pembayaran" : "Payment Scope & Purposes"}
      >
        <BilingualTextField
          label={lang === "ms" ? "Tajuk Halaman Pembayaran" : "Payment Page Heading"}
          value={draft.paymentCopy.heading}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, heading: val },
            })
          }
        />
        <BilingualTextField
          label={lang === "ms" ? "Tajuk Notis Skop" : "Scope Notice Title"}
          value={draft.paymentCopy.scopeNoticeTitle}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, scopeNoticeTitle: val },
            })
          }
        />
        <BilingualTextField
          label={lang === "ms" ? "Isi Notis Skop" : "Scope Notice Body"}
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
          label={lang === "ms" ? "Tip Imbas Melalui Telefon" : "Mobile Scan Tip"}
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
                {lang === "ms" ? "Tujuan:" : "Purpose:"} {purpose.id}
              </p>
              <BilingualTextField
                label={lang === "ms" ? "Tajuk Tujuan" : "Purpose Title"}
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
                label={lang === "ms" ? "Penerangan Tujuan" : "Purpose Description"}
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

      <SectionCard
        title={lang === "ms" ? "Seksyen Pengesahan Resit" : "Receipt Confirmation Section"}
      >
        <BilingualTextField
          label={lang === "ms" ? "Tajuk Seksyen Resit" : "Receipt Section Heading"}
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
          label={lang === "ms" ? "Pengenalan Resit" : "Receipt Section Intro"}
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
          label={lang === "ms" ? "Senarai Semak Resit" : "Receipt Checklist"}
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
          lang={lang}
          itemLabel={lang === "ms" ? "Langkah" : "Step"}
        />
      </SectionCard>
    </div>
  );
}
