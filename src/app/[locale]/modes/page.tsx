import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import JsonLd from "@/components/site/JsonLd";
import { Link } from "@/i18n/navigation";
import StudioLink from "@/components/site/StudioLink"; // --- play-on-arrival ---
import { SITE_NAME, assetPath, pageUrl } from "@/lib/site";
import { breadcrumbJsonLd, itemListJsonLd, pageMetadata } from "@/lib/seo";
import { modeShelves } from "@/lib/siteDesign";
import { MODE_PAGES_PATH, modePageModes, modePagePath } from "@/lib/modePages";
import { IconArrowRight } from "@/components/ui/icons";

/*
 * --- modes-index --- (Round two, C8) The modes index, /<locale>/modes/: every mode page, family by family (the wall's shelves
 * in its Featured order), so an address trimmed back from /modes/<slug>/ lands on a page and a crawler finds the fifty pages
 * from one list. Each row is the mode's card picture at thumbnail size, its name and its one-liner, and opens the mode's page;
 * the chips at the top jump to a family (plain anchors, no script). A mode page's trail leads here: "All modes" to the top
 * (the page's own name; the header's "Modes" is the wall), its family to that family's list (/modes/#loops), and so does its
 * closing "See every mode". The words are the modes' own (Modes.<id>.name and .description), the shelves'
 * names (SiteRedesign.families) and this page's few lines (ModePage.index). Drawn on the server: no client messages.
 * --- play-on-arrival --- (round three S2.2) the closing Open the studio plays the studio's run as it opens, as the hero's and
 * the header's do (StudioLink, lib/playOnArrival.ts).
 * --- html-room --- (round four S1.1) a row, its thumbnail and its name wear the site's classes modes-row, modes-thumb and
 * modes-name (globals.css), written once instead of in each of the fifty rows; `group` stays here (Tailwind cannot @apply it).
 * --- plate-redesign --- The page as an index of plates: the title in the page-title step, one sentence with the count, "Jump
 * to a family" as a row of text links (they wrap on a phone, each a 44 px target there), then each family as a group under an
 * ink rule that carries its name and its count. A row is a 96 px square plate, the mode's name, its one-liner and an arrow,
 * between hairlines: two columns from 1024 px, one below. Journey and Lab, one mode each, stand side by side from 1024 px.
 * The families come in the site's one order (lib/siteDesign.ts MODE_SHELF_IDS). The closing line is a sentence and a text
 * link to the studio: the page has no solid button, as nothing on it is the one next thing to do. No eyebrow, no chip.
 */

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ModePage.index" });
  const v = { siteName: SITE_NAME, count: modePageModes().length };
  return pageMetadata({ locale, path: MODE_PAGES_PATH, title: t("metaTitle", v), description: t("metaDescription", v) });
}

export default async function ModesIndexPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "ModePage.index" });
  const modes = await getTranslations({ locale, namespace: "Modes" });
  const site = await getTranslations({ locale, namespace: "SiteRedesign" });
  const shelves = modeShelves();
  const count = shelves.reduce((sum, shelf) => sum + shelf.modes.length, 0);
  // --- seo --- the list of the mode pages, in the page's order, and the trail Home > Modes
  const listJsonLd = itemListJsonLd({ name: t("title"), items: shelves.flatMap((shelf) => shelf.modes).map((mode) => ({ name: modes(`${mode}.name`), url: pageUrl(locale, modePagePath(mode)) })) });
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("badge"), path: MODE_PAGES_PATH }]);
  return (
    <div className="min-h-screen bg-bg text-ink">
      <JsonLd data={listJsonLd} />
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main id="content" data-modes-index="">
        <div className="site-container pb-16 pt-10 sm:pt-12 lg:pb-24 lg:pt-16">
          <header>
            <h1 className="type-d2 text-ink">{t("title")}</h1>
            <p className="type-lede mt-5 max-w-[34em] text-ink-2">{t("intro", { count })}</p>
          </header>

          {/* the families as anchors: a label and a row of text links that wraps (plain anchors, no script) */}
          <nav aria-label={t("jump")} className="mt-8 flex flex-col gap-x-6 gap-y-1 sm:flex-row sm:items-baseline lg:mt-10" data-testid="modes-index-jump">
            <span aria-hidden="true" className="type-ui shrink-0 text-ink-3">
              {t("jump")}
            </span>
            <ul className="-my-1 flex min-w-0 flex-wrap gap-x-6">
              {shelves.map((shelf) => (
                <li key={shelf.id} className="flex">
                  <a href={`#${shelf.id}`} className="text-link inline-flex items-center py-1 text-base font-medium [@media(pointer:coarse)]:min-h-11">
                    {site(`families.${shelf.id}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* (a family of one mode takes one of the two columns from 1024 px, so Journey and Lab share a line) */}
          <div className="mt-12 grid gap-x-6 gap-y-12 lg:mt-16 lg:grid-cols-2 lg:gap-y-16">
            {shelves.map((shelf) => {
              const wide = shelf.modes.length > 1;
              return (
                <section key={shelf.id} id={shelf.id} className={wide ? "min-w-0 scroll-mt-24 lg:col-span-2" : "min-w-0 scroll-mt-24"} aria-labelledby={`modes-index-${shelf.id}`} data-modes-index-shelf={shelf.id}>
                  <h2 id={`modes-index-${shelf.id}`} className="type-h2 flex items-baseline justify-between gap-4 border-b border-ink pb-2 text-ink">
                    {site(`families.${shelf.id}`)}
                    <span className="num type-ui text-ink-3">{shelf.modes.length}</span>
                  </h2>
                  <ul className={wide ? "grid grid-cols-1 gap-x-6 lg:grid-cols-2" : "grid grid-cols-1"}>
                    {shelf.modes.map((mode) => (
                      <li key={mode} className="flex min-w-0 border-b border-line">
                        <Link href={modePagePath(mode)} className="group modes-row" data-modes-index-mode={mode}>
                          {/* (the name follows: the picture says nothing a reader of the row would miss) */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={assetPath(`/modes/${mode}.webp`)} alt="" width={96} height={96} loading="lazy" decoding="async" className="modes-thumb" />
                          <div className="min-w-0 flex-1">
                            <h3 className="modes-name">{modes(`${mode}.name`)}</h3>
                            <p className="mt-1 text-[0.9375rem] leading-[1.47] text-ink-2">{modes(`${mode}.description`)}</p>
                          </div>
                          <IconArrowRight size={16} className="mt-1 hidden shrink-0 text-ink-3 transition-colors duration-150 group-hover:text-ink sm:block" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          <div className="mt-10 flex flex-col items-start gap-x-8 gap-y-3 sm:flex-row sm:items-baseline sm:justify-between lg:mt-12">
            <p className="type-body max-w-[56ch] text-ink-2">{t("outro")}</p>
            <StudioLink href="/simulator" className="text-link inline-flex shrink-0 items-center gap-2 text-base font-medium [@media(pointer:coarse)]:min-h-11">
              {site("nav.openStudio")}
              <IconArrowRight size={16} />
            </StudioLink>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
