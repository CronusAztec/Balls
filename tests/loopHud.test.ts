import { afterEach, describe, expect, it, vi } from "vitest";
import { LOOP_HUD_MARGIN_MODES, LOOP_HUD_AMBER, LOOP_HUD_COUNTER_Y, LOOP_HUD_GREY_LIGHT, LOOP_HUD_MODE_TEXT, LOOP_HUD_TITLE_Y, LIVE_HUD_MIN_SIZE, drawLoopHud, hudCounterText, hudText, isLightColor, loopHudRoom, subtitleLines, withHudPicture, loopHudBands, loopHudCount, loopHudFrame, loopHudLayout, loopHudLiveLayout, loopHudRects } from "@/lib/loop/hud";
import { badgeMetrics, badgeRect, exportSquare, intersect } from "@/lib/watermark/layout";
import { loopHudMessageKey } from "@/lib/loop/hud"; // --- ellipse-foci ---
import { LiveHud, liveBadgeBox, mapLiveHud, placeLiveBadge, placeVideoBadge, type LivePlacement } from "@/lib/watermark/liveLayout";
import { emptyEdgeTextLines, exportEdgeTextLines } from "@/lib/captions";
import { noteEdgeText } from "@/components/simulator/liveMarkHud";
import { MODE_IDS } from "@/lib/physics/types";
import { RESOLUTIONS, resolutionToSize } from "@/lib/settings";
import { drawRecordingFrame, recordingTextLayout } from "@/lib/recording/recorder";
import { fakeCanvas, fakeDocument } from "./fakeCanvas";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- loop-foundation --- The loop HUD (lib/loop/hud.ts): a bold lowercase title at ~16 % of the frame, a grey subtitle under a
 * rule, one amber counter (grey on a light page) at ~85 %, drawn into the export frame by the compositor – clear of the
 * watermark's badge at every export size.
 */

/** A 2D context that keeps what was written and in which colour and font. */
function recordingContext() {
  const texts: { text: string; x: number; y: number; fill: unknown; font: string }[] = [];
  const lines: { from: [number, number]; to: [number, number]; stroke: unknown }[] = [];
  let pending: [number, number] | null = null;
  const ctx = {
    font: "10px sans-serif",
    fillStyle: "#000" as unknown,
    strokeStyle: "#000" as unknown,
    lineWidth: 1,
    textAlign: "start",
    textBaseline: "alphabetic",
    shadowColor: "",
    shadowBlur: 0,
    globalAlpha: 1,
    save() {},
    restore() {},
    beginPath() {},
    moveTo(x: number, y: number) {
      pending = [x, y];
    },
    lineTo(x: number, y: number) {
      if (pending) lines.push({ from: pending, to: [x, y], stroke: ctx.strokeStyle });
    },
    stroke() {},
    measureText(text: string) {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 10);
      return { width: 0.6 * size * text.length };
    },
    fillText(text: string, x: number, y: number) {
      texts.push({ text, x, y, fill: ctx.fillStyle, font: ctx.font });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts, lines };
}

afterEach(() => vi.unstubAllGlobals());

