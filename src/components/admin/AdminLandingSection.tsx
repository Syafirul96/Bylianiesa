"use client";

import { useState, type KeyboardEvent } from "react";
import type { CmsContent, CmsMaterialTab } from "@/lib/cmsTypes";
import {
  BilingualListField,
  BilingualTextField,
  ImageUploadField,
  SectionCard,
  SingleTextField,
} from "./AdminFieldPrimitives";

type LandingSubTab =
  | "links-seo"
  | "hero"
  | "highlights"
  | "story"
  | "materials"
  | "closing-nav";

const PRODUCT_IMAGE_PRESETS = [
  { label: "Studio TikTok Live", url: "/images/products/tiktok-live-studio.jpg" },
  { label: "Manik & DIY", url: "/images/products/diy-beads-kit.jpg" },
  { label: "Charm Pek", url: "/images/products/charms-pack.jpg" },
  { label: "Keychain Custom", url: "/images/products/custom-keychain.jpg" },
  { label: "Lobster Clasps", url: "/images/products/lobster-clasps.jpg" },
  { label: "Keychain Siap", url: "/images/products/craft-atelier.jpg" },
];

const POSTER_PRESETS = [
  { label: "Poster Charm", url: "/images/highlights/highlight-charms-poster.jpg?v=2" },
  { label: "Poster Clasps", url: "/images/highlights/highlight-clasps-poster.jpg" },
  { label: "Poster Custom", url: "/images/highlights/highlight-custom-poster.jpg" },
  { label: "Poster Hero", url: "/images/hero-poster.jpg" },
];

const SUB_TABS: Array<{ id: LandingSubTab; label: string }> = [
  { id: "links-seo", label: "Pautan & SEO" },
  { id: "hero", label: "Hero & 3 Tahap" },
  { id: "highlights", label: "Sorotan Live" },
  { id: "story", label: "Cerita Studio" },
  { id: "materials", label: "Tab Bahan DIY" },
  { id: "closing-nav", label: "Penutup & Footer" },
];

