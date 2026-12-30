/*
 * --- clip-question --- Whether a clip in the house look says a question at its top left, and which words they are. The canvas
 * draws them (Simulator.tsx `houseHook` and the loop HUD's title, Canvas.tsx); Clip check counts them as words on the clip
 * (lib/insights/clipCheck.ts) and the Publish draft opens with them (lib/publish/copy.ts). Pure.
 */
import { houseLookDraws, isHouseLook } from "@/lib/clipLook";
import { showsClipHook } from "@/lib/loop/loopSettings";
import type { SimulatorSettings } from "@/lib/settings";

export type QuestionSettings = Pick<SimulatorSettings, "mode" | "themeId" | "clipHook" | "loopHud" | "loopHudTitle" | "lcLayout" | "lcTeams">;

/**
 * Whether these settings put a question on the clip: the house look, drawn by the mode, with its question on. Every mode has
 * words for it (tests/clipHooks.test.ts). One look draws none until a title is typed: Land Claim's pyramid of one colour, which
 * has nobody to claim more land than.
 */
export function drawsClipQuestion(s: QuestionSettings): boolean {
  if (!isHouseLook(s) || !houseLookDraws(s.mode) || !showsClipHook(s)) return false;
  return s.loopHudTitle.trim() !== "" || !(s.mode === "landClaim" && s.lcLayout === "pyramid" && s.lcTeams < 2);
}

/** The question on the clip: the title the visitor typed, else the mode's own (`own`, the message `ClipHooks.<mode>`); null when none is drawn. */
export function clipQuestionOf(s: QuestionSettings, own: string): string | null {
  if (!drawsClipQuestion(s)) return null;
  return (s.loopHudTitle.trim() || own.trim()).replace(/\s+/g, " ") || null;
}