describe("loop HUD: layout", () => {
  it("puts the title at 16 % of the frame and the counter at about 85 % (just above the watermark's badge where it would meet it)", () => {
    for (const [w, h] of [[1080, 1920], [1080, 1080], [1920, 1080], [500, 500]]) {
      const l = loopHudLayout(w, h);
      expect(l.titleY).toBeCloseTo(LOOP_HUD_TITLE_Y * h, 9);
      if (h > w) expect(l.counterY).toBeCloseTo(LOOP_HUD_COUNTER_Y * h, 9);
      expect(l.counterY / h).toBeGreaterThan(0.8);
      expect(l.counterY / h).toBeLessThanOrEqual(LOOP_HUD_COUNTER_Y);
      expect(l.titleSize).toBeGreaterThan(l.counterSize);
      expect(l.counterSize).toBeGreaterThan(l.subtitleSize);
      expect(l.subtitleY).toBeGreaterThan(l.ruleY);
      expect(l.ruleY).toBeGreaterThan(l.titleY);
      expect(l.maxWidth).toBeLessThan(w);
    }
    expect([LOOP_HUD_TITLE_Y, LOOP_HUD_COUNTER_Y]).toEqual([0.16, 0.85]);
  });

  it("sits in the bars above and below the arena's square of a portrait frame", () => {
    const [w, h] = [1080, 1920];
    const square = exportSquare(w, h);
    const l = loopHudLayout(w, h);
    expect(l.titleY + 0.6 * l.titleSize).toBeLessThan(square.y);
    expect(l.subtitleY + 0.6 * l.subtitleSize).toBeLessThan(square.y);
    expect(l.counterY - 0.6 * l.counterSize).toBeGreaterThan(square.y + square.height);
  });

  it("keeps clear of the watermark's badge in both corners at every export size", () => {
    for (const res of RESOLUTIONS) {
      const { width, height } = resolutionToSize(res);
      const square = exportSquare(width, height);
      const metrics = badgeMetrics(square.width);
      const badge = { width: Math.round(0.42 * square.width), height: metrics.height, inset: metrics.inset }; // a long domain: the widest badge
      const rects = loopHudRects(loopHudLayout(width, height), width, true);
      for (const corner of ["bottom-left", "bottom-right"] as const) {
        const b = badgeRect(width, height, badge, corner, square);
        for (const r of rects) {
          const o = intersect(r, b);
          expect(o.width * o.height, `${res} ${corner}`).toBe(0);
        }
      }
    }
  });

  it("previews around the ring live: the title above it (below the page's buttons), the counter below", () => {
    const l = loopHudLiveLayout(800, 600, 300, 225, 0);
    expect(l.titleY).toBeLessThan(300 - 225);
    expect(l.counterY).toBeGreaterThan(300 + 225);
    const inset = loopHudLiveLayout(500, 500, 250, 187.5, 52);
    expect(inset.titleY - 0.5 * inset.titleSize).toBeGreaterThanOrEqual(52 - 1e-9);
    expect(inset.subtitleY).toBe(-1); // no room for the subtitle in a phone's square margin
  });

  it("keeps the live watermark's badge clear of the live HUD (its title a top band, its counter a bottom band)", () => {
    const frame = { title: "it grows with every bounce", subtitle: "how many bounces to fill the circle?", counter: "12 bounces", light: false };
    for (const [w, h] of [[800, 450], [1280, 720], [500, 500], [450, 450], [390, 844], [1080, 1920]]) {
      const side = Math.min(w, h);
      const layout = loopHudLiveLayout(w, h, h / 2, 0.375 * side, (w - side) / 2 < 170 ? 52 : 0);
      const bands = loopHudBands(layout, frame);
      const hud = new LiveHud().reset(1);
      hud.topBand(bands.top);
      hud.bottomBand(bands.bottom);
      const box = liveBadgeBox({ area: { x: (w - side) / 2, y: (h - side) / 2, width: side, height: side } });
      for (const clipMs of [0, 6000]) {
        const out: LivePlacement = { x: 0, y: 0, width: 0, height: 0, corner: "bottom-left", free: false };
        const place = placeLiveBadge(box, Math.round(0.42 * side), box.height, clipMs, hud, out); // a long domain: the widest badge
        expect(place.free).toBe(true);
        for (const r of loopHudRects(layout, w, true)) {
          const o = intersect(place, r);
          expect(o.width * o.height, `${w}x${h} at ${clipMs} ms`).toBe(0);
        }
      }
    }
    const none = loopHudBands(loopHudLiveLayout(800, 450, 225, 168.75, 0), { title: "", subtitle: "", counter: "", light: false });
    expect(none.top).toBe(-Infinity);
    expect(none.bottom).toBe(Infinity);
  });
});

