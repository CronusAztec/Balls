import type { ModeId } from "@/lib/physics/types";
import { modesOnShelf, shelfOf } from "@/lib/siteDesign";
import { GALLERY, galleryHref, type GalleryPreset, type LocalizedText } from "@/content/gallery";
import { looksOf, type LookKind } from "@/content/looks";
import { cardHref } from "@/lib/thumbnails/heroMoments";
import { lookRow, lookSettings, startQuery, startSettings } from "@/lib/studioLooks"; // --- pace-as-look --- (server only: the mode pages and the sitemap)
import { settingsToSearchParams } from "@/lib/settings"; // --- challenge-on-start ---
import { ballRowsOf, starterThemeCards } from "@/lib/panelRows"; // --- dead-controls --- (round three S3.1)
import { MODE_PAGES_PATH, modePagePath, modeSlug } from "@/lib/modePagePath";
import { CHAIN_LINK_CEILING } from "@/lib/uncap";

export { MODE_PAGES_PATH, modePagePath, modeSlug };

/*
 * --- mode-pages --- (Lane E, E3) A page for every mode: /<locale>/modes/<slug>/ (src/app/[locale]/modes/[mode]/page.tsx), so a
 * shared link to one mode shows that mode, and a visitor who searched for one format lands on it. This is the pure half: the
 * address of each page, what it shows besides the mode's own messages (its looks, its first settings, its panel intro, the
 * modes next to it) and its search snippet. Most of what a page says is copy that exists elsewhere: Modes.<id>.name and
 * .description, the mode's panel intro, the gallery's names and descriptions, the studio's own labels. (--- mode-page-words ---
 * Round two, C3 and C4: what each first setting does is the page's own line, ModePage.setting.<mode>.<n>, not the studio's tip.)
 */

/** The modes with a page: every mode the modes wall shows, in its Featured order. */
export function modePageModes(): ModeId[] {
  return modesOnShelf("all");
}

/** The mode a page's address word names, null for any other word. */
export function modeOfSlug(slug: string): ModeId | null {
  return modePageModes().find((mode) => modeSlug(mode) === slug) ?? null;
}

/** The social card of a mode page: public/og/modes/<slug>.jpg (scripts/generate-og-cards.mjs, from the mode's card picture). */
export function modeOgImagePath(mode: ModeId): string {
  return `/og/modes/${modeSlug(mode)}.jpg`;
}

/**
 * The modes a page links to under "Related modes": the next modes of its shelf in Featured order, round from the last to the
 * first, then (a shelf of one or two) the next modes of the wall, never the mode itself.
 */
export function relatedModes(mode: ModeId, count = 4): ModeId[] {
  const shelf = modesOnShelf(shelfOf(mode));
  const wall = modePageModes();
  const after = (list: readonly ModeId[]) => {
    const at = list.indexOf(mode);
    return at < 0 ? [...list] : [...list.slice(at + 1), ...list.slice(0, at)];
  };
  const out: ModeId[] = [];
  for (const next of [...after(shelf), ...after(wall)]) {
    if (out.length >= count) break;
    if (next !== mode && !out.includes(next)) out.push(next);
  }
  return out;
}

/** One look a mode page offers: the studio link that opens it, and the gallery preset behind it where there is one. */
export interface ModePageLook {
  id: string;
  kind: LookKind;
  name: LocalizedText;
  /** The studio link relative to the locale: `/simulator?…` (a gallery preset's and the card's with their seed). */
  href: string;
  preset?: GalleryPreset;
}

/**
 * The looks of a mode as the studio's Looks row lists them (src/content/looks.ts), each with the link that opens it: Plain is the
 * mode's start look (--- pace-as-look --- `startQuery`, what the page itself starts the mode in), the card's look is the card's own
 * link (its seed too), a gallery preset its Try it link (its seed too), the daily challenge's look the mode with those settings.
 * (--- challenge-on-start --- round four M3.2, D2) The Challenge look plays on the start look (lib/studioLooks.ts lookSettings), so
 * its link is that look's settings as a link; where it comes out like another look of the row, the row shows it once and so does
 * the page (only the Challenge look: a gallery preset keeps its own link, its seed and picture, even when the row shows another).
 */
