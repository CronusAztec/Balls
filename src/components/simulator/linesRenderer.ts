import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { LINES_KEYS, type LinesView } from "@/lib/physics/modes/lines";
import { HOUSE_STRIKE, drawHouseRimPulse, houseSwell } from "./houseFeed"; // --- plate-redesign ---
import { drawHouseRing, houseFrame, houseRingReach, type HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/**
 * --- string-art --- Canvas drawing of the Lines mode (lib/physics/modes/lines.ts) as string art, in place of the plain white fan
 * (renderBudget.ts `drawStringArt()`, which Grow keeps):
 *  - the finished art: a string from every bounce point to the next (the ball's own path), in rainbow order with Rainbow Lines
 *    (a full rainbow every STRING_HUE_CYCLE strings, so the colours stay put as the oldest points drop out) or the Line Colour,
 *    added up where they cross, so the figure glows where it is dense;
 *  - the fan the mode is named for: every bounce point tied to the ball, faint, the newest FAN_RECENT brighter, and the newest
 *    string thick, bright and glowing;
 *  - the ring as a circular keyboard: LINES_KEYS key ticks round the rim and the key under the last bounce lit in its colour,
 *    a ring spreading from the newest bounce point;
 *  - the end (Strings to Finish): every string flashes at full brightness, then the finished art stays lit without the fan.
 * Everything from the run's own clock (the bounce times and the engine's elapsed ms), so the live canvas, the fast export and the
 * Windows app's render queue draw the same frame for the same moment. One path per colour bucket and alpha step; nothing allocated
 * per frame but the cached colour strings.
 */

export interface LinesRenderOptions {
  rainbow: boolean;
  lineColor: string;
  /** The engine's elapsed ms (the run's clock the bounce times are on). */
  nowMs: number;
  /** The ring: its centre and radius. */
  cx: number;
  cy: number;
  radius: number;
  showGlow: boolean;
}

/** Strings per full rainbow, the colour buckets, and the finished art's and the fan's alphas. */
export const STRING_HUE_CYCLE = 48;
const BUCKETS = 24;
export const ART_ALPHA = 0.5;
export const ART_DONE_ALPHA = 0.62;
export const FAN_ALPHA = 0.07;
/** The newest bounce points tied to the ball brighter, fading with age. */
export const FAN_RECENT = 14;
/** How long the key under a bounce stays lit and the ring spreads from the newest point, and the end's flash (ms). */
export const KEY_LIT_MS = 420;
export const BOUNCE_RING_MS = 360;
export const FINISH_FLASH_MS = 700;

const TWO_PI = Math.PI * 2;
const fills: string[] = [];
for (let b = 0; b < BUCKETS; b++) fills.push(`hsl(${Math.round((b + 0.5) * (360 / BUCKETS))}, 92%, 62%)`);

/** The hue bucket of string number `index` (0 for the run's first string). */
export function stringBucket(index: number): number {
  const turn = (((index % STRING_HUE_CYCLE) + STRING_HUE_CYCLE) % STRING_HUE_CYCLE) / STRING_HUE_CYCLE;
  return Math.min(BUCKETS - 1, Math.floor(turn * BUCKETS));
}

function colourOf(index: number, o: LinesRenderOptions): string {
  return o.rainbow ? fills[stringBucket(index)] : o.lineColor;
}

// --- plate-redesign ---
/*
 * Lines in the house look (lib/clipLook.ts; `houseFrame()` is null in every other look, where `drawLinesArt()` draws what
 * it drew): string art in the wall colour, by age and never by hue.
 *  - The strings (each bounce to the next) are flat lines, no blending: the newest LINES_HOUSE.fresh in the full wall
 *    colour, the next LINES_HOUSE.waiting in the waiting tone, older ones as ghosts, and past LINES_HOUSE.kept none at all,
 *    so an endless run thins out behind itself and does not mat. The string a bounce has just added lands heavy and
 *    settles (houseFeed.ts `houseSwell()`), and stays at the latest string's weight along its whole length, with its peg
 *    marked where it struck the ring, until the next one lands: every bounce changes the picture by a whole string.
 *  - The latest string, from the last bounce to the ball, is the ball's colour (vermilion in the theme): the one hot line.
 *    The fan the mode is named for is the newest LINES_HOUSE.fan bounce points tied to the ball, as guides.
 *  - The ring's twelve keys are short guide ticks; the struck stretch of the ring swells by the canvas' own hit, and
 *    one 3 px ring widens once from the bounce.
 *  - The end: every string that is kept in the full wall colour (the still), the ring's one moment (`drawHouseRimPulse()`),
 *    and no fan. No dots, no light over the art.
 */
export const LINES_HOUSE = {
  /** The newest strings in the full wall colour, then those in the waiting tone; older ones are ghosts. */
  fresh: 12,
  waiting: 24,
  /** The strings drawn at all while the run goes on. */
  kept: 160,
  /** Bounce points tied to the ball as guides. */
  fan: 14,
  /** A finished art's strings in the full colour (the newest); the rest in the waiting tone. */
  done: 96,
  /** A string's weight, and the latest string's, in guide weights (3 px at 1080). */
  weight: 1.3,
  latest: 2.6,
  /** The peg of the string that landed last: a flat dot where it struck the ring, in lines. */
  peg: 1.1,
  /** A bounce's one ring: how far it widens (a share of the square's side) and how long it lasts (simulation ms). */
  ring: 0.1,
  ringMs: 460,
  /** A key's tick, as a share of the square's side. */
  tick: 0.018,
} as const;

/** The tone of the string `age` strings old (0: the newest) while the run goes on: 0 full, 1 waiting, 2 ghost, −1 not drawn. */
export function linesHouseTone(age: number): 0 | 1 | 2 | -1 {
  if (age < LINES_HOUSE.fresh) return 0;
  if (age < LINES_HOUSE.fresh + LINES_HOUSE.waiting) return 1;
  return age < LINES_HOUSE.kept ? 2 : -1;
}

function drawLinesHouse(ctx: CanvasRenderingContext2D, view: LinesView, ball: { x: number; y: number; color?: string } | null, o: LinesRenderOptions, h: HouseFrame) {
  const pts = view.points;
  const n = pts.length;
  const hot = (ball && typeof ball.color === "string" && ball.color) || CLIP.vermilion;
  const tones = [h.color, h.waiting, CLIP.ghost];
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // the keys: a guide tick at every key's edge, inside the ring's line
  ctx.strokeStyle = CLIP.ghost;
  ctx.lineWidth = h.hair;
  ctx.beginPath();
  const r1 = o.radius - h.line / 2;
  const r0 = r1 - LINES_HOUSE.tick * h.side;
  for (let k = 0; k < LINES_KEYS; k++) {
    const a = -Math.PI / 2 + (k * TWO_PI) / LINES_KEYS;
    ctx.moveTo(o.cx + Math.cos(a) * r0, o.cy + Math.sin(a) * r0);
    ctx.lineTo(o.cx + Math.cos(a) * r1, o.cy + Math.sin(a) * r1);
  }
  ctx.stroke();
  // the fan: the newest bounce points tied to the ball, as guides (not the newest: that string is the hot one)
  if (ball && !view.finished && n > 1) {
    ctx.beginPath();
    for (let i = Math.max(0, n - 1 - LINES_HOUSE.fan); i < n - 1; i++) {
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(ball.x, ball.y);
    }
    ctx.stroke();
  }
  // the strings, oldest tone first so the newest lie on top: one path a tone
  const weight = LINES_HOUSE.weight * h.hair;
  ctx.lineWidth = weight;
  if (view.finished) {
    for (const full of [false, true]) {
      let any = false;
      ctx.beginPath();
      for (let i = 1; i < n; i++) {
        if (n - 1 - i < LINES_HOUSE.done !== full) continue;
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        any = true;
      }
      if (!any) continue;
      ctx.strokeStyle = full ? h.color : h.waiting;
      ctx.stroke();
    }
  } else {
    for (let tone = 2; tone >= 0; tone--) {
      let any = false;
      ctx.beginPath();
      for (let i = Math.max(1, n - LINES_HOUSE.kept); i < n; i++) {
        if (linesHouseTone(n - 1 - i) !== tone) continue;
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        any = true;
      }
      if (!any) continue;
      ctx.strokeStyle = tones[tone];
      ctx.stroke();
    }
  }
  // the string a bounce has just added: at the latest string's weight along its whole length until the next one lands,
  // heavier still as it lands, and its peg marked where it struck the ring
  if (n > 1 && !view.finished) {
    const left = houseSwell(o.nowMs - view.times[n - 1], HOUSE_STRIKE.ms);
    const landed = LINES_HOUSE.latest * h.hair;
    ctx.strokeStyle = h.color;
    ctx.lineWidth = landed * (1 + HOUSE_STRIKE.swell * left);
    ctx.beginPath();
    ctx.moveTo(pts[n - 2].x, pts[n - 2].y);
    ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
    ctx.stroke();
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.arc(pts[n - 1].x, pts[n - 1].y, LINES_HOUSE.peg * h.line, 0, TWO_PI);
    ctx.fill();
  }
  // the latest string: from the last bounce to the ball, in the ball's colour
  if (ball && !view.finished && n > 0) {
    ctx.strokeStyle = hot;
    ctx.lineWidth = LINES_HOUSE.latest * h.hair;
    ctx.beginPath();
    ctx.moveTo(pts[n - 1].x, pts[n - 1].y);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  ctx.restore();
  // a bounce: one 3 px ring from where the ball struck, inside the picture
  if (n > 0 && !view.finished) {
    const age = o.nowMs - view.times[n - 1];
    const from = h.line;
    if (age >= 0 && age < LINES_HOUSE.ringMs) drawHouseRing(ctx, pts[n - 1].x, pts[n - 1].y, from, houseRingReach(pts[n - 1].x, pts[n - 1].y, from, LINES_HOUSE.ring * h.side, o.cx, o.cy, h), age / LINES_HOUSE.ringMs, h);
  }
  // the end: the ring's one moment
  if (view.finished) drawHouseRimPulse(ctx, o.cx, o.cy, o.radius, o.nowMs - view.finishMs, houseRingReach(o.cx, o.cy, o.radius, o.radius + 0.09 * h.side, o.cx, o.cy, h), h, 2.2);
}

// --- end plate-redesign ---

/** Draws the string art of `view`, the fan tied to `ball` (null: none), the keyboard and the end's flash. Inside the camera transform. */
export function drawLinesArt(ctx: CanvasRenderingContext2D, view: LinesView, ball: { x: number; y: number; color?: string } | null, o: LinesRenderOptions) {
  const pts = view.points;
  const n = pts.length;
  if (n === 0 && !ball) return;
  // --- plate-redesign --- (the house look: flat strings by age, the latest one the ball's colour)
  const house = houseFrame();
  if (house) {
    drawLinesHouse(ctx, view, ball, o, house);
    return;
  }
  // the global number of point i: the strings struck before the kept ones were dropped
  const first = view.strings - n;
  const sinceFinish = view.finished ? o.nowMs - view.finishMs : -1;
  const flash = view.finished && sinceFinish < FINISH_FLASH_MS ? 1 - Math.max(0, sinceFinish) / FINISH_FLASH_MS : 0;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // the keyboard: a tick at every key's edge, and the key of the last bounce lit
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = o.rainbow ? "#ffffff" : o.lineColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let k = 0; k < LINES_KEYS; k++) {
    const a = -Math.PI / 2 + (k * TWO_PI) / LINES_KEYS;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(o.cx + c * (o.radius - 7), o.cy + s * (o.radius - 7));
    ctx.lineTo(o.cx + c * (o.radius - 1), o.cy + s * (o.radius - 1));
  }
  ctx.stroke();
  const keyAge = o.nowMs - view.lastKeyMs;
  if (view.lastKey >= 0 && keyAge >= 0 && keyAge < KEY_LIT_MS) {
    const k = 1 - keyAge / KEY_LIT_MS;
    const a0 = -Math.PI / 2 + (view.lastKey * TWO_PI) / LINES_KEYS;
    ctx.globalAlpha = 0.85 * k;
    ctx.strokeStyle = colourOf(view.strings - 1, o);
    ctx.lineWidth = 4 + 6 * k;
    ctx.beginPath();
    ctx.arc(o.cx, o.cy, o.radius, a0 + 0.02, a0 + TWO_PI / LINES_KEYS - 0.02);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = "lighter";
  // the finished art: each bounce point to the next, by colour (one path a bucket; one in all without Rainbow Lines)
  const artAlpha = view.finished ? ART_DONE_ALPHA + (1 - ART_DONE_ALPHA) * flash : ART_ALPHA;
  ctx.lineWidth = view.finished ? 2.4 + 1.4 * flash : 2.1;
  ctx.globalAlpha = artAlpha;
  if (n > 1) {
    if (o.rainbow) {
      for (let b = 0; b < BUCKETS; b++) {
        let any = false;
        ctx.beginPath();
        for (let i = 1; i < n; i++) {
          if (stringBucket(first + i) !== b) continue;
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          any = true;
        }
        if (!any) continue;
        ctx.strokeStyle = fills[b];
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      for (let i = 1; i < n; i++) {
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = o.lineColor;
      ctx.stroke();
    }
  }

  // the fan: every point tied to the ball, faint; the newest brighter as they are younger; the newest string thick and glowing
  if (ball && !view.finished && n > 0) {
    ctx.lineWidth = 1;
    ctx.globalAlpha = FAN_ALPHA;
    ctx.strokeStyle = o.rainbow ? "#ffffff" : o.lineColor;
    ctx.beginPath();
    for (let i = 0; i < n - FAN_RECENT; i++) {
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(ball.x, ball.y);
    }
    ctx.stroke();
    ctx.lineWidth = 1.3;
    for (let i = Math.max(0, n - FAN_RECENT); i < n - 1; i++) {
      const age = n - 1 - i;
      ctx.globalAlpha = 0.6 * (1 - age / FAN_RECENT);
      ctx.strokeStyle = colourOf(first + i, o);
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    const last = pts[n - 1];
    const colour = colourOf(view.strings - 1, o);
    if (o.showGlow) {
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 8;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";

  // the bounce points, a dot each in its string's colour, and a ring spreading from the newest
  ctx.globalAlpha = 0.9;
  if (o.rainbow) {
    for (let b = 0; b < BUCKETS; b++) {
      let any = false;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (stringBucket(first + i) !== b) continue;
        ctx.moveTo(pts[i].x + 2.5, pts[i].y);
        ctx.arc(pts[i].x, pts[i].y, 2.5, 0, TWO_PI);
        any = true;
      }
      if (!any) continue;
      ctx.fillStyle = fills[b];
      ctx.fill();
    }
  } else if (n > 0) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      ctx.moveTo(pts[i].x + 2.5, pts[i].y);
      ctx.arc(pts[i].x, pts[i].y, 2.5, 0, TWO_PI);
    }
    ctx.fillStyle = o.lineColor;
    ctx.fill();
  }
  if (n > 0) {
    const age = o.nowMs - view.times[n - 1];
    if (age >= 0 && age < BOUNCE_RING_MS) {
      const k = age / BOUNCE_RING_MS;
      ctx.globalAlpha = 0.9 * (1 - k);
      ctx.strokeStyle = colourOf(view.strings - 1, o);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pts[n - 1].x, pts[n - 1].y, 4 + 14 * k, 0, TWO_PI);
      ctx.stroke();
    }
  }
  // the end's flash: a soft light over the finished art
  if (flash > 0) {
    ctx.globalAlpha = 0.22 * flash;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(o.cx, o.cy, o.radius, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
}
