import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import StudioLink from "./StudioLink"; // --- link-warm-up ---
import { buttonClass } from "@/components/ui/Button";
import { IconArrowRight } from "@/components/ui/icons";
import { modeShelves, modesForFilter } from "@/lib/siteDesign";
import DownloadAppButton from "./DownloadAppButton"; // --- desktop-exe ---
import LivePreview from "./LivePreview";
import { PLANS, formatUsd } from "@/lib/billing/config"; // --- paywall-gate ---
import { assetPath } from "@/lib/site"; // --- studio-first-open ---
import type { ModeId } from "@/lib/physics/types";
import { cardHref } from "@/lib/thumbnails/heroMoments"; // --- card-looks ---
import ShelfLink from "./ShelfLink"; // --- hero-shelves ---
import PlayLink from "./PlayLink"; // --- play-on-arrival ---
import ContinueLastVisit from "./ContinueLastVisit"; // --- last-studio ---

/*
 * --- site-redesign --- The landing hero: the headline (at most eight words), one sentence, the primary action, the way
 * to the modes wall and the Windows app; on the right, from 1024 px, the live mini simulation in its 9:16 frame. A row of
 * mono readouts underlines the claim with numbers instead of adjectives.
 * --- studio-first-open --- Below 1024 px the live frame comes after the text, under the first screen, so a row of four
 * well-known modes' pictures sits right under the buttons there: the first screen of a phone shows pictures, not only text,
 * and each opens its mode in the studio. (Background pictures, like the live frame's, not <img>: the mode cards stay the
 * page's only <img> of each preview, and a hidden row loads none.)
 * --- play-on-arrival --- (round two C2) The call to action and the pictures play their run as the studio opens (PlayLink,
 * lib/playOnArrival.ts).
 * --- inline-links --- (round four S1.3) The pricing line's link is underlined: its colour alone was 2.37:1 against the line.
 * --- link-pending --- (round four S1.3) The call to action and the pictures dim at the tap until the studio arrives
 * (StudioLink, PlayLink, lib/linkPending.ts).
 * --- last-studio --- (round four S3.2) A returning visitor's eyebrow is "Continue where you left off · <mode>", a link back to
 * their last studio (ContinueLastVisit: after mount, from this browser's own memory; the page's HTML keeps the eyebrow).
 * --- sideways-hero --- (round four S3.2) On a phone held sideways (landscape, at most 500 px high) the hero's paddings and gaps
 * shrink and the headline and its line take the screen's width, so the buttons sit in the first screen from 844 × 390 in every
 * language (in English they started at 404 px there). Download for Windows takes no row on a touch phone under 768 px, which
 * cannot run the app (the footer and the menu still link the download page).
 * --- lab-stage-name --- (round four follow-ups) `games`: Mode Lab's games' names by id, in the page's language (the page reads
 * its Blueprints messages on the server): Continue names a remembered game "Bar Jump", where it said "Mode Lab".
 */

/**
 * --- studio-first-open --- The modes of the phone's picture row: an escape, a battle, a maze and a rhythm machine.
 * --- first-screen --- (round five S4.2) The battle is Square Battle Royale, the site's own squares, not Fight League's league of
 * other people's characters (tests/heroRow.test.ts).
 */
export const HERO_MODES: readonly ModeId[] = ["classic", "battle", "maze", "songRing"];

