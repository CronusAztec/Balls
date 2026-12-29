/*
 * --- plate-redesign --- The clip's house look, "Plate", as data: the colours a clip draws with, the two line weights and the
 * one question a renderer asks, "does this run want the house look?". Pure: no DOM, no React, tested in
 * tests/clipLook.test.ts. The type (the faces and the fit rules) is in lib/recording/clipText.ts, the head block in
 * lib/recording/headBlock.ts.
 *
 * Colour in a clip: one subject, one hot colour (vermilion). Two sides: vermilion against cobalt. Three to eight sides: the
 * ordered set, always in its order. An ordered series (lengths, radii, pitch): one ramp, vermilion to amber to bone. Never a
 * full hue circle, never a coloured word.
 *
 * The predicate. A theme is a settings patch and `themeId` is only remembered (lib/themes.ts): the card writes its colours
 * and its id, and every colour stays editable afterwards. So the house look is asked for by the id alone, `themeId ===
 * "plate"`, and by nothing a visitor can change beside it:
 *  - it survives an unrelated change (a ball size, a gap, a colour even: the id stays until another theme or "Spectrum" is
 *    picked, and a mode change carries it over with the other theme fields);
 *  - a link carries it (`theme=plate`, written because it differs from the link base's "");
 *  - no link, preset or project file made before it reaches it: the reader keeps only ids of `THEMES`, "plate" was not one,
 *    and the link base's id is "". A run that merely has the same colours (a bone ring on #0b0b0d) is not the house look.
 * What the id switches on is renderer behaviour (flat shapes, no glow, the line weights below); the colours themselves stay
 * settings, so a visitor's own ball colour is drawn flat in their colour. One setting the look overrules: a hue circle
 * (Rainbow Walls) is never drawn in it, the lines are bone then (a link that names the theme and no colour, `theme=plate`
 * alone, has the link base's rainbow).
 *
 * The id asks for the look; a mode has to draw it. `houseLookDraws(mode)` says which modes do: all fifty.
 */

/** The id of the house theme (lib/themes.ts `THEMES`; URL `theme=plate`). */
export const HOUSE_THEME_ID = "plate";

/** Whether a settings object asks for the house look (see the file's head for why the id alone decides). */
export function isHouseLook(settings: { themeId?: string | null } | null | undefined): boolean {
  return settings?.themeId === HOUSE_THEME_ID;
}

/**
 * What the start look, today's run and the picker's house card ask for beside the theme: the question at the top left of the
 * clip (the setting `clipHook`, lib/loop/loopSettings.ts). A field of its own, not a part of the theme's patch: a link that
 * names the theme alone draws as it did.
 */
export const HOUSE_QUESTION = { clipHook: true } as const;

/**
 * The modes whose picture is drawn in the house look (the engine's mode names; "target" is Countdown): Classic and
 * its ring family, then Grow, Lines, Paint and Portal. The theme's card is offered on every mode and a link may name the theme on any of them, but the look
 * is more than its colours: a head block above the world, flat shapes, the mode's own count and verdict handed to the
 * block. A mode whose renderer does none of that yet would get the head block's bands round a picture that is not in the
 * look (Beat Machine's brown stage between two black bands, its subtitle cut short). So a mode that is not in this list
 * plays its own look in the theme's colours, with its own title, counter and verdict, as under any other theme. A mode's
 * lane adds it here when its renderer draws the look; with all fifty in, the list goes.
 */
