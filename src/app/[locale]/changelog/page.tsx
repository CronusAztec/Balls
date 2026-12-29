import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import ProseLayout from "@/components/site/ProseLayout";
import ChangelogYourVersion from "@/components/site/ChangelogYourVersion";
import JsonLd from "@/components/site/JsonLd";
import { Link } from "@/i18n/navigation";
import { pageLine } from "@/i18n/oneLetterWords"; // --- polish-spacing ---
import PlayLink from "@/components/site/PlayLink"; // --- play-on-arrival ---
import { startQuery } from "@/lib/studioLooks"; // --- pace-as-look --- (a Try link opens the mode's start look)
import { pageMetadata, breadcrumbJsonLd } from "@/lib/seo"; // --- seo ---
import { pageClientNamespaces, pickMessages } from "@/i18n/clientMessages";
import { CHANGELOG, entryText, formatChangelogDate, latestRelease, type ChangeKind, type ChangelogRelease } from "@/content/changelog";
import { routing, type Locale } from "@/i18n/routing";
import { SITE_NAME, SITE_URL, pageUrl } from "@/lib/site";
import { IconChevronDown } from "@/components/ui/icons";
import { BUILD_COMMIT, BUILD_DAY, BUILD_VERSION } from "@/lib/buildInfo";

/*
 * --- changelog --- What changed, newest first. A static, indexable reading page: a line with the newest version of the website
 * and of the Windows app, then one section per release. Each section has the product and version as its heading ("Website
 * 1.10.0", "Windows app 1.3.0"), the release's headline, its date as a <time> and the items tagged New / Improved / Fixed,
 * and an anchor (#app-1-3-0) that the Windows app, CHANGELOG.md and the release notes link to. Every release stays on the
 * page, the older ones too, with no script needed. The data is src/content/changelog.json (text is plain, {siteName} is
 * filled in by entryText); the chrome text is the Changelog namespace. The filter chips are radio buttons styled as chips: they
 * work without scripts (the site is static), the CSS hides the other product's releases.
 * --- site-nav --- An item that announces modes (its `modes` in the data) ends with "Try it" and a link per mode, which
 * opens that mode in the studio: what is new is one tap from where it is announced.
 * --- play-on-arrival --- (round three S2.2) a Try link plays its run as the studio opens (PlayLink, lib/playOnArrival.ts).
 * --- inline-links --- (round four S1.3) the newest versions under the title are underlined links: they had the colour of the
 * words around them.
 * --- plate-redesign --- One ruled group a release on the page's whole column: the version, the release's one line and the
 * date in the side column, the items as a plain list in the main column, each with its kind as a word before it. The filter
 * is a radio group one can see: the word Show, then three radio buttons with their labels (still no script: the list hides
 * the other product by :has()). The contents rail stays at the left from 1280 px.
 * A kind is printed once for the items that share it in a row (a release of fixes said Fixed eleven times); a screen reader
 * hears it before every item.
 */

// --- plate-redesign --- the kind of an item is a word before it: New in the ink, the other two quieter. No colour, no capitals.
const KIND_STYLE: Record<ChangeKind, string> = { new: "font-semibold text-ink", improved: "font-medium text-ink-3", fixed: "font-medium text-ink-3" };
const KIND_KEY = { new: "kindNew", improved: "kindImproved", fixed: "kindFixed" } as const;
const FILTERS = ["all", "site", "app"] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Changelog" });
  const v = { siteName: SITE_NAME };
  // --- seo --- one helper builds the whole head (a page's own openGraph replaces the layout's, so it must be complete): lib/seo.ts
  return pageMetadata({ locale, path: "/changelog", title: t("metaTitle", v), description: t("metaDescription", v) });
}

// --- plate-redesign --- (pages review) a version's link is 44 px tall on a touch screen: the padding is the tap area and
// the margins take it back, so the line keeps its height
const touchPad = "[@media(pointer:coarse)]:-my-[13px] [@media(pointer:coarse)]:inline-block [@media(pointer:coarse)]:py-[13px]";

