import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import JsonLd from "@/components/site/JsonLd";
import GalleryShelfMemory from "@/components/site/GalleryShelfMemory"; // --- site-nav ---
import { hasLocale } from "next-intl";
import { pageLine } from "@/i18n/oneLetterWords"; // --- polish-spacing ---
import { routing, type Locale } from "@/i18n/routing";
import { GALLERY, GALLERY_COUNT, START_LOOK_MODES, galleryHref, startLookHref } from "@/content/gallery";
import { SITE_NAME, assetPath, pageUrl } from "@/lib/site";
import { breadcrumbJsonLd, itemListJsonLd, pageMetadata } from "@/lib/seo"; // --- seo ---
import { MODE_SHELF_IDS, modesOnShelf, shelfOf, type ShelfId } from "@/lib/siteDesign"; // --- site-nav ---
import type { ModeId } from "@/lib/physics/types"; // --- gallery-every-mode ---
import { IconArrowRight } from "@/components/ui/icons";
import PlayLink from "@/components/site/PlayLink"; // --- play-on-arrival ---
import StudioLink from "@/components/site/StudioLink"; // --- play-on-arrival ---

/*
 * --- daily-gallery --- The preset gallery: curated setups (src/content/gallery.ts) with their preview images and a "Try it"
 * link that opens the simulator with the preset applied. --- site-redesign --- a wall of poster cards (the modes wall's
 * card): the picture, the name with the mode as its tag, two lines of description and the one Try it link, stretched over
 * the whole card so the picture opens it too.
 * --- site-nav --- Two cards a row from 360 px (a phone showed one a screen), the first row's pictures load with the page,
 * and the modes wall's shelf chips filter the presets by their mode's shelf. The chips are radio buttons styled as chips,
 * as on the changelog: they work without scripts, and the CSS hides the cards of the other shelves. The chosen shelf goes
 * into the address (?family=music, GalleryShelfMemory.tsx), so Back from a preset and a reload show it again.
 * --- gallery-every-mode --- Every mode has a preset now, so a second row of chips names the modes of the chosen shelf (none
 * under All, where fifty chips would push the cards out of the first screen), each with its number of presets when it has
 * more than one, after an All chip that shows the whole shelf again. (E2 review) The mode chips are a radio group of their
 * own (gallery-mode, with its own legend): one Tab stop for the shelves and one for the modes, the arrow keys stay in one row
 * and reach every chip of it (in one group with the shelves, the arrows stepped from shelf to shelf and the keyboard reached
 * one mode chip of fifty). A mode filters only together with its own shelf, so a mode left on under another shelf hides
 * nothing; its rules are this page's own (modeFilterCss: one per mode, not a class each in the site's stylesheet), and the
 * mode goes into the address as ?family=music&mode=songRing.
 * --- icon-mask --- (round two, Q6) every card's Try it paints the page's one play mask (MaskIcon.tsx): 54 inline <svg> copies
 * were 19 KB of the HTML and as much again of its RSC payload.
 * --- play-on-arrival --- (round two C2) a card's Try it plays its run as the studio opens (PlayLink, lib/playOnArrival.ts).
 * (round three S2.2) and so does the page's closing button (StudioLink).
 * --- html-room --- (round four S1.1) the chips and the Try links wear the site's classes chip-shelf, chip-mode and poster-link
 * (globals.css), written once in the stylesheet instead of 59 chips' and 58 cards' long class strings in the HTML.
 * --- plate-redesign --- The gallery in the new design: the title in the page-title step, one sentence that carries the
 * count, the families as tabs on a hairline (the same radio buttons, each with its count, in the wall's order), the chosen
 * family's modes as chips, and a grid of square plates, four across from 1024 px, three from 640 px and two on a phone. A
 * look is its plate with a caption under it, the name in 600 and its one sentence: the plate and the caption are one link
 * (named "Try it: {name}" as before, described by the sentence), and the name is underlined under the pointer. No card, no
 * tag and no Try it button: the mode's name is on its chip. The page has no solid button: it closes with a text link.
 * The classes are gallery-tab, chip-mode, gallery-look, gallery-plate, gallery-name and gallery-text (globals.css).
 * --- plate-redesign --- (the start looks) The gallery leads with one look a mode in the house look (START_LOOK_MODES): the mode's
 * card picture, its name and its one sentence, and the link of its card, so the run in the picture is the run that opens. The
 * saved looks follow under a heading of their own, their links and their pictures as they were. The families and the modes
 * filter both lists and their counts count both. Only a saved look is a `data-gallery-card`, which is what the picture script
 * renders into public/gallery; a start look's picture is the card's, public/modes.
 */