export function modePageLooks(mode: ModeId): ModePageLook[] {
  const row = lookRow(mode); // --- challenge-on-start ---
  return looksOf(mode)
    .filter((look) => look.kind !== "daily" || row.looks.some((kept) => kept.kind === "daily")) // --- challenge-on-start ---
    .map((look) => {
      const preset = look.kind === "gallery" ? GALLERY.find((p) => p.id === look.id) : undefined;
      const href = preset ? galleryHref(preset) : look.kind === "card" ? cardHref(mode) : look.kind === "plain" ? `/simulator?${startQuery(mode)}` : `/simulator?${settingsToSearchParams(lookSettings(mode, look)).toString()}`; // (--- challenge-on-start --- the Challenge look)
      return { id: look.id, kind: look.kind, name: look.name, href, ...(preset ? { preset } : {}) };
    });
}

/**
 * The intro of the mode's own block in the studio (the message the panel section shows above its controls), as
 * "Namespace.key". A mode whose block has none is left out: its page shows no "How it plays".
 */
export const MODE_INTROS: Readonly<Partial<Record<ModeId, string>>> = {
  classic: "Controls.reDesc",
  drop: "Controls.dropDesc",
  box: "Controls.boxDesc",
  pendulum: "Controls.pwDesc",
  polyrhythm: "Controls.prDesc",
  collide: "Controls.cpDesc",
  glass: "Controls.glassDesc",
  multipliers: "Controls.mpBoardDesc",
  doublePendulum: "Controls.dpDesc",
  illusion: "Controls.ilDesc",
  stringBattle: "Controls.sbDesc",
  powerLayers: "Controls.plDesc",
  race: "Controls.rcDesc",
  battle: "Controls.btDesc",
  ctf: "Controls.ctfDesc",
  runner: "Controls.rrDesc",
  paddle: "Controls.pdDesc",
  vortex: "Controls.vxDesc",
  journey: "Controls.journeyDesc",
  bullseye: "Controls.byDesc",
  mergeRing: "Controls.mrDesc",
  spiralGlass: "Controls.sgDesc",
  songRing: "Controls.srDesc",
  sandPlate: "Controls.spDesc",
  blueprint: "Controls.blDesc",
  beatDrop: "Controls.bdDesc",
  territory: "Controls.tyDesc",
  maze: "Controls.mzDesc",
  conveyor: "Controls.cvDesc",
  orbGrid: "Controls.ogDesc",
  fightLeague: "Controls.flDesc",
  landClaim: "Controls.lcDesc",
  colourSort: "ColourSort.csDesc",
  starChords: "Controls.scStarDesc",
  ellipseFoci: "Controls.efDesc",
  brickRebuild: "BrickRebuild.desc",
  beatMachine: "BeatMachine.desc",
  waveTank: "WaveTank.desc",
  drawingMachine: "DrawingMachine.desc",
  perfectFit: "PerfectFit.desc",
};

/**
 * The first settings worth changing in each mode: up to three controls of the mode's own block in the studio, in the block's
 * order, by their message ("Controls.pwLayout": the page shows that name and its tip, "Controls.pwLayoutTip"). A mode without
 * a block of its own is left out: its page lists the basics every mode starts with. (--- portal-options --- D3 review: Portal
 * has one now, its Portals and Jumps per Portal.) (--- mode-page-words --- Round two, Z1b: each one changes the run or the picture
 * on at least one look the page opens, so a control that every look's law, rule or model leaves unread is not listed.)
 */
