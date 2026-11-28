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
  { label: "Maybank QR Asal", url: "/images/payment/maybank-qr.jpg" },
  { label: "TnG eWallet QR Asal", url: "/images/payment/tng-qr.jpg" },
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
        title="Saluran QR Pembayaran"
        description="Kemas kini gambar QR Maybank dan Touch 'n Go eWallet, nama penerima, dan nombor akaun. Jika gambar QR dikosongkan, kad akan memaparkan butang minta QR ke WhatsApp secara automatik."
      >
        <div className="space-y-6">
          {draft.paymentQrSlots.map((slot, idx) => (
            <div
              key={slot.id}
              className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
            >
              <p className="text-[14px] font-semibold text-launch-orange">
                {`${slot.name.ms} (${slot.id.toUpperCase()})`}
              </p>

              <ImageUploadField
                label="Gambar Kod QR"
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
                  label="Tag Saluran"
                  value={slot.slotTag}
                  onChange={(val) => {
                    const nextSlots = draft.paymentQrSlots.map((s, i) =>
                      i === idx ? { ...s, slotTag: val } : s
                    );
                    onChange({ ...draft, paymentQrSlots: nextSlots });
                  }}
                />
                <BilingualTextField
                  label="Nama Paparan"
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
                label="Nota Kaedah"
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
                  label="Nama Penerima"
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
                  label="Nombor Akaun (kosongkan jika eWallet tanpa no. akaun)"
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
                label="Butiran Saluran (digunakan jika tiada no. akaun)"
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
                label="Teks Alt Gambar QR"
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

      <SectionCard title="Skop & Tujuan Pembayaran">
        <BilingualTextField
          label="Kicker Halaman Pembayaran"
          value={draft.paymentCopy.kicker}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, kicker: val },
            })
          }
        />
        <BilingualTextField
          label="Tajuk Halaman Pembayaran"
          value={draft.paymentCopy.heading}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, heading: val },
            })
          }
        />
        <BilingualTextField
          label="Tajuk Notis Skop"
          value={draft.paymentCopy.scopeNoticeTitle}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, scopeNoticeTitle: val },
            })
          }
        />
        <BilingualTextField
          label="Isi Notis Skop"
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
          label="Tajuk Seksyen QR"
          value={draft.paymentCopy.slotsHeading}
          onChange={(val) =>
            onChange({
              ...draft,
              paymentCopy: { ...draft.paymentCopy, slotsHeading: val },
            })
          }
        />
        <BilingualTextField
          label="Pengenalan Seksyen QR"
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
          label="Tip Imbas Melalui Telefon"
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
                {`Tujuan: ${purpose.id}`}
              </p>
              <BilingualTextField
                label="Tajuk Tujuan"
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
                label="Penerangan Tujuan"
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

      <SectionCard title="Seksyen Pengesahan Resit">
        <BilingualTextField
          label="Tajuk Seksyen Resit"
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
          label="Pengenalan Resit"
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
          label="Senarai Semak Resit"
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
          itemLabel="Langkah"
        />
      </SectionCard>
    </div>
  );
}
