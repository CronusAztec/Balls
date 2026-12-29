import fs from "fs";
import path from "path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import JsonLd from "@/components/site/JsonLd";
import PlayLink from "@/components/site/PlayLink"; // --- play-on-arrival ---
import { Link } from "@/i18n/navigation";
import { pageLine } from "@/i18n/oneLetterWords"; // --- polish-spacing ---
import { routing, type Locale } from "@/i18n/routing";
import { SITE_NAME, absoluteUrl, assetPath } from "@/lib/site";
import { OG_SIZE, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { modeNeighbours, shelfOf } from "@/lib/siteDesign";
import { cardHref } from "@/lib/thumbnails/heroMoments";
import { MESSAGE_VALUES, MODE_FIRST_SETTINGS, MODE_INTROS, MODE_PAGES_PATH, MODE_PAGE_HOW, MODE_PAGE_INTROS, modeMetaDescription, modeOfSlug, modeOgImagePathIn, modePageLooks, modePageModes, modePageOtherLooks, modePagePath, modeSettingLineKey, modeSlug, relatedModes, starterSettings } from "@/lib/modePages";
import type { ModeId } from "@/lib/physics/types";
import { THUMB_TALL_SIZE } from "@/lib/thumbnails/heroFrame"; // --- plate-redesign ---
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { IconArrowRight } from "@/components/ui/icons";

/*
 * --- mode-pages --- (Lane E, E3) A page for every mode, in every language: /<locale>/modes/<slug>/ (lib/modePages.ts names the
 * addresses). The mode's card picture and its one-liner, "Open in the studio" as the main action (the card's own look and seed,
 * so the run in the picture is the one that opens), how the mode plays (its panel section's intro), its looks (the gallery's
 * presets with their pictures, then Plain, the card's look and the daily challenge's), the first settings of its own block
 * with a line each and the basics every mode starts with, and the modes next to it on its shelf. Its own title, description,
 * canonical address, hreflang set and social card (public/og/modes/<slug>.jpg, drawn from the card picture). The words on it
 * are the mode's own messages, the panel's and the gallery's, so no page repeats another, and (--- mode-page-words --- Round
 * two, C3) each first setting's line is the page's own, ModePage.setting.<mode>.<n>, in place of the studio's tooltip.
 * --- modes-index --- (Round two, C8) Its trail leads to the modes index (/<locale>/modes/): "All modes", then the mode's
 * family on it (/modes/#loops), and the BreadcrumbList says Home > All modes > the mode. Its closing "See every mode" leads
 * to the index too (C-g2 review): the header's "Modes" is the wall, so one name never leads to two pages.
 * --- play-on-arrival --- (Round two, C2) Open in the studio (the buttons and the picture) plays its run as the studio opens
 * (PlayLink, lib/playOnArrival.ts). (C-g3 review) So do the looks' Try it and the other looks, as the gallery's Try it does.
 * --- plate-redesign --- One template, the fifty modes: the mode's picture as a plate at the left from 768 px (it stays in
 * view while its text scrolls by), at the right the trail, the name in the page-title step, the one-liner as the lede, the
 * page's ONE solid button "Open {name} in the studio" and a text link to the looks, then How it plays. The plate is
 * 9:16, the clip a visitor gets in the page's language (PG1-5: public/modes/tall/<locale>, written by scripts/generate-mode-previews.mjs):
 * four columns of twelve from 1024 px and never taller than the window, so it stands whole while the text scrolls. A mode without a
 * tall picture shows its card picture, a square of five columns and at most 480 px; a dense screen gets the 960 px one where the mode
 * has it (public/modes/large).
 * On a phone the plate follows the head and How it plays follows the plate. The page has no frames of a run, so How it plays
 * is its sentences. Then three ruled sections with a side head, as the home page's: the first settings to change (rows: a
 * name and one sentence; the basics as a line of names), the looks (square plates with a caption, each one link; the other
 * looks as text links) and the related modes (rows: name, one-liner, arrow), closed by the Next mode line (the wall's next
 * mode, lib/siteDesign.ts modeNeighbours, as the studio's Next mode) and the way into the studio as a text link.
 */

/** --- plate-redesign --- (PG1-5) The mode's 9:16 picture in the page's language, or null while it has not been rendered. */
function tallPicture(mode: ModeId, locale: string): string | null {
  const file = `/modes/tall/${locale}/${mode}.webp`;
  return fs.existsSync(path.join(process.cwd(), "public", file)) ? assetPath(file) : null;
}

/**
 * --- plate-redesign --- The plate's sources: the 480 px card picture and the 960 px one beside it. Read while the page is built:
 * a mode whose large picture has not been rendered keeps the card picture alone, never a missing file.
 */
function largeSrcSet(mode: ModeId): string | undefined {
  if (!fs.existsSync(path.join(process.cwd(), "public", "modes", "large", `${mode}.webp`))) return undefined;
  return `${assetPath(`/modes/${mode}.webp`)} 480w, ${assetPath(`/modes/large/${mode}.webp`)} 960w`;
}

/** Every mode in every language is a page of the export; any other address is the site's 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return modePageModes().map((mode) => ({ mode: modeSlug(mode) }));
}

type Params = { params: Promise<{ locale: string; mode: string }> };

function localeOf(locale: string): Locale {
  return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
}

/**
 * A message by its full key ("Controls.pwDesc"), or null where the catalog lacks it (a renamed control shows nothing), with the
 * values the studio fills in (E3 review: MESSAGE_VALUES, so the arms tip says 64, not "{max}").
 */
async function messageOf(locale: string, full: string): Promise<string | null> {
  const dot = full.indexOf(".");
  const t = await getTranslations({ locale, namespace: full.slice(0, dot) as never });
  const key = full.slice(dot + 1);
  return t.has(key as never) ? (t(key as never, MESSAGE_VALUES[full] as never) as string) : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, mode: slug } = await params;
  const mode = modeOfSlug(slug);
  if (!mode) return {};
  const t = await getTranslations({ locale, namespace: "ModePage" });
  const modes = await getTranslations({ locale, namespace: "Modes" });
  const name = modes(`${mode}.name`);
  const description = modeMetaDescription(modes(`${mode}.description`), [t("metaMore"), t("metaShort")]);
  return pageMetadata({
    locale,
    path: modePagePath(mode),
    title: t("metaTitle", { name, siteName: SITE_NAME }),
    description,
    image: { url: absoluteUrl(modeOgImagePathIn(mode, locale)), ...OG_SIZE, alt: t("cardAlt", { name, siteName: SITE_NAME }), type: "image/jpeg" },
  });
}