export default function Hero({ games = {} }: { games?: Readonly<Record<string, string>> }) {
  const t = useTranslations("SiteRedesign");
  const modes = useTranslations("Modes"); // --- studio-first-open --- (server-side: the picture row's names)
  const desktop = useTranslations("DesktopLink"); // --- desktop-exe --- (server-side: the button's labels as props)
  const billing = useTranslations("Billing"); // --- paywall-gate --- (server-side: the line under the call to action)
  const locale = useLocale();
  const count = modesForFilter("all").length;
  return (
    <section className="border-b border-line" aria-labelledby="hero-title">
      <div className="site-container grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_270px] lg:gap-20 lg:py-20 xl:gap-28 [@media(orientation:landscape)_and_(max-height:500px)]:py-6">
        <div className="min-w-0">
          {/* --- last-studio --- the eyebrow, or for a returning visitor the way back to their last studio */}
          <ContinueLastVisit games={games}>
            <div className="eyebrow text-ink-3">{t("hero.eyebrow")}</div>
          </ContinueLastVisit>
          {/* --- sideways-hero --- (a phone held sideways: smaller gaps, and the headline and the line take the screen's width, two lines
              each instead of four in Polish and Spanish) */}
          <h1 id="hero-title" className="mt-5 max-w-[17ch] text-2xl font-bold text-ink sm:text-3xl lg:text-4xl [@media(orientation:landscape)_and_(max-height:500px)]:mt-3 [@media(orientation:landscape)_and_(max-height:500px)]:max-w-none">
            {t("hero.title")}
          </h1>
          <p className="mt-6 max-w-[46ch] text-base text-ink-2 sm:text-lg [@media(orientation:landscape)_and_(max-height:500px)]:mt-3 [@media(orientation:landscape)_and_(max-height:500px)]:max-w-[70ch]">{t("hero.sub", { count })}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3 [@media(orientation:landscape)_and_(max-height:500px)]:mt-5">
            <StudioLink className={buttonClass({ variant: "primary", size: "md" })} data-track="cta_click" data-track-id="hero_studio">
              {t("nav.openStudio")}
              <IconArrowRight size={18} />
            </StudioLink>
            {/* --- site-nav --- the way to the wall, for every visitor (it used to show only inside the Windows app). Second, so a
                phone keeps it on the first row beside the primary action and the hero grows by nothing. */}
            <a href="#modes" className={buttonClass({ variant: "ghost", size: "md" })}>
              {t("hero.seeModes")}
            </a>
            {/* --- sideways-hero --- not on a touch phone under 768 px: it cannot run the app (the wrapper adds no box of its own) */}
            <span className="contents [@media(pointer:coarse)_and_(max-width:767px)]:hidden">
              <DownloadAppButton label={desktop("heroButton")} note={desktop("heroNote")} />
            </span>
          </div>
          {/* --- studio-first-open --- below 1024 px: four modes' pictures, each a way into the studio with that mode */}
          <ul className="mt-6 grid max-w-md grid-cols-4 gap-2 sm:gap-3 lg:hidden" data-testid="hero-modes">
            {HERO_MODES.map((id) => {
              const name = modes(`${id}.name`);
              return (
                <li key={id} className="min-w-0">
                  <PlayLink href={cardHref(id) /* --- card-looks --- the look its picture shows */} className="group block rounded-lg" aria-label={t("hero.previewOpen", { mode: name })}>
                    <span aria-hidden="true" className="block aspect-square rounded-lg border border-line bg-surface-2 bg-cover bg-center transition-colors duration-150 group-hover:border-line-strong" style={{ backgroundImage: `url("${assetPath(`/modes/${id}.webp`)}")` }} />
                    <span className="mt-1.5 block text-xs leading-tight text-ink-2 group-hover:text-ink">{name}</span>
                  </PlayLink>
                </li>
              );
            })}
          </ul>
          {/* --- paywall-gate --- what is free and what Pro costs, under the call to action */}
          <p className="mt-4 max-w-[46ch] text-sm text-ink-3" data-testid="hero-pricing">
            {billing("landing.line", { price: formatUsd(PLANS.monthly.usd, locale) })}{" "}
            {/* --- site-nav --- (on a touch screen the link's target is 44 px high: the padding is taken back by the margin, so the line keeps its height) */}
            <Link href="/pricing" className="font-medium text-accent underline decoration-accent-dim underline-offset-4 hover:text-accent-strong [@media(pointer:coarse)]:-my-3 [@media(pointer:coarse)]:inline-block [@media(pointer:coarse)]:py-3" data-track="cta_click" data-track-id="hero_pricing">
              {billing("landing.link")}
            </Link>
          </p>
          <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-5">
            <div>
              <dt className="eyebrow text-ink-3">{t("hero.statModes")}</dt>
              <dd className="num mt-1 text-lg text-ink">{count}</dd>
            </div>
            <div>
              <dt className="eyebrow text-ink-3">{t("hero.statExport")}</dt>
              <dd className="num mt-1 text-lg text-ink">1080×1920</dd>
            </div>
            <div>
              <dt className="eyebrow text-ink-3">{t("hero.statPrice")}</dt>
              <dd className="num mt-1 text-lg text-ink">{t("hero.statPriceValue")}</dd>
            </div>
          </dl>
        </div>
        <LivePreview />
      </div>
    </section>
  );
}

/**
 * --- hero-shelves --- (Round two, C10) Below 1024 px, where the hero stacks and its live frame comes after the text, the modes
 * wall's shelves as chips right under the hero, each with its count: the first scroll past the hero meets a way into the
 * modes, not the looks row and today's challenge first. A chip opens the wall on its shelf (ShelfLink). One line that scrolls
 * sideways on a phone, wrapped from 640 px, like the wall's own chips; the words are the wall's (SiteRedesign.families) and
 * the row's own label (SiteRedesign.hero.shelvesLabel). From 1024 px the hero stands beside its live frame, about a screen
 * high, and the row is not drawn (display: none), so the page there is as it was.
 */
export function HeroShelves() {
  const s = useTranslations("SiteRedesign");
  const chip = "inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:border-line-strong hover:text-ink [@media(pointer:coarse)]:min-h-11";
  return (
    <nav aria-labelledby="hero-shelves-title" className="border-b border-line lg:hidden" data-testid="hero-shelves">
      <div className="site-container py-6">
        <p id="hero-shelves-title" className="eyebrow text-ink-3">
          {s("hero.shelvesLabel")}
        </p>
        {/* (under 640 px the line always runs past the screen's edge: it fades out there, as the wall's chips do, and its end
            padding lets the last chip scroll clear of the fade) */}
        <ul className="-mx-4 mt-3 flex min-w-0 gap-2 overflow-x-auto py-1 pl-4 pr-12 [mask-image:linear-gradient(to_right,#000_calc(100%_-_3rem),transparent)] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden">
          {modeShelves().map((shelf) => (
            <li key={shelf.id} className="flex shrink-0">
              <ShelfLink shelf={shelf.id} className={chip}>
                {s(`families.${shelf.id}`)}
                <span className="num text-xs text-ink-3">{shelf.modes.length}</span>
              </ShelfLink>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