describe("loop HUD: words and colours", () => {
  it("lowercases the lines, fills the counter's template and knows a light page", () => {
    expect(hudText("  Every BOUNCE  Grows ")).toBe("every bounce grows");
    expect(hudText("ŻÓŁĆ", "pl")).toBe("żółć");
    expect(hudCounterText("{count} BOUNCES", 12.4)).toBe("12 bounces");
    expect(hudCounterText("{count} bounces", null)).toBe("");
    expect([isLightColor("#ffffff"), isLightColor("#f4efe6"), isLightColor("#000000"), isLightColor("#0a0a0a"), isLightColor("nonsense")]).toEqual([true, true, false, false, false]);
    expect(loopHudFrame({ title: "It Grows", subtitle: "", counter: "{count} bounces", light: false }, 3)).toEqual({ title: "it grows", subtitle: "", counter: "3 bounces", light: false });
    expect(loopHudCount({ getCurrentModeName: () => "grow", getGrowView: () => ({ bounces: 7 }) })).toBe(7);
    expect(loopHudCount({ getCurrentModeName: () => "classic", getGrowView: () => ({ bounces: 7 }) })).toBeNull();
  });

  it("draws the title white, the subtitle grey under a rule and one amber counter – grey on a light page", () => {
    const dark = recordingContext();
    drawLoopHud(dark.ctx, 1080, { title: "it grows", subtitle: "will it fill?", counter: "12 bounces", light: false }, loopHudLayout(1080, 1920));
    expect(dark.texts.map((t) => t.text)).toEqual(["it grows", "will it fill?", "12 bounces"]);
    expect(dark.texts[0].fill).toBe("#ffffff");
    expect(dark.texts[0].font).toMatch(/^700 \d+px "Archivo", sans-serif$/); // --- plate-redesign --- (the clip's text face at the old bold's weight and width, no system stack)
    expect(dark.texts[2].fill).toBe(LOOP_HUD_AMBER);
    expect(dark.lines).toHaveLength(1);
    const light = recordingContext();
    drawLoopHud(light.ctx, 1080, { title: "it grows", subtitle: "", counter: "12 bounces", light: true }, loopHudLayout(1080, 1920));
    expect(light.texts.map((t) => t.text)).toEqual(["it grows", "12 bounces"]);
    expect(light.texts[1].fill).toBe(LOOP_HUD_GREY_LIGHT);
    expect(light.lines).toHaveLength(0);
    // a line too wide is shrunk to fit
    const wide = recordingContext();
    drawLoopHud(wide.ctx, 500, { title: "x".repeat(80), subtitle: "", counter: "", light: false }, loopHudLayout(500, 500));
    expect(Number(/(\d+)px/.exec(wide.texts[0].font)![1])).toBeLessThan(loopHudLayout(500, 500).titleSize);
  });

  it("is drawn into every export frame by the compositor (and not without it)", () => {
    vi.stubGlobal("document", fakeDocument()); // (a frame without a licence gets the watermark: its painter makes canvases)
    const frame = fakeCanvas(1080, 1920);
    const source = fakeCanvas(600, 600);
    const layout = recordingTextLayout(1080, 1920);
    drawRecordingFrame(frame.ctx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, 1080, 1920, "#000", { loopHud: () => ({ title: "it grows", subtitle: "", counter: "4 bounces", light: false }) }, layout, { seal: null, clipMs: 0 });
    const texts = frame.ctx.calls.filter((c) => c.name === "fillText").map((c) => c.args[0]);
    expect(texts).toEqual(expect.arrayContaining(["it grows", "4 bounces"]));
    const plain = fakeCanvas(1080, 1920);
    drawRecordingFrame(plain.ctx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, 1080, 1920, "#000", {}, layout, { seal: null, clipMs: 0 });
    expect(plain.ctx.calls.filter((c) => c.name === "fillText").map((c) => c.args[0])).not.toEqual(expect.arrayContaining(["it grows"]));
  });

  it("has the mode words in every language", () => {
    for (const keys of Object.values(LOOP_HUD_MODE_TEXT)) {
      for (const catalog of [en, pl, es] as Record<string, unknown>[]) {
        // --- ellipse-foci --- a mode's words may live in its own namespace ("EllipseFoci.canvasTitle"): `loopHudMessageKey()`
        const word = (key: string) => {
          const [ns, name] = loopHudMessageKey(key).split(".");
          return (catalog[ns] as Record<string, string>)[name];
        };
        expect(typeof word(keys!.title)).toBe("string");
        expect(typeof word(keys!.subtitle)).toBe("string");
        expect(word(keys!.counter)).toContain("{count}");
      }
    }
    expect(Object.keys(pl.LoopHud).sort()).toEqual(Object.keys(en.LoopHud).sort());
    expect(Object.keys(es.LoopHud).sort()).toEqual(Object.keys(en.LoopHud).sort());
  });
});

