"use client";

import { useState } from "react";
import type { Locale } from "@/data/products";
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

export function AdminLandingSection({
  draft,
  previousSavedTiktokUrl,
  previousSavedWhatsappUrl,
  lang,
  onChange,
}: {
  draft: CmsContent;
  previousSavedTiktokUrl: string;
  previousSavedWhatsappUrl: string;
  lang: Locale;
  onChange: (next: CmsContent) => void;
}) {
  const [subTab, setSubTab] = useState<LandingSubTab>("links-seo");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const subTabs: Array<{ id: LandingSubTab; ms: string; en: string }> = [
    { id: "links-seo", ms: "Pautan & SEO", en: "Links & SEO" },
    { id: "hero", ms: "Hero & 3 Tahap", en: "Hero & Stages" },
    { id: "highlights", ms: "Sorotan Live", en: "Highlights" },
    { id: "story", ms: "Cerita Studio", en: "Studio Story" },
    { id: "materials", ms: "Tab Bahan DIY", en: "Material Tabs" },
    { id: "closing-nav", ms: "Penutup & Footer", en: "Closing & Footer" },
  ];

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
      lang === "ms"
        ? "Pautan TikTok dan WhatsApp telah diselaraskan ke kad sorotan, tab bahan, dan saluran hubungi."
        : "TikTok and WhatsApp links have been synced to highlight cards, material tabs, and contact channels."
    );
  };

  const addMaterialTab = () => {
    const newTab: CmsMaterialTab = {
      id: `tab-${Date.now()}`,
      label: { ms: "Kategori Baharu", en: "New Category" },
      headline: { ms: "Tajuk kategori baharu.", en: "New category headline." },
      body: {
        ms: "Penerangan kategori yang ditawarkan semasa TikTok Live Bylianiesa.",
        en: "Description of items featured during Bylianiesa TikTok Live.",
      },
      points: {
        ms: ["Kualiti diperiksa di depan kamera Live"],
        en: ["Inspected up close on TikTok Live"],
      },
      image: "/images/products/charms-pack.jpg",
      imageAlt: { ms: "Gambar produk Bylianiesa", en: "Bylianiesa product image" },
      cta: { ms: "Masuk TikTok Live", en: "Join TikTok Live" },
      href: draft.links.tiktokUrl,
      secondaryCta: { ms: "Lihat produk", en: "Browse products" },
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
        aria-label={lang === "ms" ? "Bahagian Halaman Utama" : "Home sections"}
        className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap"
      >
        {subTabs.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSubTab(t.id);
                setSyncMessage(null);
              }}
              className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-ink text-gallery-white"
                  : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
              }`}
            >
              {t[lang]}
            </button>
          );
        })}
      </div>

      {subTab === "links-seo" && (
        <div className="space-y-6">
          <SectionCard
            title={lang === "ms" ? "Pautan Utama & Aset Hero" : "Global Links & Hero Media"}
            description={
              lang === "ms"
                ? "Ubah URL TikTok Live dan WhatsApp utama yang digunakan pada butang CTA seluruh laman."
                : "Update primary TikTok Live and WhatsApp URLs used across storefront CTAs."
            }
            actions={
              <button
                type="button"
                onClick={syncGlobalUrlsEverywhere}
                className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
              >
                {lang === "ms"
                  ? "Selaras pautan ke semua CTA"
                  : "Sync links to all CTAs"}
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
                label="TikTok Live URL"
                type="url"
                value={draft.links.tiktokUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, tiktokUrl: val } })
                }
              />
              <SingleTextField
                label="WhatsApp URL"
                type="url"
                value={draft.links.whatsappUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, whatsappUrl: val } })
                }
              />
              <SingleTextField
                label={lang === "ms" ? "Fail Video Hero (MP4)" : "Hero Video Path (MP4)"}
                value={draft.links.heroVideoUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, heroVideoUrl: val } })
                }
                hint={
                  lang === "ms"
                    ? "Laluan video MP4 untuk animasi scroll Hero asal."
                    : "MP4 video path used by the scroll-scrubbed Hero canvas."
                }
              />
              <SingleTextField
                label={lang === "ms" ? "Poster Awal Hero" : "Hero Poster Path"}
                value={draft.links.heroPosterUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, heroPosterUrl: val } })
                }
              />
            </div>
          </SectionCard>

          <SectionCard
            title={lang === "ms" ? "Metadata & SEO" : "Metadata & SEO"}
            description={
              lang === "ms"
                ? "Tajuk lalai tab pelayar dan penerangan carian Google / OpenGraph."
                : "Default browser title and search/OpenGraph description."
            }
          >
            <BilingualTextField
              label={lang === "ms" ? "Tajuk Laman Utama (SEO Title)" : "Default SEO Title"}
              value={draft.seo.siteTitleDefault}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, siteTitleDefault: val } })
              }
            />
            <BilingualTextField
              label={lang === "ms" ? "Penerangan Meta (SEO Description)" : "Meta Description"}
              multiline
              rows={2}
              value={draft.seo.siteDescription}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, siteDescription: val } })
              }
            />
            <ImageUploadField
              label={lang === "ms" ? "Gambar Pratonton Kongsi (OpenGraph)" : "OpenGraph Share Image"}
              value={draft.seo.ogImage}
              onChange={(url) =>
                onChange({ ...draft, seo: { ...draft.seo, ogImage: url } })
              }
              lang={lang}
              prefix="og"
              presets={PRODUCT_IMAGE_PRESETS}
              aspectClass="aspect-video"
            />
            <BilingualTextField
              label={lang === "ms" ? "Teks Alt Gambar OpenGraph" : "OpenGraph Image Alt"}
              value={draft.seo.ogImageAlt}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, ogImageAlt: val } })
              }
            />
          </SectionCard>
        </div>
      )}

      {subTab === "hero" && (
        <div className="space-y-6">
          <SectionCard
            title={lang === "ms" ? "Kandungan Utama Hero" : "Hero Primary Copy"}
            description={
              lang === "ms"
                ? "Animasi scroll video Hero dikekalkan sepenuhnya; teks di bahagian atas Hero boleh diubah di sini."
                : "Hero video scroll scrubbing stays untouched; edit the foreground Hero copy below."
            }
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
              label={lang === "ms" ? "Tajuk Utama (Headline)" : "Headline"}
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
              label={lang === "ms" ? "Subtajuk (Subheadline)" : "Subheadline"}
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
                label={lang === "ms" ? "Butang Utama" : "Primary CTA"}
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
                label={lang === "ms" ? "Butang Sekunder" : "Secondary CTA"}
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
              label={lang === "ms" ? "Petunjuk Scroll" : "Scroll Hint"}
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
            title={lang === "ms" ? "3 Tahap Kapsyen Scroll Hero" : "3 Hero Scroll Chapter Captions"}
            description={
              lang === "ms"
                ? "Kapsyen berubah secara automatik mengikut progres scroll video Hero."
                : "Captions update automatically as visitors scrub through the Hero video sequence."
            }
          >
            <div className="space-y-6">
              {draft.siteCopy.hero.stages.map((stage, idx) => (
                <div
                  key={stage.id}
                  className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
                >
                  <p className="text-[13px] font-semibold text-launch-orange">
                    {lang === "ms" ? `Tahap 0${idx + 1}` : `Stage 0${idx + 1}`}
                  </p>
                  <BilingualTextField
                    label={lang === "ms" ? "Tag Tahap" : "Stage Tag"}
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
                    label={lang === "ms" ? "Tajuk Tahap" : "Stage Title"}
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
                    label={lang === "ms" ? "Penerangan Tahap" : "Stage Body"}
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
        <SectionCard
          title={lang === "ms" ? "Karusel Sorotan TikTok Live (3 Kad)" : "Highlights Carousel (3 Cards)"}
          description={
            lang === "ms"
              ? "Tiga kad karusel animasi dikekalkan. Anda boleh sunting tajuk, pautan destinasi, poster, dan laluan video."
              : "Preserves the 3-card circular animated carousel. Edit titles, destination links, posters, and video paths."
          }
        >
          <BilingualTextField
            label={lang === "ms" ? "Tajuk Seksyen Sorotan" : "Highlights Section Heading"}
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
            label={lang === "ms" ? "Teks Pautan Kanan Atas" : "Header Action Link Label"}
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
                  {lang === "ms" ? `Kad Sorotan #${idx + 1}` : `Highlight Card #${idx + 1}`}
                </p>
                <BilingualTextField
                  label={lang === "ms" ? "Tajuk Kad" : "Card Title"}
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
                    label={lang === "ms" ? "Pautan Destinasi (href)" : "Destination Link (href)"}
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
                    label={lang === "ms" ? "Laluan Video MP4" : "Video Path (MP4)"}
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
                    label={lang === "ms" ? "Tempoh Slaid (ms)" : "Slide Duration (ms)"}
                    type="number"
                    value={String(card.durationMs)}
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
                  label={lang === "ms" ? "Gambar Poster Kad" : "Card Poster Image"}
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
                  lang={lang}
                  prefix={`highlight-${idx + 1}`}
                  presets={POSTER_PRESETS}
                  aspectClass="aspect-video"
                />
                <BilingualTextField
                  label={lang === "ms" ? "Label Aksesibiliti (Alt)" : "Media Alt Label"}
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
      )}

      {subTab === "story" && (
        <SectionCard
          title={lang === "ms" ? "Seksyen Cerita Studio TikTok Live" : "TikTok Live Studio Story Section"}
          description={
            lang === "ms"
              ? "Sunting teks pengenalan studio, senarai perenggan, butang tindakan, dan foto studio."
              : "Edit studio introduction copy, paragraphs, call-to-action buttons, and studio photograph."
          }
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
            label={lang === "ms" ? "Tajuk Seksyen" : "Section Heading"}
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
            label={lang === "ms" ? "Perenggan Cerita" : "Story Paragraphs"}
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
            lang={lang}
            itemLabel={lang === "ms" ? "Perenggan" : "Paragraph"}
          />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <BilingualTextField
              label={lang === "ms" ? "Butang Utama" : "Primary CTA"}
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
              label={lang === "ms" ? "Pautan Sekunder" : "Secondary Link"}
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
            label={lang === "ms" ? "Gambar Meja Studio" : "Studio Desk Image"}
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
            lang={lang}
            prefix="story"
            presets={PRODUCT_IMAGE_PRESETS}
            aspectClass="aspect-video"
          />
          <BilingualTextField
            label={lang === "ms" ? "Teks Alt Gambar Studio" : "Studio Image Alt"}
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
      )}

      {subTab === "materials" && (
        <SectionCard
          title={lang === "ms" ? "Seksyen Tab Fokus Bahan" : "Material Focus Tabs Section"}
          description={
            lang === "ms"
              ? "Urus tab kategori utama yang dipaparkan di halaman utama."
              : "Manage the interactive category tabs shown on the homepage."
          }
          actions={
            draft.siteCopy.materials.tabs.length < 6 ? (
              <button
                type="button"
                onClick={addMaterialTab}
                className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-ink/85"
              >
                {lang === "ms" ? "+ Tambah Tab" : "+ Add Tab"}
              </button>
            ) : null
          }
        >
          <BilingualTextField
            label={lang === "ms" ? "Tajuk Seksyen" : "Section Heading"}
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
            label={lang === "ms" ? "Subtajuk Seksyen" : "Section Subtitle"}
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
                    {lang === "ms" ? `Tab #${idx + 1}:` : `Tab #${idx + 1}:`}{" "}
                    {tab.label[lang]}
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
                      {lang === "ms" ? "Padam Tab" : "Remove Tab"}
                    </button>
                  )}
                </div>

                <BilingualTextField
                  label={lang === "ms" ? "Label Tab" : "Tab Label"}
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
                  label={lang === "ms" ? "Tajuk Dalam Panel" : "Panel Headline"}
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
                  label={lang === "ms" ? "Penerangan Panel" : "Panel Body"}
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
                  label={lang === "ms" ? "Senarai Poin" : "Feature Bullet Points"}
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
                  lang={lang}
                  itemLabel={lang === "ms" ? "Poin" : "Point"}
                />
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <BilingualTextField
                    label={lang === "ms" ? "Teks Butang Utama" : "Primary CTA Text"}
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
                    label={lang === "ms" ? "Teks Pautan Sekunder" : "Secondary Link Text"}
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
                    label={lang === "ms" ? "URL Butang Utama" : "Primary CTA URL"}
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
                    label={lang === "ms" ? "URL Pautan Sekunder" : "Secondary Link URL"}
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
                  label={lang === "ms" ? "Gambar Tab Bahan" : "Material Tab Image"}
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
                  lang={lang}
                  prefix={`material-tab-${idx + 1}`}
                  presets={PRODUCT_IMAGE_PRESETS}
                />
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {subTab === "closing-nav" && (
        <div className="space-y-6">
          <SectionCard
            title={lang === "ms" ? "Seksyen Penutup Halaman Utama" : "Homepage Closing Band"}
          >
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
              label={lang === "ms" ? "Tajuk Penutup" : "Closing Heading"}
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
              label={lang === "ms" ? "Teks Penutup" : "Closing Body"}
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
                label={lang === "ms" ? "Butang Utama" : "Primary CTA"}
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
                label={lang === "ms" ? "Butang Sekunder" : "Secondary CTA"}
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

          <SectionCard
            title={lang === "ms" ? "Navigasi & Footer" : "Navigation & Footer"}
          >
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label={lang === "ms" ? "Label Menu Utama" : "Nav Home Label"}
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
                label={lang === "ms" ? "Label Menu Produk" : "Nav Products Label"}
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
                label={lang === "ms" ? "Label Menu Pembayaran" : "Nav Payment Label"}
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
                label={lang === "ms" ? "Label Menu Hubungi" : "Nav Contact Label"}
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
              label={lang === "ms" ? "Butang CTA Header" : "Header CTA Button"}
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
              label={lang === "ms" ? "Tagline Footer" : "Footer Tagline"}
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
                label={lang === "ms" ? "Nota Postage Footer" : "Footer Postage Note"}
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
                label={lang === "ms" ? "Teks Hak Cipta" : "Copyright Text"}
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