export const HOUSE_MODES: readonly string[] = [
  "classic", "accumulation", "multiply", "target", "shatter", "colorMatch",
  "grow", "lines", "paint", "portal", // (the escape modes: growRenderer.ts, linesRenderer.ts, paintRenderer.ts, portalRenderer.ts)
  "powerLayers", // (powerLayersRenderer.ts)
  "multipliers", // (multiplierRenderer.ts)
  "colourSort", // (colourSortRenderer.ts)
  "conveyor", // (conveyorRenderer.ts)
  "drop", // (the music modes: the note is the event, houseEvents.ts)
  "beatDrop",
  "beatMachine",
  "songRing",
  "vortex",
  "pendulum", // (the loop and pattern modes: the ramp by pitch, height or interval, the pattern closing as the event)
  "polyrhythm",
  "doublePendulum",
  "orbGrid",
  "starChords",
  "hoops",
  "ellipseFoci",
  "battle", // (the contests between sides: sideHouse.ts; battleHouseRenderer.ts)
  "territory", // (territoryHouseRenderer.ts)
  "stringBattle", // (its three styles: stringBattleHouseRenderer.ts, the web and neon; stringCircleHouseRenderer.ts, the circle)
  "landClaim", // (its two layouts: landClaimHouseRenderer.ts, the wall; landClaimPyramidRenderer.ts, the pyramid)
  "ctf", // (the fields with their own lines: ctfHouseRenderer.ts, vermilion against cobalt)
  "maze", // (mazeHouseRenderer.ts)
  "race", // (raceHouseRenderer.ts)
  "paddle", // (paddleHouseRenderer.ts)
  "journey", // (the modes of their own kind: journeyHouseRenderer.ts, one wall colour all the way down)
  "blueprint", // (Mode Lab: blueprintHouseRenderer.ts, a Blueprint's own look decides its colours)
  "runner", // (the Beat Runner: runnerHouseRenderer.ts, a flat square on one bone ground line)
  "fightLeague", // (Fight League: fightLeague/house.ts, the chrome alone; the fight keeps its drawing)
  "mergeRing", // (mergeRingRenderer.ts)
  "perfectFit", // (perfectFitRenderer.ts)
  "glass", // (glassRenderer.ts)
  "spiralGlass", // (spiralGlassRenderer.ts)
  "bullseye", // (bullseyeRenderer.ts)
  "brickRebuild", // (brickRebuildRenderer.ts: its bricks in the look's colours, a visitor's own picture on its paper)
  "box", // (boxRenderer.ts)
  "collide", // (collideRenderer.ts)
  "illusion", // (the pattern modes: illusionRenderer.ts, waveTankRenderer.ts, sandPlateRenderer.ts)
  "waveTank",
  "sandPlate",
  "drawingMachine", // (drawingMachineRenderer.ts: its own paper, brass and ink, the shared type and the head block)
];

/** Whether `mode` is drawn in the house look when a run's theme asks for it (`isHouseLook()`): a run is in the look when both hold. */
export function houseLookDraws(mode: string | null | undefined): boolean {
  return !!mode && HOUSE_MODES.includes(mode);
}

/** The clip's colours, on the ground. */
export const CLIP = {
  /** The whole frame, flat. */
  ground: "#0b0b0d",
  /** Everything a ball can touch, words, numerals. */
  bone: "#e9e7e0",
  /** Units, labels, things not yet in play. */
  dim: "#9a9aa1",
  /** Broken or fallen things, guides. */
  ghost: "#55555c",
  /** Lost ground. */
  hatch: "#2a2a2e",
  /** The subject: the one thing to watch. */
  vermilion: "#ff5a36",
  /** The other side. */
  cobalt: "#6b93ff",
  amber: "#ffb224",
  viridian: "#3fb68b",
  violet: "#a68ae0",
  rose: "#e87a9c",
  teal: "#4fb3c8",
} as const;

/** Three to eight sides, always in this order (bone is the fifth). */
export const CLIP_SET: readonly string[] = [CLIP.vermilion, CLIP.cobalt, CLIP.amber, CLIP.viridian, CLIP.bone, CLIP.violet, CLIP.rose, CLIP.teal];

/** The colour of side `index` of the ordered set (it starts over after the eighth). */
export function clipSetColor(index: number): string {
  const n = CLIP_SET.length;
  const i = Number.isFinite(index) ? ((Math.trunc(index) % n) + n) % n : 0;
  return CLIP_SET[i];
}