export default async function ModePage({ params }: Params) {
  const { locale, mode: slug } = await params;
  const mode = modeOfSlug(slug);
  if (!mode) notFound();
  setRequestLocale(locale);
  const lang = localeOf(locale);
  const t = await getTranslations({ locale, namespace: "ModePage" });
  const modes = await getTranslations({ locale, namespace: "Modes" });
  const site = await getTranslations({ locale, namespace: "SiteRedesign" });
  const controls = await getTranslations({ locale, namespace: "Controls" });
  const gallery = await getTranslations({ locale, namespace: "Gallery" });
  const name = modes(`${mode}.name`);
  const shelf = shelfOf(mode);
  const shelfName = site(`families.${shelf}`);
  // (the studio block's intro, or for a block without one the page's own: E3 review, every page says how its mode plays)
  // --- plate-redesign --- (pages review) ... and the page's own words where the block's intro says what to set (MODE_PAGE_HOW)
  const intro = MODE_PAGE_HOW.includes(mode) ? t(`how.${mode}` as never) : MODE_INTROS[mode] ? await messageOf(locale, MODE_INTROS[mode]) : MODE_PAGE_INTROS.includes(mode) ? t(`intro.${mode}` as never) : null;
  const looks = modePageLooks(mode);
  const presets = looks.filter((look) => look.preset);
  const otherLooks = modePageOtherLooks(looks); // --- plate-redesign --- (PG1-14) not the picture's own: the main button opens that one
  const lone = presets.length === 1; // --- plate-redesign --- (pages review) one look is laid as a row
  // (each setting's name and its line; one a catalog lacks, a control renamed since, is left out)
  // --- mode-page-words --- the line is the page's own (ModePage.setting.<mode>.<n>), the studio's tooltip only where none is written yet
  const own = (await Promise.all((MODE_FIRST_SETTINGS[mode] ?? []).map(async (key, i) => ({ key, name: await messageOf(locale, key), line: (await messageOf(locale, modeSettingLineKey(mode, i))) ?? (await messageOf(locale, `${key}Tip`)) })))).filter((s): s is { key: string; name: string; line: string } => !!s.name && !!s.line);
  const basics = starterSettings(mode).filter((key) => controls.has(key as never));
  const ownSettings = own.length > 0; // (E3 review: a mode with no settings of its own titles the section as the basics)
  const related = relatedModes(mode);
  const studio = cardHref(mode);
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("index.badge"), path: MODE_PAGES_PATH }, { name, path: modePagePath(mode) }]); // --- modes-index --- Home > All modes > the mode
  const tall = tallPicture(mode, lang); // --- plate-redesign --- (PG1-5)
  // (beside a tall plate the text has seven columns, as wide as its lines are long)
  const textColumns = tall ? "md:col-span-7 md:col-start-6" : "md:col-span-6 md:col-start-7";
  const next = modeNeighbours(mode)?.next ?? null; // --- plate-redesign --- the Next mode line
  // --- plate-redesign --- a ruled row of two columns from 640 px: a name (220 px) and its sentence; the settings and the related
  // modes are set alike (PG1-15)
  const ruledRow = "grid gap-x-6 gap-y-1 border-t border-line py-3 last:border-b sm:grid-cols-[220px_minmax(0,1fr)] sm:items-baseline";
  const rowName = "min-w-0 break-words text-base font-semibold leading-[1.35] text-ink";
  const rowText = "min-w-0 text-[0.9375rem] leading-[1.47] text-ink-2";
  const textLink = "text-link inline-flex items-center gap-2 font-medium [@media(pointer:coarse)]:min-h-11";
  return (
    <div className="min-h-screen bg-bg text-ink">
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main id="content" data-mode-page={mode}>
        {/* the mode: from 768 px its plate at the left and beside it the trail, the name, the one-liner, the main action and
            how it plays; on a phone the head, the plate, then how it plays
            --- plate-redesign --- (pages review) the head starts where every page's does (the plate's top and the trail on
            the line of the other pages' titles: 56 px under the header from 640 px, 64 px from 1024 px; on a phone the
            trail's 44 px tap height is its air) */}
        <header className="site-container grid gap-y-8 pb-12 pt-6 sm:pt-14 md:grid-cols-12 md:grid-rows-[auto_1fr] md:gap-x-6 md:gap-y-0 md:pb-16 lg:pt-16">
          <div className={cx("min-w-0 md:row-start-1", textColumns)}>
            {/* --- modes-index --- the trail: every mode (the modes index), then this mode's family on it */}
            <nav aria-label={t("crumbLabel")} className="type-small text-ink-3">
              <ol className="flex flex-wrap items-center gap-x-1.5">
                <li className="flex">
                  <Link href={MODE_PAGES_PATH} className="text-link inline-flex items-center text-ink-2 [@media(pointer:coarse)]:min-h-11" data-testid="mode-page-index">
                    {t("index.badge")}
                  </Link>
                </li>
                <li className="flex items-center before:mr-1.5 before:text-ink-3 before:content-['/']">
                  <Link href={`${MODE_PAGES_PATH}#${shelf}`} className="text-link inline-flex items-center text-ink-2 [@media(pointer:coarse)]:min-h-11" data-testid="mode-page-shelf">
                    {shelfName}
                  </Link>
                </li>
              </ol>
            </nav>
            <h1 className="type-d2 mt-2 break-words text-ink sm:mt-3">{name}</h1>
            <p className="type-lede mt-5 max-w-[27em] text-ink-2">{pageLine(lang, modes(`${mode}.description`))}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              {/* (a long name wraps on a phone instead of widening the page) */}
              <PlayLink href={studio} className={buttonClass({ variant: "primary", size: "xl", wrap: true, className: "max-w-full text-balance max-sm:w-full" })} data-testid="mode-page-open">
                {t("openNamed", { name })}
              </PlayLink>
              {presets.length > 0 && (
                <a href="#looks" className={`${textLink} text-base`}>
                  {t("looksJump")}
                </a>
              )}
            </div>
          </div>
          {/* (the plate opens the studio too, for a pointer: the button beside it is the keyboard's and a reader's way) */}
          <PlayLink href={studio} className={cx(
              "block w-full bg-plate md:sticky md:top-[calc(var(--site-header-h)+1.5rem)] md:col-start-1 md:row-span-2 md:row-start-1 md:self-start",
              tall ? "aspect-[9/16] max-w-[420px] md:col-span-4 md:max-w-[max(13rem,calc((100svh-var(--site-header-h)-3rem)*9/16))]" : "aspect-square sm:max-md:max-w-[420px] md:col-span-5 md:max-w-[480px]",
            )} aria-label={t("open")} tabIndex={-1}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...(tall ? { src: tall, width: THUMB_TALL_SIZE.width, height: THUMB_TALL_SIZE.height } : { src: assetPath(`/modes/${mode}.webp`), srcSet: largeSrcSet(mode), sizes: "(min-width: 768px) 480px, 100vw", width: 480, height: 480 })} alt={modes("previewAlt", { name })} loading="eager" fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
          </PlayLink>
          {intro && (
            <section className={cx("min-w-0 md:row-start-2 md:mt-12", textColumns)} aria-labelledby="mode-how">
              <h2 id="mode-how" className="type-h3 text-ink">
                {t("howTitle")}
              </h2>
              <p className="type-body mt-2 max-w-[36em] text-ink-2">{pageLine(lang, intro)}</p>
            </section>
          )}
        </header>

        {/* the first settings: the mode's own block (each control's name and the page's line for it), then the basics every mode starts with */}
        <section className="border-t border-line" aria-labelledby="mode-settings" data-testid="mode-page-settings">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="mode-settings" className="type-h2 text-ink">
                {ownSettings ? t("settingsTitle") : t("basicsTitle")}
              </h2>
            </div>
            <div className="home-main">
              {ownSettings && (
                <dl>
                  {own.map((setting) => (
                    <div key={setting.key} className={ruledRow}>
                      <dt className={rowName}>{setting.name}</dt>
                      <dd className={rowText}>{setting.line}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {/* (E3 review) the basics as plain words in a line: names to look for in the studio, nothing that looks tappable */}
              <p className={ownSettings ? "mt-6 text-[0.9375rem] leading-[1.47] text-ink-2" : "text-[0.9375rem] leading-[1.47] text-ink-2"}>{ownSettings ? t("basicsAlso") : t("basicsOnly")}</p>
              <ul className="mt-1 flex flex-wrap gap-x-1.5 text-[0.9375rem] font-medium leading-[1.47] text-ink" data-testid="mode-page-basics">
                {basics.map((key) => (
                  <li key={key} className="after:content-[','] last:after:content-none">
                    {controls(key as never)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* the looks: the gallery's presets as plates with a caption, then the studio's other looks as text links */}
        <section id="looks" className="scroll-mt-[var(--site-header-h)] border-t border-line" aria-labelledby="mode-looks" data-testid="mode-page-looks">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="mode-looks" className="type-h2 text-ink">
                {t("looksTitle")}
              </h2>
              <p className="home-side-text">{t("looksIntro")}</p>
            </div>
            <div className="home-main">
              {/* --- plate-redesign --- (pages review) a mode with one look lays it as a row, the plate in the grid's first
                  column and its caption beside it in a larger step, instead of one plate alone in a grid of three */}
              {presets.length > 0 && (
                <ul className={lone ? "grid" : "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9"}>
                  {presets.map((look) => {
                    const preset = look.preset!;
                    const presetName = preset.name[lang];
                    return (
                      <li key={look.id} className="min-w-0" data-mode-page-look={look.id}>
                        <PlayLink href={look.href} aria-label={gallery("tryAria", { name: presetName })} aria-describedby={`look-${look.id}`} className={lone ? "group grid grid-cols-2 gap-x-4 sm:grid-cols-3 sm:gap-x-6" : "group block"} data-testid="mode-page-try">
                          <span className="block aspect-square bg-plate">
                            {/* (the link is named as the gallery's Try it is, and described by its caption: the picture adds no words) */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={assetPath(`/gallery/${preset.id}.webp`)} alt="" loading="lazy" decoding="async" width={360} height={360} className="h-full w-full object-cover" />
                          </span>
                          <span id={`look-${look.id}`} className={lone ? "type-caption block text-ink-2 sm:col-span-2 sm:max-w-[30em] sm:text-base sm:leading-[1.5]" : "type-caption mt-2.5 block text-ink-2"}>
                            <b className="font-semibold text-ink decoration-2 underline-offset-4 group-hover:underline">{pageLine(lang, presetName)}.</b> {pageLine(lang, preset.description[lang])}
                          </span>
                        </PlayLink>
                      </li>
                    );
                  })}
                </ul>
              )}
              {otherLooks.length > 0 && (
                <div className={presets.length > 0 ? "mt-8 flex flex-wrap items-baseline gap-x-6 gap-y-1" : "flex flex-wrap items-baseline gap-x-6 gap-y-1"}>
                  <span className="text-[0.9375rem] text-ink-3 max-sm:w-full">{t("otherLooks")}</span>
                  {/* --- strip-names --- (round two C6, Q7) each link is named for what it opens, "Open Race in the studio: Plain": the
                      "Or open it as" before them is not part of a link's name */}
                  {otherLooks.map((look) => (
                    <PlayLink key={look.id} href={look.href} aria-label={t("otherLookAria", { mode: name, look: look.name[lang] })} className={`${textLink} text-[0.9375rem]`} data-mode-page-other-look={look.id}>
                      {look.name[lang]}
                    </PlayLink>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* the modes next to it: its shelf's, as ruled rows, each opening its own page; then the wall's next mode */}
        <section className="border-t border-line" aria-labelledby="mode-related" data-testid="mode-page-related">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="mode-related" className="type-h2 text-ink">
                {t("relatedTitle")}
              </h2>
              {/* --- modes-index --- (C-g2 review) every mode: the modes index, as the trail's "All modes" (the header's "Modes" is the wall) */}
              <Link href={MODE_PAGES_PATH} className="home-side-link" data-testid="mode-page-all">
                {t("allModes")}
                <IconArrowRight size={16} />
              </Link>
            </div>
            <div className="home-main">
              <ul>
                {related.map((other: ModeId) => (
                  <li key={other} className={`group relative ${ruledRow} sm:grid-cols-[220px_minmax(0,1fr)_16px]`}>
                    <h3 className={rowName}>
                      {/* (the name is the link and its ::after covers the row) */}
                      <Link href={modePagePath(other)} className="decoration-2 underline-offset-4 after:absolute after:inset-0 after:content-[''] group-hover:underline" data-mode-page-related={other}>
                        {modes(`${other}.name`)}
                      </Link>
                    </h3>
                    <p className={rowText}>{pageLine(lang, modes(`${other}.description`))}</p>
                    <IconArrowRight size={16} className="hidden self-center text-ink-3 transition-colors duration-150 group-hover:text-ink sm:block" />
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-col gap-x-8 gap-y-2 xl:flex-row xl:items-baseline xl:justify-between">
                {next && (
                  <p className="text-[1.1875rem] leading-[1.3] text-ink-3" data-testid="mode-page-next">
                    {t.rich("nextMode", {
                      name: modes(`${next}.name`),
                      link: (chunks) => (
                        <Link href={modePagePath(next)} className="text-link font-semibold [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center">
                          {chunks}
                        </Link>
                      ),
                    })}
                  </p>
                )}
                {/* (the way into the studio at the page's end, a text link: the page's one solid button is at its top) */}
                <PlayLink href={studio} className={`${textLink} self-start text-base xl:shrink-0`} data-testid="mode-page-open-bottom">
                  {t("openNamed", { name })}
                  <IconArrowRight size={16} />
                </PlayLink>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
