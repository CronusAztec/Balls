import { BULLSEYE_CARD_MS, KIND_BUMPER, KIND_WALL, SHOT_LANDED, bullseyeCardShown, ringScore, type BullseyeView } from "@/lib/physics/modes/bullseye";
import { segmentEndpoints } from "@/lib/physics/obstacles";
import type { ObstacleHit } from "@/lib/physics/types";
// --- plate-redesign --- the house look (lib/clipLook.ts): the palette, the shared type and the flat events
import { CLIP, clipMix, clipRamp } from "@/lib/clipLook";
import { clipFont, textFont } from "./clipType";
import { HOUSE_STRIKE, drawHouseStrike, houseSwell as houseStrikeLeft } from "./houseFeed";
import { drawHouseDisc, drawHousePieces, drawHouseWiden, houseSettle, houseStruck, houseSwell } from "./houseEvents";
import { houseFrame, type HouseFrame } from "./ringHouseRenderer";

/**
 * Canvas drawing of Bullseye (feature gerald-bullseye, lib/physics/modes/bullseye.ts). The canvas calls, per frame:
 * `drawWorld()` under the balls, after the generic obstacle pass has drawn the side walls, pegs and bumpers – the
 * bumpers' lime rings, the landing line, the target (a dartboard lying on the floor: concentric ellipses in dartboard
 * colours, a ring lighting up when a ball lands in it) and the launcher at the top, turning toward the next shot and
 * recoiling when it fires; the balls themselves are the canvas' ordinary balls (faces, emoji, trails – the stuck ones
 * too); `drawEffects()` over them – the score popups rising from every landing and the bullseye's starburst; and
 * `drawOverlay()` in screen space – the shot counter, the running total and the big "BULLSEYE!". Everything animates
 * on the mode's world clock (`view.timeMs`), so a pause freezes it, the slow motion slows it and a recording replays
 * it; nothing is allocated per frame (strings are cached).
 */

export interface BullseyeRenderOptions {
  /** The wall colour with an alpha (the landing line, the target's rim). */
  wallAlpha: (alpha: number) => string;
  wallThickness: number;
  showWallGlow: boolean;
}

export interface BullseyeLabels {
  /** The HUD's title. */
  title: string;
  /** "SHOT 3/12" */
  shot: (n: number, total: number) => string;
  /** The running total's caption. */
  total: string;
  /** The centre hit's callout. */
  bullseye: string;
  /** The popup of a landing off the target. */
  miss: string;
  /** The final banner: the total, and a line with the best shot and the bullseyes. */
  finalTitle: (total: number) => string;
  finalSub: (shot: number, score: number, bullseyes: number) => string;
  /** --- plate-redesign --- The house look: the label over the head block's score ("points") and the two verdicts. */
  points?: string;
  verdictBull?: string;
  verdictNone?: string;
}

export const DEFAULT_BULLSEYE_LABELS: BullseyeLabels = {
  title: "Bullseye",
  shot: (n, total) => `Shot ${n}/${total}`,
  total: "Total",
  bullseye: "Bullseye.",
  miss: "Miss",
  finalTitle: (total) => `Total ${total}`,
  finalSub: (shot, score, bullseyes) => `Best shot #${shot}: ${score} · ${bullseyes} bullseye${bullseyes !== 1 ? "s" : ""}`,
  points: "points", // --- plate-redesign ---
  verdictBull: "Bullseye.",
  verdictNone: "No bullseye.",
};

/** Dartboard colours of the rings, the bull first (red bull, green outer bull, then cream / black bands with red and green trebles). */
export const RING_COLORS = ["#e3262e", "#10a05a", "#f2e6c9", "#18181b", "#e3262e", "#f2e6c9", "#18181b", "#10a05a", "#f2e6c9", "#18181b"];

/** Colour of a score popup: lime for the bull, cyan, amber and pink further out, grey for a miss. */
export function scoreColor(score: number): string {
  if (score >= 10) return "#93d119";
  if (score >= 7) return "#2de2e6";
  if (score >= 4) return "#ffb238";
  if (score >= 1) return "#ff7ad9";
  return "#9ca3af";
}

