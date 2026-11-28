"use client";

import type { Locale } from "@/data/products";
import type { CmsContactChannel, CmsContent } from "@/lib/cmsTypes";
import {
  BilingualTextField,
  SectionCard,
  SingleTextField,
} from "./AdminFieldPrimitives";

export function AdminContactSection({
  draft,
  lang,
  onChange,
}: {
  draft: CmsContent;
  lang: Locale;
  onChange: (next: CmsContent) => void;
}) {
  const contactPage = draft.siteCopy.contactPage;

  const addChannel = () => {
    const nextChannel: CmsContactChannel = {
      id: `channel-${Date.now()}`,
      primary: false,
      label: { ms: "Saluran Baharu", en: "New Channel" },
      value: { ms: "Nama Saluran", en: "Channel Name" },
      note: {
        ms: "Penerangan ringkas saluran hubungan pelanggan.",
        en: "Short description of this customer channel.",
      },
      href: null,
      actionLabel: null,
    };
    onChange({
      ...draft,
      siteCopy: {
        ...draft.siteCopy,
        contactPage: {
          ...contactPage,
          channels: [...contactPage.channels, nextChannel],
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title={lang === "ms" ? "Pengenalan Halaman Hubungi" : "Contact Page Header"}
      >
        <BilingualTextField
          label="Kicker"
          value={contactPage.kicker}
          onChange={(val) =>
            onChange({
              ...draft,
              siteCopy: {
                ...draft.siteCopy,
                contactPage: { ...contactPage, kicker: val },
              },
            })
          }
        />
        <BilingualTextField
          label={lang === "ms" ? "Tajuk Utama" : "Heading"}
          value={contactPage.heading}
          onChange={(val) =>
            onChange({
              ...draft,
              siteCopy: {
                ...draft.siteCopy,
                contactPage: { ...contactPage, heading: val },
              },
            })
          }
        />
        <BilingualTextField
          label={lang === "ms" ? "Pengenalan" : "Introduction"}
          multiline
          rows={2}
          value={contactPage.intro}
          onChange={(val) =>
            onChange({
              ...draft,
              siteCopy: {
                ...draft.siteCopy,
                contactPage: { ...contactPage, intro: val },
              },
            })
          }
        />
      </SectionCard>

      <SectionCard
        title={lang === "ms" ? "Kad Saluran Bylianiesa" : "Bylianiesa Channel Cards"}
        actions={
          contactPage.channels.length < 6 ? (
            <button
              type="button"
              onClick={addChannel}
              className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white hover:bg-ink/85"
            >
              {lang === "ms" ? "+ Tambah Saluran" : "+ Add Channel"}
            </button>
          ) : null
        }
      >
        <div className="space-y-5">
          {contactPage.channels.map((ch, idx) => (
            <div
              key={ch.id}
              className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-launch-orange">
                  {ch.value[lang]}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={ch.primary}
                    onClick={() => {
                      const next = contactPage.channels.map((item, i) =>
                        i === idx ? { ...item, primary: !item.primary } : item
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          contactPage: { ...contactPage, channels: next },
                        },
                      });
                    }}
                    className={`min-h-[44px] rounded-full px-3.5 text-[12px] font-medium ${
                      ch.primary
                        ? "bg-ink text-gallery-white"
                        : "border border-steel bg-gallery-white text-ink"
                    }`}
                  >
                    {ch.primary
                      ? lang === "ms"
                        ? "Butang Biru Utama"
                        : "Primary Blue CTA"
                      : lang === "ms"
                        ? "Gaya Sekunder"
                        : "Secondary Style"}
                  </button>
                  {contactPage.channels.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            contactPage: {
                              ...contactPage,
                              channels: contactPage.channels.filter(
                                (_, i) => i !== idx
                              ),
                            },
                          },
                        })
                      }
                      className="min-h-[44px] rounded-full px-3 text-[12px] font-medium text-launch-orange hover:bg-gallery-white"
                    >
                      {lang === "ms" ? "Padam" : "Remove"}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <BilingualTextField
                  label={lang === "ms" ? "Label Kecil" : "Eyebrow Label"}
                  value={ch.label}
                  onChange={(val) => {
                    const next = contactPage.channels.map((item, i) =>
                      i === idx ? { ...item, label: val } : item
                    );
                    onChange({
                      ...draft,
                      siteCopy: {
                        ...draft.siteCopy,
                        contactPage: { ...contactPage, channels: next },
                      },
                    });
                  }}
                />
                <BilingualTextField
                  label={lang === "ms" ? "Nama Saluran" : "Channel Value"}
                  value={ch.value}
                  onChange={(val) => {
                    const next = contactPage.channels.map((item, i) =>
                      i === idx ? { ...item, value: val } : item
                    );
                    onChange({
                      ...draft,
                      siteCopy: {
                        ...draft.siteCopy,
                        contactPage: { ...contactPage, channels: next },
                      },
                    });
                  }}
                />
              </div>

              <BilingualTextField
                label={lang === "ms" ? "Nota Penerangan" : "Channel Note"}
                multiline
                rows={2}
                value={ch.note}
                onChange={(val) => {
                  const next = contactPage.channels.map((item, i) =>
                    i === idx ? { ...item, note: val } : item
                  );
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      contactPage: { ...contactPage, channels: next },
                    },
                  });
                }}
              />

              <SingleTextField
                label={
                  lang === "ms"
                    ? "Pautan Butang (kosongkan jika tiada butang)"
                    : "Button Link (leave blank for info-only card)"
                }
                value={ch.href ?? ""}
                onChange={(val) => {
                  const trimmed = val.trim();
                  const next = contactPage.channels.map((item, i) =>
                    i === idx
                      ? {
                          ...item,
                          href: trimmed ? trimmed : null,
                          actionLabel: trimmed
                            ? item.actionLabel ?? { ms: "Buka Pautan", en: "Open Link" }
                            : null,
                        }
                      : item
                  );
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      contactPage: { ...contactPage, channels: next },
                    },
                  });
                }}
              />

              {ch.href && ch.actionLabel && (
                <BilingualTextField
                  label={lang === "ms" ? "Teks Butang" : "Button Label"}
                  value={ch.actionLabel}
                  onChange={(val) => {
                    const next = contactPage.channels.map((item, i) =>
                      i === idx ? { ...item, actionLabel: val } : item
                    );
                    onChange({
                      ...draft,
                      siteCopy: {
                        ...draft.siteCopy,
                        contactPage: { ...contactPage, channels: next },
                      },
                    });
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title={lang === "ms" ? "Teks Borang Pertanyaan" : "Inquiry Form Labels"}
      >
        <BilingualTextField
          label={lang === "ms" ? "Tajuk Borang" : "Form Heading"}
          value={contactPage.form.heading}
          onChange={(val) =>
            onChange({
              ...draft,
              siteCopy: {
                ...draft.siteCopy,
                contactPage: {
                  ...contactPage,
                  form: { ...contactPage.form, heading: val },
                },
              },
            })
          }
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <BilingualTextField
            label={lang === "ms" ? "Label Butang Hantar" : "Submit Button Label"}
            value={contactPage.form.submitIdle}
            onChange={(val) =>
              onChange({
                ...draft,
                siteCopy: {
                  ...draft.siteCopy,
                  contactPage: {
                    ...contactPage,
                    form: { ...contactPage.form, submitIdle: val },
                  },
                },
              })
            }
          />
          <BilingualTextField
            label={lang === "ms" ? "Label Butang WhatsApp" : "WhatsApp CTA Label"}
            value={contactPage.form.sendWhatsApp}
            onChange={(val) =>
              onChange({
                ...draft,
                siteCopy: {
                  ...draft.siteCopy,
                  contactPage: {
                    ...contactPage,
                    form: { ...contactPage.form, sendWhatsApp: val },
                  },
                },
              })
            }
          />
        </div>
      </SectionCard>
    </div>
  );
}