export function AdminLandingSection({
  draft,
  previousSavedTiktokUrl,
  previousSavedWhatsappUrl,
  onChange,
}: {
  draft: CmsContent;
  previousSavedTiktokUrl: string;
  previousSavedWhatsappUrl: string;
  onChange: (next: CmsContent) => void;
}) {
  const [subTab, setSubTab] = useState<LandingSubTab>("links-seo");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const handleSubTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") nextIdx = (idx + 1) % SUB_TABS.length;
    else if (event.key === "ArrowLeft")
      nextIdx = (idx - 1 + SUB_TABS.length) % SUB_TABS.length;
    else if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = SUB_TABS.length - 1;

    if (nextIdx !== null) {
      event.preventDefault();
      const target = SUB_TABS[nextIdx];
      setSubTab(target.id);
      setSyncMessage(null);
      document.getElementById(`landing-subtab-${target.id}`)?.focus();
    }
  };

  const syncGlobalUrlsEverywhere = () => {
    const nextTikTok = draft.links.tiktokUrl.trim();
    const nextWhatsApp = draft.links.whatsappUrl.trim();
    if (!nextTikTok || !nextWhatsApp) return;

    const updatedCards = draft.siteCopy.highlights.cards.map((card) =>
      card.href === previousSavedTiktokUrl || card.href.includes("tiktok.com")
        ? { ...card, href: nextTikTok }
        : card
    );

    const updatedTabs = draft.siteCopy.materials.tabs.map((tab) =>
      tab.href === previousSavedTiktokUrl || tab.href.includes("tiktok.com")
        ? { ...tab, href: nextTikTok }
        : tab
    );

    const updatedChannels = draft.siteCopy.contactPage.channels.map((ch) => {
      if (ch.href === previousSavedTiktokUrl || (ch.id === "tiktok" && ch.href)) {
        return { ...ch, href: nextTikTok };
      }
      if (ch.href === previousSavedWhatsappUrl || (ch.id === "whatsapp" && ch.href)) {
        return { ...ch, href: nextWhatsApp };
      }
      return ch;
    });

    onChange({
      ...draft,
      siteCopy: {
        ...draft.siteCopy,
        highlights: { ...draft.siteCopy.highlights, cards: updatedCards },
        materials: { ...draft.siteCopy.materials, tabs: updatedTabs },
        contactPage: { ...draft.siteCopy.contactPage, channels: updatedChannels },
      },
    });

    setSyncMessage(
      "Pautan TikTok dan WhatsApp telah diselaraskan ke kad sorotan, tab bahan, dan saluran hubungi."
    );
  };

  const addMaterialTab = () => {
    const newTab: CmsMaterialTab = {
      id: `tab-${Date.now()}`,
      label: { ms: "Kategori Baharu", en: "" },
      headline: { ms: "Tajuk kategori baharu.", en: "" },
      body: {
        ms: "Penerangan kategori yang ditawarkan semasa TikTok Live Bylianiesa.",
        en: "",
      },
      points: {
        ms: ["Kualiti diperiksa di depan kamera Live"],
        en: ["Kualiti diperiksa di depan kamera Live"],
      },
      image: "/images/products/charms-pack.jpg",
      imageAlt: { ms: "Gambar produk Bylianiesa", en: "" },
      cta: { ms: "Masuk TikTok Live", en: "" },
      href: draft.links.tiktokUrl,
      secondaryCta: { ms: "Lihat produk", en: "" },
      secondaryHref: "/products",
    };

    onChange({
      ...draft,
      siteCopy: {
        ...draft.siteCopy,
        materials: {
          ...draft.siteCopy.materials,
          tabs: [...draft.siteCopy.materials.tabs, newTab],
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Bahagian Halaman Utama"
        className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap"
      >
        {SUB_TABS.map((t, idx) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              id={`landing-subtab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`landing-panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                setSubTab(t.id);
                setSyncMessage(null);
              }}
              onKeyDown={(e) => handleSubTabKeyDown(e, idx)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-ink text-gallery-white"
                  : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {subTab === "links-seo" && (
        <div
          id="landing-panel-links-seo"
          role="tabpanel"
          aria-labelledby="landing-subtab-links-seo"
          className="space-y-6"
        >
          <SectionCard
            title="Pautan Utama & Aset Hero"
            description="Ubah URL TikTok Live dan WhatsApp utama yang digunakan pada butang CTA seluruh laman."
            actions={
              <button
                type="button"
                onClick={syncGlobalUrlsEverywhere}
                className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
              >
                Selaraskan pautan ke semua CTA
              </button>
            }
          >
            {syncMessage && (
              <p role="status" className="rounded-[10px] border border-hairline-silver bg-studio-mist px-4 py-3 text-[13px] font-medium text-ink">
                {syncMessage}
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SingleTextField
                label="URL TikTok Live"
                type="url"
                value={draft.links.tiktokUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, tiktokUrl: val } })
                }
              />
              <SingleTextField
                label="URL WhatsApp"
                type="url"
                value={draft.links.whatsappUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, whatsappUrl: val } })
                }
              />
              <SingleTextField
                label="Fail Video Hero (MP4)"
                value={draft.links.heroVideoUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, heroVideoUrl: val } })
                }
                hint="Laluan video MP4 untuk animasi scroll Hero asal."
              />
              <SingleTextField
                label="Poster Awal Hero"
                value={draft.links.heroPosterUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, heroPosterUrl: val } })
                }
              />
            </div>
          </SectionCard>

          <SectionCard
            title="Metadata & SEO"
            description="Tajuk lalai tab pelayar dan penerangan carian Google / OpenGraph."
          >
            <BilingualTextField
              label="Tajuk Laman Utama (SEO)"
              value={draft.seo.siteTitleDefault}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, siteTitleDefault: val } })
              }
            />
            <BilingualTextField
              label="Penerangan Meta (SEO)"
              multiline
              rows={2}
              value={draft.seo.siteDescription}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, siteDescription: val } })
              }
            />
            <ImageUploadField
              label="Gambar Pratonton Kongsi (OpenGraph)"
              value={draft.seo.ogImage}
              onChange={(url) =>
                onChange({ ...draft, seo: { ...draft.seo, ogImage: url } })
              }
              prefix="og"
              presets={PRODUCT_IMAGE_PRESETS}
              aspectClass="aspect-video"
            />
            <BilingualTextField
              label="Teks Alt Gambar OpenGraph"
              value={draft.seo.ogImageAlt}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, ogImageAlt: val } })
              }
            />
          </SectionCard>
        </div>
      )}

      {subTab === "hero" && (
        <div
          id="landing-panel-hero"
          role="tabpanel"
          aria-labelledby="landing-subtab-hero"
          className="space-y-6"
        >
          <SectionCard
            title="Kandungan Utama Hero"
            description="Animasi scroll video Hero dikekalkan sepenuhnya; teks di bahagian atas Hero boleh diubah di sini."
          >
            <BilingualTextField
              label="Kicker"
              value={draft.siteCopy.hero.kicker}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    hero: { ...draft.siteCopy.hero, kicker: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Tajuk Utama (Headline)"
              value={draft.siteCopy.hero.headline}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    hero: { ...draft.siteCopy.hero, headline: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Subtajuk (Subheadline)"
              multiline
              rows={2}
              value={draft.siteCopy.hero.subheadline}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    hero: { ...draft.siteCopy.hero, subheadline: val },
                  },
                })
              }
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label="Butang Utama"
                value={draft.siteCopy.hero.primaryCta}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      hero: { ...draft.siteCopy.hero, primaryCta: val },
                    },
                  })
                }
              />
              <BilingualTextField
                label="Butang Sekunder"
                value={draft.siteCopy.hero.secondaryCta}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      hero: { ...draft.siteCopy.hero, secondaryCta: val },
                    },
                  })
                }
              />
            </div>
            <BilingualTextField
              label="Petunjuk Scroll"
              value={draft.siteCopy.hero.scrollHint}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    hero: { ...draft.siteCopy.hero, scrollHint: val },
                  },
                })
              }
            />
          </SectionCard>

          <SectionCard
            title="3 Tahap Kapsyen Scroll Hero"
            description="Kapsyen berubah secara automatik mengikut progres scroll video Hero."
          >
            <div className="space-y-6">
              {draft.siteCopy.hero.stages.map((stage, idx) => (
                <div
                  key={stage.id}
                  className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
                >
                  <p className="text-[13px] font-semibold text-launch-orange">
                    {`Tahap 0${idx + 1}`}
                  </p>
                  <BilingualTextField
                    label="Tag Tahap"
                    value={stage.tag}
                    onChange={(val) => {
                      const nextStages = draft.siteCopy.hero.stages.map((s, i) =>
                        i === idx ? { ...s, tag: val } : s
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          hero: { ...draft.siteCopy.hero, stages: nextStages },
                        },
                      });
                    }}
                  />
                  <BilingualTextField
                    label="Tajuk Tahap"
                    value={stage.title}
                    onChange={(val) => {
                      const nextStages = draft.siteCopy.hero.stages.map((s, i) =>
                        i === idx ? { ...s, title: val } : s
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          hero: { ...draft.siteCopy.hero, stages: nextStages },
                        },
                      });
                    }}
                  />
                  <BilingualTextField
                    label="Penerangan Tahap"
                    multiline
                    rows={2}
                    value={stage.body}
                    onChange={(val) => {
                      const nextStages = draft.siteCopy.hero.stages.map((s, i) =>
                        i === idx ? { ...s, body: val } : s
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          hero: { ...draft.siteCopy.hero, stages: nextStages },
                        },
                      });
                    }}
                  />
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {subTab === "highlights" && (
        <div
          id="landing-panel-highlights"
          role="tabpanel"
          aria-labelledby="landing-subtab-highlights"
        >
          <SectionCard
            title="Karusel Sorotan TikTok Live (3 Kad)"
            description="Tiga kad karusel animasi dikekalkan. Anda boleh sunting tajuk, pautan destinasi, poster, dan laluan video."
          >
            <BilingualTextField
              label="Tajuk Seksyen Sorotan"
              value={draft.siteCopy.highlights.heading}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    highlights: { ...draft.siteCopy.highlights, heading: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Teks Pautan Kanan Atas"
              value={draft.siteCopy.highlights.linkLabel}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    highlights: { ...draft.siteCopy.highlights, linkLabel: val },
                  },
                })
              }
            />

            <div className="space-y-6 pt-2">
              {draft.siteCopy.highlights.cards.map((card, idx) => (
                <div
                  key={card.id}
                  className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
                >
                  <p className="text-[13px] font-semibold text-launch-orange">
                    {`Kad Sorotan #${idx + 1}`}
                  </p>
                  <BilingualTextField
                    label="Tajuk Kad"
                    value={card.title}
                    onChange={(val) => {
                      const nextCards = draft.siteCopy.highlights.cards.map((c, i) =>
                        i === idx ? { ...c, title: val } : c
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          highlights: { ...draft.siteCopy.highlights, cards: nextCards },
                        },
                      });
                    }}
                  />
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <SingleTextField
                      label="Pautan Destinasi (href)"
                      value={card.href}
                      onChange={(val) => {
                        const nextCards = draft.siteCopy.highlights.cards.map((c, i) =>
                          i === idx ? { ...c, href: val } : c
                        );
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            highlights: { ...draft.siteCopy.highlights, cards: nextCards },
                          },
                        });
                      }}
                    />
                    <SingleTextField
                      label="Laluan Video MP4"
                      value={card.video}
                      onChange={(val) => {
                        const nextCards = draft.siteCopy.highlights.cards.map((c, i) =>
                          i === idx ? { ...c, video: val } : c
                        );
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            highlights: { ...draft.siteCopy.highlights, cards: nextCards },
                          },
                        });
                      }}
                    />
                    <SingleTextField
                      label="Tempoh Slaid (milisaat)"
                      type="number"
                      value={String(card.durationMs)}
                      hint="Nilai sah: 2000 hingga 30000 milisaat."
                      onChange={(val) => {
                        const parsed = Number(val);
                        const nextCards = draft.siteCopy.highlights.cards.map((c, i) =>
                          i === idx
                            ? {
                                ...c,
                                durationMs: Number.isFinite(parsed) ? parsed : c.durationMs,
                              }
                            : c
                        );
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            highlights: { ...draft.siteCopy.highlights, cards: nextCards },
                          },
                        });
                      }}
                    />
                  </div>
                  <ImageUploadField
                    label="Gambar Poster Kad"
                    value={card.poster}
                    onChange={(url) => {
                      const nextCards = draft.siteCopy.highlights.cards.map((c, i) =>
                        i === idx ? { ...c, poster: url } : c
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          highlights: { ...draft.siteCopy.highlights, cards: nextCards },
                        },
                      });
                    }}
                    prefix={`highlight-${idx + 1}`}
                    presets={POSTER_PRESETS}
                    aspectClass="aspect-video"
                  />
                  <BilingualTextField
                    label="Label Aksesibiliti (Alt)"
                    value={card.mediaAlt}
                    onChange={(val) => {
                      const nextCards = draft.siteCopy.highlights.cards.map((c, i) =>
                        i === idx ? { ...c, mediaAlt: val } : c
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          highlights: { ...draft.siteCopy.highlights, cards: nextCards },
                        },
                      });
                    }}
                  />
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {subTab === "story" && (
        <div
          id="landing-panel-story"
          role="tabpanel"
          aria-labelledby="landing-subtab-story"
        >
          <SectionCard
            title="Seksyen Cerita Studio TikTok Live"
            description="Sunting teks pengenalan studio, senarai perenggan, butang tindakan, dan foto studio."
          >
            <BilingualTextField
              label="Kicker"
              value={draft.siteCopy.story.kicker}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    story: { ...draft.siteCopy.story, kicker: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Tajuk Seksyen"
              value={draft.siteCopy.story.heading}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    story: { ...draft.siteCopy.story, heading: val },
                  },
                })
              }
            />
            <BilingualListField
              label="Perenggan Cerita"
              value={draft.siteCopy.story.paragraphs}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    story: { ...draft.siteCopy.story, paragraphs: val },
                  },
                })
              }
              itemLabel="Perenggan"
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label="Butang Utama"
                value={draft.siteCopy.story.cta}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      story: { ...draft.siteCopy.story, cta: val },
                    },
                  })
                }
              />
              <BilingualTextField
                label="Pautan Sekunder"
                value={draft.siteCopy.story.secondaryCta}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      story: { ...draft.siteCopy.story, secondaryCta: val },
                    },
                  })
                }
              />
            </div>
            <ImageUploadField
              label="Gambar Meja Studio"
              value={draft.siteCopy.story.image}
              onChange={(url) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    story: { ...draft.siteCopy.story, image: url },
                  },
                })
              }
              prefix="story"
              presets={PRODUCT_IMAGE_PRESETS}
              aspectClass="aspect-video"
            />
            <BilingualTextField
              label="Teks Alt Gambar Studio"
              value={draft.siteCopy.story.imageAlt}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    story: { ...draft.siteCopy.story, imageAlt: val },
                  },
                })
              }
            />
          </SectionCard>
        </div>
      )}

      {subTab === "materials" && (
        <div
          id="landing-panel-materials"
          role="tabpanel"
          aria-labelledby="landing-subtab-materials"
        >
          <SectionCard
            title="Seksyen Tab Fokus Bahan"
            description="Urus tab kategori utama yang dipaparkan di halaman utama."
            actions={
              draft.siteCopy.materials.tabs.length < 6 ? (
                <button
                  type="button"
                  onClick={addMaterialTab}
                  className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-ink/85"
                >
                  + Tambah Tab
                </button>
              ) : null
            }
          >
            <BilingualTextField
              label="Tajuk Seksyen"
              value={draft.siteCopy.materials.heading}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    materials: { ...draft.siteCopy.materials, heading: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Subtajuk Seksyen"
              multiline
              rows={2}
              value={draft.siteCopy.materials.subtitle}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    materials: { ...draft.siteCopy.materials, subtitle: val },
                  },
                })
              }
            />

            <div className="space-y-6 pt-2">
              {draft.siteCopy.materials.tabs.map((tab, idx) => (
                <div
                  key={tab.id}
                  className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[14px] font-semibold text-ink">
                      {`Tab #${idx + 1}: ${tab.label.ms}`}
                    </p>
                    {draft.siteCopy.materials.tabs.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...draft,
                            siteCopy: {
                              ...draft.siteCopy,
                              materials: {
                                ...draft.siteCopy.materials,
                                tabs: draft.siteCopy.materials.tabs.filter(
                                  (_, i) => i !== idx
                                ),
                              },
                            },
                          })
                        }
                        className="min-h-[44px] rounded-full px-3 text-[13px] font-medium text-launch-orange hover:bg-gallery-white"
                      >
                        Padam Tab
                      </button>
                    )}
                  </div>

                  <BilingualTextField
                    label="Label Tab"
                    value={tab.label}
                    onChange={(val) => {
                      const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                        i === idx ? { ...t, label: val } : t
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                        },
                      });
                    }}
                  />
                  <BilingualTextField
                    label="Tajuk Dalam Panel"
                    value={tab.headline}
                    onChange={(val) => {
                      const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                        i === idx ? { ...t, headline: val } : t
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                        },
                      });
                    }}
                  />
                  <BilingualTextField
                    label="Penerangan Panel"
                    multiline
                    rows={2}
                    value={tab.body}
                    onChange={(val) => {
                      const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                        i === idx ? { ...t, body: val } : t
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                        },
                      });
                    }}
                  />
                  <BilingualListField
                    label="Senarai Poin"
                    value={tab.points}
                    onChange={(val) => {
                      const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                        i === idx ? { ...t, points: val } : t
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                        },
                      });
                    }}
                    itemLabel="Poin"
                  />
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <BilingualTextField
                      label="Teks Butang Utama"
                      value={tab.cta}
                      onChange={(val) => {
                        const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                          i === idx ? { ...t, cta: val } : t
                        );
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                          },
                        });
                      }}
                    />
                    <BilingualTextField
                      label="Teks Pautan Sekunder"
                      value={tab.secondaryCta}
                      onChange={(val) => {
                        const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                          i === idx ? { ...t, secondaryCta: val } : t
                        );
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                          },
                        });
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SingleTextField
                      label="URL Butang Utama"
                      value={tab.href}
                      onChange={(val) => {
                        const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                          i === idx ? { ...t, href: val } : t
                        );
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                          },
                        });
                      }}
                    />
                    <SingleTextField
                      label="URL Pautan Sekunder"
                      value={tab.secondaryHref}
                      onChange={(val) => {
                        const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                          i === idx ? { ...t, secondaryHref: val } : t
                        );
                        onChange({
                          ...draft,
                          siteCopy: {
                            ...draft.siteCopy,
                            materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                          },
                        });
                      }}
                    />
                  </div>
                  <ImageUploadField
                    label="Gambar Tab Bahan"
                    value={tab.image}
                    onChange={(url) => {
                      const nextTabs = draft.siteCopy.materials.tabs.map((t, i) =>
                        i === idx ? { ...t, image: url } : t
                      );
                      onChange({
                        ...draft,
                        siteCopy: {
                          ...draft.siteCopy,
                          materials: { ...draft.siteCopy.materials, tabs: nextTabs },
                        },
                      });
                    }}
                    prefix={`material-tab-${idx + 1}`}
                    presets={PRODUCT_IMAGE_PRESETS}
                  />
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {subTab === "closing-nav" && (
        <div
          id="landing-panel-closing-nav"
          role="tabpanel"
          aria-labelledby="landing-subtab-closing-nav"
          className="space-y-6"
        >
          <SectionCard title="Seksyen Penutup Halaman Utama">
            <BilingualTextField
              label="Kicker"
              value={draft.siteCopy.closing.kicker}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    closing: { ...draft.siteCopy.closing, kicker: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Tajuk Penutup"
              value={draft.siteCopy.closing.heading}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    closing: { ...draft.siteCopy.closing, heading: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Teks Penutup"
              multiline
              rows={2}
              value={draft.siteCopy.closing.body}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    closing: { ...draft.siteCopy.closing, body: val },
                  },
                })
              }
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label="Butang Utama"
                value={draft.siteCopy.closing.primaryCta}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      closing: { ...draft.siteCopy.closing, primaryCta: val },
                    },
                  })
                }
              />
              <BilingualTextField
                label="Butang Sekunder"
                value={draft.siteCopy.closing.secondaryCta}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      closing: { ...draft.siteCopy.closing, secondaryCta: val },
                    },
                  })
                }
              />
            </div>
          </SectionCard>

          <SectionCard title="Navigasi & Footer">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label="Label Menu Utama"
                value={draft.siteCopy.nav.home}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      nav: { ...draft.siteCopy.nav, home: val },
                    },
                  })
                }
              />
              <BilingualTextField
                label="Label Menu Produk"
                value={draft.siteCopy.nav.products}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      nav: { ...draft.siteCopy.nav, products: val },
                    },
                  })
                }
              />
              <BilingualTextField
                label="Label Menu Pembayaran"
                value={draft.siteCopy.nav.payment}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      nav: { ...draft.siteCopy.nav, payment: val },
                    },
                  })
                }
              />
              <BilingualTextField
                label="Label Menu Hubungi"
                value={draft.siteCopy.nav.contact}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      nav: { ...draft.siteCopy.nav, contact: val },
                    },
                  })
                }
              />
            </div>
            <BilingualTextField
              label="Butang CTA Header"
              value={draft.siteCopy.nav.primaryCta}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    nav: { ...draft.siteCopy.nav, primaryCta: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Tagline Footer"
              multiline
              rows={2}
              value={draft.siteCopy.footer.tagline}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    footer: { ...draft.siteCopy.footer, tagline: val },
                  },
                })
              }
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label="Nota Postage Footer"
                value={draft.siteCopy.footer.postageNote}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      footer: { ...draft.siteCopy.footer, postageNote: val },
                    },
                  })
                }
              />
              <BilingualTextField
                label="Teks Hak Cipta"
                value={draft.siteCopy.footer.copyright}
                onChange={(val) =>
                  onChange({
                    ...draft,
                    siteCopy: {
                      ...draft.siteCopy,
                      footer: { ...draft.siteCopy.footer, copyright: val },
                    },
                  })
                }
              />
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
