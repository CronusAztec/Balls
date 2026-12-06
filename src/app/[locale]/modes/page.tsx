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
import { buttonClass } from "@/components/ui/Button";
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
  const chip = "inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:border-line-strong hover:text-ink [@media(pointer:coarse)]:min-h-11";
  return (
    <div className="min-h-screen bg-bg text-ink">
      <JsonLd data={listJsonLd} />
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main id="content" data-modes-index="">
        <div className="site-container py-12 sm:py-16 lg:py-20">
          <header className="max-w-[680px]">
            <p className="eyebrow text-ink-3">
              {t("badge")} <span className="num text-ink-2">· {count}</span>
            </p>
            <h1 className="mt-3 text-2xl font-bold text-ink lg:text-3xl">{t("title")}</h1>
            <p className="mt-4 text-lg leading-relaxed text-ink-2">{t("intro")}</p>
          </header>

          {/* the families as anchors: one line that scrolls sideways on a phone, wrapped from 640 px (under 640 px the line runs
              past the screen's edge: it fades out there, as the wall's and the landing row's chips do, and its end padding lets
              the last chip scroll clear of the fade) */}
          <nav aria-label={t("jump")} className="mt-10 min-w-0" data-testid="modes-index-jump">
            <ul className="-mx-4 flex min-w-0 gap-2 overflow-x-auto py-1 pl-4 pr-12 [mask-image:linear-gradient(to_right,#000_calc(100%_-_3rem),transparent)] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden">
              {shelves.map((shelf) => (
                <li key={shelf.id} className="flex shrink-0">
                  <a href={`#${shelf.id}`} className={chip}>
                    {site(`families.${shelf.id}`)}
                    <span className="num text-xs opacity-70">{shelf.modes.length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {shelves.map((shelf) => (
            <section key={shelf.id} id={shelf.id} className="mt-14 scroll-mt-24" aria-labelledby={`modes-index-${shelf.id}`} data-modes-index-shelf={shelf.id}>
              <h2 id={`modes-index-${shelf.id}`} className="flex items-baseline gap-3 text-xl font-bold text-ink sm:text-2xl">
                {site(`families.${shelf.id}`)}
                <span className="num text-sm font-medium text-ink-3">{shelf.modes.length}</span>
              </h2>
              <ul className="mt-6 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                {shelf.modes.map((mode) => (
                  <li key={mode} className="flex min-w-0">
                    {/* (the row reaches 8 px past its column on each side, so the picture lines up with the family's heading) */}
                    <Link href={modePagePath(mode)} className="group -mx-2 flex min-w-0 flex-1 items-start gap-4 rounded-xl border border-transparent p-2 transition-colors duration-150 hover:border-line hover:bg-surface-1" data-modes-index-mode={mode}>
                      {/* (the name follows: the picture says nothing a reader of the row would miss) */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={assetPath(`/modes/${mode}.webp`)} alt="" width={64} height={64} loading="lazy" decoding="async" className="h-16 w-16 shrink-0 rounded-lg border border-line bg-surface-2 object-cover" />
                      <div className="min-w-0">
                        <h3 className="break-words font-sans text-md font-medium tracking-normal text-ink group-hover:text-accent">{modes(`${mode}.name`)}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-ink-2">{modes(`${mode}.description`)}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <div className="mt-16 flex flex-col items-start gap-5 border-t border-line pt-10 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-[56ch] text-md text-ink-2">{t("outro")}</p>
            <StudioLink href="/simulator" className={buttonClass({ variant: "primary", size: "md", className: "shrink-0" })}>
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
