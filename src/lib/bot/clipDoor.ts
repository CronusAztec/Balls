import { clipShareUrl, type ClipPlan } from "./planner";
import { BOT_LOOK, SERIES_ROSTER } from "./playbook";
import { SIMPLE_LOOK } from "./templates";
import { applyTheme, plainLookPatch, themeById, themeCarryOver } from "@/lib/themes";
import { CLIP, HOUSE_QUESTION, HOUSE_THEME_ID, isHouseLook } from "@/lib/clipLook";
import { spectrumStart, startSettings } from "@/lib/studioLooks";
import type { SimulatorSettings } from "@/lib/settings";

/*
 * --- plate-redesign --- The studio's door for planned clips: the look a clip gets as it goes on the page (Make me a clip, the Clip
 * planner's Open and its Render all: useViralBot.ts). The planner plans in the bot's own look (themes, glow, captions over the
 * picture), and its plans, scores, links and files of numbers stay as they are; the page shows and exports the clip in the look
 * the page is in:
 *  - the house look, for a page in it and for one whose look nobody chose (a planned clip's link opens in the bot's): flat ground, the house's colours (the series' cast
 *    too), no glow, no bursts, the plan's hook where the head block has its hook, its count as the mode's own counter and its
 *    closing words as the verdict. The words stay the plan's captions, marked for the head block (lib/captions.ts `headPart()`), so
 *    the Captions panel edits what the clip says, and a title typed for the question still wins;
 *  - another theme a visitor chose, or the mode's own colours (the Spectrum card): the visitor's look with the plan's captions
 *    as planned.
 * Only looks change. The mode, the seed, the pace, the length, the sides, the sounds and the end hold are the plan's, so the run and what the
 * words promise of it hold (tests/clipDoor.test.ts plays every template both ways). Pure: no React.
 */

/** The page a clip goes on: its settings, and whether its visitor chose a look without a theme (Simulator.tsx). */
export interface DoorPage {
  settings?: SimulatorSettings;
  plainChosen?: boolean;
}

// --- planned-link-look ---
/**
 * Whether a page is in the planner's own look: the Neon theme over one of the planner's two backgrounds, which the Theme picker's
 * Neon does not have. A planned clip's link opens in it. Nobody chose it, so it is no look for the next clip to keep.
 */
export function isPlannerLook(s: Pick<SimulatorSettings, "themeId" | "backgroundType" | "backgroundColors">): boolean {
  if (s.backgroundType !== "gradient") return false;
  return [BOT_LOOK, SIMPLE_LOOK].some((look) => s.themeId === look.themeId && s.backgroundColors.length === look.background.length && look.background.every((c, i) => c === s.backgroundColors[i].toLowerCase()));
}
// --- end planned-link-look ---

/** What the page's look is to a clip that comes in: the house look, a theme somebody chose, or the mode's own colours. */
export function doorLook(page: DoorPage = {}): "house" | "theme" | "plain" {
  const { settings, plainChosen = false } = page;
  if (settings && themeById(settings.themeId) && !isPlannerLook(settings)) return isHouseLook(settings) ? "house" : "theme";
  return plainChosen ? "plain" : "house";
}

/**
 * The fields of a clip's look the house look takes from the mode's start look, where a plan sets the bot's: the effects, the
 * camera's zoom after the ball (it cut the rings off at the picture's edge, and the house look sets them as wide as its words), the
 * modes' own colourings and the HUDs whose numbers the head block shows. None is read by a run (Collision Playground's pulse
 * is, so it stays the plan's). A plan's sounds and drawn layout (a polyrhythm as metronomes, a pendulum's trails) stay too.
 */
export const HOUSE_LOOK_FIELDS = [
  "showGlow", "showTrails", "trailThickness", "colorTrail", "showWallGlow", "reactiveBackground", "screenShake", "wallBreakStyle", "wallThickness", "cameraZoom",
  "growHue", "growMarkers", "cpSquishy", "sbHud", "sbBadge", "tyHud", "tyBadge", "mzHud", "mzBadge", "mzTrailOwn",
  "plBadge", "plPills", "flStage", "flArenaStyle", "flDmgNumbers", "ogHud", "lcHud", "journeyHud", "sgHud", "loopHud",
] as const satisfies readonly (keyof SimulatorSettings)[];

/**
 * The series' cast in the house's set of eight, each member in the colour nearest its own (Tang, an orange between two that are taken,
 * in the bone the set has left). Their names say no colour, so words and picture agree; a member recoloured by hand is not the cast's.
 */
const CAST_COLORS: Readonly<Record<string, string>> = { Blaze: CLIP.vermilion, Wave: CLIP.cobalt, Volt: CLIP.amber, Moss: CLIP.viridian, Nova: CLIP.violet, Tang: CLIP.bone };
const houseCast = (teams: SimulatorSettings["teams"]) => teams.map((team) => ({ ...team, color: SERIES_ROSTER.some((r) => r.name === team.name && r.color === team.color) ? (CAST_COLORS[team.name] ?? team.color) : team.color }));

/** A visitor's own look on settings from the planner or the start look. */
function inPageLook(settings: SimulatorSettings, page: DoorPage): SimulatorSettings {
  return doorLook(page) === "theme" && page.settings ? { ...settings, ...themeCarryOver(page.settings) } : { ...settings, ...plainLookPatch(settings, spectrumStart(settings.mode)) };
}

/** The settings a planned clip goes on the page with. */
export function clipAtDoor(clip: Pick<ClipPlan, "settings">, page: DoorPage = {}): SimulatorSettings {
  if (doorLook(page) !== "house") return inPageLook(clip.settings, page);
  const plan = clip.settings;
  const start = startSettings(plan.mode);
  const out: SimulatorSettings = { ...plan };
  for (const key of HOUSE_LOOK_FIELDS) Object.assign(out, { [key]: start[key] });
  return {
    ...applyTheme(out, HOUSE_THEME_ID),
    ...HOUSE_QUESTION,
    teams: houseCast(plan.teams),
    captions: plan.captions.map((c) => ({ ...c, style: { ...c.style }, head: true as const })),
    loopHudTitle: "", // (the hook is its captions')
    // the series label the bot look writes over or under the ring: the quiet line over the hook
    loopHudSubtitle: (plan.topText || plan.bottomText).trim(),
    topText: "",
    bottomText: "",
  };
}

/** The settings a start clip goes on the page with: the start look, or the look the page's visitor chose. */
export function startAtDoor(settings: SimulatorSettings, page: DoorPage = {}): SimulatorSettings {
  return doorLook(page) === "house" ? settings : inPageLook(settings, page);
}

/** A plan as the page renders it for the visitor: its settings at the door, and the link that opens the clip it made. */
export function planAtDoor(plan: ClipPlan, page: DoorPage = {}): ClipPlan {
  const settings = clipAtDoor(plan, page);
  return { ...plan, settings, shareUrl: clipShareUrl(settings, plan.seed, plan.locale) };
}