export const MODE_FIRST_SETTINGS: Readonly<Partial<Record<ModeId, readonly string[]>>> = {
  classic: ["Controls.reSpiralPreset", "Controls.gapLayout", "Controls.ringSpin"],
  accumulation: ["Controls.accumulationEscape", "Controls.spikes", "Controls.spikeCount"],
  multiply: ["Controls.spawnCount", "Controls.swarmRace"],
  target: ["Controls.targetCount", "Controls.randomOrder"],
  grow: ["Controls.growPresets", "Controls.growOnFill", "Controls.growStep"], // --- mode-page-words --- (Z1b: Growth per bounce, not Growth Rate, which every look's multiply law never reads)
  shatter: ["Controls.shatterHits", "Controls.shatterSegments"],
  colorMatch: ["Controls.colorCount", "Controls.segmentCount"],
  conveyor: ["Controls.cvInterval", "Controls.cvArena", "Controls.cvFreeze"],
  fightLeague: ["Controls.flPreset", "Controls.flMatch", "Controls.flFighters"],
  battle: ["Controls.btCount", "Controls.btHp", "Controls.btShrink"],
  stringBattle: ["Controls.sbLife", "Controls.sbRule", "Controls.sbBalls"], // --- mode-page-words --- (Z1b: the Life Rule, not Lives, which every look's strings rule hides and ignores)
  ctf: ["Controls.ctfPerTeam", "Controls.ctfScoreToWin"],
  territory: ["Controls.tyTeams", "Controls.tyBallsPerTeam", "Controls.tyPowers"],
  landClaim: ["Controls.lcPreset", "Controls.lcRule", "Controls.lcTeams"],
  race: ["Controls.rcRacers", "Controls.rcTrackLength", "Controls.rcFeature"],
  maze: ["Controls.mzBrain", "Controls.mzBalls", "Controls.mzCols"],
  songRing: ["Controls.srSong", "Controls.srLapSec", "Controls.srBalls"],
  drop: ["Controls.dropBallCount", "Controls.dropRows", "Controls.dropLoop"],
  beatDrop: ["Controls.bdKinds", "Controls.bdScroll", "Controls.bdBounceHeight"],
  runner: ["Controls.rrObstacles", "Controls.rrSpeed", "Controls.rrJump"],
  paddle: ["Controls.pdSkill", "Controls.pdMisses", "Controls.pdSpin"],
  doublePendulum: ["Controls.dpSegments", "Controls.dpCount", "Controls.dpSpar"],
  vortex: ["Controls.vxBalls", "Controls.vxRings", "Controls.vxGravity"],
  collide: ["Controls.cpCount", "Controls.cpSizeSpread", "Controls.cpSquishy"],
  box: ["Controls.boxShape", "Controls.boxShapeCount", "Controls.boxCountdown"],
  pendulum: ["Controls.pwLayout", "Controls.pwCount", "Controls.pwCycleSeconds"],
  polyrhythm: ["Controls.prLayout", "Controls.prTempos", "Controls.prCount"],
  orbGrid: ["Controls.ogColumns", "Controls.ogArrangement", "Controls.ogRhythm"], // --- mode-page-words --- (Z1b: the Rhythm Preset, not the decay model's Varied Property, which every look's rhythm model hides and ignores)
  hoops: ["Controls.hpPresets", "Controls.hpCount", "Controls.hpOmegaStart"],
  starChords: ["Controls.scStarPresets", "Controls.scBalls", "Controls.scStars"],
  ellipseFoci: ["Controls.efPreset", "Controls.efCount", "Controls.efEccentricity"],
  sandPlate: ["Controls.spNotes", "Controls.spGrains", "Controls.spShake"],
  illusion: ["Controls.ilType", "Controls.ilBalls", "Controls.ilPattern"],
  lines: ["Controls.centerDot", "Controls.lnStrings" /* --- string-art --- */],
  paint: ["Controls.paintGuide" /* --- paint-full --- */, "Controls.picturePaint"], // --- mode-page-words --- (Z1b: no Brush Size, which sizes a picture's dabs only and no look carries a picture)
  portal: ["Controls.ptCount", "Controls.ptUses"], // --- portal-options ---
  mergeRing: ["Controls.mrTiers", "Controls.mrInterval", "Controls.mrSpawnTiers"],
  bullseye: ["Controls.byShots", "Controls.byRings", "Controls.byTargetMoving"],
  spiralGlass: ["Controls.sgTurns", "Controls.sgGlassHp", "Controls.sgMaxBalls"],
  glass: ["Controls.glassRows", "Controls.glassHp", "Controls.glassStages"],
  powerLayers: ["Controls.plLayers", "Controls.plSequence", "Controls.plSpeed"],
  multipliers: ["Controls.mpRows", "Controls.mpStartBalls", "Controls.mpGateMix"],
  journey: ["Controls.journeyStages", "Controls.journeyAutoStages"],
  colourSort: ["ColourSort.csPreset"],
  brickRebuild: ["BrickRebuild.brPreset"],
  beatMachine: ["BeatMachine.bmPreset"],
  waveTank: ["WaveTank.wtPreset"],
  drawingMachine: ["DrawingMachine.dmPreset"],
  perfectFit: ["PerfectFit.pfPreset", "PerfectFit.pfVariant"],
};

/*
 * --- mode-page-words --- (Round two, C3) What the page says a first setting does: its own line, "ModePage.setting.<mode>.<n>",
 * n counting from 1 in MODE_FIRST_SETTINGS order. One sentence of what the viewer sees (docs/COPY-STYLE.md, tests/copyStyle.test.ts),
 * never the studio tip's slider range, memory ceiling, seed or Find Simulation: the tip stays in the studio. Every page of the wall
 * has its lines (C3 wrote the first 25, C4 the rest). A setting without one shows the tip, and tests/copyStyle.test.ts holds that tip,
 * like every studio string a page shows (its intro, the settings' names, the basics), to the copy rules.
 */
