import { normalizeHashtag, withoutPlatformTags } from "./caption";
import type { ModeId } from "@/lib/physics/types";
import { isModeId } from "@/lib/physics/types"; // --- low-findings ---
import { colourSortTotal } from "@/lib/physics/colourSortSettings"; // --- colour-sort ---
import { DEFAULT_BRICK_REBUILD_FIELDS } from "@/lib/physics/brickRebuildSettings"; // --- brick-smash-start-look ---

/*
 * --- loop-foundation --- The "Loop style" caption preset (the Publish caption editor's button): the words of the loop clips'
 * posts – a lowercase hook led by a number and ending in " 🔊", an optional plain-English fact paragraph under it, and four or
 * five hashtags, #satisfying and #oddlysatisfying first, then the topic's. No mentions and no call to action (no "follow",
 * "like", "comment", "link in bio"…): a line that asks for one is dropped. Pure; the words come translated (`LoopCaption`).
 */

/** The hashtags every loop-style post starts with. */
export const LOOP_CAPTION_BASE_TAGS = ["#satisfying", "#oddlysatisfying"] as const;
/** The topic tags a mode adds after them (two or three: four or five in all). */
export const LOOP_CAPTION_TOPIC_TAGS: Readonly<Partial<Record<ModeId, readonly string[]>>> = {
  hoops: ["#physics", "#math", "#creativecoding"], // --- bead-hoops ---
  grow: ["#physics", "#bouncingball", "#exponentialgrowth"],
  colourSort: ["#sorting", "#physics", "#simulation"], // --- colour-sort ---
  starChords: ["#math", "#geometry", "#creativecoding"], // --- chord-stars ---
  doublePendulum: ["#physics", "#pendulum", "#creativecoding"], // --- chaos-fan --- (the harp and the fan alike: a pendulum, not a bouncing ball)
  polyrhythm: ["#math", "#polyrhythm", "#creativecoding"], // --- phase-spiral ---
  ellipseFoci: ["#math", "#geometry", "#creativecoding"], // --- ellipse-foci ---
  beatMachine: ["#marbles", "#animation", "#creativecoding"], // --- beat-machine ---
  waveTank: ["#physics", "#waves", "#creativecoding"], // --- wave-tank ---
  brickRebuild: ["#breakout", "#simulation", "#creativecoding"], // --- brick-rebuild --- (the reference clips' own tags)
  vortex: ["#simulation", "#physics", "#marbles"], // --- funnel-spin --- (the funnel clip's own tags: no #creativecoding)
  drawingMachine: ["#mathart", "#generativeart", "#physics"], // --- drawing-machine --- (the harmonograph's caption had no #creativecoding)
  perfectFit: ["#puzzle", "#creativecoding", "#animation"], // --- perfect-fit ---
};
/** Any other mode's topic tags. */
export const LOOP_CAPTION_DEFAULT_TAGS = ["#physics", "#bouncingball"] as const;
/** The speaker that ends every hook. */
export const LOOP_CAPTION_SPEAKER = " 🔊";

/** What a call to action looks like (a line with one is dropped). */
const CALL_TO_ACTION = /\b(follow|subscribe|like (?:and|&) (?:share|follow|subscribe)|like for|comment|share (?:this|with)|tag (?:a|your) friend|link in (?:my )?bio|check out|dm me|turn on notifications|save this)\b/i;

/** The text without @mentions (and the space they leave). */
export function stripMentions(text: string): string {
  return text.replace(/(^|\s)@[\p{L}\p{N}_.]+/gu, "$1").replace(/[ \t]{2,}/g, " ").trim();
}

/** The text without its sentences that ask for something (a call to action). */
export function stripCallsToAction(text: string): string {
  const sentences = text.split(/(?<=[.!?…])\s+/);
  return sentences.filter((s) => !CALL_TO_ACTION.test(s)).join(" ").trim();
}

/** True when `text` has a mention or a call to action (the preset's own words never do). */
export function hasMentionOrCta(text: string): boolean {
  return /(^|\s)@[\p{L}\p{N}_]/u.test(text) || CALL_TO_ACTION.test(text);
}

/** The hook: lowercase, led by its number, ending in " 🔊" (one speaker, however it came). */
export function loopHook(template: string, count: number | null, locale?: string): string {
  const n = count !== null && Number.isFinite(count) ? formatCount(count) : "";
  let hook = template.replace("{count}", n).replace(/🔊/gu, "");
  hook = stripCallsToAction(stripMentions(hook)).replace(/\s+/g, " ").trim();
  try {
    hook = hook.toLocaleLowerCase(locale);
  } catch {
    hook = hook.toLowerCase();
  }
  // a hook without its number's place (a hand-written one) is led by the number; a template keeps the number where it put it
  if (n && !template.includes("{count}")) hook = `${n} ${hook}`.trim();
  return `${hook}${LOOP_CAPTION_SPEAKER}`;
}

