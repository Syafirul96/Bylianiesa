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
  { label: "TikTok Live Studio", url: "/images/products/tiktok-live-studio.jpg" },
  { label: "Beads & DIY", url: "/images/products/diy-beads-kit.jpg" },
  { label: "Charm Pack", url: "/images/products/charms-pack.jpg" },
  { label: "Custom Keychain", url: "/images/products/custom-keychain.jpg" },
  { label: "Lobster Clasps", url: "/images/products/lobster-clasps.jpg" },
  { label: "Ready Keychains", url: "/images/products/craft-atelier.jpg" },
];

const POSTER_PRESETS = [
  { label: "Charms Poster", url: "/images/highlights/highlight-charms-poster.jpg?v=2" },
  { label: "Clasps Poster", url: "/images/highlights/highlight-clasps-poster.jpg" },
  { label: "Custom Poster", url: "/images/highlights/highlight-custom-poster.jpg" },
  { label: "Hero Poster", url: "/images/hero-poster.jpg" },
];

const SUB_TABS: Array<{ id: LandingSubTab; label: string }> = [
  { id: "links-seo", label: "Links & SEO" },
  { id: "hero", label: "Hero & 3 Stages" },
  { id: "highlights", label: "Live Highlights" },
  { id: "story", label: "Studio Story" },
  { id: "materials", label: "DIY Material Tabs" },
  { id: "closing-nav", label: "Closing & Footer" },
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
      "TikTok and WhatsApp links synced across highlight cards, material tabs, and contact channels."
    );
  };

  const addMaterialTab = () => {
    const newTab: CmsMaterialTab = {
      id: `tab-${Date.now()}`,
      label: { en: "New Category", ms: "" },
      headline: { en: "New category headline.", ms: "" },
      body: {
        en: "Description of the category offered during Bylianiesa TikTok Live.",
        ms: "",
      },
      points: {
        en: ["Quality checked live on camera"],
        ms: [""],
      },
      image: "/images/products/charms-pack.jpg",
      imageAlt: { en: "Bylianiesa product photo", ms: "" },
      cta: { en: "Join TikTok Live", ms: "" },
      href: draft.links.tiktokUrl,
      secondaryCta: { en: "Browse products", ms: "" },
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
        aria-label="Home page sections"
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
            title="Primary Links & Hero Assets"
            description="Update the main TikTok Live and WhatsApp URLs used by CTA buttons across the storefront."
            actions={
              <button
                type="button"
                onClick={syncGlobalUrlsEverywhere}
                className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
              >
                Sync links to all CTAs
              </button>
            }
          >
            {syncMessage && (
              <p
                role="status"
                className="rounded-[10px] border border-hairline-silver bg-studio-mist px-4 py-3 text-[13px] font-medium text-ink"
              >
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
                label="Hero Video File (MP4)"
                value={draft.links.heroVideoUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, heroVideoUrl: val } })
                }
                hint="MP4 video path used by the Hero scroll animation."
              />
              <SingleTextField
                label="Hero Initial Poster"
                value={draft.links.heroPosterUrl}
                onChange={(val) =>
                  onChange({ ...draft, links: { ...draft.links, heroPosterUrl: val } })
                }
              />
            </div>
          </SectionCard>

          <SectionCard
            title="Metadata & SEO"
            description="Default browser tab title and Google / OpenGraph search description."
          >
            <BilingualTextField
              label="Site Title (SEO)"
              value={draft.seo.siteTitleDefault}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, siteTitleDefault: val } })
              }
            />
            <BilingualTextField
              label="Meta Description (SEO)"
              multiline
              rows={2}
              value={draft.seo.siteDescription}
              onChange={(val) =>
                onChange({ ...draft, seo: { ...draft.seo, siteDescription: val } })
              }
            />
            <ImageUploadField
              label="Social Share Preview Image (OpenGraph)"
              value={draft.seo.ogImage}
              onChange={(url) =>
                onChange({ ...draft, seo: { ...draft.seo, ogImage: url } })
              }
              prefix="og"
              presets={PRODUCT_IMAGE_PRESETS}
              aspectClass="aspect-video"
            />
            <BilingualTextField
              label="OpenGraph Image Alt Text"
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
            title="Hero Main Content"
            description="Hero scroll video animation stays intact; edit the overlay copy displayed at the top of the Hero here."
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
              label="Headline"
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
              label="Subheadline"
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
                label="Primary Button"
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
                label="Secondary Button"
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
              label="Scroll Hint"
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
            title="3 Hero Scroll Captions"
            description="Captions transition automatically as visitors scroll through the Hero video."
          >
            <div className="space-y-6">
              {draft.siteCopy.hero.stages.map((stage, idx) => (
                <div
                  key={stage.id}
                  className="space-y-4 rounded-[20px] border border-hairline-silver bg-studio-mist p-4 sm:p-5"
                >
                  <p className="text-[13px] font-semibold text-launch-orange">
                    {`Stage 0${idx + 1}`}
                  </p>
                  <BilingualTextField
                    label="Stage Tag"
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
                    label="Stage Title"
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
                    label="Stage Description"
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
            title="TikTok Live Highlights Carousel (3 Cards)"
            description="All three animated carousel cards stay preserved. Edit each title, destination URL, poster image, and video path."
          >
            <BilingualTextField
              label="Highlights Section Heading"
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
              label="Top-Right Link Label"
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
                    {`Highlight Card #${idx + 1}`}
                  </p>
                  <BilingualTextField
                    label="Card Title"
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
                      label="Destination URL (href)"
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
                      label="MP4 Video Path"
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
                      label="Slide Duration (ms)"
                      type="number"
                      value={String(card.durationMs)}
                      hint="Valid range: 2000 to 30000 milliseconds."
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
                    label="Card Poster Image"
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
                    label="Accessibility Label (Alt)"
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
            title="TikTok Live Studio Story Section"
            description="Edit the studio introduction, paragraphs, action buttons, and studio table photo."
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
              label="Section Heading"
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
              label="Story Paragraphs"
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
              itemLabel="Paragraph"
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label="Primary Button"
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
                label="Secondary Link"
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
              label="Studio Table Photo"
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
              label="Studio Photo Alt Text"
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
            title="Material Focus Tabs Section"
            description="Manage the main category tabs shown on the home page."
            actions={
              draft.siteCopy.materials.tabs.length < 6 ? (
                <button
                  type="button"
                  onClick={addMaterialTab}
                  className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-ink/85"
                >
                  + Add Tab
                </button>
              ) : null
            }
          >
            <BilingualTextField
              label="Section Heading"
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
              label="Section Subtitle"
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
                      {`Tab #${idx + 1}: ${tab.label.en || tab.label.ms}`}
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
                        Delete Tab
                      </button>
                    )}
                  </div>

                  <BilingualTextField
                    label="Tab Label"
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
                    label="Panel Headline"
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
                    label="Panel Description"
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
                    label="Key Points"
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
                    itemLabel="Point"
                  />
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <BilingualTextField
                      label="Primary Button Label"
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
                      label="Secondary Link Label"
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
                      label="Primary Button URL"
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
                      label="Secondary Link URL"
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
                    label="Material Tab Image"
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
          <SectionCard title="Home Page Closing Section">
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
              label="Closing Heading"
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
              label="Closing Body"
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
                label="Primary Button"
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
                label="Secondary Button"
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

          <SectionCard title="Navigation & Footer">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <BilingualTextField
                label="Home Menu Label"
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
                label="Products Menu Label"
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
                label="Payment Menu Label"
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
                label="Contact Menu Label"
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
              label="Header CTA Button"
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
              label="Footer Tagline"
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
                label="Footer Postage Note"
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
                label="Copyright Text"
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