// --- low-findings --- the live preview on a phone-sized square canvas: no room above the ring under the page's buttons
describe("--- low-findings --- the live loop HUD in a margin too thin for a line", () => {
  const frame = { title: "it grows with every bounce", subtitle: "how many bounces to fill the circle?", counter: "12 bounces", light: false };
  it("leaves the title out instead of drawing it on the ring (390 px square: the ring's top at 49 px, the buttons to 52 px)", () => {
    const side = 390;
    const ring = 0.375 * side;
    const layout = loopHudLiveLayout(side, side, side / 2, ring, 52);
    expect(layout.titleY).toBe(-1);
    expect(layout.subtitleY).toBe(-1);
    expect(layout.counterY).toBeGreaterThan(side / 2 + ring);
    const drawn = recordingContext();
    drawLoopHud(drawn.ctx, side, frame, layout);
    expect(drawn.texts.map((t) => t.text)).toEqual(["12 bounces"]); // the counter below the ring stays
    for (const t of drawn.texts) expect(t.y - 0.5 * layout.counterSize).toBeGreaterThanOrEqual(side / 2 + ring - 1e-9);
    // the left-out title is no HUD band (the live watermark's badge may use the top) and covers no rectangle
    const bands = loopHudBands(layout, frame);
    expect(bands.top).toBe(-Infinity);
    expect(bands.bottom).toBeLessThan(side);
    expect(loopHudRects(layout, side, true)).toHaveLength(1);
  });

  it("draws every line whose letters fit its margin, never one on the ring; the export frame keeps them all", () => {
    for (const [w, h, inset] of [[390, 390, 52], [390, 420, 52], [450, 450, 52], [500, 500, 52], [800, 450, 0], [1280, 720, 0], [390, 844, 52]] as const) {
      const side = Math.min(w, h);
      const ring = 0.375 * side;
      const cy = h / 2;
      const layout = loopHudLiveLayout(w, h, cy, ring, inset);
      const top = cy - ring - inset;
      const bottom = h - (cy + ring);
      expect(layout.titleY >= 0, `${w}x${h}`).toBe(top >= LIVE_HUD_MIN_SIZE);
      expect(layout.counterY >= 0, `${w}x${h}`).toBe(bottom >= LIVE_HUD_MIN_SIZE);
      const drawn = recordingContext();
      drawLoopHud(drawn.ctx, w, frame, layout);
      for (const t of drawn.texts) {
        const size = Number(/(\d+(?:\.\d+)?)px/.exec(t.font)![1]);
        const clear = t.y + 0.5 * size <= cy - ring + 1e-6 || t.y - 0.5 * size >= cy + ring - 1e-6; // (its letters' em)
        expect(clear, `${w}x${h} "${t.text}" at ${t.y}`).toBe(true);
      }
    }
    // the recorder's export frame always has room: title, subtitle and counter
    const exported = recordingContext();
    drawLoopHud(exported.ctx, 1080, frame, loopHudLayout(1080, 1080));
    expect(exported.texts.map((t) => t.text)).toEqual([frame.title, frame.subtitle, frame.counter]);
  });
});

