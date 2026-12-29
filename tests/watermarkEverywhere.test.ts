import fs from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LICENSE_STORAGE_KEY } from "@/lib/billing/config";
import { BADGE_MIN_HEIGHT, BADGE_SWITCH_MS, badgeMetrics, badgeRect, exportSquare, intersect, type FrameRect } from "@/lib/watermark/layout";
import { LIVE_BADGE_HEIGHT, LIVE_MARGIN, LiveHud, liveBadgeBox, liveBadgeHeight, liveCornerOrder, liveMargin, mapLiveHud, placeLiveBadge, placeVideoBadge, type LivePlacement } from "@/lib/watermark/liveLayout";
import { noteBullseyePile, noteCollideHeap, noteCornerReadouts, noteEdgeText, noteFightLeagueCard, noteFlCardCaptions, noteHomeBand, noteJourneyHud, notePendulumBar, noteRaceHud, noteTitleBlock, type FlCardHud, type HudView } from "@/components/simulator/liveMarkHud";
import { ANTI_LABEL_MS, drawCollideOverlay, type CollideLabelPlate } from "@/components/simulator/collideRenderer"; // --- badge-clear ---
import { SHOT_LANDED, SHOT_WAITING, buildBullseyeLayout } from "@/lib/physics/modes/bullseye"; // --- badge-clear ---
import { BullseyeLayer, DEFAULT_BULLSEYE_LABELS, POPUP_MS, POPUP_REACH, popupFontSize } from "@/components/simulator/bullseyeRenderer"; // --- badge-clear --- (B-g3 review: the score popups)
import type { BullseyeView } from "@/lib/physics/modes/bullseye"; // --- badge-clear ---
import { buildCollideField, type CollideView } from "@/lib/physics/modes/collide"; // --- badge-clear ---
import { buildPendulumField, buildPendulumRig, pendulumFrequencies, resolvePendulumSettings } from "@/lib/physics/modes/pendulum"; // --- badge-clear ---
import { FL_ARENA_FRAC, FL_ARENA_TOP } from "@/lib/physics/modes/fightLeague";
import { flHudLayout } from "@/lib/physics/modes/fightLeagueFx"; // --- fl-card-badge ---
import { FL_NOIR_ARENA_FRAC, FL_NOIR_ARENA_TOP, FL_NOIR_BLOCK_TOP, FL_NOIR_TITLE_H, FL_NOIR_TITLE_Y } from "@/components/simulator/fightLeague/noir"; // --- fl-card-badge ---
import { signForeignLicense, signTestLicense } from "../scripts/lib/test-license.mjs";
import { drawsOf, fakeCanvas, fakeDocument, type FakeCanvas } from "./fakeCanvas";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- watermark-everywhere --- Every frame of a live simulation a visitor without a Pro licence sees carries the watermark,
 * drawn into the canvas' own pixels as the frame's last pass:
 *
 * - the live layout (lib/watermark/liveLayout.ts): the badge 4–5 % of the exported square's side tall (at least 18 px), 1–2 %
 *   from its edges, changing side every 6 s like the video mark, clear of the mode's HUD (a band or a block in its corner sends
 *   it to the free corner), and – while the page recorder records the canvas – exactly where the video layout puts it;
 * - the gate (lib/watermark/live.ts): free-watermark's sealed decision (seal.ts) – the stored licence verified again – held in
 *   module-private state, so a Pro licence removes the mark from the next frame on (mid-run too) and removing it brings the
 *   mark back at once; no flag, global, DOM attribute or export can flip it;
 * - the painter: one sprite and one tile layer cached per canvas (size), two drawImage calls a frame, never throwing;
 * - one badge per video frame: the page recorder adds none to a canvas frame that already carries the live mark, the fast
 *   export (a canvas never stamped live) keeps its own;
 * - the wiring: the studio's canvas stamps every live frame after everything else (never offline), the split-screen stage once
 *   per composed frame, the landing page's preview too; the Windows app runs the same page (no renderer of its own); the still
 *   camera of the mode cards (mode-thumbnails) seals each capture and stamps a free visitor's stills like a video's frames.
 */

const ROOT = path.join(__dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8");
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => (this.data.has(k) ? (this.data.get(k) as string) : null);
  setItem = (k: string, v: string) => void this.data.set(k, String(v));
  removeItem = (k: string) => void this.data.delete(k);
}

/** A stand-in localStorage holding `token` (or nothing) and any `extra` keys. */
function storeLicence(token: string | null, extra: Record<string, string> = {}) {
  const storage = new MemoryStorage();
  if (token !== null) storage.setItem(LICENSE_STORAGE_KEY, token);
  for (const [k, v] of Object.entries(extra)) storage.setItem(k, v);
  vi.stubGlobal("localStorage", storage);
  return storage;
}

/** Fresh copies of the live gate, the entitlement store and the recorder (the gate's state is module-private). */
async function fresh() {
  vi.resetModules();
  const live = await import("@/lib/watermark/live");
  const { getEntitlementStore } = await import("@/lib/billing/entitlement");
  const recorder = await import("@/lib/recording/recorder");
  const seal = await import("@/lib/watermark/seal");
  return { live, store: getEntitlementStore(), recorder, seal };
}

/** The drawImage calls among `calls`. */
const draws = (calls: { name: string; args: unknown[] }[]) => calls.filter((c) => c.name === "drawImage");

/** The badge's height and the sprite's shadow padding, from the sprite canvas (paint.ts adds `shadowPad` on every side). */
function spriteGeometry(sprite: FakeCanvas): { height: number; pad: number } {
  for (let h = 18; h < 1000; h++) {
    const pad = badgeMetrics(h / 0.052).shadowPad;
    if (h + 2 * pad === sprite.height) return { height: h, pad };
  }
  throw new Error(`not a badge sprite: ${sprite.width}×${sprite.height}`);
}

/** One live frame drawn into `canvas`: what the frame drew last (the drawImage calls of the stamp). */
function stamp(live: typeof import("@/lib/watermark/live"), canvas: FakeCanvas, nowMs: number, extra: Partial<import("@/lib/watermark/live").LiveFrame> = {}) {
  const before = canvas.ctx.calls.length;
  live.stampLiveFrame({ canvas: canvas as unknown as HTMLCanvasElement, ctx: canvas.ctx as unknown as CanvasRenderingContext2D, nowMs, ...extra });
  return canvas.ctx.calls.slice(before);
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {}); // the licence store says "test mode" once
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const placement = (): LivePlacement => ({ x: 0, y: 0, width: 0, height: 0, corner: "bottom-left", free: true });
const squareOf = (w: number, h: number): FrameRect => {
  const s = Math.min(w, h);
  return { x: (w - s) / 2, y: (h - s) / 2, width: s, height: s };
};
const inside = (r: FrameRect, box: FrameRect) => r.x >= box.x - 0.5 && r.y >= box.y - 0.5 && r.x + r.width <= box.x + box.width + 0.5 && r.y + r.height <= box.y + box.height + 0.5;
const overlaps = (a: FrameRect, b: FrameRect) => {
  const r = intersect(a, b);
  return r.width > 0 && r.height > 0;
};

