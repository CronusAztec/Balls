import { useTranslations } from "next-intl";
import StudioLink from "./StudioLink"; // --- link-warm-up ---
import { buttonClass } from "@/components/ui/Button";
import { modeShelves, modesForFilter } from "@/lib/siteDesign";
import DownloadAppButton from "./DownloadAppButton"; // --- desktop-exe ---
import LivePreview, { type HeroWords } from "./LivePreview";
import { heroStillWords, type HeroMode } from "@/lib/heroStills"; // --- plate-redesign ---
import DailyChallengeCard from "./DailyChallengeCard"; // --- daily-gallery ---
import ShelfLink from "./ShelfLink"; // --- hero-shelves ---
import ContinueLastVisit from "./ContinueLastVisit"; // --- last-studio ---

/*
 * --- site-redesign --- The landing hero: the headline (at most eight words), one sentence, the primary action and the way
 * to the Windows app; beside them, from 1024 px, the live mini simulation in its 9:16 frame.
 * --- plate-redesign --- The first screen of the Plate: the title in the display size on two lines (its two sentences), the
 * lede, the one solid button and Download for Windows as a text link, then today's run as one small block under a hairline
 * (DailyChallengeCard). Beside the text, four columns of twelve, the 9:16 plate plays the live preview with its slate under
 * it (LivePreview); the text is centred against the plate. From 768 px, on a screen more than 500 px high (a tablet, a small
 * window), the two stand side by side too, the plate 296 px wide; else, on a phone however it is held, the plate follows the
 * text. Gone: the eyebrow, the
 * row of numbers, See the modes (the header's Modes goes to the wall), the phone's row of four pictures (the plate and the
 * six looks are the pictures there) and the line about the price (the lede says what Pro removes).
 * --- play-on-arrival --- (round two C2) The call to action plays its run as the studio opens (StudioLink, lib/playOnArrival.ts).
 * --- link-pending --- (round four S1.3) The call to action dims at the tap until the studio arrives (StudioLink, lib/linkPending.ts).
 * --- last-studio --- (round four S3.2) A returning visitor gets "Continue where you left off · <mode>", a link back to their
 * last studio, in a row of its own over the title (ContinueLastVisit: after mount, from this browser's own memory; the page's
 * HTML keeps the row empty). The row hangs over the text block and takes no room in it, so the title stays where it is.
 * --- sideways-hero --- (round four S3.2) On a phone held sideways (landscape, at most 500 px high) the hero's gaps shrink and
 * the lede takes the screen's width, so the button sits in the first screen from 844 × 390 in every language. Download for
 * Windows takes no row on a touch phone under 768 px, which cannot run the app (the footer and the menu still link the
 * download page).
 * --- lab-stage-name --- (round four follow-ups) `games`: Mode Lab's games' names by id, in the page's language (the page reads
 * its Blueprints messages on the server): Continue names a remembered game "Bar Jump", where it said "Mode Lab".
 */

