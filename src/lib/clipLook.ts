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
 * settings, so a visitor's own ball colour is drawn flat in their colour.
 */

/** The id of the house theme (lib/themes.ts `THEMES`; URL `theme=plate`). */
export const HOUSE_THEME_ID = "plate";

/** Whether a settings object asks for the house look (see the file's head for why the id alone decides). */
export function isHouseLook(settings: { themeId?: string | null } | null | undefined): boolean {
  return settings?.themeId === HOUSE_THEME_ID;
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

/** WCAG contrast of two "#rrggbb" colours. */
export function clipContrast(a: string, b: string): number {
  const la = clipLuminance(a);
  const lb = clipLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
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