describe("the live layout: a legible badge in a corner of the exported square, every 6 s on the other side", () => {
  it("is 4–5 % of the square's side tall (never below 18 px) and 1–2 % from its edges", () => {
    expect(LIVE_BADGE_HEIGHT).toBeGreaterThanOrEqual(0.04);
    expect(LIVE_BADGE_HEIGHT).toBeLessThanOrEqual(0.05);
    expect(LIVE_MARGIN).toBeGreaterThanOrEqual(0.01);
    expect(LIVE_MARGIN).toBeLessThanOrEqual(0.02);
    for (const side of [450, 600, 787, 900, 1080, 1800, 2160]) {
      const h = liveBadgeHeight(side);
      expect(h / side, `${side}`).toBeGreaterThanOrEqual(0.04);
      expect(h / side, `${side}`).toBeLessThanOrEqual(0.05);
      expect(liveMargin(side) / side, `${side}`).toBeGreaterThanOrEqual(0.0095);
      expect(liveMargin(side) / side, `${side}`).toBeLessThanOrEqual(0.02);
    }
    expect(liveBadgeHeight(200)).toBe(BADGE_MIN_HEIGHT);
    expect(BADGE_MIN_HEIGHT).toBe(18);
    expect(liveBadgeHeight(Number.NaN)).toBe(18);
  });

  it("alternates sides every 6 s like the video mark: left corners for 0–6 s, right ones for 6–12 s, bottom first", () => {
    expect(BADGE_SWITCH_MS).toBe(6000);
    const first = (s: number) => liveCornerOrder(s * 1000)[0];
    expect([0, 3, 5.99, 6, 9, 11.99, 12, 18.5].map(first)).toEqual(["bottom-left", "bottom-left", "bottom-left", "bottom-right", "bottom-right", "bottom-right", "bottom-left", "bottom-right"]);
    expect(liveCornerOrder(0)).toEqual(["bottom-left", "top-left", "bottom-right", "top-right"]);
    expect(liveCornerOrder(7000)).toEqual(["bottom-right", "top-right", "bottom-left", "top-left"]);
    // a 1400 × 787 canvas: the badge in the bottom corners of the centred square, 1.5 % in from its edges
    const area = squareOf(1400, 787);
    const box = liveBadgeBox({ area });
    const m = liveMargin(787);
    const w = 220;
    const left = placeLiveBadge(box, w, box.height, 1000, null, placement());
    expect(left).toMatchObject({ corner: "bottom-left", free: true, x: Math.round(area.x + m), y: Math.round(787 - m - box.height), height: liveBadgeHeight(787) });
    const right = { ...placeLiveBadge(box, w, box.height, 6500, null, placement()) };
    expect(right).toMatchObject({ corner: "bottom-right", x: Math.round(area.x + area.width - m - w), y: left.y });
    for (const r of [left, right]) expect(inside(r, area)).toBe(true);
    // any 7 s of a run sees both sides
    for (let t0 = 0; t0 < 12000; t0 += 500) {
      const corners = new Set<string>();
      for (let t = t0; t <= t0 + 7000; t += 250) corners.add(placeLiveBadge(box, w, box.height, t, null, placement()).corner);
      expect(corners.size, `from ${t0} ms`).toBe(2);
    }
  });

  it("keeps clear of HUD blocks: a held corner sends the badge to the free corner of its side, then to the other side", () => {
    const area = squareOf(800, 800);
    const box = liveBadgeBox({ area });
    const w = 180;
    const h = box.height;
    // the bottom-left corner holds a clock (Journey) – left phase: top-left; right phase: bottom-right
    const hud = new LiveHud().reset(1);
    hud.block(0, 700, 120, 100);
    const left = { ...placeLiveBadge(box, w, h, 1000, hud, placement()) };
    expect(left.corner).toBe("top-left");
    expect(left.free).toBe(true);
    expect(placeLiveBadge(box, w, h, 7000, hud, placement()).corner).toBe("bottom-right");
    const clock = { x: 0, y: 700, width: 120, height: 100 };
    expect(overlaps(left, clock)).toBe(false);
    // the badge still changes side within 7 s
    expect(new Set([1000, 7000].map((t) => placeLiveBadge(box, w, h, t, hud, placement()).corner)).size).toBe(2);
    // both left corners held: the other side
    hud.block(0, 0, 300, 80);
    expect(placeLiveBadge(box, w, h, 1000, hud, placement()).corner).toBe("bottom-right");
    // every corner held: over the HUD in the side's bottom corner, said so
    hud.block(500, 0, 300, 80);
    hud.block(500, 700, 300, 100);
    const covered = placeLiveBadge(box, w, h, 1000, hud, placement());
    expect([covered.corner, covered.free]).toEqual(["bottom-left", false]);
  });

  it("sits inside the free band between the HUD's top and bottom bands (Fight League: the names above, the ability boxes below)", () => {
    const side = 900;
    const area = squareOf(1600, side);
    const box = liveBadgeBox({ area });
    const hud = new LiveHud().reset(1);
    const namesBottom = area.y + FL_ARENA_TOP * side;
    const boxesTop = area.y + (FL_ARENA_TOP + FL_ARENA_FRAC) * side + 0.022 * side;
    hud.topBand(namesBottom);
    hud.bottomBand(boxesTop);
    const m = liveMargin(side);
    for (const t of [1000, 7000]) {
      const p = placeLiveBadge(box, 240, box.height, t, hud, placement());
      expect(p.free).toBe(true);
      expect(p.y + p.height).toBeLessThanOrEqual(boxesTop - m + 0.5);
      expect(p.y).toBeGreaterThanOrEqual(namesBottom);
    }
    // a top corner keeps below the names' band
    hud.block(area.x, boxesTop - 200, side, 200); // (everything above the boxes on both sides held)
    const top = placeLiveBadge(box, 240, box.height, 1000, hud, placement());
    expect(top.corner).toBe("top-left");
    expect(top.y).toBeGreaterThanOrEqual(namesBottom + m - 0.5);
    // a band leaving no room: the bottom corner of the whole square, not free
    const tight = new LiveHud().reset(1);
    tight.topBand(area.y + 0.5 * side);
    tight.bottomBand(area.y + 0.5 * side + 10);
    expect(placeLiveBadge(box, 240, box.height, 1000, tight, placement())).toMatchObject({ corner: "bottom-left", free: false, y: Math.round(area.y + side - m - box.height) });
  });

  it("reports the HUD in the canvas' units: world px times the drawing scale; empty and non-finite reports are ignored", () => {
    const hud = new LiveHud().reset(2);
    hud.topBand(30);
    hud.bottomBand(400);
    hud.bottomBand(Number.NaN);
    hud.topBand(Number.POSITIVE_INFINITY);
    hud.block(10, 20, 30, 40);
    hud.block(0, 0, 0, 10);
    hud.block(Number.NaN, 0, 5, 5);
    expect([hud.top, hud.bottom, hud.count, hud.blocks.slice(0, 4)]).toEqual([60, 800, 1, [20, 40, 60, 80]]);
    expect(hud.overlaps({ x: 70, y: 110, width: 10, height: 10 })).toBe(true);
    expect(hud.overlaps({ x: 80, y: 120, width: 10, height: 10 })).toBe(false);
    hud.reset(1);
    expect([hud.top, hud.bottom, hud.count]).toEqual([Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, 0]);
  });

  it("knows where the modes' corner HUD sits: the readouts, the title blocks, a race's standings and mini-map, Journey's clock, the Top / Bottom Text", () => {
    const sq = { x0: 175, y0: 0, side: 450 };
    const hud = new LiveHud().reset(1);
    noteCornerReadouts(hud, sq, true, 2, 0);
    const readout = { x: hud.blocks[0], y: hud.blocks[1], width: hud.blocks[2], height: hud.blocks[3] };
    expect(readout.x + readout.width).toBeCloseTo(sq.x0 + sq.side - 0.025 * sq.side, 5);
    expect(readout.y + readout.height).toBeCloseTo(sq.y0 + sq.side - 0.025 * sq.side, 5);
    const box = liveBadgeBox({ area: { x: sq.x0, y: sq.y0, width: sq.side, height: sq.side } });
    expect(placeLiveBadge(box, 100, box.height, 7000, hud, placement()).corner).toBe("top-right"); // (the readouts hold the bottom right)
    hud.reset(1);
    noteTitleBlock(hud, sq, 0, 3, "both");
    expect(hud.count).toBe(2);
    hud.reset(1);
    noteJourneyHud(hud, { cx: sq.x0 + sq.side / 2, top: 0, bottom: sq.side, height: sq.side });
    expect(placeLiveBadge(box, 100, box.height, 1000, hud, placement()).corner).toBe("top-left"); // the clock holds the bottom left
    expect(placeLiveBadge(box, 100, box.height, 7000, hud, placement()).corner).toBe("bottom-right"); // the mini-map ends above it
    hud.reset(1);
    noteRaceHud(hud, { racers: 16, phase: "race", track: { field: { left: sq.x0, top: 0, bottom: sq.side, size: sq.side } } }, null, 0);
    expect(hud.count).toBe(2);
    hud.reset(1);
    noteRaceHud(hud, { racers: 16, phase: "podium", track: { field: { left: sq.x0, top: 0, bottom: sq.side, size: sq.side } } }, null, 0);
    expect(hud.count).toBe(0);
    hud.reset(1);
    noteEdgeText(hud, sq.x0 + sq.side / 2, { topY: 30, bottomY: 420, fontSize: 18 }, "", "A very long bottom line of text that spans the square");
    expect(hud.count).toBe(1);
    expect(hud.blocks[2]).toBeGreaterThan(0.6 * sq.side);
  });

  it("while the page recorder records the canvas, puts the badge where the video layout puts it in the export frame", () => {
    for (const [cw, ch, ew, eh] of [[1400, 787, 1080, 1920], [900, 900, 1080, 1920], [1400, 787, 1920, 1080], [1600, 900, 500, 500]]) {
      const area = squareOf(cw, ch);
      const box = liveBadgeBox({ area, recording: { width: ew, height: eh } });
      const square = exportSquare(ew, eh);
      const k = area.width / square.width;
      const m = badgeMetrics(square.width);
      expect(Math.abs(box.height - m.height * k)).toBeLessThanOrEqual(0.5);
      const spriteW = Math.round(4.2 * box.height);
      for (const [t, corner] of [[1000, "bottom-left"], [7000, "bottom-right"]] as const) {
        const p = placeLiveBadge(box, spriteW, box.height, t, null, placement());
        expect(p.corner).toBe(corner);
        // where the recorder's crop and scale put it in the export frame …
        const ex = square.x + (p.x - area.x) / k;
        const ey = square.y + (p.y - area.y) / k;
        // … is the video layout's badge of the same size
        const video = badgeRect(ew, eh, { width: spriteW / k, height: box.height / k, inset: m.inset }, corner, square);
        expect(Math.abs(ex - video.x), `${cw}×${ch} → ${ew}×${eh} ${corner} x`).toBeLessThanOrEqual(1.5 / k + 0.5);
        expect(Math.abs(ey - video.y), `${cw}×${ch} → ${ew}×${eh} ${corner} y`).toBeLessThanOrEqual(1.5 / k + 0.5);
      }
    }
  });
});

