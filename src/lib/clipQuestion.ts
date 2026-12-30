/*
 * --- clip-question --- Whether a clip in the house look says a question at its top left, and which words they are. The canvas
 * draws them (Simulator.tsx `houseHook` and the loop HUD's title, Canvas.tsx); Clip check counts them as words on the clip
 * (lib/insights/clipCheck.ts) and the Publish draft opens with them (lib/publish/copy.ts). Pure.
 */
import { headPart } from "@/lib/captions";
import { houseLookDraws, isHouseLook } from "@/lib/clipLook";
import { showsClipHook } from "@/lib/loop/loopSettings";
import { capitalFirst } from "@/lib/recording/clipText";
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