/** How long (world ms) a ring glows after a landing, a popup rises, the bullseye callout shows and the launcher recoils. */
export const RING_FLASH_MS = 450;
export const POPUP_MS = 1100;
export const BULLSEYE_MS = 1800;
export const RECOIL_MS = 220;
// --- badge-clear --- (round two, B-g3 review) The score popups' geometry, shared with the watermark's HUD report (liveMarkHud.ts
// `noteBullseyePile()`), so the badge keeps above the popups of the shots landed at the target's ends and the two cannot drift.
/** A popup's font size: 4 % of the field's height, at least 12 px. */
export function popupFontSize(fieldHeight: number): number {
  return Math.max(12, 0.04 * fieldHeight);
}
/** A popup's centre starts `POPUP_LIFT` font sizes above its landing and rises `POPUP_RISE` more over `POPUP_MS`. */
export const POPUP_LIFT = 1.2;
export const POPUP_RISE = 1.6;
/** How far above its landing a popup's text reaches at the top of its rise (font sizes): the lift, the rise, half the text's height and its outline. */
export const POPUP_REACH = POPUP_LIFT + POPUP_RISE + 0.6;
// --- end badge-clear ---
/**
 * --- finales-in-clip --- (review fix) The final card and a BULLSEYE! of the last shots never share the field: the callout fades out
 * by `BULLSEYE_CARD_MS` (world ms after its bullseye) and the card comes up then (`bullseyeCardShown()`). --- end-sting --- (round
 * two, B5a) Both live in the mode now, whose closing chord rings as the card comes up; they are re-exported here for the canvas.
 */
export { BULLSEYE_CARD_MS, bullseyeCardShown };
const BULLSEYE_CARD_FADE_MS = 300;
const TWO_PI = Math.PI * 2;
const RAYS = 12;

// --- bullseye-lit --- (round two, B9b)
/*
 * The hit rings lit (draw only): every ring a shot has landed in stays lit in its score's colour – the popups' colours, lime for
 * the bull – so the board fills in as the shots land; the newest landing's ring is the brightest until the next one, and once
 * every shot is down (TOTAL) the lit rings glow fully under the card. From the view's shots alone, so a replay draws the same.
 */
/** A lit ring's fill alpha: hit earlier, the newest landing's, and every lit ring once all the shots have landed. */
export const RING_LIT_ALPHA = 0.3;
export const RING_NEWEST_ALPHA = 0.5;
export const RING_DONE_ALPHA = 0.55;

/** The rings (0 = the bull, below `n`) that landed shots hit, as 1s in `out` (cleared first, `n` long at least). */
export function bullseyeLitRings(view: Pick<BullseyeView, "shots" | "shotState" | "shotRing">, n: number, out: Uint8Array): Uint8Array {
  out.fill(0, 0, Math.min(n, out.length));
  for (let k = 0; k < view.shots; k++) {
    if (view.shotState[k] !== SHOT_LANDED) continue;
    const ring = view.shotRing[k];
    if (ring >= 0 && ring < n && ring < out.length) out[ring] = 1;
  }
  return out;
}
// --- end bullseye-lit ---

export class BullseyeLayer {
  /** "+7" strings by score, so a frame builds none. */
  private readonly popupText: string[] = [];
  private shotKey = "";
  private shotText = "";
  private lit = new Uint8Array(16); // --- bullseye-lit --- (the hit rings, reused every frame)

  private popup(score: number, miss: string) {
    if (score <= 0) return miss;
    return (this.popupText[score] ??= `+${score}`);
  }

