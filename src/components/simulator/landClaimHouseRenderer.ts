/*
 * --- plate-redesign --- Land Claim's wall layout in the house look (lib/clipLook.ts): the wall's blocks flat bone on the
 * ground inside one bone line, a block that is taken its side's colour of the ordered set (vermilion against cobalt first,
 * then amber and viridian), a knocked block a flat brick of the hitter's colour that shrinks as it flies, the balls flat
 * discs with a ground-colour rim. The band over the arena is a ruled score: a row a side, its square, its name, its land
 * as a hairline and its share; who leads is the head block's counter under that side's square, the winner its verdict.
 *
 * landClaimRenderer.ts calls these while the look is open (`houseFrame()`), and paints its own block map in the look's
 * colours (`landClaimHouseBlocks()`). No glow, no gloss, no flash, no title in capitals, no confetti. Draw only, on the
 * mode's simulation clock.
 */
import type { LandClaimView } from "@/lib/physics/modes/landClaim";
import type { Ball } from "@/lib/physics/types";
import { CLIP, CLIP_UNIT, clipMix } from "@/lib/clipLook";
import { clipFont, fillTabular, tabularWidth, textFont } from "./clipType";
import type { HouseFrame } from "./ringHouseRenderer";

const TWO_PI = Math.PI * 2;

/** The rows the band lists (more sides: the leaders, and "+N more" in the last row). */
export const LAND_CLAIM_HOUSE_ROWS = 4;
/** The band's sizes at 1080: its words, the squares before them, a row's height and the bar's. */
export const LAND_CLAIM_HOUSE_BAND = { words: 30, square: 20, row: 44, bar: 6 } as const;

/** The band keeps this share of the square clear above the arena: the wall's line at its heaviest, the start's. */
export const LAND_CLAIM_HOUSE_FOOT = 0.04;

/** The block map's colours in the look: the floor, the two tones of a block nobody holds, and a side's second tone. */
export function landClaimHouseBlocks(h: Pick<HouseFrame, "ground" | "color">): { floor: string; neutralA: string; neutralB: string; shade: (color: string) => string } {
  return {
    floor: h.ground,
    neutralA: h.color,
    neutralB: clipMix(h.color, h.ground, 0.14),
    shade: (color) => clipMix(color, h.ground, 0.2),
  };
}

/** World space, in place of the balls: flat discs in their side's colour, a ground-colour rim round each while they are few. */
export function drawLandClaimHouseBodies(ctx: CanvasRenderingContext2D, balls: readonly Ball[], teams: number, h: HouseFrame, colorOf: (team: number) => string): void {
  const n = balls.length;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  const rim = n <= 400 ? Math.max(1, 0.5 * h.hair) : 0;
  if (rim > 0) {
    ctx.fillStyle = h.ground;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const B = balls[i];
      ctx.moveTo(B.x + B.radius + rim, B.y);
      ctx.arc(B.x, B.y, B.radius + rim, 0, TWO_PI);
    }
    ctx.fill();
  }
  // one path a side (a crowd costs a fill a side, not a fill a ball)
  for (let t = 0; t < Math.max(1, teams); t++) {
    let any = false;
    for (let i = 0; i < n; i++) {
      const B = balls[i];
      const team = B.team !== undefined && B.team >= 0 && B.team < teams ? B.team : 0;
      if (team !== t) continue;
      if (!any) {
        ctx.beginPath();
        any = true;
      }
      ctx.moveTo(B.x + B.radius, B.y);
      ctx.arc(B.x, B.y, B.radius, 0, TWO_PI);
    }
    if (!any) continue;
    ctx.fillStyle = colorOf(t);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Screen space, the band over the arena: a ruled row a side in `order` (the first `rows` of it), each its square, its
 * name, its land as a hairline on a hatch-colour track and its share of all the blocks; `more` ("" for none) is the last
 * row's words when sides are left out.
 */
export function drawLandClaimHouseBand(
  ctx: CanvasRenderingContext2D,
  view: LandClaimView,
  top: number,
  h: HouseFrame,
  order: ArrayLike<number>,
  rows: number,
  nameOf: (team: number) => string,
  colorOf: (team: number) => string,
  more: string,
): void {
  const f = view.field;
  const u = f.side / CLIP_UNIT;
  const items = rows + (more ? 1 : 0);
  if (items <= 0) return;
  const rowH = Math.min(LAND_CLAIM_HOUSE_BAND.row * u, (f.hudHeight - LAND_CLAIM_HOUSE_FOOT * f.side) / items);
  const k = rowH / (LAND_CLAIM_HOUSE_BAND.row * u);
  const fs = LAND_CLAIM_HOUSE_BAND.words * u * k;
  const sq = LAND_CLAIM_HOUSE_BAND.square * u * k;
  const barH = Math.max(1.5, LAND_CLAIM_HOUSE_BAND.bar * u * k);
  const x0 = f.cx - f.apothem;
  const w = 2 * f.apothem;
  const y0 = top + f.hudHeight - LAND_CLAIM_HOUSE_FOOT * f.side - items * rowH;
  const total = Math.max(1, view.total);
  let most = 1;
  for (let t = 0; t < view.teams; t++) if (view.land[t] > most) most = view.land[t];
  // (the leader's hairline is full once it holds a quarter of a fair share, as the old bars are: early leads read)
  const scale = Math.max(most, (0.25 * view.total) / Math.max(1, view.teams), 1);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.textBaseline = "alphabetic";
  ctx.font = textFont(fs);
  let nameW = 0;
  for (let i = 0; i < rows; i++) nameW = Math.max(nameW, ctx.measureText(nameOf(order[i])).width);
  nameW = Math.min(nameW, 0.3 * w);
  ctx.font = clipFont(fs);
  const pctW = tabularWidth(ctx, "100%");
  const barX = x0 + sq + 0.3 * fs + nameW + 0.6 * fs;
  const barW = Math.max(0, x0 + w - pctW - 0.5 * fs - barX);
  for (let i = 0; i < items; i++) {
    const base = y0 + (i + 0.5) * rowH + 0.34 * fs;
    if (i === rows) {
      ctx.font = textFont(fs);
      ctx.textAlign = "left";
      ctx.fillStyle = CLIP.dim;
      ctx.fillText(more, x0, base);
      continue;
    }
    const t = order[i];
    const color = colorOf(t);
    ctx.fillStyle = color;
    ctx.fillRect(x0, base - sq + 0.06 * fs, sq, sq);
    ctx.font = textFont(fs);
    ctx.textAlign = "left";
    ctx.fillStyle = h.color;
    ctx.fillText(nameOf(t), x0 + sq + 0.3 * fs, base, nameW);
    const mid = base - 0.34 * fs;
    ctx.fillStyle = CLIP.hatch;
    ctx.fillRect(barX, mid - barH / 2, barW, barH);
    ctx.fillStyle = color;
    ctx.fillRect(barX, mid - barH / 2, barW * Math.max(0, Math.min(1, view.land[t] / scale)), barH);
    ctx.font = clipFont(fs);
    ctx.fillStyle = h.color;
    fillTabular(ctx, `${Math.round((100 * Math.max(0, view.land[t])) / total)}%`, x0 + w, base, "right");
  }
  ctx.restore();
}