export default function Hero({ games = {} }: { games?: Readonly<Record<string, string>> }) {
  const t = useTranslations("SiteRedesign");
  const desktop = useTranslations("DesktopLink"); // --- desktop-exe --- (server-side: the link's labels as props)
  const count = modesForFilter("all").length;
  // --- plate-redesign --- the live plate's words, the clip's own: the hook of each of its four modes and what its count counts,
  // and how the two stand over the still picture
  const hooks = useTranslations("ClipHooks");
  const canvas = useTranslations("Simulator");
  const wordsOf = (mode: HeroMode, count: string): HeroWords => ({ hook: hooks(mode), count, still: heroStillWords(mode, hooks(mode)) });
  const words: Readonly<Record<HeroMode, HeroWords>> = {
    classic: wordsOf("classic", canvas("canvasRingsLeft")),
    multiply: wordsOf("multiply", canvas("canvasBalls")),
    drop: wordsOf("drop", canvas("canvasHouseDropSettled")),
    grow: wordsOf("grow", canvas("canvasGrowShare")),
  };
  // --- plate-redesign --- the title's two sentences, a line each (one message: tests/siteRedesign.test.ts counts its words)
  const title = t("hero.title");
  const cut = title.indexOf(". ");
  const lines = cut > 0 ? [title.slice(0, cut + 1), title.slice(cut + 2)] : [title];
  return (
    <section className="border-b border-line" aria-labelledby="hero-title">
      <div className="site-container grid gap-y-6 pb-10 pt-10 sm:pb-14 sm:pt-12 md:max-lg:[@media(min-height:501px)]:grid-cols-[minmax(0,1fr)_18.5rem] md:max-lg:[@media(min-height:501px)]:items-center md:max-lg:[@media(min-height:501px)]:gap-x-8 lg:grid-cols-12 lg:items-center lg:gap-x-6">
        <div className="relative min-w-0 lg:col-span-8">
          {/* --- last-studio --- for a returning visitor the way back to their last studio; an empty row of the same height else */}
          <ContinueLastVisit games={games}>
            <div className="absolute inset-x-0 bottom-full mb-2.5 h-[18px] sm:mb-3.5 lg:mb-5.5" />
          </ContinueLastVisit>
          {/* (a sentence too long for its line breaks into even lines, so no word is left alone under it: "Opublikuj to, / co się stanie.") */}
          <h1 id="hero-title" className="type-d1 text-ink">
            <span className="block text-balance">{lines[0]}</span>
            {lines.length > 1 && (
              <>
                {" "}
                <span className="block text-balance">{lines[1]}</span>
              </>
            )}
          </h1>
          {/* --- sideways-hero --- (a phone held sideways: smaller gaps, and the lede takes the screen's width) */}
          <p className="type-lede mt-6 max-w-[30em] text-ink-2 sm:mt-7 [@media(orientation:landscape)_and_(max-height:500px)]:mt-3 [@media(orientation:landscape)_and_(max-height:500px)]:max-w-none">{t("hero.sub", { count })}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-2 sm:mt-8 [@media(orientation:landscape)_and_(max-height:500px)]:mt-4">
            <StudioLink className={buttonClass({ variant: "primary", size: "xl", className: "max-sm:w-full" })} data-track="cta_click" data-track-id="hero_studio">
              {t("nav.openStudio")}
            </StudioLink>
            {/* --- sideways-hero --- not on a touch phone under 768 px: it cannot run the app (the wrapper adds no box of its own) */}
            <span className="contents [@media(pointer:coarse)_and_(max-width:767px)]:hidden">
              <DownloadAppButton label={desktop("heroButton")} note={desktop("heroNote")} />
            </span>
          </div>
          {/* --- daily-gallery --- today's run: one mode and one seed a day, and the link that plays it */}
          <DailyChallengeCard />
        </div>
        <LivePreview words={words} />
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
  // --- plate-redesign --- outlined, radius 4, as the wall's own chips are (components/ui/Chip.tsx)
  const chip = "inline-flex h-7 shrink-0 items-center gap-2 rounded-md border border-line-strong px-2.5 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:border-ink hover:text-ink [@media(pointer:coarse)]:min-h-11";
  return (
    <nav aria-labelledby="hero-shelves-title" className="border-b border-line lg:hidden" data-testid="hero-shelves">
      <div className="site-container py-5">
        <p id="hero-shelves-title" className="type-small text-ink-3">
          {s("hero.shelvesLabel")}
        </p>
        {/* (under 640 px the line always runs past the screen's edge: it fades out there, as the wall's chips do, and its end
            padding lets the last chip scroll clear of the fade; from 640 px 4 px at each side hold the first chip's focus ring) */}
        <ul className="-mx-4 mt-2 flex min-w-0 gap-2 overflow-x-auto py-1 pl-4 pr-12 [mask-image:linear-gradient(to_right,#000_calc(100%_-_3rem),transparent)] [scrollbar-width:none] sm:-mx-1 sm:flex-wrap sm:px-1 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden">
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