describe("the gate: free-watermark's sealed decision, held by the live canvas", () => {
  it("marks a visitor without a verified Pro licence – none, expired, another key's, edited, garbage – and only those", async () => {
    const cases: [string, string | null, boolean][] = [
      ["no licence", null, true],
      ["a Pro licence (test key)", signTestLicense({ days: 30 }), false],
      ["a monthly Pro licence", signTestLicense({ plan: "monthly", days: 3 }), false],
      ["an expired licence", signTestLicense({ days: -2 }), true],
      ["another key's licence", signForeignLicense({ days: 30 }), true],
      ["garbage", "not.a.licence", true],
    ];
    for (const [name, token, marked] of cases) {
      storeLicence(token);
      vi.stubGlobal("document", fakeDocument());
      const { live } = await fresh();
      await live.primeLiveWatermark();
      const canvas = fakeCanvas(1400, 787);
      const drawn = draws(stamp(live, canvas, 100));
      expect(drawn.length, name).toBe(marked ? 2 : 0);
      expect(live.liveMarkCovers(canvas), name).toBe(marked);
    }
  });

  it("draws the mark from the very first frame, before any licence check has answered (fail closed)", async () => {
    storeLicence(signTestLicense({ days: 30 }));
    vi.stubGlobal("document", fakeDocument());
    const { live } = await fresh();
    const canvas = fakeCanvas(800, 450);
    expect(draws(stamp(live, canvas, 0))).toHaveLength(2); // the seal is still being made
    await live.primeLiveWatermark();
    expect(draws(stamp(live, canvas, 16))).toHaveLength(0); // verified Pro: clean from now on
  });

  it("a Pro licence activated mid-run removes the mark from the next frames; removing it brings the mark back at once", async () => {
    const storage = storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live, store } = await fresh();
    await live.primeLiveWatermark();
    const canvas = fakeCanvas(1400, 787);
    expect(draws(stamp(live, canvas, 0))).toHaveLength(2);
    // activated (pasted / restored / another tab): the store installs it and reports the change
    const check = await store.install(signTestLicense({ days: 30 }));
    expect(check.ok).toBe(true);
    await live.primeLiveWatermark();
    expect(draws(stamp(live, canvas, 1000))).toHaveLength(0);
    expect(live.liveMarkCovers(canvas)).toBe(false);
    // removed from this browser: marked on the very next frame, before anything is verified again
    store.clear();
    expect(storage.getItem(LICENSE_STORAGE_KEY)).toBeNull();
    expect(draws(stamp(live, canvas, 2000))).toHaveLength(2);
    // and back again
    await store.install(signTestLicense({ days: 30 }));
    await live.primeLiveWatermark();
    expect(draws(stamp(live, canvas, 3000))).toHaveLength(0);
  });

  it("ignores every flag a visitor could set: storage keys, a forged licence, globals, the page's DOM", async () => {
    const forged = (() => {
      const [head, , sig] = signForeignLicense({ days: 30 }).split(".");
      const body = Buffer.from(JSON.stringify({ sub: "x@y.z", plan: "yearly", provider: "stripe", iat: 1, exp: 4e9, jti: "f" })).toString("base64url");
      return `${head}.${body}.${sig}`;
    })();
    storeLicence(forged, { "jbl.pro": "true", pro: "1", isPro: "true", "jbl.watermark": "off", watermark: "false", license: "valid" });
    vi.stubGlobal("isPro", true);
    vi.stubGlobal("__PRO__", true);
    const doc = Object.assign(fakeDocument(), { body: { dataset: { pro: "true" }, className: "pro licensed no-watermark" }, documentElement: { dataset: { pro: "true", watermark: "off" } } });
    vi.stubGlobal("document", doc);
    const { live } = await fresh();
    await live.primeLiveWatermark();
    const canvas = fakeCanvas(1400, 787);
    (canvas as unknown as { dataset: Record<string, string> }).dataset = { pro: "true", watermark: "off", license: "valid" };
    expect(draws(stamp(live, canvas, 0))).toHaveLength(2);
  });

  it("exposes nothing that could flip it: no setter, the live module's exports are the frame pass and its helpers", async () => {
    const { live, seal } = await fresh();
    expect(Object.keys(live).sort()).toEqual(["LiveHud", "liveMarkCovers", "primeLiveWatermark", "stampLiveFrame"]);
    expect(Object.keys(seal).sort()).toEqual(["prepareStamp", "sealVerdict", "sealWatermark", "stampFrame", "watermarkDecision"]);
    const src = strip(read("src/lib/watermark/live.ts"));
    // the decision is free-watermark's: sealWatermark() / sealVerdict(), no second verification of its own
    expect(src).toMatch(/sealWatermark\(\)/);
    expect(src).toMatch(/sealVerdict\(liveSeal\) === "clean"/);
    expect(src).not.toMatch(/verifyLicense|importLicenseKey|crypto\.subtle/);
    // nothing written to the page, storage or globals
    expect(src).not.toMatch(/setItem|removeItem|dataset|classList|setAttribute|appendChild|\.style\b|innerHTML|globalThis\.\w+\s*=|window\.\w+\s*=/);
    // and nothing in the canvas' data attributes says whether the frame is marked
    for (const f of ["src/components/simulator/Canvas.tsx", "src/components/simulator/splitScreenCanvas.tsx"]) {
      const keys = [...strip(read(f)).matchAll(/set(?:Canvas)?Data\(\s*"([^"]+)"/g)].map((m) => m[1]);
      expect(keys.length, f).toBeGreaterThan(10);
      expect(keys.filter((k) => /watermark|licen|^(is)?pro$|^live|^mark$|stamp|seal|clean/i.test(k)), f).toEqual([]);
      expect(strip(read(f)), f).not.toMatch(/dataset\.(watermark|licen|pro\b|live|mark\b)/i);
    }
  });
});

describe("the live painter: one sprite and one tile layer per canvas, two drawImage calls a frame", () => {
  it("draws the tiles over the whole canvas, then the badge, last, with the transform, opacity, compositing, shadow and filter reset", async () => {
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live } = await fresh();
    await live.primeLiveWatermark();
    const canvas = fakeCanvas(1400, 787);
    canvas.ctx.globalAlpha = 0.3; // what a frame may leave behind
    canvas.ctx.globalCompositeOperation = "lighter";
    const calls = stamp(live, canvas, 500);
    expect(calls.map((c) => c.name)).toEqual(["save", "setTransform", "drawImage", "drawImage", "restore"]);
    expect(calls[1].args).toEqual([1, 0, 0, 1, 0, 0]);
    const [tiles, badge] = calls.filter((c) => c.name === "drawImage");
    const layer = tiles.args[0] as FakeCanvas;
    expect([layer.width, layer.height, tiles.args[1], tiles.args[2]]).toEqual([1400, 787, 0, 0]);
    const h = liveBadgeHeight(787);
    const { height, pad } = spriteGeometry(badge.args[0] as FakeCanvas);
    expect(height).toBe(h);
    const area = squareOf(1400, 787);
    expect(badge.args[1]).toBe(Math.round(area.x + liveMargin(787)) - pad); // bottom-left for the first 6 s
    expect(badge.args[2]).toBe(Math.round(787 - liveMargin(787) - h) - pad);
  });

  it("resets a filter the frame left behind, and leaves a filter that is none alone (a set makes Chrome resolve the font again)", async () => {
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live } = await fresh();
    await live.primeLiveWatermark();
    const canvas = fakeCanvas(1080, 1080);
    let filter = "blur(2px)";
    const sets: string[] = [];
    const seen: string[] = [];
    Object.defineProperty(canvas.ctx, "filter", {
      get: () => filter,
      set: (v: string) => {
        sets.push(v);
        filter = v;
      },
    });
    const ctx = canvas.ctx as unknown as { drawImage: (...args: unknown[]) => void };
    const drawImage = ctx.drawImage;
    ctx.drawImage = (...args: unknown[]) => {
      seen.push(filter);
      drawImage(...args);
    };
    expect(draws(stamp(live, canvas, 0))).toHaveLength(2);
    expect(sets).toEqual(["none"]);
    expect(seen).toEqual(["none", "none"]);
    for (let i = 1; i <= 3; i++) expect(draws(stamp(live, canvas, 16 * i))).toHaveLength(2);
    expect(sets).toEqual(["none"]);
    expect(seen.every((f) => f === "none")).toBe(true);
  });

  it("builds the sprite and the tile layer once per canvas size, keeps separate caches per canvas, rebuilds on a resize", async () => {
    storeLicence(null);
    const doc = fakeDocument();
    vi.stubGlobal("document", doc);
    const { live } = await fresh();
    await live.primeLiveWatermark();
    const a = fakeCanvas(1400, 787);
    const b = fakeCanvas(1080, 1080);
    stamp(live, a, 0);
    stamp(live, b, 0);
    const made = doc.made.length;
    for (let i = 1; i <= 120; i++) {
      expect(draws(stamp(live, a, 16 * i))).toHaveLength(2);
      expect(draws(stamp(live, b, 16 * i))).toHaveLength(2);
    }
    expect(doc.made.length).toBe(made); // 240 frames, nothing rebuilt: no thrashing between the two canvases
    a.width = 1200;
    a.height = 675;
    stamp(live, a, 2000);
    const resized = doc.made.length;
    expect(resized).toBeGreaterThan(made); // a new tile layer (and sprite) for the new size …
    stamp(live, a, 2016);
    expect(doc.made.length).toBe(resized); // … once
  });

  it("never throws: a mark that cannot be built leaves the frame unmarked for the recorder and is tried again later", async () => {
    storeLicence(null);
    const doc = fakeDocument();
    const createElement = doc.createElement;
    let sabotaged = true;
    doc.createElement = (tag: string) => {
      const c = createElement(tag) as FakeCanvas;
      if (sabotaged) c.blank = true;
      return c;
    };
    vi.stubGlobal("document", doc);
    const { live } = await fresh();
    await live.primeLiveWatermark();
    const canvas = fakeCanvas(800, 450);
    expect(() => stamp(live, canvas, 0)).not.toThrow();
    expect(live.liveMarkCovers(canvas)).toBe(false);
    sabotaged = false;
    expect(draws(stamp(live, canvas, 500))).toHaveLength(0); // (waits a second before trying again)
    expect(draws(stamp(live, canvas, 1100))).toHaveLength(2);
    expect(live.liveMarkCovers(canvas)).toBe(true);
  });

  it("places the badge clear of the HUD the canvas reported, and in the video layout's place while the page recorder records", async () => {
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live } = await fresh();
    await live.primeLiveWatermark();
    const canvas = fakeCanvas(900, 900);
    const hud = new live.LiveHud().reset(2); // world px at 2 canvas px each
    hud.block(0, 380, 100, 70); // the bottom-left corner of a 450-world-px square
    const badge = draws(stamp(live, canvas, 1000, { hud }))[1];
    const { pad } = spriteGeometry(badge.args[0] as FakeCanvas);
    expect([badge.args[1], badge.args[2]]).toEqual([liveMargin(900) - pad, liveMargin(900) - pad]); // top-left: the bottom-left corner is held
    // recording a 1080 × 1920 clip, 1 s in: the video layout's badge (5.2 % of the exported square) in its bottom-left corner
    const rec = draws(stamp(live, canvas, 5000, { recording: { startMs: 4000, width: 1080, height: 1920 } }))[1];
    const k = 900 / 1080;
    const m = badgeMetrics(1080);
    const g = spriteGeometry(rec.args[0] as FakeCanvas);
    expect(g.height).toBe(Math.round(m.height * k));
    const square = exportSquare(1080, 1920);
    const video = badgeRect(1080, 1920, { width: ((rec.args[0] as FakeCanvas).width - 2 * g.pad) / k, height: g.height / k, inset: m.inset }, "bottom-left", square);
    expect(Math.abs(square.x + ((rec.args[1] as number) + g.pad) / k - video.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(square.y + ((rec.args[2] as number) + g.pad) / k - video.y)).toBeLessThanOrEqual(2);
  });
});