// --- hud-room --- a square or landscape export has no bars for the HUD's lines: the picture makes room for them (they lay on the arena)
describe("--- hud-room --- the loop HUD beside the picture in a square or landscape export", () => {
  const lines = { title: "it grows with every bounce", subtitle: "how many bounces to fill the circle?", counter: "12 bounces", light: false };
  const SIZES = [[500, 500], [1280, 720], [1920, 1080]] as const;
  it("keeps every line off the picture, inside the frame and off the badge, whatever share of the square the picture takes", () => {
    for (const [w, h] of SIZES)
      for (const picture of [0.5, 0.75, 0.78, 0.88, 0.96, 1])
        for (const subtitle of ["", lines.subtitle, "line one / line two"]) {
          const at = `${w}x${h} picture ${picture} "${subtitle}"`;
          const room = loopHudRoom(w, h, { ...lines, subtitle, picture })!;
          const half = (room.scale * picture * h) / 2;
          expect(room.scale, at).toBeGreaterThan(0.7);
          expect(room.scale, at).toBeLessThanOrEqual(1);
          const rects = loopHudRects(room.layout, w, !!subtitle, subtitleLines(subtitle).length);
          expect(rects).toHaveLength(2 + subtitleLines(subtitle).length);
          const side = room.scale * h;
          const square = { x: (w - side) / 2, y: room.centerY - side / 2, width: side, height: side };
          const m = badgeMetrics(side);
          for (const r of rects) {
            expect(r.y, at).toBeGreaterThanOrEqual(0);
            expect(r.y + r.height, at).toBeLessThanOrEqual(h);
            expect(r.y + r.height <= room.centerY - half + 1e-6 || r.y >= room.centerY + half - 1e-6, `${at}: ${r.y}`).toBe(true);
            for (const corner of ["bottom-left", "bottom-right"] as const) {
              const o = intersect(r, badgeRect(w, h, { width: Math.round(0.42 * side), height: m.height, inset: m.inset }, corner, square));
              expect(o.width * o.height, `${at} ${corner}`).toBe(0);
            }
          }
          // a run whose counter has nothing to show for a while does not move the picture
          expect(loopHudRoom(w, h, { ...lines, subtitle, picture, counter: "" })).toEqual(room);
        }
    expect(loopHudRoom(500, 500, { ...lines, picture: 0.5 })!.scale).toBe(1); // (room enough: the picture keeps its size)
  });

  it("leaves a portrait frame, and a frame without the HUD's words or the picture's share, as they were", () => {
    expect(loopHudRoom(1080, 1920, { ...lines, picture: 1 })).toBeNull();
    expect(loopHudRoom(500, 500, { ...lines })).toBeNull();
    expect(loopHudRoom(500, 500, { title: "", subtitle: "", counter: "", light: false, picture: 1 })).toBeNull();
    expect(withHudPicture(null, 0.8)).toBeNull();
    expect(withHudPicture({ ...lines }, undefined)!.picture).toBe(1); // (not measured: all of the square)
  });

  it("uses the picture's own margins only in the modes that write nothing there themselves", () => {
    for (const mode of LOOP_HUD_MARGIN_MODES) expect(MODE_IDS, mode).toContain(mode);
    // (a counter at the square's top edge, a title in its corner, a pyramid drawn past the ring)
    for (const mode of ["portal", "vortex", "landClaim", "classic"] as const) expect(LOOP_HUD_MARGIN_MODES, mode).not.toContain(mode);
  });

  it("the compositor draws the smaller picture between the lines, its Top Text with it", () => {
    vi.stubGlobal("document", fakeDocument());
    const frame = fakeCanvas(500, 500);
    const source = fakeCanvas(600, 600);
    drawRecordingFrame(frame.ctx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, 500, 500, "#000", { loopHud: () => ({ ...lines, picture: 1 }), textOverlay: { topText: "Top" } }, recordingTextLayout(500, 500), { seal: null, clipMs: 0 });
    const room = loopHudRoom(500, 500, { ...lines, picture: 1 })!;
    const image = frame.ctx.calls.find((c) => c.name === "drawImage" && c.args[0] === source)!;
    const [dy, dh] = [image.args[6], image.args[8]] as number[];
    expect(dh).toBeCloseTo(500 * room.scale, 6);
    const text = (name: string) => frame.ctx.calls.find((c) => c.name === "fillText" && c.args[0] === name)!.args[2] as number;
    expect(text(lines.subtitle)).toBeLessThan(dy);
    expect(text(lines.counter)).toBeGreaterThan(dy + dh);
    expect(text("Top")).toBeGreaterThan(dy);
  });

  // (1.21.1) the picture's corners are all the badge has there: a long Top and Bottom Text held all four, and it lay on the Bottom Text's first word
  it("keeps the watermark's badge off a long Bottom Text under the smaller picture, and beside a short one", () => {
    const SIDE = 450; // (the canvas' square)
    const [top, bottom] = ["Mira como crece con cada rebote", "Which marble wins the race?"];
    const placed = (w: number, h: number, textSize: number, words: string, clipMs: number, roomSide = SIDE) => {
      const room = loopHudRoom(w, h, { ...lines, picture: 1 })!;
      const side = room.scale * h;
      const square = { x: (w - side) / 2, y: room.centerY - side / 2, width: side, height: side };
      const edge = exportEdgeTextLines(recordingTextLayout(w, h, textSize), w, h, SIDE, 0, true, true, emptyEdgeTextLines());
      const hud = new LiveHud().reset(1);
      noteEdgeText(hud, SIDE / 2, edge, top, words, roomSide);
      const m = badgeMetrics(side);
      const badge = placeVideoBadge(w, h, square, { width: Math.round(4.4 * m.height), height: m.height, inset: m.inset }, clipMs, mapLiveHud(hud, { x: 0, y: 0, side: SIDE }, square, new LiveHud()), { x: 0, y: 0, width: 0, height: 0, corner: "bottom-left", free: true });
      const k = side / SIDE;
      const half = 0.31 * edge.fontSize * words.length * k;
      const line = { x: w / 2 - half, y: square.y + (edge.bottomY - 0.5 * edge.fontSize) * k, width: 2 * half, height: edge.fontSize * k };
      const over = intersect(badge, line);
      return { badge, over: over.width * over.height, line };
    };
    for (const [w, h] of SIZES)
      for (const textSize of [1, 1.2, 1.4, 1.8])
        for (const clipMs of [1000, 7000]) {
          const at = `${w}x${h} ts ${textSize} ${clipMs}`;
          const long = placed(w, h, textSize, bottom, clipMs);
          expect(long.badge.free, at).toBe(true);
          expect(long.over, at).toBe(0);
          expect(long.badge.corner, at).toBe(clipMs < 6000 ? "bottom-left" : "bottom-right");
        }
    expect(placed(500, 500, 1.2, bottom, 1000, 0).over).toBeGreaterThan(0); // (without the room's rule: on the first word)
    const short = placed(500, 500, 1.2, "Watch it", 1000);
    expect(short.over).toBe(0);
    expect(short.badge.y + short.badge.height).toBeGreaterThan(short.line.y); // (beside it, as before)
  });
});
