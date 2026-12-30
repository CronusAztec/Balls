import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import ProseLayout from "@/components/site/ProseLayout";
import HomeGallery from "@/components/site/HomeGallery"; // --- guide-looks ---
import PlayLink from "@/components/site/PlayLink"; // --- play-on-arrival ---
import ToolLink from "@/components/site/ToolLink"; // --- sourced-guide ---
import { GUIDE_READ, GUIDE_SOURCES } from "@/content/guideSources"; // --- sourced-guide ---
import { Link } from "@/i18n/navigation";
import { startQuery } from "@/lib/studioLooks"; // --- pace-as-look --- (the button opens Classic's start look)
import { studioToolHref } from "@/lib/studioOpen"; // --- sourced-guide ---
import { MODE_PAGES_PATH } from "@/lib/modePagePath";
import { SITE_NAME } from "@/lib/site";
import JsonLd from "@/components/site/JsonLd"; // --- seo ---
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { MODE_CARD_ORDER } from "@/lib/modes"; // --- review fix (ui-i18n) --- the mode count comes from the code
import { buttonClass } from "@/components/ui/Button";
import { IconArrowRight } from "@/components/ui/icons";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "TikTokBallVideos" });
  const v = { siteName: SITE_NAME, count: MODE_CARD_ORDER.length };
  return pageMetadata({ locale, path: "/tiktok-ball-videos", title: t("metaTitle", v), description: t("metaDescription", v) }); // --- seo ---
}

/*
 * --- site-redesign --- the TikTok guide in the reading column.
 * --- play-on-arrival --- (round three S2.2) the button plays its run as the studio opens (PlayLink, lib/playOnArrival.ts).
 * --- guide-looks --- (round three S2.2) The guide ends with ways on, not with one button: under the column the landing
 * page's row of six looks (HomeGallery, with its link to the whole gallery and one to the modes wall). The row's
 * closing rule is left out here: the footer's own follows.
 * --- sourced-guide --- Six short steps, each with a link to the tool that does it (lib/studioOpen.ts), then what nobody knows
 * and the sources with their dates (content/guideSources.ts). A message cites a source by its id as an empty tag, drawn as
 * the source's number, a link to its row in the list. The page promises nothing about views and names no creator or clip.
 */
const STEPS: readonly { id: "question" | "finish" | "length" | "vary" | "clean" | "openings"; href: string }[] = [
  { id: "question", href: studioToolHref("clipHookTitle") },
  { id: "finish", href: studioToolHref("clipCheck") },
  { id: "length", href: studioToolHref("videoDuration") },
  { id: "vary", href: MODE_PAGES_PATH },
  { id: "clean", href: studioToolHref("publish") },
  { id: "openings", href: studioToolHref("fastExportFps") },
];

export default async function TikTokPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "TikTokBallVideos" });
  const site = await getTranslations({ locale, namespace: "SiteRedesign" }); // --- guide-looks ---
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("badge"), path: "/tiktok-ball-videos" }]); // --- seo --- the trail Home > this page (last child: the prose rules space siblings)
  // --- sourced-guide ---
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "pl" ? "pl-PL" : locale === "es" ? "es-ES" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const cite = Object.fromEntries(
    GUIDE_SOURCES.map((source, i) => [
      source.id,
      () => (
        <sup className="num text-xs leading-none">
          <a href={`#source-${source.id}`} aria-label={t("sources.ref", { n: i + 1 })} className="text-link px-0.5">
            {i + 1}
          </a>
        </sup>
      ),
    ]),
  );
  const v = { siteName: SITE_NAME, count: MODE_CARD_ORDER.length, ...cite };
  // --- end sourced-guide ---
  return (
    <ProseLayout
      title={t("title")}
      lede={t("p1")}
      after={
        // --- guide-looks ---
        <div className="border-t border-line [&>section]:border-b-0" data-testid="guide-looks">
          {/* (the link to the modes wall stands under the row's own link to the gallery, in its shape) */}
          <HomeGallery
            more={
              <Link href="/#modes" className="home-side-link mt-2 [@media(pointer:coarse)]:mt-0" data-testid="guide-modes">
                {site("hero.seeModes")}
                <IconArrowRight size={16} />
              </Link>
            }
          />
        </div>
      }
    >
      <p>{t.rich("p2", v)}</p>
      {/* --- sourced-guide --- */}
      {STEPS.map(({ id, href }, i) => (
        <section key={id} data-guide-step={id}>
          <h2>
            <span className="num mr-3 text-ink-3">{i + 1}</span>
            {t(`steps.${id}.title`)}
          </h2>
          <p>{t.rich(`steps.${id}.p1`, v)}</p>
          <p>{t.rich(`steps.${id}.p2`, v)}</p>
          <ToolLink href={href} className="home-side-link" data-testid={`guide-tool-${id}`}>
            {t(`steps.${id}.tool`, { count: MODE_CARD_ORDER.length })}
            <IconArrowRight size={16} />
          </ToolLink>
        </section>
      ))}
      <section>
        <h2>{t("unknown")}</h2>
        <p>{t("p3")}</p>
        <p>{t("p4", { siteName: SITE_NAME })}</p>
        <p>{t.rich("p5", v)}</p>
      </section>
      <div className="not-prose border-t border-line pt-8">
        {/* --- site-nav --- (the label may wrap: in Polish and Spanish it is wider than a 320 px screen) */}
        <PlayLink href={`/simulator?${startQuery("classic")}`} className={buttonClass({ variant: "primary", size: "xl", wrap: true, className: "text-balance" })} data-track="cta_click" data-track-id="tiktok_cta">
          {t("cta")}
          <IconArrowRight size={16} />
        </PlayLink>
      </div>
      {/* --- sourced-guide --- the titles stay in English, as published */}
      <section data-testid="guide-sources">
        <h2>{t("sources.title")}</h2>
        <p>{t("sources.note", { read: day(GUIDE_READ) })}</p>
        <ol className="divide-y divide-line border-y border-line text-md">
          {GUIDE_SOURCES.map((source, i) => (
            <li key={source.id} id={`source-${source.id}`} className="mt-0! flex scroll-mt-24 gap-3 py-3">
              <span className="num w-6 shrink-0 text-ink-3">{i + 1}</span>
              <span className="min-w-0">
                <span className="text-ink">{source.publisher}</span>
                {": "}
                <a href={source.url} target="_blank" rel="noopener noreferrer" lang="en">
                  {source.title}
                </a>
                <span className="block text-ink-3">{source.date ? t(source.updated ? "sources.updated" : "sources.published", { date: day(source.date) }) : t("sources.undated", { read: day(GUIDE_READ) })}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <JsonLd data={breadcrumbs} />
    </ProseLayout>
  );
}