describe("one badge per video frame: the page recorder adds none to a frame that carries the live mark", () => {
  /** The recorder's compositor over `source`: the images it drew into a 1080 × 1920 frame. */
  function compose(recorder: typeof import("@/lib/recording/recorder"), seal: unknown, source: FakeCanvas, clipMs = 1000) {
    const frame = fakeCanvas(1080, 1920);
    recorder.drawRecordingFrame(frame.ctx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, 1080, 1920, "#000", {}, recorder.recordingTextLayout(1080, 1920), { seal: seal as never, clipMs });
    return drawsOf(frame.ctx).map((c) => c.args[0]);
  }

  it("a free recording of the live canvas: the canvas' frame carries the one badge, the compositor adds neither badge nor tiles", async () => {
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live, recorder, seal } = await fresh();
    await live.primeLiveWatermark();
    const free = await seal.sealWatermark();
    const canvas = fakeCanvas(900, 900);
    const own = stamp(live, canvas, 1000, { recording: { startMs: 0, width: 1080, height: 1920 } });
    expect(draws(own).filter((c) => (c.args[0] as FakeCanvas).width < 900)).toHaveLength(1); // the canvas: one badge (and the tile layer)
    const images = compose(recorder, free, canvas);
    expect(images).toEqual([canvas]); // the recorder: the copied canvas only – no second badge, no second tile layer
    // its position in the clip: the video layout's bottom-left corner
    const square = exportSquare(1080, 1920);
    const k = 900 / square.width;
    const b = draws(own)[1];
    const sprite = b.args[0] as FakeCanvas;
    const { pad } = spriteGeometry(sprite);
    const clipBadge = { x: square.x + ((b.args[1] as number) + pad) / k, y: square.y + ((b.args[2] as number) + pad) / k, width: (sprite.width - 2 * pad) / k, height: (sprite.height - 2 * pad) / k };
    const video = badgeRect(1080, 1920, { width: clipBadge.width, height: clipBadge.height, inset: badgeMetrics(1080).inset }, "bottom-left", square);
    expect(Math.abs(clipBadge.x - video.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(clipBadge.y - video.y)).toBeLessThanOrEqual(2);
  });

  it("the compositor stamps its own when the source carries no live mark: the fast export's canvas, a resized canvas, a Pro canvas under a free seal", async () => {
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live, recorder, seal, store } = await fresh();
    await live.primeLiveWatermark();
    const free = await seal.sealWatermark();
    // the fast export's offline canvas: never stamped live
    const offline = fakeCanvas(500, 500);
    expect(compose(recorder, free, offline)).toHaveLength(3); // the source, the tile layer, the badge
    // a live canvas resized since its last marked frame
    const canvas = fakeCanvas(900, 900);
    stamp(live, canvas, 0);
    expect(compose(recorder, free, canvas)).toEqual([canvas]);
    canvas.width = 1000;
    expect(compose(recorder, free, canvas)).toHaveLength(3);
    // a licence activated mid-recording: the canvas turns clean, the free recording's frames get the compositor's badge
    canvas.width = 900;
    stamp(live, canvas, 16);
    await store.install(signTestLicense({ days: 30 }));
    await live.primeLiveWatermark();
    stamp(live, canvas, 32);
    expect(live.liveMarkCovers(canvas)).toBe(false);
    expect(compose(recorder, free, canvas)).toHaveLength(3);
    // and a Pro recording of a clean canvas: nothing at all
    const pro = await seal.sealWatermark();
    expect(compose(recorder, pro, canvas)).toEqual([canvas]);
  });

  it("the page recorder end to end: a free recording's frames copy the marked canvas once and add no badge", async () => {
    storeLicence(null);
    const doc = fakeDocument();
    vi.stubGlobal("document", doc);
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    vi.stubGlobal("MediaStream", class {});
    vi.stubGlobal("MediaRecorder", Object.assign(class { state = "recording"; mimeType = "video/webm"; start() {} stop() {} }, { isTypeSupported: () => true }));
    const { live, recorder } = await fresh();
    await live.primeLiveWatermark();
    const source = fakeCanvas(900, 900);
    stamp(live, source, 0, { recording: { startMs: 0, width: 1080, height: 1920 } });
    const made = doc.made.length;
    const r = new recorder.VideoRecorder(source as unknown as HTMLCanvasElement);
    expect(await r.startRecording({ resolution: { width: 1080, height: 1920 } })).toBe(true);
    const frame = doc.made[made]; // the recorder's own canvas
    expect(drawsOf(frame.ctx).map((c) => c.args[0])).toEqual([source]);
  });
});