  /** The bumpers' rings, the landing line, the target and the launcher (under the balls). */
  drawWorld(ctx: CanvasRenderingContext2D, view: BullseyeView, opts: BullseyeRenderOptions) {
    const L = view.layout;
    if (!L) return;
    if (houseFrame()) return; // --- plate-redesign --- (the house look draws its own field: drawBullseyeHouse())
    const now = view.timeMs;
    ctx.save();
    ctx.globalAlpha = 1;
    // Bumpers: a lime ring and a core over the obstacle the canvas drew.
    ctx.lineWidth = Math.max(1.5, 0.35 * L.pegRadius);
    ctx.strokeStyle = "rgba(147, 209, 25, 0.9)";
    ctx.fillStyle = "rgba(147, 209, 25, 0.55)";
    for (let i = 0; i < L.obstacles.length; i++) {
      if (L.kinds[i] !== KIND_BUMPER) continue;
      const o = L.obstacles[i];
      ctx.beginPath();
      ctx.arc(o.x, o.y, 0.62 * L.bumperRadius, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(o.x, o.y, 0.25 * L.bumperRadius, 0, TWO_PI);
      ctx.fill();
    }

    // The landing line across the field.
    ctx.lineWidth = Math.max(1, opts.wallThickness);
    ctx.strokeStyle = opts.wallAlpha(0.35);
    ctx.beginPath();
    ctx.moveTo(L.left, L.floorY);
    ctx.lineTo(L.right, L.floorY);
    ctx.stroke();

    // The target: a shadow, then the rings from the outside in, a lit ring over them and the rim.
    const n = Math.max(1, Math.min(view.ringHitMs.length, view.settings.rings)); // (MAX_BULLSEYE_RINGS on the slider; --- unlimited --- more past it)
    const R = L.targetRadius;
    const D = L.targetDepth;
    const tx = view.targetX;
    const ty = L.floorY;
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(tx, ty + 0.18 * D, 1.03 * R, 1.05 * D, 0, 0, TWO_PI);
    ctx.fill();
    for (let i = n - 1; i >= 0; i--) {
      const k = (i + 1) / n;
      ctx.fillStyle = RING_COLORS[i % RING_COLORS.length];
      ctx.beginPath();
      ctx.ellipse(tx, ty, k * R, k * D, 0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(120, 120, 120, 0.55)";
    for (let i = 0; i < n - 1; i++) {
      const k = (i + 1) / n;
      ctx.beginPath();
      ctx.ellipse(tx, ty, k * R, k * D, 0, 0, TWO_PI);
      ctx.stroke();
    }
    // --- bullseye-lit --- the rings the shots hit, lit in their score's colour (the newest landing's brightest), outlined
    if (this.lit.length < n) this.lit = new Uint8Array(Math.ceil(n));
    const lit = bullseyeLitRings(view, n, this.lit);
    for (let i = 0; i < n; i++) {
      if (lit[i] !== 1) continue;
      const outer = (i + 1) / n;
      const inner = i / n;
      const color = scoreColor(ringScore(i, view.settings.rings));
      ctx.globalAlpha = view.allLanded ? RING_DONE_ALPHA : i === view.lastRing ? RING_NEWEST_ALPHA : RING_LIT_ALPHA;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(tx, ty, outer * R, outer * D, 0, 0, TWO_PI);
      if (inner > 0) {
        ctx.moveTo(tx + inner * R, ty);
        ctx.ellipse(tx, ty, inner * R, inner * D, 0, 0, TWO_PI, true);
      }
      ctx.fill("evenodd");
      ctx.globalAlpha = i === view.lastRing || view.allLanded ? 0.95 : 0.6;
      ctx.lineWidth = i === view.lastRing ? 2.5 : 1.5;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.ellipse(tx, ty, outer * R, outer * D, 0, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < n; i++) {
      const age = now - view.ringHitMs[i];
      if (!(age >= 0 && age < RING_FLASH_MS)) continue;
      const f = 1 - age / RING_FLASH_MS;
      const outer = (i + 1) / n;
      const inner = i / n;
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.65 * f).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(tx, ty, outer * R, outer * D, 0, 0, TWO_PI);
      if (inner > 0) {
        ctx.moveTo(tx + inner * R, ty);
        ctx.ellipse(tx, ty, inner * R, inner * D, 0, 0, TWO_PI, true);
      }
      ctx.fill("evenodd");
      if (opts.showWallGlow) {
        ctx.lineWidth = 2 + 4 * f;
        ctx.strokeStyle = `rgba(147, 209, 25, ${(0.8 * f).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(tx, ty, outer * R, outer * D, 0, 0, TWO_PI);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1; // (--- bullseye-lit ---)
    ctx.lineWidth = Math.max(1.5, opts.wallThickness);
    ctx.strokeStyle = opts.wallAlpha(0.85);
    ctx.beginPath();
    ctx.ellipse(tx, ty, R, D, 0, 0, TWO_PI);
    ctx.stroke();

    // The launcher: a barrel turning toward the next shot (recoiling when it fires) under a round turret, and a flash at the muzzle.
    const since = now - view.launchMs;
    const recoil = since >= 0 && since < RECOIL_MS ? 1 - since / RECOIL_MS : 0;
    const size = Math.max(8, 0.028 * L.fieldHeight);
    const ax = Math.cos(view.aimAngle);
    const ay = Math.sin(view.aimAngle);
    ctx.save();
    ctx.translate(L.launchX, L.launchY);
    ctx.rotate(view.aimAngle - Math.PI / 2);
    ctx.fillStyle = "#27272a";
    ctx.strokeStyle = "#93d119";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-0.32 * size, -0.2 * size - 0.4 * size * recoil, 0.64 * size, 1.25 * size);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#3f3f46";
    ctx.strokeStyle = "#93d119";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(L.launchX, L.launchY - 0.15 * size, 0.62 * size, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#93d119";
    ctx.beginPath();
    ctx.arc(L.launchX, L.launchY - 0.15 * size, 0.2 * size, 0, TWO_PI);
    ctx.fill();
    if (recoil > 0) {
      ctx.globalAlpha = 0.6 * recoil;
      ctx.beginPath();
      ctx.arc(L.launchX + ax * 1.1 * size, L.launchY + ay * 1.1 * size, 0.45 * size * (1 + recoil), 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Over the balls: the score popups and the bullseye's starburst. */
  drawEffects(ctx: CanvasRenderingContext2D, view: BullseyeView, labels: BullseyeLabels) {
    const L = view.layout;
    if (!L) return;
    // --- plate-redesign --- the house look: one ring a landing, flat pieces for the bull, the score in the narrow face
    const house = houseFrame();
    if (house) {
      drawBullseyeHouseEffects(ctx, view, labels, house, (score) => this.popup(score, labels.miss));
      return;
    }
    const now = view.timeMs;
    ctx.save();
    ctx.globalAlpha = 1;
    // The bullseye: rays and a ring bursting out of the landing.
    const bAge = now - view.bullseyeMs;
    if (bAge >= 0 && bAge < BULLSEYE_MS) {
      const u = bAge / BULLSEYE_MS;
      const reach = (0.08 + 0.22 * Math.min(1, u * 3)) * L.fieldWidth;
      ctx.globalAlpha = 0.9 * (1 - u);
      ctx.strokeStyle = "#93d119";
      ctx.lineWidth = Math.max(2, 0.008 * L.fieldWidth) * (1 - 0.6 * u);
      ctx.beginPath();
      const spin = 0.6 * u;
      for (let i = 0; i < RAYS; i++) {
        const a = spin + (i * TWO_PI) / RAYS;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.moveTo(view.bullseyeX + 0.45 * reach * c, view.bullseyeY + 0.45 * reach * s);
        ctx.lineTo(view.bullseyeX + reach * c, view.bullseyeY + reach * s);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(view.bullseyeX, view.bullseyeY, 0.7 * reach, 0, TWO_PI);
      ctx.stroke();
    }
    // The popups: the landing's score rising and fading.
    const fs = popupFontSize(L.fieldHeight); // (--- badge-clear --- shared with the HUD report)
    ctx.font = textFont(Number(fs.toFixed(1)), 900);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, 0.18 * fs);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
    for (let k = 0; k < view.shots; k++) {
      if (view.shotState[k] !== SHOT_LANDED) continue;
      const age = now - view.shotLandMs[k];
      if (!(age >= 0 && age < POPUP_MS)) continue;
      const u = age / POPUP_MS;
      const score = view.shotScore[k];
      const text = this.popup(score, labels.miss);
      const x = Math.max(L.left + fs, Math.min(L.right - fs, view.shotX[k]));
      const y = view.shotY[k] - POPUP_LIFT * fs - POPUP_RISE * fs * (1 - (1 - u) * (1 - u));
      ctx.globalAlpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = scoreColor(score);
      ctx.fillText(text, x, y);
    }
    ctx.restore();
  }

  /**
   * Screen space: the title and the shot counter in the top-left corner of the field, the running total in the top-right
   * one and the big "BULLSEYE!" over the field after a centre hit; `inset` moves the corners below the page's buttons.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: BullseyeView, labels: BullseyeLabels, inset = 0) {
    const L = view.layout;
    if (!L) return;
    if (houseFrame()) return; // --- plate-redesign --- (the house look: the score is the head block's counter, the ending its verdict)
    const fs = Math.max(11, 0.03 * L.fieldHeight);
    const top = L.top + 0.02 * L.fieldHeight + inset;
    const pad = 0.04 * L.fieldWidth;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.textAlign = "left";
    ctx.font = textFont(Number((0.8 * fs).toFixed(1)), 800);
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.fillText(labels.title, L.left + pad, top + 0.5 * fs);
    const shown = Math.min(view.shots, Math.max(1, view.launched));
    const key = `${shown}/${view.shots}`;
    if (key !== this.shotKey) {
      this.shotKey = key;
      this.shotText = labels.shot(shown, view.shots);
    }
    ctx.font = textFont(Number((0.75 * fs).toFixed(1)), 700);
    ctx.fillStyle = "#93d119";
    ctx.fillText(this.shotText, L.left + pad, top + 1.6 * fs);
    ctx.textAlign = "right";
    ctx.font = textFont(Number((0.7 * fs).toFixed(1)), 800);
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.fillText(labels.total, L.right - pad, top + 0.5 * fs);
    ctx.font = textFont(Number((1.5 * fs).toFixed(1)), 900);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(view.total), L.right - pad, top + 1.9 * fs);

    // The callout: pops in, holds, fades (--- finales-in-clip --- review fix: once every shot has landed, gone by BULLSEYE_CARD_MS for the card).
    const age = view.timeMs - view.bullseyeMs;
    const life = view.allLanded ? BULLSEYE_CARD_MS : BULLSEYE_MS;
    if (age >= 0 && age < life) {
      const u = age / BULLSEYE_MS;
      const pop = age < 160 ? 0.6 + 0.55 * (age / 160) : age < 280 ? 1.15 - 0.15 * ((age - 160) / 120) : 1;
      const big = Math.max(24, 0.1 * L.fieldWidth) * pop;
      ctx.globalAlpha = view.allLanded ? Math.min(1, (life - age) / BULLSEYE_CARD_FADE_MS) : u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25;
      ctx.textAlign = "center";
      ctx.font = textFont(Number(big.toFixed(1)), 900);
      ctx.lineWidth = Math.max(3, 0.12 * big);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
      const y = L.top + 0.36 * L.fieldHeight;
      ctx.strokeText(labels.bullseye, L.cx, y);
      ctx.shadowColor = "#93d119";
      ctx.shadowBlur = 24;
      ctx.fillStyle = "#93d119";
      ctx.fillText(labels.bullseye, L.cx, y);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}

// --- plate-redesign --- Bullseye in the house look (lib/clipLook.ts)
/*
 * The board is a target on the floor, seen as today's look sees it: flat concentric rings, no gradient and no shadow. Before a
 * shot reaches it a ring is every other one the waiting wall colour or the ground, round a vermilion bull: a target at a
 * glance, with one colour in it. A ring that was hit takes its colour of the ramp, from the vermilion bull out to bone, and the
 * ring just hit is lit to the wall colour and settles. The field is two walls and a floor, bone lines of the look's weight; the
 * pegs and the bumpers are bone and flat, a struck one swells and throws one 3 px ring. A ball flies vermilion and takes the colour
 * of the ring it lands in (dim for a miss), with a rim of the ground round it, so the pile on the board reads as the score. The bull is the event: flat pieces and one wide ring from the landing, and every line of the
 * field heavy for a moment. No words over the picture but the landing's own score: the total is the head block's counter and
 * the ending its verdict. Everything on the mode's world clock.
 */
/** How long a hit ring, a struck peg and a landed ball take to settle (world ms). */
export const BULLSEYE_HOUSE_NOTE_MS = 520;
/** How much a struck peg swells (× its radius, on top of 1), and how far its one ring widens (× its drawn radius). */
export const BULLSEYE_HOUSE_PEG_SWELL = 1.6;
export const BULLSEYE_HOUSE_HIT_RING = 5;
/** The bull: this many flat pieces, its ring this share of the field's width, the field's lines this many times heavier. */
export const BULLSEYE_HOUSE_BULL = { pieces: 14, reach: 0.34, swell: 1.4, ms: 720 } as const;
/** The landing's score: this many times the old popup's size, in the narrow face. */
export const BULLSEYE_HOUSE_POPUP = 1.5;

/** The colour of ring `ring` (0 = the bull) of `rings` on the ramp: vermilion in the middle, bone at the rim; dim off the board. */
export function bullseyeHouseRing(ring: number, rings: number): string {
  if (!(ring >= 0) || ring >= rings) return CLIP.dim;
  return clipRamp(rings > 1 ? ring / (rings - 1) : 0);
}

/** How far the darker rings of a board nobody hit are mixed from the ground to the waiting colour. */
export const BULLSEYE_HOUSE_DARK = 0.42;

/**
 * The colour of ring `ring` of `rings` before a shot reaches it: the bull vermilion, then from the rim in every other ring the
 * waiting wall colour and a darker step of it. Both are grey on the ground, so between lit rings a ring still to hit reads as
 * unlit and never as a hole in the board.
 */
export function bullseyeHouseWaiting(ring: number, rings: number, h: Pick<HouseFrame, "waiting" | "ground">): string {
  if (ring === 0) return CLIP.vermilion;
  return (rings - 1 - ring) % 2 === 0 ? h.waiting : clipMix(h.ground, h.waiting, BULLSEYE_HOUSE_DARK);
}

/** A ball's colour in the house look (shot `index`): vermilion in flight, the colour of the ring it landed in, lit as it lands. */
export function bullseyeHouseBall(view: Pick<BullseyeView, "shots" | "shotState" | "shotRing" | "shotLandMs" | "timeMs" | "settings">, index: number): string {
  if (!(index >= 0 && index < view.shots) || view.shotState[index] !== SHOT_LANDED) return CLIP.vermilion;
  const color = bullseyeHouseRing(view.shotRing[index], view.settings.rings);
  return houseSettle(CLIP.bone, color, houseStruck(view.timeMs - view.shotLandMs[index], BULLSEYE_HOUSE_NOTE_MS));
}

/**
 * When each wall, peg and bumper was struck last, on the mode's world clock: the engine lists its obstacle hits with a wall
 * clock time, so the frame that first shows a hit stamps it with the world time it is drawn at (a hit is a frame old at most).
 * Frames come in order, live and in an export, so a seed draws the same; a run that starts over starts the notes over.
 */
export class BullseyeHouseNotes {
  private at = new Float64Array(0);
  private y = new Float64Array(0);
  private last: ObstacleHit | null = null;
  private lastMs = -1;

  note(view: Pick<BullseyeView, "timeMs" | "layout">, hits: readonly ObstacleHit[]): void {
    const n = view.layout ? view.layout.obstacles.length : 0;
    if (this.at.length !== n || view.timeMs < this.lastMs) {
      this.at = new Float64Array(n).fill(-Infinity);
      this.y = new Float64Array(n);
      this.last = hits.length > 0 && view.timeMs < this.lastMs ? hits[hits.length - 1] : null; // (the run before's hits are not this run's)
    }
    this.lastMs = view.timeMs;
    let from = this.last ? hits.lastIndexOf(this.last) + 1 : 0;
    for (; from < hits.length; from++) {
      const hit = hits[from];
      if (hit.index >= 0 && hit.index < n) {
        this.at[hit.index] = view.timeMs;
        this.y[hit.index] = hit.y;
      }
    }
    if (hits.length > 0) this.last = hits[hits.length - 1];
  }

  /** World ms obstacle `index` was struck at (−Infinity: never), and where along a wall. */
  struckAt(index: number): number {
    return index >= 0 && index < this.at.length ? this.at[index] : -Infinity;
  }
  struckY(index: number): number {
    return index >= 0 && index < this.y.length ? this.y[index] : 0;
  }
}

const HOUSE_ENDS = { x1: 0, y1: 0, x2: 0, y2: 0 };
const HOUSE_LIT = { rings: new Uint8Array(16) };

/** The field in the house look, under the balls: the walls, the pegs and bumpers, the landing line, the target and the launcher. */
export function drawBullseyeHouse(ctx: CanvasRenderingContext2D, view: BullseyeView, notes: BullseyeHouseNotes, h: HouseFrame): void {
  const L = view.layout;
  if (!L) return;
  const now = view.timeMs;
  const bullLeft = houseStrikeLeft(now - view.bullseyeMs, HOUSE_STRIKE.ms);
  const line = h.line * (1 + BULLSEYE_HOUSE_BULL.swell * bullLeft);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  // the walls: one bone line each from the top of the field to its bottom, the struck stretch heavy for a moment
  ctx.lineCap = "butt";
  ctx.strokeStyle = h.color;
  ctx.lineWidth = line;
  ctx.beginPath();
  for (let i = 0; i < L.obstacles.length; i++) {
    const o = L.obstacles[i];
    if (L.kinds[i] !== KIND_WALL || o.kind === "circle") continue;
    segmentEndpoints(o, HOUSE_ENDS);
    ctx.moveTo(HOUSE_ENDS.x1, Math.max(L.top, Math.min(HOUSE_ENDS.y1, HOUSE_ENDS.y2)));
    ctx.lineTo(HOUSE_ENDS.x2, Math.min(L.bottom + line / 2, Math.max(HOUSE_ENDS.y1, HOUSE_ENDS.y2)));
  }
  ctx.stroke();
  const along = 0.07 * L.fieldHeight;
  for (let i = 0; i < L.obstacles.length; i++) {
    const o = L.obstacles[i];
    if (L.kinds[i] !== KIND_WALL || o.kind === "circle") continue;
    const age = now - notes.struckAt(i);
    if (!(age >= 0) || age >= HOUSE_STRIKE.ms) continue;
    const y = notes.struckY(i);
    drawHouseStrike(ctx, o.x, Math.max(L.top, y - along), o.x, Math.min(L.bottom, y + along), age, h);
  }
  // the landing line: a guide from each wall to the target
  const n = Math.max(1, Math.min(view.ringHitMs.length, view.settings.rings));
  const R = L.targetRadius;
  const D = L.targetDepth;
  const tx = view.targetX;
  const ty = L.floorY;
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.hair;
  ctx.beginPath();
  ctx.moveTo(L.left, ty);
  ctx.lineTo(Math.max(L.left, tx - R), ty);
  ctx.moveTo(Math.min(L.right, tx + R), ty);
  ctx.lineTo(L.right, ty);
  ctx.stroke();

  // the target: the rings from the outside in; a ring a shot reached is its full colour, the one just hit lit
  if (HOUSE_LIT.rings.length < n) HOUSE_LIT.rings = new Uint8Array(Math.ceil(n));
  const lit = bullseyeLitRings(view, n, HOUSE_LIT.rings);
  for (let i = n - 1; i >= 0; i--) {
    const k = (i + 1) / n;
    const color = bullseyeHouseRing(i, n);
    const struck = houseStruck(now - view.ringHitMs[i], BULLSEYE_HOUSE_NOTE_MS);
    ctx.fillStyle = struck > 0 ? houseSettle(h.color, color, struck) : lit[i] === 1 ? color : bullseyeHouseWaiting(i, n, h);
    ctx.beginPath();
    ctx.ellipse(tx, ty, k * R, k * D, 0, 0, TWO_PI);
    ctx.fill();
    // (a seam of the ground round every ring but the rim: neighbours on the ramp are close, and the board stays rings to count)
    if (i < n - 1) {
      ctx.strokeStyle = h.ground;
      ctx.lineWidth = 0.5 * h.hair;
      ctx.stroke();
    }
  }
  // (a rim of the ground round a ball at rest on it, so a ball stands off the ring of its own colour)
  for (let k = 0; k < view.shots; k++) {
    if (view.shotState[k] === SHOT_LANDED) drawHouseDisc(ctx, view.shotX[k], view.shotY[k], L.ballRadius + 1.5 * h.hair, h.ground);
  }
  // the floor under the target: a line of the look's weight from wall to wall
  ctx.strokeStyle = h.color;
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.moveTo(L.left - line / 2, L.bottom);
  ctx.lineTo(L.right + line / 2, L.bottom);
  ctx.stroke();

  // the pegs and the bumpers: flat bone, a struck one swelling and throwing one ring
  for (let i = 0; i < L.obstacles.length; i++) {
    const o = L.obstacles[i];
    if (L.kinds[i] === KIND_WALL || o.kind !== "circle") continue;
    const age = now - notes.struckAt(i);
    const struck = houseStruck(age, BULLSEYE_HOUSE_NOTE_MS);
    const r = Math.max(o.radius, 0.55 * h.line);
    const color = struck > 0 ? houseSettle(CLIP.vermilion, h.color, struck) : h.color;
    drawHouseWiden(ctx, o.x, o.y, age, r, BULLSEYE_HOUSE_HIT_RING * r, CLIP.vermilion, h.hair, BULLSEYE_HOUSE_NOTE_MS);
    const drawn = r * houseSwell(struck, BULLSEYE_HOUSE_PEG_SWELL);
    drawHouseDisc(ctx, o.x, o.y, drawn, color);
    // (a bumper kicks: a ring, its middle the ground's)
    if (L.kinds[i] === KIND_BUMPER) drawHouseDisc(ctx, o.x, o.y, 0.42 * drawn, h.ground);
  }

  // the launcher: a bone barrel turning toward the next shot, recoiling as it fires, under a round turret
  const since = now - view.launchMs;
  const recoil = since >= 0 && since < RECOIL_MS ? 1 - since / RECOIL_MS : 0;
  const size = Math.max(8, 0.034 * L.fieldHeight);
  ctx.save();
  ctx.translate(L.launchX, L.launchY);
  ctx.rotate(view.aimAngle - Math.PI / 2);
  ctx.fillStyle = h.color;
  ctx.fillRect(-0.3 * size, -0.2 * size - 0.45 * size * recoil, 0.6 * size, 1.35 * size);
  ctx.restore();
  drawHouseDisc(ctx, L.launchX, L.launchY - 0.15 * size, 0.68 * size, h.color);
  drawHouseDisc(ctx, L.launchX, L.launchY - 0.15 * size, 0.26 * size, h.ground);
  ctx.restore();
}

/** Over the balls in the house look: one ring a landing, the bull's pieces and wide ring, and the landing's score. */
export function drawBullseyeHouseEffects(ctx: CanvasRenderingContext2D, view: BullseyeView, labels: BullseyeLabels, h: HouseFrame, popup: (score: number) => string = (score) => (score > 0 ? `+${score}` : labels.miss)): void {
  const L = view.layout;
  if (!L) return;
  const now = view.timeMs;
  const n = Math.max(1, view.settings.rings);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  // the bull: flat pieces up from the landing and one wide ring
  const bAge = now - view.bullseyeMs;
  if (bAge >= 0 && bAge < BULLSEYE_HOUSE_BULL.ms) {
    const reach = BULLSEYE_HOUSE_BULL.reach * L.fieldWidth;
    drawHousePieces(ctx, view.bullseyeX, view.bullseyeY, bAge, BULLSEYE_HOUSE_BULL.pieces, Math.round(view.bullseyeX * 7 + view.landed), reach, 0.06 * L.fieldWidth, h.line, CLIP.vermilion, -Math.PI / 2, Math.PI, BULLSEYE_HOUSE_BULL.ms);
    drawHouseWiden(ctx, view.bullseyeX, view.bullseyeY, bAge, L.ballRadius, reach, h.color, h.hair, BULLSEYE_HOUSE_BULL.ms);
  }
  // every landing: one ring in its ring's colour, and its score rising
  const fs = BULLSEYE_HOUSE_POPUP * popupFontSize(L.fieldHeight);
  ctx.font = clipFont(Number(fs.toFixed(1)));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let k = 0; k < view.shots; k++) {
    if (view.shotState[k] !== SHOT_LANDED) continue;
    const age = now - view.shotLandMs[k];
    if (!(age >= 0 && age < POPUP_MS)) continue;
    const color = bullseyeHouseRing(view.shotRing[k], n);
    drawHouseWiden(ctx, view.shotX[k], view.shotY[k], age, 1.2 * L.ballRadius, 3.4 * L.ballRadius, color, h.hair, BULLSEYE_HOUSE_NOTE_MS);
    const u = age / POPUP_MS;
    const text = popup(view.shotScore[k]);
    const half = 0.5 * ctx.measureText(text).width;
    const x = Math.max(L.left + h.line + half, Math.min(L.right - h.line - half, view.shotX[k]));
    const y = view.shotY[k] - POPUP_LIFT * fs - POPUP_RISE * fs * (1 - (1 - u) * (1 - u));
    ctx.globalAlpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

/** The head block's counter in the house look: the points so far under their label. */
export function bullseyeHouseCounter(view: Pick<BullseyeView, "total">, labels: BullseyeLabels): { value: string; unit: string; label: string } {
  return { value: String(view.total), unit: "", label: labels.points ?? DEFAULT_BULLSEYE_LABELS.points! };
}

/** The verdict when the card would come up: whether a shot found the bull. */
export function bullseyeHouseVerdict(view: Pick<BullseyeView, "bullseyes">, labels: BullseyeLabels): string {
  return view.bullseyes > 0 ? (labels.verdictBull ?? DEFAULT_BULLSEYE_LABELS.verdictBull!) : (labels.verdictNone ?? DEFAULT_BULLSEYE_LABELS.verdictNone!);
}
// --- end plate-redesign ---

/** The data-bullseye-* attributes the canvas mirrors for tools and the smoke test. */
export const BULLSEYE_DATA_KEYS = [
  "bullseyeShots",
  "bullseyeLaunched",
  "bullseyeLanded",
  "bullseyeTotal",
  "bullseyeBest",
  "bullseyeBestShot",
  "bullseyeBullseyes",
  "bullseyeLastScore",
  "bullseyeScores",
  "bullseyeNotes",
  "bullseyeThuds",
  "bullseyeSlowMos",
  "bullseyeTimeScale",
  "bullseyeRings",
  "bullseyeDeflectors",
  "bullseyeMoving",
  "bullseyeTargetX",
  "bullseyePerfect",
  "bullseyeAllLanded",
  "bullseyeFinished",
  "bullseyeFinishedMs",
];

/** Writes the view's state into the data-bullseye-* attributes (`set` only writes a changed value; the scores string is rebuilt on a landing only). */
export class BullseyeDataset {
  private landed = -1;
  private scores = "";

  write(view: BullseyeView, set: (key: string, value: string) => void) {
    if (view.landed !== this.landed) {
      this.landed = view.landed;
      let out = "";
      for (let k = 0; k < view.shots; k++) if (view.shotState[k] === SHOT_LANDED) out += (out ? "," : "") + view.shotScore[k];
      this.scores = out;
    }
    set("bullseyeShots", String(view.shots));
    set("bullseyeLaunched", String(view.launched));
    set("bullseyeLanded", String(view.landed));
    set("bullseyeTotal", String(view.total));
    set("bullseyeBest", String(view.best));
    set("bullseyeBestShot", String(view.bestShot + 1));
    set("bullseyeBullseyes", String(view.bullseyes));
    set("bullseyeLastScore", String(view.lastScore));
    set("bullseyeScores", this.scores);
    set("bullseyeNotes", String(view.notes));
    set("bullseyeThuds", String(view.thuds));
    set("bullseyeSlowMos", String(view.slowMos));
    set("bullseyeTimeScale", view.timeScale.toFixed(2));
    set("bullseyeRings", String(view.settings.rings));
    set("bullseyeDeflectors", String(view.layout?.deflectors ?? 0));
    set("bullseyeMoving", view.settings.moving ? "1" : "0");
    set("bullseyeTargetX", view.targetX.toFixed(1));
    set("bullseyePerfect", String(view.perfectShot + 1));
    set("bullseyeAllLanded", view.allLanded ? "1" : "0");
    set("bullseyeFinished", view.finished ? "1" : "0");
    set("bullseyeFinishedMs", String(Math.round(view.finishedMs)));
  }
}
