import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import ProseLayout from "@/components/site/ProseLayout";
import HomeGallery from "@/components/site/HomeGallery"; // --- guide-looks ---
import PlayLink from "@/components/site/PlayLink"; // --- play-on-arrival ---
import { Link } from "@/i18n/navigation";
import { startQuery } from "@/lib/studioLooks"; // --- pace-as-look --- (the button opens Classic's start look)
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
 * --- site-redesign --- the TikTok guide in the reading column: the lede, three sections, the call to action.
 * --- play-on-arrival --- (round three S2.2) the button plays its run as the studio opens (PlayLink, lib/playOnArrival.ts).
 * --- guide-looks --- (round three S2.2) The guide ends with ways on, not with one button: under the column the landing
 * page's row of six looks (HomeGallery, with its link to the whole gallery), then a link to the modes wall. The row's
 * closing rule is left out here: the footer's own follows.
 */
export default async function TikTokPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "TikTokBallVideos" });
  const site = await getTranslations({ locale, namespace: "SiteRedesign" }); // --- guide-looks ---
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("badge"), path: "/tiktok-ball-videos" }]); // --- seo --- the trail Home > this page (last child: the prose rules space siblings)
  const v = { siteName: SITE_NAME };
  return (
    <ProseLayout
      eyebrow={t("badge")}
      title={t("title")}
      lede={t("p1", v)}
      after={
        // --- guide-looks ---
        <div className="border-t border-line [&>section]:border-b-0" data-testid="guide-looks">
          <HomeGallery />
          {/* (the row's own bottom padding is taken back in part: the link belongs to the row; a quiet text link in the shape of
              the row's link to the gallery, so its focus ring stays on a phone's screen) */}
          <div className="site-container -mt-6 pb-12 sm:-mt-8 sm:pb-16">
            <Link href="/#modes" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 transition-colors duration-150 hover:text-ink [@media(pointer:coarse)]:min-h-11" data-testid="guide-modes">
              {site("hero.seeModes")}
              <IconArrowRight size={16} />
            </Link>
          </div>
        </div>
      }
    >
      <p>{t("p2", v)}</p>
      <section>
        <h2>{t("h2_1")}</h2>
        <p>{t("p3", v)}</p>
        <p>{t("p4", v)}</p>
      </section>
      <section>
        <h2>{t("h2_2")}</h2>
        <p>{t("p5", v)}</p>
        <p>{t("p6", v)}</p>
      </section>
      <section>
        <h2>{t("h2_3")}</h2>
        <p>{t("p7", v)}</p>
        <p>{t("p8", v)}</p>
      </section>
      <div className="not-prose border-t border-line pt-8">
        {/* --- site-nav --- (under 640 px the label may wrap: in Polish and Spanish it is wider than a 320 px screen) */}
        <PlayLink href={`/simulator?${startQuery("classic")}`} className={buttonClass({ variant: "primary", size: "md", className: "max-w-full max-sm:h-auto max-sm:py-2 max-sm:whitespace-normal" })} data-track="cta_click" data-track-id="tiktok_cta">
          {t("cta")}
          <IconArrowRight size={16} />
        </PlayLink>
      </div>
      <JsonLd data={breadcrumbs} />
    </ProseLayout>
  );
}