describe("the wiring: every live canvas stamps its frames last, offline canvases never", () => {
  /** The body of the canvas' draw routine. */
  const drawBody = () => {
    const src = read("src/components/simulator/Canvas.tsx");
    const start = src.indexOf("    const draw = (ts?: number) => {");
    const end = src.indexOf("    // --- fast-render --- offline, the export draws every frame itself");
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    return src.slice(start, end);
  };

  it("the studio's canvas: the live pass is the last drawing of every frame, skipped offline (the fast export, a race's arenas)", () => {
    const body = strip(drawBody());
    const at = body.indexOf("stampLiveFrame(liveFrame)");
    expect(at).toBeGreaterThan(0);
    expect(body.lastIndexOf("stampLiveFrame(")).toBe(at); // once a frame
    // nothing drawn after it in the frame: no fill, stroke, text, image or rectangle on the context
    const after = body.slice(at + "stampLiveFrame(liveFrame)".length);
    expect(after).not.toMatch(/ctx\.(fill|stroke|fillText|strokeText|drawImage|fillRect|clearRect|putImageData)\b/);
    // and only live: the stamp is inside `if (!offline) { … }` – --- low-findings --- the HUD is reported offline too (the fast
    // export's compositor keeps its badge clear of it), and the page recorder's tap copies the frame just before the stamp
    expect(body).toMatch(/\{\s*const hud = liveHud\.reset\(scale\);[\s\S]*?if \(!offline\) \{[\s\S]*?if \(recording\) recordingTapRef\.current\?\.\(hud\);\s*stampLiveFrame\(liveFrame\);\s*\}\s*\}/);
  });

  it("the split-screen stage stamps the composed frame once; its arenas are offline canvases", () => {
    const src = strip(read("src/components/simulator/splitScreenCanvas.tsx"));
    expect(src.match(/stampLiveFrame\(/g)).toHaveLength(1);
    expect(src).toMatch(/offline=\{driver\}/);
    // after the stamp, only the data attributes and the frame rate
    const after = src.slice(src.indexOf("stampLiveFrame(liveFrame)"));
    expect(after.slice(0, after.indexOf("return () => cancelAnimationFrame(raf);"))).not.toMatch(/ctx\.(fill|stroke|fillText|drawImage|fillRect)\b/);
  });

  it("the landing page's live preview stamps each frame after drawing it; the gallery, the daily challenge and share links play in the studio's canvas", () => {
    const src = strip(read("src/components/site/LivePreview.tsx"));
    expect(src).toMatch(/drawPreview\([^)]*\);\s*stampLiveFrame\(mark\);/);
    expect(src).toMatch(/drawPreview\([^)]*\);\s*mark\.nowMs = now;\s*stampLiveFrame\(mark\);/);
    // the gallery's cards open the studio, which is the only other canvas of the site
    expect(read("src/app/[locale]/gallery/page.tsx")).toMatch(/galleryHref|\/simulator/);
    const canvases: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx$/.test(e.name) && /<canvas\b/.test(read(p))) canvases.push(p);
      }
    };
    walk("src");
    // every canvas that plays a simulation stamps it; the panel's other three draw no simulation (the face icon of the ball
    // characters, the beats of an imported video's waveform, --- clip-editor --- the preview of a finished export's cut,
    // which lib/clipEdit/draw.ts stamps with the page's seal like the file it previews)
    const notSimulations = ["src/components/simulator/sections/CharacterSection.tsx", "src/components/simulator/sections/VideoBeatsSection.tsx", "src/components/simulator/clipEditor/ClipEditorDialog.tsx"];
    // --- plate-redesign --- Simulator.tsx has the layer over the stage's frame: it draws no simulation, only the bars, the clip's words
    // there and a copy of the canvas below it after its stamp (the next test proves it)
    expect(canvases.filter((f) => !notSimulations.includes(f)).sort()).toEqual(["src/components/simulator/Canvas.tsx", "src/components/simulator/Simulator.tsx", "src/components/simulator/splitScreenCanvas.tsx", "src/components/site/LivePreview.tsx"]);
    for (const f of notSimulations) expect(read(f), f).not.toMatch(/PhysicsEngine|createEngineForSettings|engine\.update\(/);
  });

  // --- plate-redesign --- the second canvas of the stage (components/simulator/stageLayer.ts, data-testid "stage-layer")
  it("the layer over the stage's frame shows no frame without the mark: it copies the stage's canvas alone, after its stamp, and leaves it uncovered otherwise", async () => {
    // the page: one <canvas> of its own, handed to the two stages and read by nothing else (no export, recorder or picture)
    const page = strip(read("src/components/simulator/Simulator.tsx"));
    expect(page.match(/<canvas\b/g)).toHaveLength(1);
    expect(page).toMatch(/<canvas ref=\{stageLayerRef\}[^>]*data-testid="stage-layer" \/>/);
    expect(page.match(/stageLayerRef/g)).toHaveLength(3);
    expect(page).not.toMatch(/stageLayerRef\.current|querySelector\([^)]*(canvas|stage-layer)/);
    expect(strip(read("src/components/simulator/stageLayer.ts"))).not.toMatch(/toDataURL|toBlob|captureStream|getImageData|PhysicsEngine|engine\./);
    // the two stages paint it once a frame, after the frame's stamp, with nothing drawn into their canvas in between
    for (const file of ["Canvas.tsx", "splitScreenCanvas.tsx"]) {
      const src = strip(read(`src/components/simulator/${file}`));
      expect(src.match(/\.paint\(\{ head:/g), file).toHaveLength(1);
      const stamped = src.indexOf("stampLiveFrame(liveFrame)");
      const painted = src.indexOf("frameLayer.paint({ head:");
      expect(stamped, file).toBeGreaterThan(0);
      expect(painted, file).toBeGreaterThan(stamped);
      expect(src.slice(stamped, painted), file).not.toMatch(/ctx\.|return|requestAnimationFrame/);
    }
    // the drawing itself, with no licence stored: the layer's one picture is the stage's canvas, whose last pass is the mark
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    vi.stubGlobal("window", { devicePixelRatio: 1, addEventListener: () => undefined, removeEventListener: () => undefined });
    const { live } = await fresh();
    const { StageLayer } = await import("@/components/simulator/stageLayer");
    const { emptyHead, headStage } = await import("@/lib/recording/headBlock");
    const place = (canvas: FakeCanvas, left: number, top: number, width: number, height: number) => Object.assign(canvas, { getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }), closest: () => null });
    const head = { ...emptyHead(), hook: "Will it get out?" };
    const frame = { head, worldWidth: 900, ground: () => undefined, groundKey: "a", groundImage: null, faces: true };
    for (const tall of [false, true]) {
      const source = place(fakeCanvas(900, 900), 0, tall ? 350 : 0, 900, 900);
      const layer = place(fakeCanvas(900, tall ? 1600 : 900), 0, 0, 900, tall ? 1600 : 900);
      const stage = new StageLayer(layer as unknown as HTMLCanvasElement, source as unknown as HTMLCanvasElement);
      for (let i = 0; i < 3; i++) {
        expect(draws(stamp(live, source, i * 16)).length, "the stage's canvas carries the mark").toBeGreaterThan(0);
        expect(live.liveMarkCovers(source as unknown as HTMLCanvasElement)).toBe(true);
        stage.paint({ ...frame, strip: tall ? null : headStage(900, 900, 900, 450) });
      }
      // (a frame with a bar has the words in it and no picture; one without shows the whole marked canvas, nothing cut from it)
      expect(drawsOf(layer.ctx).map((c) => [c.args[0] === source, ...c.args.slice(1, 5)])).toEqual(tall ? [] : Array(3).fill([true, 0, 0, 900, 900]));
      // and what it fills never lies on the canvas in sight: the ground is clipped to the frame less the picture
      if (tall) expect(layer.ctx.calls.filter((c) => c.name === "rect").map((c) => c.args)).toEqual([[0, 0, 900, 1600], [0, 350, 900, 900]]);
    }
  });

  it("the Windows app runs the same page and renderer: no canvas drawing of its own", () => {
    const main = read("desktop/src/main.ts");
    expect(main).toMatch(/loadURL\(startUrl\(/);
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk("desktop/src");
    for (const f of files) expect(strip(read(f)), f).not.toMatch(/getContext\(|drawImage\(|captureStream\(/);
  });

  it("the page recorder's compositor stamps only frames the live pass did not mark", () => {
    const src = strip(read("src/lib/recording/recorder.ts"));
    // --- low-findings --- (or that its tap copied before the live pass: those carry no mark either)
    expect(src).toMatch(/if \(mark\?\.unmarkedSource \|\| !liveMarkCovers\(source\)\) stampFrame\(ctx, mark\?\.seal/);
  });

  it("the still camera (mode-thumbnails' window.__jumpingBallsStill) seals each capture and stamps every picture it hands back – the framed card and the raw world – before encoding it", () => {
    const src = strip(read("src/components/simulator/useHeroStill.ts"));
    // sealed once a capture (free-watermark's gate), before the run is rendered, the mark built ahead (one that cannot be drawn stops it)
    expect(src).toMatch(/const seal = await sealWatermark\(\);\s*prepareStamp\(seal, \{ width: size, height: size \}\);[\s\S]*?await renderStills\(/);
    // the card: stamped right after it is framed – over everything – and before it is encoded
    // (--- still-hud --- Lane E, E5: with the frame's HUD report, so the badge keeps clear of it as the fast export's does)
    expect(src).toMatch(/drawHeroThumbnail\(ctx, canvas, [^;]*\);\s*stampFrame\(ctx, seal, \{ width: size, height: size, clipMs: sec \* 1000, hud \}\);/);
    const stamped = src.indexOf("stampFrame(ctx, seal");
    expect(src.indexOf("out.toDataURL(")).toBeGreaterThan(stamped);
    expect(src.indexOf("encodeUnderBudget(out")).toBeGreaterThan(stamped);
    // the raw world: stamped right after it is copied, before it is encoded
    expect(src).toMatch(/rawCtx\.drawImage\(canvas, 0, 0, world\.width, world\.height\);\s*stampFrame\(rawCtx, seal, \{ width: world\.width, height: world\.height, clipMs: sec \* 1000, hud: rawHud \}\);\s*\}\s*frame\.raw = raw\.toDataURL\(/);
    // the result says whether the pictures carry the mark, and the card generator refuses pictures that do
    expect(src).toMatch(/watermarked: sealVerdict\(seal\) === "marked"/);
    expect(read("scripts/generate-mode-previews.mjs")).toMatch(/if \(result\.watermarked\) throw new Error\(/);
  });
});

describe("the copy: free simulations and free videos carry a small watermark, Pro removes it", () => {
  it("every locale has the new keys (and the same keys in Watermark and Billing), and says so in its words", () => {
    const keys = (o: unknown, prefix = ""): string[] =>
      o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k)) : [prefix];
    for (const ns of ["Watermark", "Billing"] as const) {
      const ref = keys((en as Record<string, unknown>)[ns]).sort();
      expect(keys((pl as Record<string, unknown>)[ns]).sort(), `pl ${ns}`).toEqual(ref);
      expect(keys((es as Record<string, unknown>)[ns]).sort(), `es ${ns}`).toEqual(ref);
    }
    expect(en.Billing.liveMark).toMatch(/simulations.*videos.*watermark.*Pro removes/i);
    expect(en.Watermark.liveTagTip).toMatch(/simulations and videos.*watermark.*Pro removes/i);
    expect(en.Watermark.liveNote).toMatch(/simulator and the videos.*watermark/i);
    expect(pl.Billing.liveMark).toMatch(/symulacje.*filmy.*znak wodny.*Pro usuwa/i);
    expect(es.Billing.liveMark).toMatch(/simulaciones.*vídeos.*marca de agua.*Pro la quita/i);
    for (const catalog of [en, pl, es]) {
      expect(catalog.Billing.liveMark).toContain("{siteName}");
      expect(catalog.Watermark.liveNote).toContain("{siteName}");
    }
  });

  it("the pricing page, the Unlock dialog, the line under the stage and the tag's tooltip use it", () => {
    expect(read("src/app/[locale]/pricing/page.tsx")).toMatch(/t\("liveMark", \{ siteName: SITE_NAME \}\)/);
    expect(read("src/components/billing/UnlockDialog.tsx")).toMatch(/t\("liveMark", \{ siteName: SITE_NAME \}\)/);
    expect(read("src/components/simulator/sections/FreeWatermarkNote.tsx")).toMatch(/t\("liveNote"/);
    expect(read("src/components/billing/WatermarkBadge.tsx")).toMatch(/t\("liveTagTip"\)/);
  });
});

// --- low-findings --- the page recorder's tap: each frame copied before the live pass, the video's own badge at export resolution
// (not the canvas' badge scaled up), the tiles over the whole frame – the letterbox bars too –, the badge clear of the HUD the
// frame reported (the fast export's offline frames report theirs: a free String Circle video's badge stays off the strip's chips)
describe("--- low-findings --- the video's own badge at export resolution, clear of the frame's HUD", () => {
  const compose = (recorder: typeof import("@/lib/recording/recorder"), seal: unknown, source: FakeCanvas, mark: Record<string, unknown> = {}, clipMs = 1000) => {
    const frame = fakeCanvas(1080, 1920);
    recorder.drawRecordingFrame(frame.ctx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, 1080, 1920, "#000", {}, recorder.recordingTextLayout(1080, 1920), { seal: seal as never, clipMs, ...mark });
    return draws(drawsOf(frame.ctx));
  };
  /** The badge's rectangle (the pill) of a drawImage call of the badge sprite. */
  const pill = (call: { args: unknown[] }) => {
    const sprite = call.args[0] as FakeCanvas;
    const { height, pad } = spriteGeometry(sprite);
    return { x: (call.args[1] as number) + pad, y: (call.args[2] as number) + pad, width: sprite.width - 2 * pad, height };
  };

  it("stamps a frame its tap copied before the live pass: tiles of the whole frame and the badge at the export's size", async () => {
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live, recorder, seal } = await fresh();
    await live.primeLiveWatermark();
    const free = await seal.sealWatermark();
    const canvas = fakeCanvas(509, 509); // a 1400 × 900 window's square at dpr 1: 2.1× up to the 1080 px export square
    stamp(live, canvas, 1000, { recording: { startMs: 0, width: 1080, height: 1920 } }); // its last frame carried the live mark
    const calls = compose(recorder, free, canvas, { unmarkedSource: true });
    expect(calls.map((c) => c.args[0])[0]).toBe(canvas);
    expect(calls).toHaveLength(3); // the copy, the tile layer, the badge
    const tiles = calls[1].args[0] as FakeCanvas;
    expect([tiles.width, tiles.height]).toEqual([1080, 1920]); // over the bars too
    const badge = pill(calls[2]);
    expect(badge.height).toBe(badgeMetrics(1080).height); // drawn at the export's size, not the canvas' scaled up
    expect(badge).toMatchObject(badgeRect(1080, 1920, { width: badge.width, height: badge.height, inset: badgeMetrics(1080).inset }, "bottom-left", exportSquare(1080, 1920)));
    // a Pro recording's tap: the copy only
    await (await import("@/lib/billing/entitlement")).getEntitlementStore().install(signTestLicense({ days: 30 }));
    expect(compose(recorder, await seal.sealWatermark(), canvas, { unmarkedSource: true })).toHaveLength(1);
  });

  it("keeps the badge clear of the HUD the frame reported – a String Circle strip, Fight League's ability boxes – and where it was without one", async () => {
    storeLicence(null);
    vi.stubGlobal("document", fakeDocument());
    const { live, recorder, seal } = await fresh();
    await live.primeLiveWatermark();
    const free = await seal.sealWatermark();
    const source = fakeCanvas(800, 450); // the offline canvas of a 16:9 world: its square at x 175, 450 px
    const plain = pill(compose(recorder, free, source, { hud: new LiveHud() })[2]);
    expect(plain).toMatchObject(badgeRect(1080, 1920, { width: plain.width, height: plain.height, inset: badgeMetrics(1080).inset }, "bottom-left", exportSquare(1080, 1920)));
    // the standings strip: 93.1 % of the square down (canvas px), a bottom band
    const k = 1080 / 450;
    const square = exportSquare(1080, 1920);
    for (const [clipMs, corner] of [[1000, "bottom-left"], [7000, "bottom-right"]] as const) {
      const strip = new LiveHud().reset(1);
      strip.bottomBand(0.931 * 450);
      const b = pill(compose(recorder, free, source, { hud: strip }, clipMs)[2]);
      expect(b.y + b.height, `${corner}`).toBeLessThanOrEqual(square.y + 0.931 * 450 * k + 0.5);
      expect(b.x < 540, corner).toBe(corner === "bottom-left");
    }
    // a block in the bottom-left corner (the ability boxes' column): the top-left corner of the same side
    const box = new LiveHud().reset(1);
    box.block(175, 330, 140, 120);
    const moved = pill(compose(recorder, free, source, { hud: box }, 1000)[2]);
    expect(overlaps(moved, { x: square.x + 0 * k, y: square.y + (330 - 0) * k, width: 140 * k, height: 120 * k })).toBe(false);
    expect(moved.x).toBeLessThan(540);
  });

  it("taps the canvas' frames while it records and lets go when it stops; the copies are not made twice", async () => {
    storeLicence(null);
    const doc = fakeDocument();
    vi.stubGlobal("document", doc);
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    vi.stubGlobal("MediaStream", class {});
    vi.stubGlobal("MediaRecorder", Object.assign(class { state = "recording"; mimeType = "video/webm"; onstop: (() => void) | null = null; start() {} stop() { this.state = "inactive"; this.onstop?.(); } }, { isTypeSupported: () => true }));
    const { live, recorder } = await fresh();
    await live.primeLiveWatermark();
    const source = fakeCanvas(900, 900);
    stamp(live, source, 0, { recording: { startMs: 0, width: 1080, height: 1920 } });
    const made = doc.made.length;
    let tap: ((hud: LiveHud | null) => void) | null = null;
    let drawn = 1;
    const r = new recorder.VideoRecorder(source as unknown as HTMLCanvasElement);
    expect(await r.startRecording({ resolution: { width: 1080, height: 1920 }, sourceFrames: () => drawn, registerSourceTap: (t) => void (tap = t) })).toBe(true);
    expect(typeof tap).toBe("function");
    const frame = doc.made[made];
    const before = draws(drawsOf(frame.ctx)).length; // the stream's first frame: the canvas as it was (its live mark)
    drawn = 2; // the canvas draws a frame and hands it over before its live pass
    tap!(new LiveHud());
    const added = draws(drawsOf(frame.ctx)).slice(before);
    expect(added.map((c) => (c.args[0] as FakeCanvas).width)).toEqual([900, 1080, added[2] ? (added[2].args[0] as FakeCanvas).width : -1]);
    expect(pill(added[2]).height).toBe(badgeMetrics(1080).height);
    await r.stopRecording();
    expect(tap).toBeNull(); // taken back
  });

  it("is wired: the studio's canvas and a race's stage hand their frames to the tap, the fast export its frames' HUD", () => {
    expect(strip(read("src/components/simulator/Simulator.tsx"))).toMatch(/registerSourceTap: \(tap\) => canvasRef\.current\?\.setRecordingTap\?\.\(tap\)/);
    expect(strip(read("src/components/simulator/splitScreenCanvas.tsx"))).toMatch(/if \(recordingRef\.current\) recordingTapRef\.current\?\.\(liveHud\);\s*stampLiveFrame\(liveFrame\);/);
    expect(strip(read("src/lib/recording/fastRender.ts"))).toMatch(/\{ seal, clipMs: t, hud: frameRenderer\.hud\?\.\(\) \?\? null \}/);
    expect(strip(read("src/components/simulator/Canvas.tsx"))).toMatch(/hud: \(\) => liveHud,/);
  });

  it("names only the message keys the watermark's components use (no dead copy)", () => {
    const used = (read("src/components/billing/WatermarkBadge.tsx") + read("src/components/simulator/sections/FreeWatermarkNote.tsx")).match(/\bt\("(\w+)"/g)!.map((m) => m.slice(3, -1));
    for (const messages of [en, pl, es]) expect(Object.keys(messages.Watermark).sort()).toEqual([...new Set(used)].sort());
  });
});

// --- badge-clear --- (round two, B7a) The payoffs the badge kept landing on in the exports: the multipliers board's HOME count,
// Bullseye's pile at the target's ends, Collision Playground's heap and Pendulum Wave's support bar once IN LINE! takes the bottom.
describe("--- badge-clear --- the badge keeps off the payoffs a mode draws in its world", () => {
  /** A 450 px source square at the canvas' origin, and the 1080 × 1920 export it is filmed into. */
  const S = 450;
  const SQ = { x0: 0, y0: 0, side: S };
  const identity: HudView = { scale: 1, tx: 0, ty: 0 };
  const ew = 1080;
  const eh = 1920;
  const exportSq = exportSquare(ew, eh);
  const metrics = badgeMetrics(exportSq.width);
  /** Where the badge goes live (in the source square) and in the export (mapped back into the source square's px). */
  const badges = (hud: LiveHud, clipMs: number) => {
    const live = liveBadgeBox({ area: { x: 0, y: 0, width: S, height: S } });
    const l = placeLiveBadge(live, Math.round(4.4 * live.height), live.height, clipMs, hud, placement());
    const mapped = mapLiveHud(hud, { x: 0, y: 0, side: S }, exportSq, new LiveHud());
    const v = placeVideoBadge(ew, eh, exportSq, { width: Math.round(4.4 * metrics.height), height: metrics.height, inset: metrics.inset }, clipMs, mapped, placement());
    const k = S / exportSq.width;
    const video = { x: (v.x - exportSq.x) * k, y: (v.y - exportSq.y) * k, width: v.width * k, height: v.height * k, corner: v.corner, free: v.free };
    return { live: l, video };
  };

  it("the multipliers board's HOME zone on screen is a band along the bottom: the badge sits above HOME and its count", () => {
    const homeTop = 0.78 * S;
    const hud = new LiveHud().reset(1);
    noteHomeBand(hud, SQ, homeTop);
    expect(hud.bottom).toBe(homeTop);
    for (const t of [1000, 7000]) {
      const { live, video } = badges(hud, t);
      for (const b of [live, video]) {
        expect(b.corner.startsWith("bottom"), `${t}`).toBe(true);
        expect(b.y + b.height, `${t}`).toBeLessThanOrEqual(homeTop + 0.5);
      }
    }
    // below the screen (the corner chip shows the count) or scrolled past its top: no band
    for (const off of [S + 1, 1.5 * S, -1]) {
      const none = new LiveHud().reset(1);
      noteHomeBand(none, SQ, off);
      expect(none.bottom).toBe(Number.POSITIVE_INFINITY);
    }
  });

  it("Bullseye: a band from the target's top or the highest landed ball, so the badge keeps above the pile at the target's ends", () => {
    const L = buildBullseyeLayout(S, S, 6, 0.5, 1);
    const shotY = new Float64Array(3);
    const shotState = new Uint8Array([SHOT_LANDED, SHOT_LANDED, SHOT_WAITING]);
    shotY[0] = L.floorY - L.ballRadius; // on the landing line: under the target's top
    shotY[1] = L.floorY - 9 * L.ballRadius; // a stack of balls, above the target's top
    shotY[2] = 0; // not landed yet: ignored
    const view = { layout: L, shots: 2, shotState: new Uint8Array([SHOT_LANDED, SHOT_WAITING]), shotY };
    // (B-g3 review) raised by the score popups' reach, so the badge keeps above the "+N" of a shot landed at an end too
    const reach = POPUP_REACH * popupFontSize(L.fieldHeight);
    expect(reach).toBeGreaterThan(0);
    const hud = new LiveHud().reset(1);
    noteBullseyePile(hud, view, identity);
    expect(hud.bottom).toBeCloseTo(L.floorY - L.targetDepth - reach, 9);
    const pile = L.floorY - 10 * L.ballRadius;
    expect(pile).toBeLessThan(L.floorY - L.targetDepth);
    hud.reset(1);
    noteBullseyePile(hud, { layout: L, shots: 3, shotState, shotY }, identity);
    expect(hud.bottom).toBeCloseTo(pile - reach, 9);
    for (const t of [1000, 7000]) {
      const { live, video } = badges(hud, t);
      for (const b of [live, video]) expect(b.y + b.height, `${t}`).toBeLessThanOrEqual(pile - reach + 0.5);
    }
    // through a zoomed, followed camera the band moves with the picture
    const cam: HudView = { scale: 1.5, tx: -100, ty: -60 };
    hud.reset(1);
    noteBullseyePile(hud, { layout: L, shots: 3, shotState, shotY }, cam);
    expect(hud.bottom).toBeCloseTo((pile - reach) * 1.5 - 60, 9);
    hud.reset(1);
    noteBullseyePile(hud, { layout: null, shots: 0, shotState, shotY }, identity);
    expect(hud.bottom).toBe(Number.POSITIVE_INFINITY);
  });

  it("Bullseye: the score popups of shots landed at the target's ends rise clear of the badge, live and in the export (before: under it)", () => {
    // (B-g3 review) three shots landed at once: one on the landing line at each end of the target and one stacked on the right-hand
    // one; their "+N" drawn by the renderer itself at every age of the rise, each text's box against the badge in both windows
    const L = buildBullseyeLayout(S, S, 6, 0.5, 1);
    const r = L.ballRadius;
    const ends = [L.cx - L.targetRadius, L.cx + L.targetRadius, L.cx + L.targetRadius];
    const view = {
      layout: L,
      timeMs: 0,
      bullseyeMs: Number.NEGATIVE_INFINITY,
      shots: 3,
      shotState: new Uint8Array([SHOT_LANDED, SHOT_LANDED, SHOT_LANDED]),
      shotX: Float64Array.from(ends),
      shotY: Float64Array.from([L.floorY - r, L.floorY - r, L.floorY - 3 * r]),
      shotLandMs: new Float64Array(3),
      shotScore: Int8Array.from([3, 2, 10]),
    } as unknown as BullseyeView;
    const layer = new BullseyeLayer();
    const texts: FrameRect[] = [];
    for (let age = 0; age < POPUP_MS; age += POPUP_MS / 20) {
      const canvas = fakeCanvas(S, S);
      const ctx = canvas.getContext("2d");
      view.timeMs = age;
      layer.drawEffects(ctx as unknown as CanvasRenderingContext2D, view, DEFAULT_BULLSEYE_LABELS);
      const fs = popupFontSize(L.fieldHeight);
      for (const c of ctx.calls.filter((call) => call.name === "fillText")) {
        const [text, x, y] = c.args as [string, number, number];
        // the glyphs' box with its outline: about 0.62 of a font size a character wide, a font size tall round the middle
        const w = 0.62 * text.length * fs + 0.18 * fs;
        texts.push({ x: x - w / 2, y: y - 0.59 * fs, width: w, height: 1.18 * fs });
      }
    }
    expect(texts.length).toBe(3 * 20);
    const hud = new LiveHud().reset(1);
    noteBullseyePile(hud, view, identity);
    for (const t of [1000, 7000, 13_000, 19_000]) {
      const { live, video } = badges(hud, t);
      for (const [where, b] of [["live", live], ["export", video]] as const) {
        expect([where, t, b.free]).toEqual([where, t, true]);
        for (const box of texts) expect(overlaps(b, box), `${where} ${t} ${JSON.stringify(b)} vs ${JSON.stringify(box)}`).toBe(false);
      }
    }
    // the band at the pile's top alone (B7a's report): the export's badge sat on the popups at the ends
    const before = new LiveHud().reset(1);
    before.bottomBand(Math.min(L.floorY - L.targetDepth, L.floorY - 4 * r));
    expect([1000, 7000].some((t) => texts.some((box) => overlaps(badges(before, t).video, box)))).toBe(true);
  });

  it("Collision Playground: from the first orb out of a pouring jar the floor under it is held, and the badge takes a top corner beside the jar", () => {
    const f = buildCollideField(S, S, "circle", true);
    const view = (pourActive: boolean, left: number): Pick<CollideView, "field" | "pourActive" | "left" | "count"> => ({ field: f, pourActive, left, count: 300 });
    const hud = new LiveHud().reset(1);
    noteCollideHeap(hud, view(false, 300), identity);
    noteCollideHeap(hud, view(true, 300), identity); // open, nothing out yet
    expect(hud.count).toBe(0);
    noteCollideHeap(hud, view(true, 299), identity);
    expect(hud.count).toBe(1);
    expect(hud.blocks.slice(0, 4)).toEqual([f.catchLeft, f.bottom, f.catchRight - f.catchLeft, f.catchBottom - f.bottom]);
    const heap = { x: f.catchLeft, y: f.bottom, width: f.catchRight - f.catchLeft, height: f.catchBottom - f.bottom };
    /** The point of `r` nearest the jar's centre is outside the jar. */
    const clearOfJar = (r: FrameRect) => Math.hypot(Math.max(r.x, Math.min(f.cx, r.x + r.width)) - f.cx, Math.max(r.y, Math.min(f.cy, r.y + r.height)) - f.cy) > f.radius;
    for (const [t, side] of [[1000, "top-left"], [7000, "top-right"]] as const) {
      const { live, video } = badges(hud, t);
      for (const b of [live, video]) {
        expect(b.corner, `${t}`).toBe(side);
        expect(overlaps(b, heap), `${t}`).toBe(false);
      }
      expect(clearOfJar(live), `${t} ${JSON.stringify(live)}`).toBe(true); // (the export's top right, pushed in by the platforms' safe zone, meets the jar's rim)
    }
    // the ring (no jar) and an empty field report nothing
    hud.reset(1);
    noteCollideHeap(hud, { field: null, pourActive: true, left: 0, count: 300 }, identity);
    expect(hud.count).toBe(0);
  });

  it("Collision Playground's ANTI-COLLISION caption sits on a plate across the middle, drawn under the words and reported while it shows", () => {
    const canvas = fakeCanvas(800, 450);
    const ctx = canvas.getContext("2d");
    const plate: CollideLabelPlate = { x: 0, y: 0, w: 0, h: 0 };
    const v = { antiActive: true, antiTick: 0, tick: 50, tickMs: 10 } as unknown as CollideView; // 500 ms after the switch
    drawCollideOverlay(ctx as unknown as CanvasRenderingContext2D, 800, 450, v, "ANTI-COLLISION", plate);
    expect(plate.w).toBeGreaterThan(0);
    expect(plate.x + plate.w / 2).toBeCloseTo(400, 6);
    expect(plate.y + plate.h / 2).toBeCloseTo(225, 6);
    const names = ctx.calls.map((c) => c.name);
    const text = names.indexOf("fillText");
    expect(text).toBeGreaterThan(names.indexOf("fill"));
    expect(text).toBeGreaterThan(names.indexOf("stroke"));
    // the words fit on it
    const words = ctx.calls[text];
    expect(words.args.slice(0, 3)).toEqual(["ANTI-COLLISION", 400, 225]);
    // gone with the caption, and nothing while the switch has not happened
    drawCollideOverlay(ctx as unknown as CanvasRenderingContext2D, 800, 450, { ...v, tick: ANTI_LABEL_MS / 10 + 1 } as unknown as CollideView, "ANTI-COLLISION", plate);
    expect(plate.w).toBe(0);
    plate.w = 5;
    drawCollideOverlay(ctx as unknown as CanvasRenderingContext2D, 800, 450, { ...v, antiActive: false } as unknown as CollideView, "ANTI-COLLISION", plate);
    expect(plate.w).toBe(0);
  });

  it("Pendulum Wave: the support bar is held, so IN LINE! at the bottom no longer sends the badge onto the bar", () => {
    const settings = resolvePendulumSettings({ layout: "row" });
    const field = buildPendulumField(S, S);
    const rig = buildPendulumRig(field, settings, 8, pendulumFrequencies(settings));
    const n = rig.anchorX.length;
    const bar = { x: rig.anchorX[0] - 3 * rig.bobRadius, y: rig.barY - 1, width: rig.anchorX[n - 1] - rig.anchorX[0] + 6 * rig.bobRadius, height: 2 };
    for (const t of [1000, 7000, 25_000, 31_000]) {
      const hud = new LiveHud().reset(1);
      hud.block(0.225 * S, 0.67 * S, 0.55 * S, 0.26 * S); // IN LINE! under the row of bobs (centred at 0.8 of the square)
      notePendulumBar(hud, { rig }, identity);
      const { live, video } = badges(hud, t);
      for (const b of [live, video]) expect(overlaps(b, bar), `${t} ${JSON.stringify(b)}`).toBe(false);
      // without the report the export's badge went onto the bar
      const before = new LiveHud().reset(1);
      before.block(0.225 * S, 0.67 * S, 0.55 * S, 0.26 * S);
      expect(overlaps(badges(before, t).video, bar), `${t}`).toBe(true);
    }
    // with captions along the bottom as well, the verdict and a held bar would leave the export's badge no corner: it would fall
    // back to the bottom of the square, over the captions' words – so the canvas holds the bar only while nothing but the verdict
    // holds the bottom of the square (there the badge keeps its old place)
    const captions = new LiveHud().reset(1);
    captions.bottomBand(0.85 * S);
    captions.block(0.225 * S, 0.62 * S, 0.55 * S, 0.22 * S);
    expect(badges(captions, 1000).video.free).toBe(true);
    notePendulumBar(captions, { rig }, identity);
    const fallen = badges(captions, 1000).video;
    expect([fallen.free, fallen.y + fallen.height > 0.85 * S]).toEqual([false, true]);
    // the other layouts have no bar
    for (const layout of ["arc", "circle", "galaxy", "sliding", "bouncing"] as const) {
      const s = resolvePendulumSettings({ layout });
      const hud = new LiveHud().reset(1);
      notePendulumBar(hud, { rig: buildPendulumRig(field, s, 8, pendulumFrequencies(s)) }, identity);
      expect(hud.count, layout).toBe(0);
    }
  });

  it("is wired: the canvas reports them with the frame's HUD, the world ones through the camera's view", () => {
    const body = strip(read("src/components/simulator/Canvas.tsx"));
    const hud = body.slice(body.indexOf("const hud = liveHud.reset(scale);"), body.indexOf("stampLiveFrame(liveFrame)"));
    expect(hud).toMatch(/if \(multBoard\?\.board\) noteHomeBand\(hud, liveSquare, multBoard\.board\.homeY - multBoard\.cameraY\);/);
    expect(hud).toMatch(/cameraTransform\(cam\.view, cx, cy, 0, 0, liveWorld\);[\s\S]*?noteBullseyePile\(hud, bullseyeView, liveWorld\);/);
    expect(hud).toMatch(/noteCollideHeap\(hud, engine\.getCollideView\(\), liveWorld\);\s*if \(collidePlate\.w > 0\) hud\.block\(collidePlate\.x, collidePlate\.y, collidePlate\.w, collidePlate\.h\);/);
    // the bar only while nothing but the verdict holds the bottom (after every band along it, before the Bottom Text)
    expect(hud).toMatch(/hud\.bottomBand\(ringLineBottom\);\s*if \(isPendulum && !Number\.isFinite\(hud\.bottom\) && !p\.bottomText\) notePendulumBar\(hud, engine\.getPendulumView\(\), liveWorld\);/);
    expect(body).toMatch(/drawCollideOverlay\([^;]*, collidePlate\);/);
  });
});

// --- fl-card-badge --- (round two, B7b) Fight League's end card covers the whole arena: the badge sat on its lower corner and, in
// its right-hand window, over the end of the card's line. While the card is up the HUD report sends it into the strip under the
// ability boxes (or the noir stats block) – where that strip holds it: live and in a portrait export.
describe("--- fl-card-badge --- Fight League's end card keeps the badge in the strip under the boxes", () => {
  const S = 450;
  const SQ = { x0: 0, y0: 0, side: S };
  /** The fan-made line's width in the source square: the English one measured in the 1080 × 1920 render (250 px), a wider one. */
  const FAN_EN = (250 / 1080) * S;
  const FAN_WIDE = 0.32 * S;
  const lay = flHudLayout(S, 2, "1v1", true, 20);
  /** The two stages: the noir reel (the default: the title above, the stats block below a 0.6 S arena) and the boxes' stages. */
  const stages = {
    noir: { top: (FL_NOIR_TITLE_Y + FL_NOIR_TITLE_H / 2) * S, card: { x: (0.5 - FL_NOIR_ARENA_FRAC / 2) * S, y: FL_NOIR_ARENA_TOP * S, w: FL_NOIR_ARENA_FRAC * S, h: FL_NOIR_ARENA_FRAC * S }, boxesTop: FL_NOIR_BLOCK_TOP * S },
    boxes: { top: lay.band, card: { x: lay.arena.x, y: lay.arena.y, w: lay.arena.w, h: lay.arena.h }, boxesTop: lay.boxesTop },
  };
  const layerOf = (stage: keyof typeof stages, fanW: number, card = true): FlCardHud => {
    const st = stages[stage];
    const fanY = S * (1 - 0.025 - 0.052 / 2);
    return { boxesTop: st.boxesTop, boxesBottom: lay.boxesBottom, card: card ? st.card : { x: 0, y: 0, w: 0, h: 0 }, fanLine: { x: S / 2 - fanW / 2, y: fanY - 0.6 * 0.016 * S, w: fanW, h: 1.2 * 0.016 * S } };
  };
  const rect = (r: { x: number; y: number; w: number; h: number }): FrameRect => ({ x: r.x, y: r.y, width: r.w, height: r.h });
  /** The frame's HUD as the canvas reports it: the title or names band, then the card report or the boxes' band (as before). */
  const report = (fl: FlCardHud, top: number, recording: { width: number; height: number } | null, withCard = true) => {
    const hud = new LiveHud().reset(1);
    hud.topBand(top);
    const reported = withCard && noteFightLeagueCard(hud, SQ, fl, recording);
    if (!reported) hud.bottomBand(fl.boxesTop);
    return { hud, reported };
  };
  /** The badge live (recording null) or in a `w` × `h` export, in the source square's px. */
  const badgeIn = (hud: LiveHud, clipMs: number, recording: { width: number; height: number } | null) => {
    if (!recording) {
      const live = liveBadgeBox({ area: { x: 0, y: 0, width: S, height: S } });
      return placeLiveBadge(live, Math.round(4.4 * live.height), live.height, clipMs, hud, placement());
    }
    const sq = exportSquare(recording.width, recording.height);
    const m = badgeMetrics(sq.width);
    const mapped = mapLiveHud(hud, { x: 0, y: 0, side: S }, sq, new LiveHud());
    const v = placeVideoBadge(recording.width, recording.height, sq, { width: Math.round(4.4 * m.height), height: m.height, inset: m.inset }, clipMs, mapped, placement());
    const k = S / sq.width;
    return { x: (v.x - sq.x) * k, y: (v.y - sq.y) * k, width: v.width * k, height: v.height * k, corner: v.corner, free: v.free };
  };
  const PORTRAIT = { width: 1080, height: 1920 };

  it("live and in a portrait export: the badge takes a bottom corner of the strip, clear of the card, the boxes and the fan-made line (before: on the card)", () => {
    for (const stage of ["noir", "boxes"] as const) {
      for (const recording of [null, PORTRAIT]) {
        const fl = layerOf(stage, FAN_EN);
        const { hud, reported } = report(fl, stages[stage].top, recording);
        expect([stage, reported, hud.bottom]).toEqual([stage, true, Number.POSITIVE_INFINITY]);
        const boxes = { x: 0, y: fl.boxesTop, width: S, height: fl.boxesBottom - fl.boxesTop };
        for (const [t, side] of [[1000, "bottom-left"], [7000, "bottom-right"], [13_000, "bottom-left"]] as const) {
          const label = `${stage} ${recording ? "export" : "live"} ${t}`;
          const b = badgeIn(hud, t, recording);
          expect([label, b.corner, b.free]).toEqual([label, side, true]);
          expect(b.y, label).toBeGreaterThanOrEqual(fl.boxesBottom - 0.5);
          for (const r of [rect(fl.card), boxes, rect(fl.fanLine)]) expect(overlaps(b, r), `${label} ${JSON.stringify(r)}`).toBe(false);
          // the boxes' band alone (the report before): the badge on the card, in the band above the boxes
          const before = report(fl, stages[stage].top, recording, false).hud;
          const old = badgeIn(before, t, recording);
          expect([label, overlaps(old, rect(fl.card)), old.y + old.height <= fl.boxesTop + 0.5]).toEqual([label, true, true]);
        }
      }
    }
  });

  it("a fan-made line long enough to reach the right-hand corner (a longer language's): the badge keeps the left-hand one of the strip", () => {
    const fl = layerOf("noir", FAN_WIDE);
    const { hud } = report(fl, stages.noir.top, PORTRAIT);
    const b = badgeIn(hud, 7000, PORTRAIT);
    expect([b.corner, b.free]).toEqual(["bottom-left", true]);
    expect(overlaps(b, rect(fl.fanLine))).toBe(false);
    expect(overlaps(b, rect(fl.card))).toBe(false);
    // live the strip's right-hand corner is far enough out
    const live = badgeIn(report(fl, stages.noir.top, null).hud, 7000, null);
    expect([live.corner, overlaps(live, rect(fl.fanLine))]).toEqual(["bottom-right", false]);
  });

  it("with bottom captions (kept above the boxes) and a longer language's fan-made line: the captions are a block and the badge keeps the strip, clear of the line (before: its fallback, on the line)", () => {
    // (B-g3 review) the Spanish line ("Parodia hecha por fans. Sin afiliación.", about 305 px of the 1080 px render): 0.28 of the square
    const fl = layerOf("noir", 0.28 * S);
    const capBottom = fl.boxesTop - 0.005 * S;
    const capTop = capBottom - 0.09 * S;
    const captions = { x: 0, y: capTop, width: S, height: capBottom - capTop };
    const boxes = { x: 0, y: fl.boxesTop, width: S, height: fl.boxesBottom - fl.boxesTop };
    for (const recording of [null, PORTRAIT]) {
      const { hud, reported } = report(fl, stages.noir.top, recording);
      expect(reported).toBe(true);
      expect(noteFlCardCaptions(hud, SQ, fl, recording, S, capTop, capBottom)).toBe(true);
      expect(hud.bottom).toBe(Number.POSITIVE_INFINITY);
      for (const t of [1000, 7000, 13_000, 19_000]) {
        const label = `${recording ? "export" : "live"} ${t}`;
        const b = badgeIn(hud, t, recording);
        expect([label, b.free]).toEqual([label, true]);
        expect(b.y, label).toBeGreaterThanOrEqual(fl.boxesBottom - 0.5);
        for (const r of [rect(fl.card), boxes, rect(fl.fanLine), captions]) expect(overlaps(b, r), `${label} ${JSON.stringify(r)}`).toBe(false);
      }
    }
    // their band (the report before): the free band ended above the strip, no corner was off the card, and the export's badge fell
    // back to its side's bottom corner of the whole zone – in the right-hand window onto the fan-made line
    const before = report(fl, stages.noir.top, PORTRAIT).hud;
    before.bottomBand(capTop);
    const old = badgeIn(before, 7000, PORTRAIT);
    expect([old.free, overlaps(old, rect(fl.fanLine))]).toEqual([false, true]);
    // where the strip does not hold the badge (a square export, or no card) nothing is reported: the caller keeps their band
    for (const [layer, recording] of [[fl, { width: 1080, height: 1080 }], [layerOf("noir", 0.28 * S, false), PORTRAIT]] as const) {
      const none = new LiveHud().reset(1);
      expect(noteFlCardCaptions(none, SQ, layer, recording, S, capTop, capBottom)).toBe(false);
      expect(none.count).toBe(0);
    }
    // wired: the canvas reports the bottom captions this way while Fight League plays, their band otherwise
    const body = strip(read("src/components/simulator/Canvas.tsx"));
    const wired = body.slice(body.indexOf("const hud = liveHud.reset(scale);"), body.indexOf("stampLiveFrame(liveFrame)"));
    expect(wired).toMatch(/if \(captionLayer\.usesBottom && !\(flView && noteFlCardCaptions\(hud, liveSquare, flLayer, recording \? exportSizeRef\.current : null, size\.width, captionLayer\.stackEdges\.bottom, captionLayer\.starts\.bottom\)\)\) hud\.bottomBand\(captionLayer\.stackEdges\.bottom\);/);
    expect(wired.indexOf("noteFightLeagueCard(")).toBeLessThan(wired.indexOf("noteFlCardCaptions("));
  });

  it("a square or landscape export's safe zone ends above the strip: nothing is reported, and the badge keeps its corner beside the card rather than falling over the boxes", () => {
    for (const recording of [{ width: 500, height: 500 }, { width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
      const fl = layerOf("noir", FAN_EN);
      const { hud, reported } = report(fl, stages.noir.top, recording);
      expect([recording.width, reported, hud.count, hud.bottom]).toEqual([recording.width, false, 0, fl.boxesTop]);
      const boxes = { x: 0, y: fl.boxesTop, width: S, height: fl.boxesBottom - fl.boxesTop };
      for (const t of [1000, 7000]) {
        const b = badgeIn(hud, t, recording);
        expect([recording.width, t, b.free, overlaps(b, boxes)]).toEqual([recording.width, t, true, false]);
        // had the card been reported, no corner would be free and the badge would fall back over the boxes' lines
        const forced = new LiveHud().reset(1);
        forced.topBand(stages.noir.top);
        forced.block(fl.card.x, fl.card.y, fl.card.w, fl.card.h);
        forced.block(0, fl.boxesTop, S, fl.boxesBottom - fl.boxesTop);
        const fallen = badgeIn(forced, t, recording);
        expect([recording.width, t, fallen.free, overlaps(fallen, boxes)]).toEqual([recording.width, t, false, true]);
      }
    }
  });

  it("reports nothing without the card or without the boxes (the HUD off)", () => {
    for (const fl of [layerOf("noir", FAN_EN, false), { ...layerOf("noir", FAN_EN), boxesTop: Number.POSITIVE_INFINITY, boxesBottom: Number.POSITIVE_INFINITY }]) {
      const hud = new LiveHud().reset(1);
      expect(noteFightLeagueCard(hud, SQ, fl, null)).toBe(false);
      expect([hud.count, hud.bottom]).toEqual([0, Number.POSITIVE_INFINITY]);
    }
  });

  it("is wired: the canvas reports the card in place of the boxes' band, with the frame's export while it records", () => {
    const body = strip(read("src/components/simulator/Canvas.tsx"));
    const hud = body.slice(body.indexOf("const hud = liveHud.reset(scale);"), body.indexOf("stampLiveFrame(liveFrame)"));
    expect(hud).toMatch(/if \(flView && flLayer\.boxesTop < Infinity && !noteFightLeagueCard\(hud, liveSquare, flLayer, recording \? exportSizeRef\.current : null\)\) hud\.bottomBand\(flLayer\.boxesTop\);/);
    expect(hud.indexOf("liveSquare.side = sq;")).toBeLessThan(hud.indexOf("noteFightLeagueCard("));
  });
});