export function modeSettingLineKey(mode: ModeId, index: number): string {
  return `ModePage.setting.${mode}.${index + 1}`;
}

/**
 * (E3 review) The values a setting's name or tip fills in, as the studio passes them (DoublePendulumSection gives its arms tip the
 * chain's ceiling): a message with an argument the page left empty printed a raw "{max}".
 */
export const MESSAGE_VALUES: Readonly<Record<string, Readonly<Record<string, number | string>>>> = {
  "Controls.dpSegmentsTip": { max: CHAIN_LINK_CEILING },
};

/**
 * (E3 review) The modes whose studio block has no intro of their own: the page says how they play in its own words
 * (ModePage.intro.<mode>), so every page has a "How it plays".
 */
export const MODE_PAGE_INTROS: readonly ModeId[] = ["accumulation", "colorMatch", "grow", "hoops", "lines", "multiply", "paint", "portal", "shatter", "target"];

/**
 * --- plate-redesign --- (pages review) The modes whose studio block's intro says what to set, not how the mode plays
 * (Classic's is the Ring Escape section's: "lay the gaps out in a spiral, turn the rings together…"): the page says how they
 * play in its own words (ModePage.how.<mode>), which win over the block's intro on the page. The studio keeps its intro.
 */
export const MODE_PAGE_HOW: readonly ModeId[] = ["classic"];

/**
 * (E3 review) The modes whose card picture carries words drawn on the canvas (a counter, a banner, a caption): their Polish and
 * Spanish social cards are drawn from the same moment rendered in that language (public/og/modes/<locale>/<slug>.jpg), so a
 * link preview never shows English words to a Polish or Spanish reader. Every other card has no words and serves every language.
 * (--- conveyor-count --- Lane E, E6: the Conveyor Belt's card shows its big counter and the word under it.)
 * (--- mode-card-words --- round four: Mode Lab's card shows Ring Breaker's title and its RINGS and BALLS counters.)
 */
export const MODE_CARD_WORDS: readonly ModeId[] = ["accumulation", "battle", "blueprint" /* --- mode-card-words --- (Ring Breaker's title and counters) */, "brickRebuild", "bullseye", "colorMatch", "conveyor", "ctf", "illusion", "lines" /* --- string-art --- (its strings counter) */, "mergeRing", "multipliers", "paint", "perfectFit", "portal", "race", "songRing", "spiralGlass", "territory"];

/** The social card of a mode page in a language: its own picture for a mode with words in a language other than English. */
export function modeOgImagePathIn(mode: ModeId, locale: string): string {
  return locale !== "en" && MODE_CARD_WORDS.includes(mode) ? `/og/modes/${locale}/${modeSlug(mode)}.jpg` : modeOgImagePath(mode);
}

/**
 * The basics the studio's first block holds in every mode (Controls.tsx starterBlock: the theme, the ball, the clip's length
 * and its top line), by their Controls message key. Colour Sort's and Mode Lab's balls are the mode's own: no ball controls there.
 * --- dead-controls --- (round three S3.1) Nor a row or the theme cards where they change nothing (lib/panelRows.ts), read on
 * the mode's start look (Brick Smash's balls hollow, Fight League's own stage: no card, look or preset changes either).
 */
export function starterSettings(mode: ModeId): string[] {
  const look = startSettings(mode);
  const rows = ballRowsOf(mode, look);
  return [...(starterThemeCards(mode, look) ? ["theme"] : []), ...(rows.color ? ["ballColor"] : []), ...(rows.size ? ["ballSize"] : []), ...(rows.speed ? ["ballSpeed"] : []), "durationSpan", "topText"];
}

/** The longest search snippet a page writes (a search result shows about 160 characters). */
export const META_DESCRIPTION_MAX = 160;

/**
 * A mode page's search snippet: the mode's one-liner, then the longest of the closing lines that keeps the whole within
 * META_DESCRIPTION_MAX characters (the one-liner alone when none does).
 */
export function modeMetaDescription(description: string, closings: readonly string[]): string {
  const length = (text: string) => [...text].length;
  for (const closing of closings) {
    const text = `${description} ${closing}`;
    if (length(text) <= META_DESCRIPTION_MAX) return text;
  }
  return description;
}