export default async function ChangelogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang: Locale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Changelog" });
  const site = await getTranslations({ locale, namespace: "SiteRedesign" });
  const gallery = await getTranslations({ locale, namespace: "Gallery" }); // --- site-nav --- "Try it"
  const modes = await getTranslations({ locale, namespace: "Modes" });
  const v = { siteName: SITE_NAME };
  /** "Website 1.10.0" / "Windows app 1.3.0" */
  const nameOf = (r: ChangelogRelease) => t(r.product === "app" ? "releaseApp" : "releaseSite", { version: r.version });
  const url = pageUrl(locale, "/changelog");
  const newest = [latestRelease("site"), latestRelease("app")].filter((r): r is ChangelogRelease => !!r);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: t("title", v),
    url,
    inLanguage: lang,
    description: t("metaDescription", v),
    dateModified: CHANGELOG[0]?.date,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: CHANGELOG.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: `${nameOf(r)} · ${r.date}`, description: entryText(r.headline[lang]), url: `${url}#${r.id}` })),
    },
  };
  return (
    <>
      <JsonLd data={jsonLd} />
      {/* --- seo --- Home > Changelog */}
      <JsonLd data={await breadcrumbJsonLd(locale, [{ name: t("badge"), path: "/changelog" }])} />
      <ProseLayout
        title={t("title", v)}
        lede={t("intro", v)}
        // the newest version of each product, each a link to its section, and the build this page was made from (--- build-identity ---):
        // its version and day; the commit is the line's title, not a word of it
        meta={
          <>
            <span data-testid="changelog-versions">
              {newest.map((r, i) => (
                <span key={r.id}>
                  {i > 0 && " · "}
                  <a href={`#${r.id}`} className={`text-link text-ink-2 ${touchPad}`}>
                    {nameOf(r)}
                  </a>
                </span>
              ))}
            </span>
            <span className="mt-1 block" data-testid="changelog-build" title={BUILD_COMMIT || undefined}>
              {t("buildLine", { build: [`v${BUILD_VERSION}`, BUILD_DAY].filter(Boolean).join(" · ") })}
            </span>
          </>
        }
        // --- plate-redesign --- (pages review) the contents rail follows the filter: an entry carries its product, and the
        // page hides the other product's entries by the list's own rule
        toc={CHANGELOG.map((r) => ({ id: r.id, label: nameOf(r), group: r.product }))}
        mainClassName="has-[#cl-site:checked]:[&_[data-toc-group=app]]:hidden has-[#cl-app:checked]:[&_[data-toc-group=site]]:hidden"
        tocLabel={site("prose.onThisPage")}
        plain
        width="wide"
        testId="changelog-page"
      >
        {/* Only the Windows app shows it (the bridge exists nowhere else); the client gets its own small namespace and only the ids it needs. */}
        <NextIntlClientProvider messages={pickMessages(await getMessages(), pageClientNamespaces("/changelog"))}>
          <ChangelogYourVersion appVersions={CHANGELOG.filter((r) => r.product === "app").map((r) => r.version)} />
        </NextIntlClientProvider>

        {/* --- plate-redesign --- the contents under 1280 px, where the margin has no room for the rail: closed, so the list starts where it did */}
        <details className="group mb-6 border-y border-line xl:hidden" data-testid="changelog-contents">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-[0.9375rem] font-medium text-ink [&::-webkit-details-marker]:hidden">
            {site("prose.onThisPage")}
            <IconChevronDown size={16} className="shrink-0 text-ink-3 group-open:rotate-180" />
          </summary>
          <ul className="columns-2 gap-x-3 pb-4 sm:columns-3 sm:gap-x-6">
            {CHANGELOG.map((r) => (
              <li key={r.id} data-toc-group={r.product}>
                <a href={`#${r.id}`} className="inline-flex min-h-9 items-center text-md text-balance text-ink-2 hover:text-ink hover:underline [@media(pointer:coarse)]:min-h-11">
                  {nameOf(r)}
                </a>
              </li>
            ))}
          </ul>
        </details>

        {/* The filter: a radio group, and the list. :has() on the wrapper hides the other product. */}
        <div
          className="has-[#cl-site:checked]:[&_[data-product=app]]:hidden has-[#cl-app:checked]:[&_[data-product=site]]:hidden"
          data-testid="changelog-list"
        >
          <fieldset className="flex flex-wrap items-center gap-x-6 gap-y-1">
            {/* (floated: a legend that floats is laid out with the radios, on their line)
                --- plate-redesign --- (pages review) from 640 px; on a phone it is the group's own line over the three radios,
                which then fit one row at 390 px in all three languages (the Polish words are the short ones for that) */}
            <legend className="text-[0.9375rem] font-medium text-ink sm:float-left">{t("filterLabel")}</legend>
            {FILTERS.map((f) => (
              <span key={f} className="inline-flex items-center gap-2">
                <input type="radio" name="changelog-filter" id={`cl-${f}`} value={f} defaultChecked={f === "all"} className="h-4 w-4 shrink-0 cursor-pointer" />
                <label htmlFor={`cl-${f}`} className="inline-flex min-h-9 cursor-pointer items-center text-[0.9375rem] whitespace-nowrap text-ink-2 [@media(pointer:coarse)]:min-h-11">
                  {t(f === "all" ? "filterAll" : f === "site" ? "filterSite" : "filterApp")}
                </label>
              </span>
            ))}
          </fieldset>

          <ol className="mt-6 border-b border-line" aria-label={t("title", v)}>
            {CHANGELOG.map((r) => (
              <li key={r.id} data-product={r.product} className="border-t border-line first:border-ink">
                <section id={r.id} aria-labelledby={`${r.id}-h`} className="grid scroll-mt-24 gap-x-6 gap-y-5 pb-10 pt-6 md:grid-cols-12 md:pb-12">
                  <header className="min-w-0 md:col-span-4 lg:col-span-3">
                    <h2 id={`${r.id}-h`} className="type-h3 text-ink">
                      <a href={`#${r.id}`} className={`decoration-2 underline-offset-4 hover:underline ${touchPad}`}>
                        {nameOf(r)}
                      </a>
                    </h2>
                    <p className="mt-1.5 text-[0.9375rem] leading-[1.47] text-pretty text-ink-2 md:max-w-[17.5em]" data-testid="changelog-headline">
                      {pageLine(lang, entryText(r.headline[lang])) /* --- polish-spacing --- */}
                    </p>
                    <time dateTime={r.date} className="num type-small mt-2 block text-ink-3">
                      {formatChangelogDate(r.date, lang)}
                    </time>
                  </header>
                  <ul className="min-w-0 space-y-3.5 md:col-span-8 lg:col-span-9">
                    {r.items.map((item, i) => {
                      const said = i > 0 && r.items[i - 1].kind === item.kind;
                      return (
                      <li key={i} className="relative grid gap-x-4 gap-y-0.5 sm:grid-cols-[5.5rem_minmax(0,1fr)]">
                        <span className={said ? "sr-only" : `type-small sm:pt-[3px] ${KIND_STYLE[item.kind]}`}>{t(KIND_KEY[item.kind])}</span>
                        <div className="min-w-0 max-w-[42rem] sm:col-start-2">
                          <p className="text-base leading-[1.5] text-ink-2">{pageLine(lang, entryText(item.text[lang]))}</p>
                          {/* --- site-nav --- the modes the item announces, each a link into the studio (a div: an item stays one paragraph) */}
                          {item.modes && item.modes.length > 0 && (
                            <div className="mt-1 flex flex-wrap items-baseline gap-x-4 text-[0.9375rem]" data-testid="changelog-try">
                              <span className="text-ink-3">{gallery("tryIt")}</span>
                              {item.modes.map((mode) => (
                                <PlayLink
                                  key={mode}
                                  href={`/simulator?${startQuery(mode)}`}
                                  aria-label={gallery("tryAria", { name: modes(`${mode}.name`) })}
                                  className="text-link font-medium [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center"
                                >
                                  {modes(`${mode}.name`)}
                                </PlayLink>
                              ))}
                            </div>
                          )}
                        </div>
                      </li>
                      );
                    })}
                  </ul>
                </section>
              </li>
            ))}
          </ol>
        </div>

        <p className="mt-10 flex max-w-[42rem] flex-wrap items-baseline gap-x-6 gap-y-2 text-base leading-[1.5] text-ink-2">
          <span>
            {t("outro")}{" "}
            <Link href="/feedback" className="text-link font-medium">
              {t("feedback")}
            </Link>
          </span>
          <Link href="/download" className={`text-link font-medium ${touchPad}`}>
            {t("download")}
          </Link>
        </p>
      </ProseLayout>
    </>
  );
}
