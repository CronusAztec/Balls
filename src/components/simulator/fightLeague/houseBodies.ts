/*
 * --- heavy-rules --- The fighters' bodies in the house look (the theme "plate"): the flat disc, its mark and crest, the health
 * number in it, the squash of a blow, the tail of a fast ball. Drawn in place of bodies.ts while `fr.house` is on, under either
 * rules.
 *
 * Owner: lane `fighters`. Everything on a fighter is flat and says one thing: the disc is its colour, the mark and the crest are the
 * row's own (`FlLook`), in its second colour and in two tones, and the number is its health of a hundred. No cape, no face, no shine.
 *
 * What a method gets:
 * - `ctx` under the world's transform: world px (a fighter's `f.x`, `f.r`), y down, already clipped to the arena and under the
 *   view's zoom (`fr.zoomK` about `fr.zoomX`, `fr.zoomY`; houseFinish.ts sets it). One world px is `fr.px` device px. A method
 *   leaves the context as it found it;
 * - where a fighter is drawn: `fr.x(f)`, `fr.y(f)`, never `f.x`, `f.y` (a held blow and the finish move the drawing, not the ball);
 * - its colours: `fr.inks[f.slot]` (houseColour.ts), mixed `fr.grey[f.slot]` of the way to the look's ghost grey (0 but in the
 *   finish; houseFinish.ts writes it). Its size: `f.r`. Its health: a share of `f.maxHp`;
 * - time: `fr.now` (simulation ms) for what a fight does (`f.hitMs`, a status), `fr.openMs` for the opening, `fr.endMs` for the
 *   finish (−1 before it). No clock, no random number, nothing allocated a frame;
 * - a transform (EV_TRANSFORM of `view.events` on the fighter's slot: `value` 1 as it starts, 0 as it ends): `f.r` has its new size at
 *   once, and the body is drawn growing to it, or back, in 220 ms from the event's `e.t`; the size it leaves is the other one of
 *   the two, by the `size` of the transform effect in `f.row.ability`;
 * - `fr.still` (reduced motion): no squash, no overshoot, no tail that moves; health and form still show.
 *
 * Order in a frame (the renderer's `drawBodies()`): `drawTrails()` under the weapons, `drawFighter()` over all weapons and under the
 * shots, `drawHealth()` and `drawTag()` over the shots and the chips. A fallen fighter is houseFinish.ts': the renderer calls these
 * only for a fighter that is `alive`.
 */
import type { FightLeagueView, FlFighter } from "@/lib/physics/modes/fightLeague";
import type { FlFighterRow, FlLook } from "@/lib/physics/modes/fightLeagueRoster";
import { CLIP } from "@/lib/clipLook";
import { clipFont } from "../clipType";
import type { FlBodiesPainter } from "./bodies";
import type { FlFrame } from "./frame";
import { flHouseName } from "./house";
import { mixColour, pigment, secondColour, type FlHouseInk } from "./houseColour";
import { drawHouseSwings, drawStillWeapon, houseInk, housePath, houseRadius, layHousePath, type HousePath } from "./houseWeapons";
import { TWO_PI } from "./sprites";

/** The ground's ring round a disc (radii): it parts the ball from whatever is behind it (7 px at 1080). */
export const HOUSE_BODY_GAP = 0.066;
/** The ground's edge round a crest (radii). */
const CREST_CUT = 0.08;
/** A blow's squash: back in this long; how far it presses the body along the blow and widens it across, at the heaviest. */
export const HOUSE_SQUASH_MS = 180;
export const HOUSE_SQUASH = { along: 0.18, across: 0.16 } as const;
/** The tail of a fast ball: it begins at this speed (radii a step of 1/60 s: 1.9 in 15 steps) and is full at that one. */
const TAIL_FROM = 1.9 / 15;
const TAIL_FULL = 3.5 / 15;
const TAIL_WIDTH = 0.82;

// --- the crests: beside or over the disc, never on it; the side turned from the light is the darker tone

