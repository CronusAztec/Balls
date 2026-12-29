import { isModeId, type ModeId } from "@/lib/physics/types";
import { defaultSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { clipStartSettings, isLookOnlyField } from "@/lib/clipPacing"; // (--- pace-as-look --- isLookOnlyField: startRunFields)
import { HOUSE_QUESTION, HOUSE_THEME_ID, isHouseLook } from "@/lib/clipLook"; // --- plate-redesign ---
import { THEME_LOOK_KEYS, applyTheme, modeChangeCarryOver, plainLookPatch, themeById, type ThemeLook } from "@/lib/themes"; // --- plate-redesign ---
import { showsClipHook } from "@/lib/loop/loopSettings"; // --- plate-redesign ---
import { parseSeed } from "@/lib/recording/batch";
import { looksOf, type StudioLook } from "@/content/looks";

/*
 * --- studio-looks --- The studio's side of the looks (src/content/looks.ts) and of the mode cards' links (--- card-looks ---,
 * lib/thumbnails/heroMoments.ts cardQuery): a look read into settings, the fields the row of a mode changes, the patch that puts
 * a look on the page (the panel's own update path, so Undo takes it back) and the look the page shows now. Pure: no React.
 */

// --- pace-as-look ---
/**
 * The page's start look of a mode: its link base (`defaultSettings`, what every link reads) with its start look on top
 * (`clipStartSettings`), in the house look (--- plate-redesign --- the whole patch of the Plate theme: its colours, no hue circle
 * and its id, which the renderers draw the look by). What the page itself starts a mode in, what Reset All, Reset Category and the
 * theme section's reset go back to, and the look the site's own links into a mode open (`startQuery`). The patch is the picture
 * alone: the run, its events and its length are those of `spectrumStart` in all fifty modes (tests/startLookPlate.test.ts).
 * With it the clip says the mode's question from its first frame until the verdict (`clipHook`, lib/loop/loopSettings.ts).
 */
export function startSettings(mode: ModeId): SimulatorSettings {
  return { ...applyTheme(spectrumStart(mode), HOUSE_THEME_ID), ...HOUSE_QUESTION };
}

// --- plate-redesign ---
/**
 * The start look's run in the mode's own colours, before the house look: the link base and the start look, no theme. What the
 * theme picker's Spectrum card puts back (`spectrumPatch`) and what a visitor who picked it gets in a new mode
 * (`modeChangeStart`). An old start link, written before the house look, opens exactly this.
 */
export function spectrumStart(mode: ModeId): SimulatorSettings {
  return { ...defaultSettings(mode), ...clipStartSettings(mode) };
}

/** What picking the house look in the theme cards adds to its colours: its question, unless the page is in the look already (a visitor may have taken the question off). */
export function housePickPatch(current: Pick<SimulatorSettings, "themeId">): Partial<SimulatorSettings> {
  return isHouseLook(current) ? {} : HOUSE_QUESTION;
}

/** The start look of a mode in the look `themeId` names: a theme's colours, or ("") the mode's own (`spectrumStart`). */
export function startSettingsIn(mode: ModeId, themeId: string): SimulatorSettings {
  return themeById(themeId) ? applyTheme(startSettings(mode), themeId) : spectrumStart(mode);
}

/** The patch of the theme picker's Spectrum card: the mode's own colours and background, no theme, an uploaded picture kept. */
export function spectrumPatch(current: SimulatorSettings): ThemeLook {
  return plainLookPatch(current, spectrumStart(current.mode));
}

/**
 * What a mode picked on the page starts from: its start look with what a mode change keeps of the look on the page
 * (themes.ts `modeChangeCarryOver`). A page in a theme (Plate, which the page starts in, or one the visitor picked) takes the
 * theme along with its colours. A page without one opens the new mode in the house look when nobody chose its look: a link
 * read on the link base, still in the mode's own background, bursts and trail. A page whose visitor picked Spectrum or a look
 * without a theme (`chosen`), or one in a background of its own, stays without: the new mode opens in its own colours, never in half
 * of the house look. In the house look the question stays as the visitor left it, on or off. The page puts its own carry-overs (the music, the captions, the teams) on top (Simulator.tsx changeMode).
 */
export function modeChangeStart(mode: ModeId, current: SimulatorSettings, chosen = false): SimulatorSettings {
  const own = [defaultSettings(current.mode), spectrumStart(current.mode)];
  if (!themeById(current.themeId) && !chosen && own.some((look) => CARRIED_LOOK_KEYS.every((key) => same(current[key], look[key])))) return startSettings(mode);
  return { ...startSettingsIn(mode, current.themeId), ...modeChangeCarryOver(current, own), ...(isHouseLook(current) ? { clipHook: showsClipHook(current) } : {}) };
}
/** The tab's note that its visitor chose a look without a theme: the address of such a page reads like an old link's, whose look nobody chose. */
export const PLAIN_LOOK_KEY = "jumpingballslive_plain_look";
/** Notes the choice in this tab (`chosen`), or takes the note away when a theme is picked or everything is reset. Never throws (blocked site data). */
export function notePlainLook(chosen: boolean, storage: () => Pick<Storage, "setItem" | "removeItem">): void {
  try {
    if (chosen) storage().setItem(PLAIN_LOOK_KEY, "1");
    else storage().removeItem(PLAIN_LOOK_KEY);
  } catch {
    // (the choice then lasts until the page is reloaded)
  }
}
/** Whether the page that just loaded is a reload of one whose visitor chose a look without a theme. Any other visit is a new page: nobody chose its look yet. */
export function plainLookKept(navigationType: string | undefined, storage: () => Pick<Storage, "getItem">): boolean {
  try {
    return navigationType === "reload" && storage().getItem(PLAIN_LOOK_KEY) === "1";
  } catch {
    return false;
  }
}
/** What a page without a theme takes into another mode (themes.ts themeCarryOver). */
const CARRIED_LOOK_KEYS = ["backgroundType", "backgroundColors", "backgroundDim", "particleStyle", "trailColors"] as const satisfies readonly (keyof SimulatorSettings)[];
// --- end plate-redesign ---

/** The start look as a link's query (`mode=…` and the fields it sets apart from the link base): what a site link into a mode opens. */
export function startQuery(mode: ModeId): string {
  return settingsToSearchParams(startSettings(mode)).toString();
}

/**
 * (A-g1 review) The fields of the start look that make its run: those it sets apart from the link base, less its look (the
 * glow, sounds, effects, camera and colours, which leave the run as it is, lib/clipPacing.ts `isLookOnlyField`). Reset Category
 * (Controls.tsx `sectionDefaults`) puts a section's run fields back to the start look only while the rest of them are on it.
 */
export function startRunFields(mode: ModeId): (keyof SimulatorSettings)[] {
  const base = defaultSettings(mode) as unknown as Record<string, unknown>;
  const start = clipStartSettings(mode) as Record<string, unknown>;
  return Object.keys(start).filter((key) => !isLookOnlyField(key) && JSON.stringify(start[key]) !== JSON.stringify(base[key])) as (keyof SimulatorSettings)[];
}
// --- end pace-as-look ---

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * A look read into settings: Plain is the page's start look (clip-start), the card's what the card opens from the picker
 * (`cardLinkPatch`), any other its link read on the mode's link base.
 * (--- challenge-on-start --- round four M3.2, D2) The Challenge look plays on the start look: the start look with the fields
 * the daily deal sets apart from the link base, so its run ends inside the clip as the start look's does. The daily deal itself
 * (a `daily=` link, Play today's seed: lib/daily.ts dailySettings) stays on the link base, so every past day replays as played.
 */
export function lookSettings(mode: ModeId, look: Pick<StudioLook, "kind" | "query">): SimulatorSettings {
  if (look.kind === "plain") return startSettings(mode); // --- pace-as-look ---
  // --- plate-redesign --- the card's look is what its card opens from the picker on a page in the start look (its own colours, or Plate)
  if (look.kind === "card") return { ...startSettings(mode), ...cardLinkPatch(mode, look.query).patch };
  const read = settingsFromSearchParams(new URLSearchParams(`mode=${mode}${look.query ? `&${look.query}` : ""}`));
  if (look.kind !== "daily") return read;
  // --- challenge-on-start ---
  const base = defaultSettings(mode);
  const out = startSettings(mode);
  for (const key of Object.keys(base) as (keyof SimulatorSettings)[]) if (!same(read[key], base[key])) Object.assign(out, { [key]: read[key] });
  return out;
  // --- end challenge-on-start ---
}

export interface ResolvedLook extends StudioLook {
  settings: SimulatorSettings;
}

export interface LookRow {
  mode: ModeId;
  looks: ResolvedLook[];
  /**
   * The fields any look of the row sets apart from the mode's link base: what a look changes, and all it compares.
   * (--- plate-redesign ---) And every field a theme writes: a look goes on whole, so a page in Neon that goes back to Plain
   * keeps neither Neon's gradient nor its sparks.
   */
  keys: (keyof SimulatorSettings)[];
}

/** The Looks row of a mode: its looks read into settings (a look that comes out like an earlier one is left out) and their fields. */
export function lookRow(mode: ModeId): LookRow {
  const base = defaultSettings(mode);
  const all = looksOf(mode).map((look) => ({ ...look, settings: lookSettings(mode, look) }));
  const keys = (Object.keys(base) as (keyof SimulatorSettings)[]).filter((key) => isThemeKey(key) || all.some((look) => !same(look.settings[key], base[key])));
  const looks: ResolvedLook[] = [];
  for (const look of all) if (!looks.some((kept) => keys.every((key) => same(kept.settings[key], look.settings[key])))) looks.push(look);
  return { mode, looks, keys };
}

// --- plate-redesign ---
/** Whether a theme writes `key` (themes.ts themePatch): its id, its colours, the background, the bursts and the trail. */
const isThemeKey = (key: keyof SimulatorSettings): boolean => key !== "backgroundDim" && (THEME_LOOK_KEYS as readonly string[]).includes(key);
/** Whether the page shows `look`'s value of `key`. An uploaded picture stays the background under every look, as under every theme. */
const shows = (current: SimulatorSettings, look: ResolvedLook, key: keyof SimulatorSettings): boolean => (key === "backgroundType" && current.backgroundType === "image") || same(current[key], look.settings[key]);
// --- end plate-redesign ---

/** What puts `look` on a page that shows `current`: the row's fields where they differ (empty: the look is on already). */
export function lookPatch(row: LookRow, look: ResolvedLook, current: SimulatorSettings): Partial<SimulatorSettings> {
  const patch: Partial<SimulatorSettings> = {};
  for (const key of row.keys) if (!shows(current, look, key)) Object.assign(patch, { [key]: look.settings[key] });
  return patch;
}

/** The id of the look the page shows (every field of the row as the look has it), or null: none, the visitor changed one. */
export function activeLook(row: LookRow, current: SimulatorSettings): string | null {
  if (current.mode !== row.mode) return null;
  return row.looks.find((look) => row.keys.every((key) => shows(current, look, key)))?.id ?? null;
}

// --- card-looks ---
/** What a mode card of the studio's picker sends with the select-mode event: the mode and its card's link (cardQuery). */
export interface SelectModeLook {
  mode: ModeId;
  /** The card's link as a query string: `mode=`, its settings and maybe `seed=`. */
  look: string;
}

/** The select-mode event's detail: a mode id (every sender), or a card's mode and link (the picker's cards); null: neither. */
export function selectedMode(detail: unknown): { mode: ModeId; look: string | null } | null {
  if (typeof detail === "string") return isModeId(detail) ? { mode: detail, look: null } : null;
  if (!detail || typeof detail !== "object") return null;
  const { mode, look } = detail as Partial<SelectModeLook>;
  return typeof mode === "string" && isModeId(mode) ? { mode, look: typeof look === "string" ? look : null } : null;
}

/**
 * A card's link put on a mode the page has just switched to: its settings that differ from the mode's link base (the page's
 * own carry-overs, its music, captions and character, stay) and its seed (null: none, or not one a link may carry).
 * (--- pace-as-look --- round two A3a) The page it lands on is in the mode's start look (`startSettings`), so a field the link
 * reads at the link base but the start look sets apart comes too: the picker's card then plays the run the wall's card link
 * plays (the Maze card's 12 columns, the link base's, on a start look of 14).
 * (--- plate-redesign ---) The colours are the page's: a card that names no look of its own (its colours are the link base's or the
 * start look's) opens in the look the page is in, the house look with its question as the page has it, or the theme the visitor picked. A card in colours of its own
 * brings its whole look.
 */
export function cardLinkPatch(mode: ModeId, link: string): { patch: Partial<SimulatorSettings>; seed: number | null } {
  const params = new URLSearchParams(link);
  const seed = parseSeed(params.get("seed"));
  params.set("mode", mode);
  params.delete("seed");
  const base = defaultSettings(mode);
  const start = startSettings(mode); // --- pace-as-look ---
  const read = settingsFromSearchParams(params);
  // --- plate-redesign ---
  const ownLook = ![base, start, spectrumStart(mode)].some((known) => THEME_LOOK_KEYS.every((key) => same(read[key], known[key])));
  const patch: Partial<SimulatorSettings> = {};
  for (const key of Object.keys(base) as (keyof SimulatorSettings)[]) if (isThemeKey(key) || key === "clipHook" ? ownLook : !same(read[key], base[key]) || !same(read[key], start[key])) Object.assign(patch, { [key]: read[key] });
  // --- end plate-redesign ---
  return { patch, seed };
}
// --- end card-looks ---