/** A count as a hook leads with it: a whole number, or one decimal for a small fraction (5.5). */
function formatCount(count: number): string {
  const r = Math.round(count * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** The four or five hashtags: #satisfying #oddlysatisfying, then the topic's (no repeats, no platform tags). */
export function loopHashtags(mode: ModeId | null | undefined, extra: readonly string[] = []): string[] {
  const topic = [...(mode ? (LOOP_CAPTION_TOPIC_TAGS[mode] ?? LOOP_CAPTION_DEFAULT_TAGS) : LOOP_CAPTION_DEFAULT_TAGS), ...extra];
  const out: string[] = [...LOOP_CAPTION_BASE_TAGS];
  for (const raw of withoutPlatformTags(topic.map((t) => normalizeHashtag(t) ?? "").filter(Boolean))) {
    if (out.length >= 5) break;
    if (!out.some((t) => t.toLowerCase() === raw.toLowerCase())) out.push(raw.toLowerCase());
  }
  for (const fill of LOOP_CAPTION_DEFAULT_TAGS) if (out.length < 4 && !out.includes(fill)) out.push(fill);
  return out;
}

export interface LoopCaptionInput {
  mode: ModeId | null | undefined;
  /** The hook's words with `{count}` where its number goes ("{count}% bigger every bounce until it fills the circle"). */
  hook: string;
  /** The number the hook leads with (null: none known – the hook keeps its words). */
  count: number | null;
  /** The plain-English fact under the hook ("" for none). */
  fact?: string;
  /** The title (YouTube) – the hook without its speaker when left out. */
  title?: string;
  locale?: string;
}

/** The draft's fields in the loop style: the hook (and the fact) as the caption, the hook as the title, the hashtags. */
export function loopCaption(input: LoopCaptionInput): { title: string; caption: string; hashtags: string } {
  const hook = loopHook(input.hook, input.count, input.locale);
  const fact = input.fact ? stripCallsToAction(stripMentions(input.fact.replace("{count}", input.count !== null && Number.isFinite(input.count) ? formatCount(input.count) : ""))) : "";
  const caption = fact ? `${hook}\n\n${fact}` : hook;
  const title = (input.title ? stripCallsToAction(stripMentions(input.title)) : hook.slice(0, -LOOP_CAPTION_SPEAKER.length)).trim();
  return { title, caption, hashtags: loopHashtags(input.mode).join(" ") };
}

/** What the caption editor's "Loop style" needs of the page's settings: the mode, the translation keys of its hook and fact, and the number. */
export interface LoopCaptionContext {
  mode: ModeId;
  /** Keys under `LoopCaption` (the fact "" for none). */
  hookKey: string;
  factKey: string;
  count: number | null;
}

/**
 * The loop-style words of a run with these settings: Grow by its law – "{count}% bigger every bounce…" (multiply), "{count} px
 * bigger…" (add), "{count}% closer…" (the classic approach) –, any other mode its clip's seconds.
 */
export function loopCaptionContext(s: { mode: ModeId; growLaw?: string; growStep?: number; growRate?: number; recordingDuration: number; scBalls?: number /* --- chord-stars --- */; efCount?: number /* --- ellipse-foci --- */ }): LoopCaptionContext {
  // --- chord-stars --- Chord Stars by its balls: "{count} balls, one circle, …" and the fact of the inner circles
  // (--- low-findings-2 --- one ball has its own words: "1 ball, one circle, one star closing on itself")
  if (s.mode === "starChords") return { mode: s.mode, hookKey: s.scBalls === 1 ? "starChordsOne" : "starChords", factKey: "starChordsFact", count: s.scBalls ?? null };
  // --- phase-spiral --- Metronomes & Polyrhythms' harmonic rings by their count ("{count} rings, each one lap ahead of the next…")
  // and the fact of the spiral that straightens (any other polyrhythm keeps its clip's seconds)
  if (s.mode === "polyrhythm") {
    const p = s as { prLayout?: string; prTempos?: string; prCount?: number };
    if (p.prLayout === "rings" && p.prTempos === "harmonic") return { mode: s.mode, hookKey: "phaseSpiral", factKey: "phaseSpiralFact", count: typeof p.prCount === "number" && Number.isFinite(p.prCount) ? p.prCount : null };
  }
  // --- funnel-spin --- the Sound Vortex's ring release by its last ring ("watch the ring of {count} spin up as it drops") and
  // the figure-skater fact (the stagger release keeps its clip's seconds)
  if (s.mode === "vortex" && (s as { vxRelease?: string }).vxRelease === "rings") {
    const waves = String((s as { vxWaves?: string }).vxWaves ?? "").split(/[\s,;]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 1);
    return { mode: s.mode, hookKey: "funnelSpin", factKey: "funnelSpinFact", count: waves.length > 0 ? Math.round(waves[waves.length - 1]) : null };
  }
  // --- ellipse-foci --- Focus Shot by its volley: "{count} balls fired from one focus…" and the whispering-gallery fact
  if (s.mode === "ellipseFoci") return { mode: s.mode, hookKey: "ellipseFoci", factKey: "ellipseFociFact", count: typeof s.efCount === "number" && Number.isFinite(s.efCount) ? s.efCount : null };
  // --- beat-machine --- the marble machine by its bars ("{count} tuned bars, and every note is a marble"), the staircase by its
  // steps ("{count} steps. {count} notes. one phrase"), each with the fact of its timing
  if (s.mode === "beatMachine") {
    const bm = s as { bmVariant?: string; bmBars?: number; bmSteps?: number };
    const stairs = bm.bmVariant === "stairs";
    const n = stairs ? bm.bmSteps : bm.bmBars;
    return { mode: s.mode, hookKey: stairs ? "beatMachineStairs" : "beatMachineMarbles", factKey: stairs ? "beatMachineStairsFact" : "beatMachineMarblesFact", count: typeof n === "number" && Number.isFinite(n) ? n : null };
  }
  // --- wave-tank --- the ripple tank by its largest grating ("the double slit, in water", led by nothing: the reel's own hook is
  // wordless) and Young's fact; two point sources their own words
  if (s.mode === "waveTank") {
    const points = (s as { wtSource?: string }).wtSource === "points";
    return { mode: s.mode, hookKey: points ? "waveTankPoints" : "waveTank", factKey: points ? "waveTankPointsFact" : "waveTankFact", count: null };
  }
  // --- brick-rebuild --- Brick Smash by its picture's bricks ("we smashed the logo: {count} bricks, then put them all back"), the gold
  // capsules by the start balls ("{count} balls, and every gold capsule triples them"), the kaleidoscope by its real balls ("only
  // {count} of these balls are real"), each with the fact of its rule
  if (s.mode === "brickRebuild") {
    const br = s as { brCols?: number; brRows?: number; brBalls?: number; brEvery?: number; brCapsules?: boolean; brSymmetry?: number };
    const whole = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : null);
    if ((whole(br.brSymmetry) ?? 1) > 1) return { mode: s.mode, hookKey: "brickRebuildKaleidoscope", factKey: "brickRebuildKaleidoscopeFact", count: whole(br.brBalls) };
    if (br.brCapsules) return { mode: s.mode, hookKey: "brickRebuildCapsules", factKey: "brickRebuildCapsulesFact", count: whole(br.brBalls) };
    const cols = whole(br.brCols);
    const rows = whole(br.brRows);
    // --- brick-smash-start-look --- (round three M2.2 review) the fact says "every fourth brick that breaks adds another ball":
    // only a run of that rule gets it (the start look's ball every 3rd break posts the hook alone, never a false rule)
    const fourth = Math.round(whole(br.brEvery) ?? DEFAULT_BRICK_REBUILD_FIELDS.brEvery) === DEFAULT_BRICK_REBUILD_FIELDS.brEvery;
    return { mode: s.mode, hookKey: "brickRebuild", factKey: fourth ? "brickRebuildFact" : "", count: cols !== null && rows !== null ? cols * rows : null };
  }
  // --- drawing-machine --- the harmonograph by its swinging pendulums ("{count} pendulums, one pen") and the friction-and-detune
  // fact; the orbits by their years – Earth and Venus with their own words ("earth and venus draw this every {count} years") and
  // the 13 : 8 fact, any other pair "{count} years, two planets, one flower"
  if (s.mode === "drawingMachine") {
    const dm = s as { dmMachine?: string; dmInner?: string; dmOuter?: string; dmYears?: number; dmAmpX?: number; dmAmpY?: number; dmAmpR?: number };
    if (dm.dmMachine === "orbits") {
      const pair = [dm.dmInner, dm.dmOuter].sort().join("+");
      const earthVenus = pair === "earth+venus";
      return { mode: s.mode, hookKey: earthVenus ? "drawingMachineEarthVenus" : "drawingMachineOrbits", factKey: earthVenus ? "drawingMachineEarthVenusFact" : "drawingMachineOrbitsFact", count: typeof dm.dmYears === "number" && Number.isFinite(dm.dmYears) ? dm.dmYears : null };
    }
    const swinging = [dm.dmAmpX, dm.dmAmpY, dm.dmAmpR].filter((a) => typeof a === "number" && a > 0).length;
    return { mode: s.mode, hookKey: "drawingMachineHarmonograph", factKey: "drawingMachineHarmonographFact", count: swinging };
  }
  // --- perfect-fit --- the rectangles by their pieces ("same {count} pieces, three perfect rectangles" and the 2,339 fact), the
  // perfect clears by theirs ("{count} pieces, not one out of place" and the lines they clear)
  if (s.mode === "perfectFit") {
    const pf = s as { pfVariant?: string; pfWellW?: number; pfSections?: string };
    if (pf.pfVariant === "tetris") {
      const w = typeof pf.pfWellW === "number" && Number.isFinite(pf.pfWellW) ? Math.max(1, Math.round(pf.pfWellW)) : 10;
      const pieces = String(pf.pfSections ?? "").split(/[\s,;]+/).filter((x) => /^\d+$/.test(x)).reduce((n, x) => n + ((w * Number(x)) % 4 === 0 ? (w * Number(x)) / 4 : 0), 0);
      return { mode: s.mode, hookKey: "perfectFitTetris", factKey: "perfectFitTetrisFact", count: pieces > 0 ? pieces : null };
    }
    return { mode: s.mode, hookKey: "perfectFitPento", factKey: "perfectFitPentoFact", count: 12 };
  }
  if (s.mode === "grow") {
    if (s.growLaw === "multiply") return { mode: s.mode, hookKey: "growMultiply", factKey: "growMultiplyFact", count: s.growStep ?? null };
    if (s.growLaw === "add") return { mode: s.mode, hookKey: "growAdd", factKey: "", count: s.growStep ?? null };
    return { mode: s.mode, hookKey: "growApproach", factKey: "", count: s.growRate ?? null };
  }
  // --- colour-sort --- "360 mixed balls, sorted by their own rings": the balls in all, the rings' rule as the fact
  if (s.mode === "colourSort") {
    const cs = s as { csColours?: number; csPerColour?: number };
    const count = cs.csColours !== undefined && cs.csPerColour !== undefined ? colourSortTotal({ csColours: cs.csColours, csPerColour: cs.csPerColour }) : null;
    return { mode: s.mode, hookKey: "colourSort", factKey: "colourSortFact", count };
  }
  // --- bead-hoops --- Spinning Hoops by its hoops ("{count} hoops spinning faster and faster…"; one hoop its own words) and
  // the critical-spin fact under it (the page's settings carry `hpCount`)
  if (s.mode === "hoops") {
    const hoops = (s as { hpCount?: number }).hpCount;
    const count = typeof hoops === "number" && Number.isFinite(hoops) ? hoops : null;
    return { mode: s.mode, hookKey: count === 1 ? "hoopsOne" : "hoops", factKey: "hoopsFact", count };
  }
  // --- chaos-fan --- the Double Pendulum's chaos fan by its pendulums ("{count} pendulums released less than a thousandth of a
  // degree apart…"), the butterfly-effect fact and the film run backwards under it
  if (s.mode === "doublePendulum" && (s as { dpFan?: boolean }).dpFan) {
    const pendulums = (s as { dpFanCount?: number }).dpFanCount;
    return { mode: s.mode, hookKey: "chaosFan", factKey: "chaosFanFact", count: typeof pendulums === "number" && Number.isFinite(pendulums) ? pendulums : null };
  }
  return { mode: s.mode, hookKey: "seconds", factKey: "", count: Number.isFinite(s.recordingDuration) ? Math.round(s.recordingDuration) : null };
}

/**
 * --- low-findings --- The loop-style words of a Publish clip: the words of the run it was made of (`clip.loopCaption`, taken
 * when the page offered it), else the page's (`page`, its settings now) when the clip is of the page's mode or of no known
 * mode (a picked file), else – another mode, its settings unknown – that mode's seconds; a "{count} seconds" hook counts the
 * clip's own length when it is known, never the page's clip length of the moment.
 */
export function clipLoopCaptionContext(clip: { mode: string | null; durationSec: number | null; loopCaption?: LoopCaptionContext | null }, page: LoopCaptionContext): LoopCaptionContext {
  const own = clip.loopCaption ?? null;
  const ctx: LoopCaptionContext = own ?? (clip.mode === null || clip.mode === page.mode || !isModeId(clip.mode) ? page : { mode: clip.mode, hookKey: "seconds", factKey: "", count: null });
  const seconds = clip.durationSec !== null && Number.isFinite(clip.durationSec) && clip.durationSec > 0 ? Math.round(clip.durationSec) : null;
  return ctx.hookKey === "seconds" && seconds !== null ? { ...ctx, count: seconds } : ctx;
}