/** Hides every card that is not on the chosen shelf (each class is written out: the CSS is built from the source text). */
const SHELF_FILTER: Record<ShelfId, string> = {
  escape: "has-[#gallery-shelf-escape:checked]:[&_li:not([data-shelf=escape])]:hidden",
  battle: "has-[#gallery-shelf-battle:checked]:[&_li:not([data-shelf=battle])]:hidden",
  music: "has-[#gallery-shelf-music:checked]:[&_li:not([data-shelf=music])]:hidden",
  loops: "has-[#gallery-shelf-loops:checked]:[&_li:not([data-shelf=loops])]:hidden",
  smash: "has-[#gallery-shelf-smash:checked]:[&_li:not([data-shelf=smash])]:hidden",
  journey: "has-[#gallery-shelf-journey:checked]:[&_li:not([data-shelf=journey])]:hidden",
  lab: "has-[#gallery-shelf-lab:checked]:[&_li:not([data-shelf=lab])]:hidden",
};
/**
 * --- gallery-every-mode --- The page's own rules for the mode chips: All hides the mode row; a shelf chip on keeps the mode
 * row to that shelf's modes (its All chip stays); a mode chip on, together with its own shelf's chip, hides the other modes'
 * cards. Mode and shelf ids are plain words, so the selectors need no quotes.
 */
function modeFilterCss(modes: readonly ModeId[], shelves: readonly ShelfId[]): string {
  const root = "#gallery-filter";
  // (under All the row is hidden: a shelf opens its modes, so the first screen keeps its cards and not a wall of fifty chips)
  const rules: string[] = [`${root}:has(#gallery-shelf-all:checked) [data-gallery-mode-row]{display:none}`];
  for (const shelf of shelves) rules.push(`${root}:has(#gallery-shelf-${shelf}:checked) [data-mode-chip]:not([data-shelf=${shelf}]){display:none}`);
  for (const mode of modes) rules.push(`${root}:has(#gallery-shelf-${shelfOf(mode)}:checked):has(#gallery-mode-${mode}:checked) [data-gallery-item]:not([data-mode=${mode}]){display:none}`);
  return rules.join("\n");
}

/** How many looks load their picture with the page: the first row at the widest layout (four columns). */
const FIRST_ROW = 4;

function localeOf(locale: string): Locale {
  return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Gallery" });
  const v = { siteName: SITE_NAME, count: GALLERY_COUNT };
  return pageMetadata({ locale, path: "/gallery", title: t("metaTitle", v), description: t("metaDescription", v) }); // --- seo ---
}

