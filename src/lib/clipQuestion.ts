/*
 * --- clip-question --- Whether a clip in the house look says a question at its top left, and which words they are. The canvas
 * draws them (Simulator.tsx `houseHook` and the loop HUD's title, Canvas.tsx); Clip check counts them as words on the clip
 * (lib/insights/clipCheck.ts) and the Publish draft opens with them (lib/publish/copy.ts). Pure.
 * --- second-opening --- And which other line the same run can open with (`otherOpeningOf`): the export result makes a second clip
 * with it (studio/ExportResult.tsx), and the question's own field takes it (sections/LoopSection.tsx).
 */
import { headPart } from "@/lib/captions";
import { houseLookDraws, isHouseLook } from "@/lib/clipLook";
import { showsClipHook } from "@/lib/loop/loopSettings";
import { capitalFirst } from "@/lib/recording/clipText";
import { stageHp } from "@/lib/physics/modes/glass"; // --- second-opening ---
import { parseTyPowers } from "@/lib/physics/modes/territory"; // --- second-opening ---
import type { ModeId } from "@/lib/physics/types"; // --- second-opening ---
import type { SimulatorSettings } from "@/lib/settings";

export type QuestionSettings = Pick<SimulatorSettings, "mode" | "themeId" | "clipHook" | "loopHud" | "loopHudTitle" | "lcLayout" | "lcTeams" | "lcTitle" | "sbStyle" | "sbTitle" | "captions">;

/**
 * Whether these settings put a question on the clip: the house look, drawn by the mode, with its question on. Every mode has
 * words for it (tests/clipHooks.test.ts). One look draws none until a title is typed: Land Claim's pyramid of one colour, which
 * has nobody to claim more land than.
 */
export function drawsClipQuestion(s: QuestionSettings): boolean {
  if (!isHouseLook(s) || !houseLookDraws(s.mode) || !showsClipHook(s)) return false;
  return s.loopHudTitle.trim() !== "" || ownTitle(s) !== "" || !(s.mode === "landClaim" && s.lcLayout === "pyramid" && s.lcTeams < 2);
}

/** A title typed in the mode's own field (String Battle's circle, Land Claim), which takes the question's place while the loop HUD is off. */
function ownTitle(s: QuestionSettings): string {
  if (s.loopHud) return "";
  return (s.mode === "landClaim" ? s.lcTitle : s.mode === "stringBattle" && s.sbStyle === "circle" ? s.sbTitle : "").trim();
}

/** A planned clip's own hook, opened on the page: its captions of the head block (Canvas.tsx handCaptions; a stack at the foot reads upwards). */
function plannedHook(captions: QuestionSettings["captions"]): string {
  let said = "";
  for (const c of captions) {
    const line = headPart(c) === "hook" ? c.text.trim() : "";
    if (line) said = !said ? line : c.position === "bottom" ? `${line} ${said}` : `${said} ${line}`;
  }
  return said;
}

/**
 * The question on the clip, as the canvas draws it: the title the visitor typed, else a planned clip's hook, else the title of the
 * mode's own field, else the mode's question (`own`, the message `ClipHooks.<mode>`). Null when none is drawn.
 */
export function clipQuestionOf(s: QuestionSettings, own: string): string | null {
  if (!drawsClipQuestion(s)) return null;
  const words = s.loopHudTitle.trim() || plannedHook(s.captions) || ownTitle(s) || own;
  return capitalFirst(words.replace(/\s+/g, " ").trim()) || null;
}

// --- question-gene ---
/** A mode's own question in the page's words (`ClipHooks.<mode>`; Circle Illusion's rings and nested circles have their own), "" for none. `t`: the page's translator. */
export function modeQuestion(t: { (key: string): string; has: (key: string) => boolean }, s: Pick<SimulatorSettings, "mode" | "ilType">): string {
  const key = s.mode === "illusion" && s.ilType === "rings" ? "Simulator.canvasIllusionHookRings" : s.mode === "illusion" && s.ilType === "nested" ? "Simulator.canvasIllusionHookNested" : `ClipHooks.${s.mode}`;
  return t.has(key) ? t(key) : "";
}
// --- end question-gene ---

// --- second-opening ---
/** The two opening lines a mode has: its question (`ClipHooks.<mode>`) and the other one (`ClipHooksAlt.<mode>`), "" for none. */
export interface OpeningLines {
  first: string;
  alt: string;
}

/**
 * The rules a second line names, for the modes with a setting that changes them (the start look keeps every one:
 * tests/clipHooks.test.ts). A line that these settings would make untrue is not offered.
 */
const LINE_HOLDS: Partial<Record<ModeId, (s: SimulatorSettings) => boolean>> = {
  drop: (s) => s.dropSizeVariation > 0, // Which balls play the low notes? (the bigger ones)
  powerLayers: (s) => s.plSequence !== "random", // Every hit makes it stronger
  doublePendulum: (s) => !s.dpSpar && (s.dpFan ? s.dpFanCount : s.dpCount) > 1, // They start a hair apart
  hoops: (s) => !s.hpReturn, // The hoops keep spinning faster
  stringBattle: (s) => s.sbRule === "cut" && s.sbLife === "strings", // Out of threads, out of the fight
  landClaim: (s) => s.lcRule === "knock", // Every block knocked off counts
  paddle: (s) => s.pdMisses > 0, // Miss too often and it is over
  glass: (s) => stageHp(s.glassHp, s.glassStages - 1) > stageHp(s.glassHp, 0), // Thicker glass waits below
  brickRebuild: (s) => s.brEvery > 0, // Fewer bricks, more balls
  box: (s) => s.boxCountdown > 0 && s.boxShapeCount > 1, // Which one hits zero first?
  collide: (s) => s.cpSizeSpread > 0, // Smaller orbs ring higher
  territory: (s) => parseTyPowers(s.tyPowers).slice(0, s.tyTeams >= 3 ? 4 : 2).includes("bomber"), // One bounce can flip the board (a playing team's bomber)
  beatMachine: (s) => s.bmSource === "tune", // How many notes do you need?
};

const sameLine = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Another line for the clip these settings make, in the place of the one it opens with: the mode's second line, or the mode's own
 * question when the clip opens with the second already or the settings make that one untrue. Null when the clip draws no question,
 * and in the two places whose question is not the mode's: a Mode Lab game, and Circle Illusion's types but its lines.
 */
export function otherOpeningOf(s: SimulatorSettings, lines: OpeningLines): string | null {
  if (s.mode === "blueprint" || (s.mode === "illusion" && s.ilType !== "lines")) return null;
  const now = clipQuestionOf(s, lines.first);
  if (now === null) return null;
  const holds = LINE_HOLDS[s.mode]?.(s) ?? true;
  return [holds ? lines.alt : "", lines.first].map((line) => line.trim()).find((line) => line !== "" && !sameLine(line, now)) ?? null;
}

/** The title field's value for a clip that opens with `line`: empty where the clip says that line by itself (the mode's own question). */
export function openingTitle(s: SimulatorSettings, lines: OpeningLines, line: string): string {
  return sameLine(clipQuestionOf({ ...s, loopHudTitle: "" }, lines.first) ?? "", line) ? "" : line;
}
// --- end second-opening ---