/** The tones of a mark or a crest: its colour, and the same a third of the way to the ground. */
type CrestPart = { path: HousePath; dark: boolean; line: number };
interface Crest {
  parts: readonly CrestPart[];
  /** In the body's own colour (it grows out of the head) or in the second one (it is worn). */
  own: boolean;
  /** The ground between its points and under its hoop: a weapon behind the crest ends at one clean edge, with no chip of it in a gap. */
  gaps?: HousePath;
}
const part = (d: string, dark = false, line = 0): CrestPart => ({ path: housePath(d), dark, line });
/** A spike of the crown at the angle `i` × 0.44 rad from the top. */
const spike = (i: number) => {
  const t = -Math.PI / 2 + 0.44 * i;
  const at = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(4)},${(Math.sin(a) * r).toFixed(4)}`;
  return `M${at(t - 0.24, 0.92)}L${at(t + 0.05, i % 2 ? 1.42 : 1.62)}L${at(t + 0.24, 0.92)}Z`;
};
const CRESTS: Readonly<Record<Exclude<FlLook["crest"], "none">, Crest>> = {
  points: {
    own: true,
    parts: [part("M-.69,-.68L-1.31,-1.07L-.86,-.35Z"), part("M-.86,-.5L-1.29,-.61L-.91,-.15Z"), part("M.69,-.68L1.31,-1.07L.86,-.35Z"), part("M.86,-.5L1.29,-.61L.91,-.15Z", true)],
    gaps: housePath("M-.7,-.6L-1.31,-1.07L-1.29,-.61L-.9,-.2ZM.7,-.6L1.31,-1.07L1.29,-.61L.9,-.2Z"),
  },
  horns: { own: false, parts: [part("M-.72,-.68Q-1.28,-1 -1.02,-1.72Q-.72,-1.22 -.3,-.94Z"), part("M.72,-.68Q1.28,-1 1.02,-1.72Q.72,-1.22 .3,-.94Z", true)] },
  ears: { own: true, parts: [part("M-.86,-.5L-.8,-1.36L-.24,-.96Z"), part("M.86,-.5L.8,-1.36L.24,-.96Z", true)] },
  spikes: { own: true, parts: [-2, -1, 0, 1, 2].map((i) => part(spike(i), i > 0)), gaps: housePath("M-1.02,-.82A1.31,1.31 0 0 1 1.02,-.82L0,-.5Z") },
  tuft: { own: true, parts: [part("M-.52,-.82Q-.72,-1.36 -.2,-1.5Q-.2,-1.24 -.02,-1.16L.06,-.9Z"), part("M-.02,-1.16Q.12,-1.56 .56,-1.5Q.36,-1.26 .5,-.84L.02,-.9Z", true)], gaps: housePath("M-.3,-.9L-.2,-1.42L.3,-1.42L.3,-.9Z") },
  fins: { own: true, parts: [part("M-.36,-.9Q.05,-1.7 .72,-1.42Q.28,-1.3 .16,-.9Z"), part("M.16,-.9Q.28,-1.3 .72,-1.42Q.42,-1.16 .46,-.86Z", true)] },
  halo: { own: false, parts: [part("M-.62,-1.3A.62,.2 0 0 1 .62,-1.3", true, 0.12), part("M-.62,-1.3A.62,.2 0 0 0 .62,-1.3", false, 0.12)], gaps: housePath("M-.62,-1.3a.62,.2 0 1 0 1.24,0a.62,.2 0 1 0 -1.24,0ZM-.5,-1.2H.5V-.8H-.5Z") },
};

// --- the marks: in the second colour, cut to the disc, clear of the number

const MARKS: Readonly<Record<FlLook["pattern"], { path: HousePath; line: number }>> = {
  ring: { path: housePath("M-.86,0a.86,.86 0 1 0 1.72,0a.86,.86 0 1 0 -1.72,0Z"), line: 0.1 },
  band: { path: housePath("M-1,.52H1V.78H-1Z"), line: 0 },
  split: { path: housePath("M.66,-1H1.06V1H.66Z"), line: 0 },
  visor: { path: housePath("M-1,-.74H1V-.5H-1Z"), line: 0 },
  hood: { path: housePath("M-1,-.38Q0,-.74 1,-.38V-1H-1Z"), line: 0 },
  core: { path: housePath("M0,.5L.28,.7L0,.92L-.28,.7Z"), line: 0 },
  dots: { path: housePath([-0.36, 0, 0.36].map((x) => `M${x - 0.105},${0.72 - Math.abs(x) * 0.22}a.105,.105 0 1 0 .21,0a.105,.105 0 1 0 -.21,0Z`).join("")), line: 0 },
  stripes: { path: housePath([-0.42, 0, 0.42].map((x) => `M${x - 0.14},.5L${x + 0.08},.5L${x - 0.06},1L${x - 0.28},1Z`).join("")), line: 0 },
};

/** A colour's darker tone, kept: `k` of the way to the ground. */
const deep = (k: number) => {
  const known = new Map<string, string>();
  return (hex: string): string => {
    let out = known.get(hex);
    if (!out) {
      if (known.size > 256) known.clear();
      known.set(hex, (out = mixColour(hex, CLIP.ground, k)));
    }
    return out;
  };
};
const crestDark = deep(0.3);
const tailDark = deep(0.6);

/** The disc, its mark and its crest round (0, 0) at radius `r`; `gaps` false on another ground than the clip's (the panel's still). */
function drawDisc(ctx: CanvasRenderingContext2D, look: FlLook | undefined, r: number, ink: FlHouseInk, gaps = true): void {
  ctx.fillStyle = CLIP.ground;
  ctx.beginPath();
  ctx.arc(0, 0, (1 + HOUSE_BODY_GAP) * r, 0, TWO_PI);
  ctx.fill();
  const crest = look && look.crest !== "none" ? CRESTS[look.crest] : undefined;
  if (crest) {
    const color = crest.own ? ink.main : ink.second;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = CLIP.ground;
    if (crest.gaps && gaps) {
      ctx.beginPath();
      layHousePath(ctx, crest.gaps, r);
      ctx.fill();
    }
    for (const p of crest.parts) {
      ctx.lineWidth = (p.line + 2 * CREST_CUT) * r;
      ctx.beginPath();
      layHousePath(ctx, p.path, r);
      ctx.stroke();
    }
    for (const p of crest.parts) {
      ctx.beginPath();
      layHousePath(ctx, p.path, r);
      if (p.line > 0) {
        ctx.lineCap = "butt";
        ctx.lineWidth = p.line * r;
        ctx.strokeStyle = p.dark ? crestDark(color) : color;
        ctx.stroke();
      } else {
        ctx.fillStyle = p.dark ? crestDark(color) : color;
        ctx.fill();
      }
    }
  }
  ctx.fillStyle = ink.main;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TWO_PI);
  ctx.fill();
  // (a fighter without a look – one somebody made – wears the plain ring)
  const mark = MARKS[look?.pattern ?? "ring"] ?? MARKS.ring;
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  layHousePath(ctx, mark.path, r);
  if (mark.line > 0) {
    ctx.lineWidth = mark.line * r;
    ctx.strokeStyle = ink.second;
    ctx.stroke();
  } else {
    ctx.fillStyle = ink.second;
    ctx.fill();
  }
  ctx.restore();
}

/** How far a body is pressed by its last blow (0: round, 1: the heaviest). A blow of a tenth of the health and more is the heaviest nearly at once. */
function squashOf(fr: FlFrame, f: FlFighter): number {
  const q = (fr.now - f.hitMs) / HOUSE_SQUASH_MS;
  if (fr.still || !(q >= 0 && q < 1)) return 0;
  return Math.min(1, 0.35 + (4 * Math.max(0, f.lastHitAmount)) / Math.max(1e-6, f.maxHp)) * (1 - q) ** 3;
}

/** Moves the context to a fighter's middle, pressed along its last blow. */
function enter(ctx: CanvasRenderingContext2D, fr: FlFrame, f: FlFighter): void {
  ctx.translate(fr.x(f), fr.y(f));
  const q = squashOf(fr, f);
  if (q <= 0) return;
  const a = Math.atan2(f.hitDy, f.hitDx);
  ctx.rotate(a);
  ctx.scale(1 - HOUSE_SQUASH.along * q, 1 + HOUSE_SQUASH.across * q);
  ctx.rotate(-a);
}

/** The health numbers as they are written, so a frame makes no string. */
const HUNDRED: readonly string[] = Array.from({ length: 101 }, (_, i) => String(i));
/** The type of the numbers and the tags: set at 100 px and scaled, so a ball that grows asks for no new font. */
const NUMBER_FONT = clipFont(100, 700);
const TAG_FONT = clipFont(100, 600);

/** A fighter's health as its ball writes it: a share of its full health out of a hundred, rounded up, at least 1 while it stands. */
export function houseHealth(f: Pick<FlFighter, "hp" | "maxHp">): number {
  return Math.max(1, Math.min(100, Math.ceil((100 * f.hp) / Math.max(1e-9, f.maxHp) - 1e-6)));
}

/** The points of a tail: where the ball is drawn, then where it was, newest first. */
const TAIL_X = new Float64Array(16);
const TAIL_Y = new Float64Array(16);

/** The flat tail of a ball that moves fast: its own way of the last steps, broad at the ball and a point at the end. */
function drawTail(ctx: CanvasRenderingContext2D, fr: FlFrame, f: FlFighter, r: number): void {
  const cap = f.trail.length >> 1;
  const n = Math.min(f.trailCount, cap, TAIL_X.length - 1);
  if (n < 4) return;
  TAIL_X[0] = fr.x(f);
  TAIL_Y[0] = fr.y(f);
  let way = 0;
  let m = 1;
  for (let k = 0; k < n; k++) {
    const i = (((f.trailHead - 1 - k) % cap) + cap) % cap;
    const step = Math.hypot(f.trail[2 * i] - TAIL_X[m - 1], f.trail[2 * i + 1] - TAIL_Y[m - 1]);
    if (step < 0.01 * r) continue; // (the ball stands on the ring's newest point)
    // (a jump – a blink, a new match – is no way it went)
    if (step > 2.5 * r) break;
    way += step;
    TAIL_X[m] = f.trail[2 * i];
    TAIL_Y[m] = f.trail[2 * i + 1];
    m++;
  }
  if (m < 4) return;
  const fat = Math.max(0, Math.min(1, (way / (r * (m - 1)) - TAIL_FROM) / (TAIL_FULL - TAIL_FROM)));
  if (fat < 0.05) return;
  ctx.beginPath();
  for (let side = 1; side >= -1; side -= 2) {
    for (let q = 0; q < m; q++) {
      const j = side > 0 ? q : m - 1 - q;
      const a = Math.max(0, j - 1);
      const b = Math.min(m - 1, j + 1);
      const dx = TAIL_X[b] - TAIL_X[a];
      const dy = TAIL_Y[b] - TAIL_Y[a];
      const w = (side * TAIL_WIDTH * r * fat * (1 - j / (m - 1))) / (Math.hypot(dx, dy) || 1);
      const px = TAIL_X[j] - dy * w;
      const py = TAIL_Y[j] + dx * w;
      if (side > 0 && q === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fill();
}

export class HouseBodies {
  /** (The old painter is still the renderer's to begin; nothing here asks it any more.) */
  constructor(old: FlBodiesPainter) {
    void old;
  }

  /** Once a drawn frame, before anything else (the old painter has begun its own). The bodies keep nothing of a run. */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
  }

  /** The tails of every fighter that moves fast enough, and over them the wedges of the swings in play (houseWeapons.ts): all of it under every weapon. */
  drawTrails(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    // (none after the last blow, as no wedge: under the classic rules the winner stands still by then while the way it came grows long under the view)
    if (!fr.still && fr.endMs < 0)
      for (const f of view.fighters) {
        if (!f.alive) continue;
        ctx.fillStyle = tailDark(houseInk(fr, f.slot).main);
        drawTail(ctx, fr, f, houseRadius(fr, view, f));
      }
    drawHouseSwings(ctx, fr, view);
  }

  /**
   * One standing fighter: its disc, mark and crest, squashed by the last blow. Without its health number, and without the signs of
   * its state (held, slowed, shielded …): those are `HouseFx.drawSigns()`'s alone (lane `hits`).
   */
  drawFighter(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter): void {
    ctx.save();
    enter(ctx, fr, f);
    drawDisc(ctx, f.row.look, houseRadius(fr, view, f), houseInk(fr, f.slot));
    ctx.restore();
  }

  /** Its health in the disc, out of a hundred and without a sign, pressed with the body (`numbers` false: ball faces cover it, no number). */
  drawHealth(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, numbers: boolean): void {
    if (!numbers) return;
    const text = HUNDRED[houseHealth(f)];
    const wide = text.length > 2;
    const r = houseRadius(fr, view, f);
    const k = ((wide ? 0.9 : 1.16) * r) / 100;
    ctx.save();
    enter(ctx, fr, f);
    ctx.translate(0, (wide ? 0.31 : 0.4) * r);
    ctx.scale(k, k);
    ctx.font = NUMBER_FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = CLIP.ground;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  /** Its name tag, where the setting asks for one (the renderer decides): bone, cut out of the picture, under the ball – over it where the arena ends. */
  drawTag(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter): void {
    const field = view.field;
    const side = field ? field.sqSide / Math.max(1e-6, field.dk || 1) : 450;
    const r = houseRadius(fr, view, f);
    const size = Math.max(0.5 * r, 0.024 * side);
    const y = fr.y(f);
    const over = !!field && y + 1.2 * r + size > field.cy + field.half;
    ctx.save();
    ctx.translate(fr.x(f), over ? y - 1.75 * r : y + 1.2 * r + 0.75 * size);
    ctx.scale(size / 100, size / 100);
    ctx.font = TAG_FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    ctx.lineWidth = 24;
    ctx.strokeStyle = CLIP.ground;
    const name = flHouseName(view, f);
    ctx.strokeText(name, 0, 0);
    ctx.fillStyle = CLIP.bone;
    ctx.fillText(name, 0, 0);
    ctx.restore();
  }

  /**
   * The body alone at (`x`, `y`), radius `r`, in `ink`: the disc, the mark and the crest, no number, no state, no squash. For
   * houseFinish.ts, which clips it to a half, turns it and fades it to grey (its `ink` is already the grey it wants), and for
   * houseFx.ts and houseProjectiles.ts (the copies behind a burst of speed, a summoned body). Any alpha and transform are the
   * caller's.
   */
  drawBody(ctx: CanvasRenderingContext2D, fr: FlFrame, row: FlFighterRow, x: number, y: number, r: number, ink: FlHouseInk): void {
    void fr;
    ctx.save();
    ctx.translate(x, y);
    drawDisc(ctx, row.look, r, ink);
    ctx.restore();
  }
}

/** Where the ball stands in a still and its radius (shares of the square): low on the left, its weapon up to the right. */
const STILL = { x: 0.33, y: 0.63, r: 0.215 } as const;

/**
 * A still picture of a fighter for the studio's panel (lane `studio`): body, mark, crest and weapon at form 1, as the clip draws
 * them, inside the square from (0, 0) to (`size`, `size`) of `ctx`'s own units, on whatever is under it. No match is needed: the
 * colours are the row's own. Pure: the same row and size give the same picture. Every ball is as large, whatever it carries.
 */
export function drawFighterStill(ctx: CanvasRenderingContext2D, row: FlFighterRow, size: number): void {
  ctx.save();
  ctx.translate(STILL.x * size, STILL.y * size);
  const main = pigment(row.body);
  const ink = { main, second: secondColour(row, main) };
  const r = STILL.r * size;
  const room = (0.98 - STILL.x) / STILL.r;
  drawStillWeapon(ctx, row, ink, r, room, false);
  drawDisc(ctx, row.look, r, ink, false);
  drawStillWeapon(ctx, row, ink, r, room, true);
  ctx.restore();
}