export default async function GalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = localeOf(locale);
  const t = await getTranslations({ locale, namespace: "Gallery" });
  const modes = await getTranslations({ locale, namespace: "Modes" });
  const site = await getTranslations({ locale, namespace: "SiteRedesign" });
  const v = { siteName: SITE_NAME, count: GALLERY_COUNT };
  // --- plate-redesign --- the mode of every look on the page, the start looks' and the saved looks': what the counts count
  const lookModes: readonly ModeId[] = [...START_LOOK_MODES, ...GALLERY.map((preset) => preset.mode)];
  // --- site-nav --- the shelves that hold a preset, in the wall's order, each with its number of presets
  const shelves = MODE_SHELF_IDS.map((id) => ({ id, count: lookModes.filter((mode) => shelfOf(mode) === id).length })).filter((shelf) => shelf.count > 0);
  // --- gallery-every-mode --- the modes that hold a preset, in the wall's order, each with its number of presets
  const modeChips = modesOnShelf("all")
    .map((id) => ({ id, count: lookModes.filter((mode) => mode === id).length }))
    .filter((chip) => chip.count > 0);
  // --- seo --- the list (builders in lib/seo.ts) and the trail Home > Gallery
  const listJsonLd = itemListJsonLd({ name: t("title", v), items: GALLERY.map((preset) => ({ name: preset.name[lang], url: `${pageUrl(locale, "/simulator")}?${preset.query}` })) });
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("badge"), path: "/gallery" }]);
  return (
    <div className="min-h-screen bg-bg text-ink">
      <JsonLd data={listJsonLd} />
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main id="content">
        <div className="site-container pb-16 pt-10 sm:pt-14 lg:pb-24 lg:pt-16">
          <header>
            <h1 className="type-d2 text-ink">{t("title", v)}</h1>
            <p className="type-lede mt-5 max-w-[34em] text-ink-2">{t("intro", v)}</p>
          </header>
          {/* The filter: the radios (each before its label), then the list. :has() on the wrapper hides the other shelves' cards. */}
          <div id="gallery-filter" className={shelves.map((shelf) => SHELF_FILTER[shelf.id]).join(" ")} data-testid="gallery-filter">
            <style dangerouslySetInnerHTML={{ __html: modeFilterCss(modeChips.map((chip) => chip.id), shelves.map((shelf) => shelf.id)) }} />
            {/* (min-w-0: a fieldset is as wide as its content by default, and the row would widen a phone's page instead of scrolling) */}
            <GalleryShelfMemory name="gallery-shelf" modeName="gallery-mode" />
            {/* --- plate-redesign --- the families as tabs: one line on a hairline (the fieldset's own inset line, so a tab's
                underline lies on it), scrolling sideways on a phone as the chips did
                (AX1-4) each radio button lies under its own label, not unseen at the row's start: the browser then brings the tab
                the arrow keys reach into view, and its focus ring is the button's own */}
            <fieldset className="gallery-tabs-rule">
              <legend className="sr-only">{t("filterLabel")}</legend>
              <div className="gallery-tabs" data-gallery-row="">
                {[{ id: "all" as const, count: GALLERY_COUNT }, ...shelves].map((shelf) => (
                  <span key={shelf.id} className="gallery-pick">
                    <input type="radio" name="gallery-shelf" id={`gallery-shelf-${shelf.id}`} value={shelf.id} defaultChecked={shelf.id === "all"} className="peer" />
                    <label htmlFor={`gallery-shelf-${shelf.id}`} className="gallery-tab">
                      {shelf.id === "all" ? site("modesWall.all") : site(`families.${shelf.id}`)}
                      <span className="num">{shelf.count}</span>
                    </label>
                  </span>
                ))}
              </div>
            </fieldset>
            {/* --- gallery-every-mode --- the chosen shelf's modes, the chips a size smaller: one line that scrolls sideways on a
                touch screen, as the shelves do on a phone, wrapped from 640 px for a mouse, which has no sideways scroll; a radio
                group of their own (E2 review), All first */}
            <fieldset className="min-w-0" data-gallery-mode-row="">
              <legend className="sr-only">{t("modeFilterLabel")}</legend>
              <div className="gallery-chips" data-gallery-row="" data-testid="gallery-mode-chips">
                <span className="gallery-pick">
                  <input type="radio" name="gallery-mode" id="gallery-mode-all" value="all" defaultChecked className="peer" />
                  <label htmlFor="gallery-mode-all" className="chip-mode">
                    {site("modesWall.all")}
                  </label>
                </span>
                {modeChips.map((chip) => (
                  <span key={chip.id} className="gallery-pick" data-mode-chip={chip.id} data-shelf={shelfOf(chip.id)}>
                    <input type="radio" name="gallery-mode" id={`gallery-mode-${chip.id}`} value={chip.id} className="peer" />
                    <label htmlFor={`gallery-mode-${chip.id}`} className="chip-mode">
                      {modes(`${chip.id}.name`)}
                      {chip.count > 1 && <span className="num opacity-70">{chip.count}</span>}
                    </label>
                  </span>
                ))}
              </div>
            </fieldset>
            {/* --- plate-redesign --- the start looks: one a mode in the house look, its card's picture and its card's link */}
            <h2 className="type-h3 mt-8 text-ink lg:mt-10">{t("startTitle")}</h2>
            <ul className="gallery-grid" data-testid="gallery-start-grid">
              {START_LOOK_MODES.map((mode, index) => {
                const name = modes(`${mode}.name`);
                return (
                  <li key={mode} className="min-w-0" data-shelf={shelfOf(mode)} data-mode={mode} data-gallery-item="">
                    <PlayLink href={startLookHref(mode)} aria-label={t("tryAria", { name })} aria-describedby={`start-${mode}`} className="group gallery-look" data-testid="gallery-start-try" data-gallery-start={mode} data-track="cta_click" data-track-id="gallery_start">
                      <span className="gallery-plate">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={assetPath(`/modes/${mode}.webp`)} alt={t("imageAlt", { name })} loading={index < FIRST_ROW ? "eager" : "lazy"} fetchPriority={index < FIRST_ROW ? "high" : undefined} decoding="async" width={480} height={480} />
                      </span>
                      <h3 className="gallery-name">{pageLine(lang, name)}</h3>
                      <span id={`start-${mode}`} className="gallery-text">
                        {pageLine(lang, modes(`${mode}.description`))}
                      </span>
                    </PlayLink>
                  </li>
                );
              })}
            </ul>
            {/* --- plate-redesign --- (pages review) two across on every phone, down to 320 px (it fell to one column under 360 px) */}
            <h2 className="type-h3 mt-14 border-t border-line pt-8 text-ink lg:mt-20">{t("savedTitle")}</h2>
            <ul className="gallery-grid" data-testid="gallery-grid">
              {GALLERY.map((preset) => {
                const name = preset.name[lang];
                return (
                  <li key={preset.id} className="min-w-0" data-shelf={shelfOf(preset.mode)} data-mode={preset.mode} data-gallery-item="">
                    <article
                      id={preset.id}
                      className="min-w-0 scroll-mt-24"
                      data-gallery-card={preset.id}
                      data-gallery-mode={preset.mode}
                      data-gallery-query={preset.query}
                      data-preview-at={preset.previewAt}
                      data-preview-camera={preset.camera ? JSON.stringify(preset.camera) : undefined}
                    >
                      {/* (the link is named "Try it: {name}" and described by its sentence; the plate and the caption open the look) */}
                      <PlayLink href={galleryHref(preset)} aria-label={t("tryAria", { name })} aria-describedby={`${preset.id}-text`} className="group gallery-look" data-testid="gallery-try" data-track="cta_click" data-track-id="gallery_try">
                        <span className="gallery-plate">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={assetPath(`/gallery/${preset.id}.webp`)} alt={t("imageAlt", { name })} loading="lazy" decoding="async" width={360} height={360} />
                        </span>
                        <h3 className="gallery-name">{pageLine(lang, name)}</h3>
                        <span id={`${preset.id}-text`} className="gallery-text">
                          {pageLine(lang, preset.description[lang])}
                        </span>
                      </PlayLink>
                    </article>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="mt-12 flex flex-col items-start gap-x-8 gap-y-3 border-t border-line pt-8 sm:flex-row sm:items-baseline sm:justify-between lg:mt-16">
            <p className="type-body max-w-[56ch] text-ink-2">{t("outro")}</p>
            <StudioLink href="/simulator" className="text-link inline-flex shrink-0 items-center gap-2 text-base font-medium [@media(pointer:coarse)]:min-h-11">
              {t("cta")}
              <IconArrowRight size={16} />
            </StudioLink>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
