import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { settingsFromSearchParams, type SimulatorSettings } from "@/lib/settings";
import { lookSettings, startSettings } from "@/lib/studioLooks";
import { modePageLooks } from "@/lib/modePages";
import { GALLERY, galleryHref } from "@/content/gallery";
import { looksOf } from "@/content/looks";
import { BLUEPRINT_PRESET_IDS } from "@/lib/physics/modes/blueprint"; // (the catalog's ids through the mode: only Mode Lab's own files import lib/blueprint)
import { parseSeed } from "@/lib/recording/batch";

/*
 * --- find-every-look --- (round four M3.1) Every look a visitor can open, as the settings the studio plays it on: each mode's
 * start look (what the page starts it in), each look of its Looks row (lib/studioLooks.ts lookSettings: the card's, its gallery
 * presets', its Challenge look), the links of its mode page (lib/modePages.ts modePageLooks), every gallery preset's Try it link
 * and each Mode Lab game by its name (`blp=`). No bare `?mode=` link: that is the link base, which a look never is unless it is
 * the start look too. Pure: tests/clipPacing.test.ts walks it, so every look gets a Find length its runs reach
 * (lib/clipPacing.ts clipPacingFindSec).
 */

/** Where a look is opened from. */
export type LookRouteKind = "start" | "look" | "mode-page" | "gallery" | "lab-game";

export interface LookRoute {
  kind: LookRouteKind;
  mode: ModeId;
  /** The look's id: "start", a Looks row id ("card", "daily" or a gallery preset's), a gallery preset's id or a catalog game's. */
  look: string;
  /** The settings the studio plays the look on (a link read on the mode's link base; the start look: `startSettings`). */
  settings: SimulatorSettings;
  /** The seed the route pins (a card's, a gallery preset's), or null. */
  seed: number | null;
}

/** A studio link (`/simulator?…` or a bare query) read as the page reads it, its seed apart. */
function linkRoute(kind: LookRouteKind, mode: ModeId, look: string, href: string): LookRoute {
  const params = new URLSearchParams(href.includes("?") ? href.slice(href.indexOf("?") + 1) : href);
  const seed = parseSeed(params.get("seed"));
  params.delete("seed");
  return { kind, mode, look, settings: settingsFromSearchParams(params), seed };
}

/** Every look a visitor can open, in a fixed order: start looks, Looks rows, mode pages, the gallery, the Mode Lab games. */
export function everyLookRoute(): LookRoute[] {
  const out: LookRoute[] = [];
  for (const mode of MODE_IDS) {
    out.push({ kind: "start", mode, look: "start", settings: startSettings(mode), seed: null });
    for (const look of looksOf(mode)) if (look.kind !== "plain") out.push({ kind: "look", mode, look: look.id, settings: lookSettings(mode, look), seed: null });
    for (const look of modePageLooks(mode)) out.push(linkRoute("mode-page", mode, look.id, look.href));
  }
  for (const preset of GALLERY) out.push(linkRoute("gallery", preset.mode, preset.id, galleryHref(preset)));
  for (const id of BLUEPRINT_PRESET_IDS) out.push(linkRoute("lab-game", "blueprint", id, `mode=blueprint&blp=${id}`));
  return out;
}
// --- end find-every-look ---