function rgbOf(hex: string): [number, number, number] {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!h) return [0, 0, 0];
  const n = parseInt(h[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `a` mixed `t` of the way (0 to 1) towards `b`, as "#rrggbb" (both "#rrggbb"). */
export function clipMix(a: string, b: string, t: number): string {
  const k = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
  const A = rgbOf(a);
  const B = rgbOf(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}

/** The ramp of an ordered series at `t` (0 to 1): vermilion, amber at the middle, bone. */
export function clipRamp(t: number): string {
  const k = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
  return k < 0.5 ? clipMix(CLIP.vermilion, CLIP.amber, k * 2) : clipMix(CLIP.amber, CLIP.bone, (k - 0.5) * 2);
}

/** `hex` at `alpha` (0 to 1) as an rgba() colour. */
export function clipAlpha(hex: string, alpha: number): string {
  const [r, g, b] = rgbOf(hex);
  const a = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
  return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`;
}

/** How far a thing that waits its turn is mixed into the ground (the next thing to break is the full colour). */
export const CLIP_WAITING = 0.38;

/** The colour of a thing a ball can touch that is not the next to break: `color` mixed 38 % into `ground`. */
export function clipWaiting(color: string = CLIP.bone, ground: string = CLIP.ground): string {
  return clipMix(color, ground, CLIP_WAITING);
}

/** The frame the weights and the head block are measured on: the short side of a 1080 × 1920 clip. */
export const CLIP_UNIT = 1080;
/** The two line weights at 1080: everything a ball can touch, and guides and ghosts. */
export const CLIP_LINE = 8;
export const CLIP_HAIR = 3;

/** The weight of everything a ball can touch in a square of `side` px (8 at 1080; never under 1.5 px, so a small live stage still shows a line). */
export function clipLine(side: number): number {
  return Math.max(1.5, (CLIP_LINE * (Number.isFinite(side) && side > 0 ? side : 0)) / CLIP_UNIT);
}

/** The weight of a guide or a ghost in a square of `side` px (3 at 1080; never under 0.75 px). */
export function clipHair(side: number): number {
  return Math.max(0.75, (CLIP_HAIR * (Number.isFinite(side) && side > 0 ? side : 0)) / CLIP_UNIT);
}

/** WCAG relative luminance of "#rrggbb" (0 for anything else). */
export function clipLuminance(hex: string): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgbOf(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** The words' colours on a ground: bone and dim on a dark one, the page's ink and its quiet grey on a light one. */
export interface ClipInk {
  /** Words and numerals. */
  text: string;
  /** Units and labels. */
  quiet: string;
}
export const CLIP_INK_DARK: ClipInk = { text: CLIP.bone, quiet: CLIP.dim };
export const CLIP_INK_LIGHT: ClipInk = { text: "#121214", quiet: "#5c5c63" };

/** The ink for words on `ground` ("#rrggbb"; anything else counts as dark): the light pair on a light ground (luminance over one half). */
export function clipInk(ground: string | null | undefined): ClipInk {
  return typeof ground === "string" && /^#?[0-9a-f]{6}$/i.test(ground.trim()) && clipLuminance(ground) > 0.5 ? CLIP_INK_LIGHT : CLIP_INK_DARK;
}

// --- plate-redesign --- the last line: where the one ball went in its last seconds, kept by the canvas as it draws (never
// by the physics) and shown as one 3 px line once the verdict is up, so the last frame is a still of the whole run's end

/** How much of the ball's way the last line keeps, in simulation ms. */
export const CLIP_PATH_MS = 2500;
/** The most points the line holds once the verdict is up and it only grows. */
export const CLIP_PATH_POINTS = 2048;

/** The points of the last line, oldest first: x, y and the simulation ms each was drawn at. */
export interface ClipPath {
  x: number[];
  y: number[];
  ms: number[];
}

export function emptyClipPath(): ClipPath {
  return { x: [], y: [], ms: [] };
}

/**
 * Notes where the ball is drawn at `ms`. A clock that went back (a new run) or a leap of more than `leap` px (a portal, a
 * respawn, a replay) starts the line over; a ball that has not moved a pixel adds nothing; points older than
 * `CLIP_PATH_MS` before the newest go. With no ball to note the line stays as it is: that is the still.
 *
 * `keep` (the verdict is up): the line only grows, so it runs from the run's last seconds to where the ball went after
 * them; a leap or a clock that went back then adds nothing (a respawned ball is not the one the verdict is about), and
 * the line holds at most `CLIP_PATH_POINTS` points.
 */
export function noteClipPath(path: ClipPath, x: number, y: number, ms: number, leap: number, keep = false): void {
  const n = path.ms.length;
  if (n > 0) {
    const dx = x - path.x[n - 1];
    const dy = y - path.y[n - 1];
    if (ms < path.ms[n - 1] || dx * dx + dy * dy > leap * leap) {
      if (keep) return;
      path.x.length = path.y.length = path.ms.length = 0;
    } else if (dx * dx + dy * dy < 1) return;
  }
  if (keep && n >= CLIP_PATH_POINTS) return;
  path.x.push(x);
  path.y.push(y);
  path.ms.push(ms);
  if (keep) return;
  let old = 0;
  while (path.ms[old] < ms - CLIP_PATH_MS) old++;
  if (old > 0) {
    path.x.splice(0, old);
    path.y.splice(0, old);
    path.ms.splice(0, old);
  }
}
