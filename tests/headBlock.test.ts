/*
 * --- plate-redesign --- The head block of a clip in the house look (src/lib/recording/headBlock.ts): where it lies in a
 * frame of any shape, how a line becomes a counter, the small interface the canvas and the mode renderers hand their words
 * through, the fit of the hook and of the verdict, what is drawn, and the compositor that draws it at export resolution.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLIP, CLIP_INK_DARK, CLIP_INK_LIGHT } from "@/lib/clipLook";
import { clipFont, textFont } from "@/lib/recording/clipText";
import {
  HEAD,
  HEAD_PARTS,
  HEAD_STAGE,
  HEAD_SUB_LEADING,
  HEAD_TICK,
  beginHead,
  counterOfText,
  counterReserve,
  decimalMark,
  drawHead,
  emptyHead,
  endHead,
  handCounter,
  handHook,
  handHookParts,
  handVerdict,
  headHasWords,
  headLayout,
  headOpen,
  headPlace,
  headPreview,
  headStage,
  headSubLines,
  headTick,
  keepHeadColumn,
  keepCounterRoom,
  localDecimals,
  headRightWidth,
  publishHead,
  publishedHead,
  type HeadFrame,
} from "@/lib/recording/headBlock";
import { drawRecordingFrame, recordingTextLayout } from "@/lib/recording/recorder";
import { loopHudRoom } from "@/lib/loop/hud";
import { houseCount } from "@/components/simulator/houseEvents";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";

afterEach(() => {
  endHead();
  vi.unstubAllGlobals();
});

const ctxOf = (canvas = fakeCanvas(1080, 1920)) => canvas.ctx as unknown as CanvasRenderingContext2D;
/** The words a fake context drew, with the font, the colour and the place of each. */
function wordsOf(ctx: FakeContext) {
  const out: { text: string; x: number; y: number }[] = [];
  for (const call of ctx.calls) if (call.name === "fillText") out.push({ text: String(call.args[0]), x: call.args[1] as number, y: call.args[2] as number });
  return out;
}
const head = (over: Partial<HeadFrame>): HeadFrame => ({ ...emptyHead(), ...over });

describe("where the head block lies", () => {
  it("9:16 at 1080 × 1920: the baseline at y 384, x from 64 to 1016, the world's square untouched from y 420 to 1500", () => {
    const place = headPlace(1080, 1920);
    expect(place.geometry).toEqual({ k: 1, x0: 64, x1: 1016, base: 384 });
    expect(place.square).toEqual({ x: 0, y: 420, side: 1080 });
    expect(place.square.y + place.square.side).toBe(1500);
    expect(place.strip).toBe(false);
  });

  it("scales with the frame: 720 × 1280 and 2160 × 3840 are the same picture", () => {
    expect(headPlace(2160, 3840)).toEqual({ geometry: { k: 2, x0: 128, x1: 2032, base: 768 }, square: { x: 0, y: 840, side: 2160 }, strip: false });
    const small = headPlace(720, 1280);
    expect(small.geometry.k).toBeCloseTo(2 / 3, 9);
    expect(small.geometry.base).toBeCloseTo(256, 9);
    expect(small.square).toEqual({ x: 0, y: 280, side: 720 });
  });

  it("a square frame: a strip of 262 on top carries the block at 0.82, and the world shrinks under it with 38 left below", () => {
    const place = headPlace(1080, 1080);
    expect(place.strip).toBe(true);
    expect(place.square).toEqual({ x: 150, y: 262, side: 780 });
    expect(1080 - (place.square.y + place.square.side)).toBe(HEAD.stripFoot);
    expect(place.geometry.k).toBeCloseTo(0.82, 9);
    expect(place.geometry.base).toBe(226);
    expect([place.geometry.x0, place.geometry.x1]).toEqual([64, 1016]);
    // the tallest thing of the block (the label over the numeral) is inside the frame, and the baseline above the world
    expect(place.geometry.base - (HEAD.labelRise + HEAD.label) * place.geometry.k).toBeGreaterThan(0);
    expect(place.geometry.base).toBeLessThan(place.square.y);
  });

  it("a wide frame: the same strip, the block in a column over the world, not from edge to edge", () => {
    const place = headPlace(1920, 1080);
    expect(place.strip).toBe(true);
    expect(place.square).toEqual({ x: 570, y: 262, side: 780 });
    expect(place.geometry.base).toBe(226);
    const column = place.geometry.x1 - place.geometry.x0;
    expect(column).toBeCloseTo(1.6 * 780, 9);
    expect((place.geometry.x0 + place.geometry.x1) / 2).toBeCloseTo(960, 9);
  });

  it("4:5 and a portrait with too short a bar take the strip; only a bar of 300 units or more carries the block as it is", () => {
    const fourFive = headPlace(1080, 1350); // the bar is 135
    expect(fourFive.strip).toBe(true);
    expect(fourFive.square.side).toBe(1050);
    expect(fourFive.square.y).toBe(262);
    expect(headPlace(1080, 1679).strip).toBe(true);
    expect(headPlace(1080, 1680).strip).toBe(false);
    expect(headPlace(1080, 1680).geometry.base).toBe(300 - 36);
  });

  it("a live stage with no bar above its square draws the picture a little smaller and lays the block in the strip that frees: nothing over the world", () => {
    expect(HEAD_STAGE).toEqual({ strip: 122, scale: 0.6, gap: 18 });
    // a phone stage: the square itself, 364 × 364
    const phone = headStage(364, 364, 364, 182)!;
    const u = 364 / 1080;
    expect(phone.bottom).toBeCloseTo(122 * u, 9);
    expect(phone.shrink).toBeCloseTo(1 - 122 / 1080, 9);
    expect(phone.geometry.k).toBeCloseTo(0.6 * u, 9);
    expect(phone.geometry.base).toBeCloseTo(phone.bottom - 18 * u, 9);
    // the block spans the square as it is drawn, with the block's own margin
    const drawn = 364 * phone.shrink;
    expect(phone.geometry.x0).toBeCloseTo((364 - drawn) / 2 + 64 * phone.geometry.k, 9);
    expect(phone.geometry.x1).toBeCloseTo((364 + drawn) / 2 - 64 * phone.geometry.k, 9);
    // every word of the block is inside the strip: the label's top, the numeral's and a two-line hook's
    const top = phone.geometry.base - Math.max((HEAD.labelRise + HEAD.label) * phone.geometry.k, (1 + HEAD.leading) * HEAD.hookTwo * 0.76 * phone.geometry.k);
    expect(top).toBeGreaterThan(0);
    expect(phone.geometry.base + 0.2 * HEAD.hook * phone.geometry.k).toBeLessThanOrEqual(phone.bottom);
    // a desktop stage, 850 × 477 with its square 477 in the middle: the same strip, the square's column
    const desk = headStage(850, 477, 477, 238.5)!;
    expect(desk.shrink).toBeCloseTo(1 - 122 / 1080, 9);
    expect(desk.geometry.x0).toBeGreaterThan((850 - 477) / 2);
    expect(desk.geometry.x1).toBeLessThan((850 + 477) / 2);
    // the picture shrinks by an eighth at most
    expect(desk.shrink).toBeGreaterThan(0.88);
    // a stage with the bar above its square needs no strip: the block lies in the bar as in a 9:16 clip
    expect(headStage(400, 800, 400, 400)).toBeNull();
    // a bar too low for the block: the picture gives only what is missing
    const low = headStage(400, 440, 400, 240)!;
    expect(low.bottom).toBeCloseTo(122 * (400 / 1080), 9);
    expect(low.shrink).toBeGreaterThan(headStage(400, 400, 400, 200)!.shrink);
    // an inset on top (a bar of the page over the stage) pushes the strip down
    expect(headStage(364, 364, 364, 182, 40)!.bottom).toBeCloseTo(40 + 122 * u, 9);
  });

  it("the live stage previews it in the bar above the square where it has one, else at half size over the square's top", () => {
    // a phone stage: 400 × 800, its square 400 at the centre: a bar of 200, the block needs 300 × 400/1080 = 111
    const bar = headPreview(400, 800, 400, 400);
    expect(bar.overSquare).toBe(false);
    expect(bar.geometry.k).toBeCloseTo(400 / 1080, 9);
    expect(bar.geometry.base).toBeCloseTo(200 - 36 * (400 / 1080), 9);
    expect(bar.geometry.x0).toBeCloseTo(64 * (400 / 1080), 9);
    // a desktop stage: 900 × 600, its square 600: no bar
    const over = headPreview(900, 600, 600, 300);
    expect(over.overSquare).toBe(true);
    expect(over.geometry.k).toBeCloseTo(0.5 * (600 / 1080), 9);
    expect(over.geometry.x0).toBeCloseTo(150 + 0.035 * 600, 9);
    expect(over.geometry.x1).toBeCloseTo(150 + 0.965 * 600, 9);
    expect(over.geometry.base).toBeGreaterThan(0);
    expect(over.geometry.base).toBeLessThan(0.2 * 600);
    // an inset on top (the page's bar over the stage) pushes the preview down, never under it
    expect(headPreview(900, 600, 600, 300, 40).geometry.base).toBeCloseTo(over.geometry.base + 40, 9);
    expect(headPreview(400, 800, 400, 400, 120).overSquare).toBe(true);
  });
});

describe("a line as a counter", () => {
  it("takes the last number as the numeral, what follows as the unit and what comes before as the label", () => {
    expect(counterOfText("7 rings in 23.4s")).toEqual({ value: "23.4", unit: "s", label: "7 rings in" });
    expect(counterOfText("12 bounces")).toEqual({ value: "12", unit: "bounces" });
    expect(counterOfText("ring 3: 4.2 s")).toEqual({ value: "4.2", unit: "s", label: "ring 3" });
    expect(counterOfText("1 204")).toEqual({ value: "1 204" });
    expect(counterOfText("0:42")).toEqual({ value: "0:42" });
  });

  it("in a / b takes the first, a percent sign as the unit, and moves a long unit up into the label", () => {
    expect(counterOfText("12 / 40 strings")).toEqual({ value: "12", unit: "/ 40 strings" });
    expect(counterOfText("3/7")).toEqual({ value: "3", unit: "/ 7" });
    expect(counterOfText("42% painted")).toEqual({ value: "42", unit: "%", label: "painted" });
    expect(counterOfText("Painted: 42%")).toEqual({ value: "42", unit: "%", label: "Painted" });
    expect(counterOfText("12 frozen balls on the floor")).toEqual({ value: "12", unit: "frozen balls on", label: "the floor" });
  });

  it("is null for a line with no number: the block sets it as a quiet line", () => {
    expect(counterOfText("no number here")).toBeNull();
    expect(counterOfText("   ")).toBeNull();
    expect(counterOfText("")).toBeNull();
  });
});

describe("the interface a renderer hands its words through", () => {
  it("returns false while no head block is open, so a renderer draws its own HUD in every other look", () => {
    expect(headOpen()).toBeNull();
    expect(handHook("Will it fit?")).toBe(false);
    expect(handCounter("12 bounces")).toBe(false);
    expect(handCounter({ value: "7" })).toBe(false);
    expect(handVerdict("ESCAPED!", "7 rings in 23.4s")).toBe(false);
  });

  it("opens a frame with its words cleared, fills it and closes it", () => {
    const frame = head({ hook: "old", counter: { value: "9" }, note: "old", sub: "old", verdict: { text: "Old." } });
    expect(beginHead(frame, CLIP_INK_LIGHT, "pl")).toBe(frame);
    expect(headOpen()).toBe(frame);
    expect(headHasWords(frame)).toBe(false);
    expect([frame.ink, frame.locale]).toEqual([CLIP_INK_LIGHT, "pl"]);
    expect(handHook("Can it break all seven?", 0.5, "watch the gap")).toBe(true);
    expect(handCounter({ value: "7", unit: "/ 7", label: "rings left" })).toBe(true);
    expect(frame).toMatchObject({ hook: "Can it break all seven?", hookAlpha: 0.5, sub: "watch the gap", counter: { value: "7", unit: "/ 7", label: "rings left" }, verdict: null });
    expect(headHasWords(frame)).toBe(true);
    expect(endHead()).toBe(frame);
    expect(headOpen()).toBeNull();
    expect(endHead()).toBeNull();
    expect(beginHead(emptyHead()).ink).toBe(CLIP_INK_DARK);
  });

  it("keeps the first counter of a frame and splits a line handed as text", () => {
    const frame = beginHead(emptyHead());
    handCounter("42% painted");
    handCounter({ value: "99" });
    handCounter("12 bounces");
    expect(frame.counter).toEqual({ value: "42", unit: "%", label: "painted" });
    beginHead(frame);
    handCounter("no number here!");
    handCounter({ value: "5" });
    expect([frame.counter, frame.note]).toEqual([null, "no number here"]);
    beginHead(frame);
    handCounter({ value: "" });
    handCounter({ value: "5" });
    expect(frame.counter).toEqual({ value: "5" });
  });

  it("says a hook as written, without emoji or exclamation marks, and keeps the old hook when handed an empty one", () => {
    const frame = beginHead(emptyHead());
    handHook("🔥 WILL IT FIT?!");
    expect(frame.hook).toBe("Will it fit?");
    handHook("", 0.2, "second line");
    expect([frame.hook, frame.hookAlpha, frame.sub]).toEqual(["Will it fit?", 1, "second line"]);
  });

  it("puts the verdict in the hook's place in sentence case with a full stop; its line becomes the result and replaces the counter", () => {
    const frame = beginHead(emptyHead());
    handHook("Can it break all seven?");
    handCounter({ value: "0", unit: "/ 7", label: "rings left" });
    expect(handVerdict("ESCAPED!", "7 rings in 23.4s", undefined, 0.7)).toBe(true);
    expect(frame.verdict).toEqual({ text: "Escaped.", swatch: undefined, alpha: 0.7 });
    expect(frame.counter).toEqual({ value: "23.4", unit: "s", label: "7 rings in" });
    // the first verdict of a frame stays
    handVerdict("SECOND!", "1 s");
    expect(frame.verdict!.text).toBe("Escaped.");
    expect(frame.counter!.value).toBe("23.4");
  });

  it("takes a result in parts where a mode knows them: the label over the number, in place of a line that splits badly", () => {
    const frame = beginHead(emptyHead());
    handCounter({ value: "2", label: "frozen" });
    expect(frame.reserve).toBe("000");
    // the line the old banner says would split into the label "After"
    expect(counterOfText("After 2 frozen balls")).toEqual({ value: "2", unit: "frozen balls", label: "After" });
    expect(handVerdict("ESCAPED!", { value: "2", label: "frozen" })).toBe(true);
    expect(frame.verdict!.text).toBe("Escaped.");
    expect(frame.counter).toEqual({ value: "2", label: "frozen" });
    expect([frame.reserve, frame.note]).toEqual([undefined, ""]);
    // parts with no number leave the counter that was there
    beginHead(frame);
    handCounter({ value: "3" });
    handVerdict("Done.", { value: "" });
    expect(frame.counter).toEqual({ value: "3" });
  });

  it("writes the first words of a split line as a label, in small letters like every other", () => {
    for (const [locale, line, label] of [["en", "From one ball in 12.4s", "from one ball in"], ["pl", "Łącznie w 12.4 s", "łącznie w"], ["es", "Llenó el anillo en 12.4 s", "llenó el anillo en"]] as const) {
      const frame = emptyHead();
      beginHead(frame, undefined, locale);
      handVerdict("Full.", line);
      expect(frame.counter?.label, locale).toBe(label);
      endHead();
    }
  });

  it("gives the running counter the room of its widest value, so the hook beside it never changes size when the count gains a digit", () => {
    // with a total: the total's digits; a plain count: three digits; a time or a decimal: two digits before its first mark
    expect(counterReserve({ value: "7", unit: "/ 7" })).toBe("0");
    expect(counterReserve({ value: "97", unit: "/ 200", label: "balls" })).toBe("000");
    expect(counterReserve({ value: "7", unit: "/ 30 notes" })).toBe("00");
    expect(counterReserve({ value: "3", unit: "/ 1,000" })).toBe("0,000");
    expect(counterReserve({ value: "9" })).toBe("000");
    expect(counterReserve({ value: "12", unit: "bounces" })).toBe("000");
    expect(counterReserve({ value: "1234" })).toBe("0000");
    expect(counterReserve({ value: "9.9", unit: "s" })).toBe("00.0");
    expect(counterReserve({ value: "9,9", unit: "s" })).toBe("00,0");
    expect(counterReserve({ value: "0:07" })).toBe("00:00");
    expect(counterReserve({ value: "123.4", unit: "s" })).toBe("000.0");
    // (a count of a thousand or more, grouped as its language groups it: its own width, no digit more)
    for (const value of ["1,204", "1.204", "1\u00a0204", "12,204", "1,204,500"]) expect(counterReserve({ value }), value).toBe(value.replace(/\d/g, "0"));
    // never narrower than the value itself (a count past its total)
    expect(counterReserve({ value: "250", unit: "/ 99" })).toBe("000");

    const g = headPlace(1080, 1920).geometry;
    const ctx = ctxOf();
    const widthAt = (value: string, unit: string) => {
      const frame = beginHead(emptyHead());
      handHook("One ball. Then 200.");
      handCounter({ value, unit, label: "balls" });
      endHead();
      const lay = headLayout(ctx, frame, g);
      return [lay.rightWidth, lay.size, lay.lines.length];
    };
    // Multiply's count from one ball to the full swarm, and a plain count across two new digits: one layout
    expect(widthAt("1", "/ 200")).toEqual(widthAt("97", "/ 200"));
    expect(widthAt("97", "/ 200")).toEqual(widthAt("200", "/ 200"));
    expect(widthAt("9", "")).toEqual(widthAt("10", ""));
    expect(widthAt("10", "")).toEqual(widthAt("100", ""));
    // a result is one number: it takes the room it needs and no more
    const frame = beginHead(emptyHead());
    handCounter({ value: "2", label: "frozen" });
    const running = headRightWidth(ctx, frame, g);
    handVerdict("Escaped.", { value: "2", label: "frozen" });
    endHead();
    expect(headRightWidth(ctx, frame, g)).toBeLessThan(running);
  });

  it("sets a numeral's decimal mark in the frame's language, and leaves a grouped thousand as its message wrote it", () => {
    expect([decimalMark("en"), decimalMark("pl"), decimalMark("es"), decimalMark(undefined), decimalMark("not a tag")]).toEqual([".", ",", ",", ".", "."]);
    for (const [locale, value] of [["en", "14.7"], ["pl", "14,7"], ["es", "14,7"], [undefined, "14.7"]] as const) {
      const frame = beginHead(emptyHead(), CLIP_INK_DARK, locale);
      handVerdict("Escaped.", "7 rings in 14.7 s");
      expect(frame.counter, String(locale)).toEqual({ value, unit: "s", label: "7 rings in" });
      beginHead(frame, CLIP_INK_DARK, locale);
      handCounter({ value: "9.25", unit: "s" });
      expect(frame.counter!.value, String(locale)).toBe(value === "14.7" ? "9.25" : "9,25");
      expect(frame.reserve, String(locale)).toBe(value === "14.7" ? "00.00" : "00,00");
      beginHead(frame, CLIP_INK_DARK, locale);
      handCounter({ value: "1.000", unit: "pelotas" });
      expect(frame.counter!.value, String(locale)).toBe("1.000");
      endHead();
    }
  });

  it("a verdict with no line under it leaves the counter, one with words and no number sets a quiet line, and an empty one is nothing", () => {
    const frame = beginHead(emptyHead());
    handCounter({ value: "3" });
    handVerdict("🏆 Red wins!", "", "#ff5a36");
    expect(frame.verdict).toEqual({ text: "Red wins.", swatch: "#ff5a36", alpha: 1 });
    expect(frame.counter).toEqual({ value: "3" });
    beginHead(frame);
    handCounter({ value: "3" });
    handVerdict("It's a tie.", "Red, Blue");
    expect([frame.counter, frame.note]).toEqual([null, "Red, Blue"]);
    beginHead(frame);
    expect(handVerdict("🏆", "1 s")).toBe(true);
    expect(frame.verdict).toBeNull();
    expect(frame.counter).toBeNull();
  });

  it("keeps a canvas' frame for the compositor under its element, and drops it when the run leaves the look", () => {
    const canvas = fakeCanvas();
    const other = fakeCanvas();
    const frame = emptyHead();
    expect(publishedHead(canvas)).toBeNull();
    publishHead(canvas, frame);
    expect(publishedHead(canvas)).toBe(frame);
    expect(publishedHead(other)).toBeNull();
    publishHead(canvas, null);
    expect(publishedHead(canvas)).toBeNull();
  });
});

describe("the fit of the block's words (the fake context measures 0.56 em a glyph)", () => {
  const g = headPlace(1080, 1920).geometry;

  it("the hook: 112 on one line while it fits beside the counter", () => {
    const ctx = ctxOf();
    const lay = headLayout(ctx, head({ hook: "Will it?", counter: { value: "7", unit: "/ 7", label: "rings left" } }), g);
    expect(lay).toMatchObject({ size: 112, lines: ["Will it?"], verdict: false, swatch: 0 });
    // the right side: the numeral's cell and its unit after the gap, or the label, whichever is wider
    const right = Math.max(0.56 * 132 + 0.56 * 3 * 50 + 14, 0.56 * 10 * 34);
    expect(lay.rightWidth).toBeCloseTo(right, 6);
    expect(lay.leftWidth).toBeCloseTo(952 - right - 48, 6);
  });

  it("keeps the room of a count that comes later, until it comes", () => {
    const ctx = ctxOf();
    const counter = { value: "0", unit: "%", label: "va delante", swatch: CLIP.amber };
    const frame = emptyHead();
    beginHead(frame);
    keepCounterRoom(counter);
    endHead();
    expect(frame.counter).toBeNull();
    const width = headRightWidth(ctx, head({ counter }), g);
    expect(headRightWidth(ctx, frame, g)).toBe(width);
    expect(headHasWords(frame)).toBe(false); // (room is no word: nothing is drawn for it)
    // the counter itself, a note and a verdict take the place of it
    expect(headRightWidth(ctx, head({ room: counter, counter: { value: "7" } }), g)).toBe(headRightWidth(ctx, head({ counter: { value: "7" } }), g));
    expect(headRightWidth(ctx, head({ room: counter, verdict: { text: "Red wins." } }), g)).toBe(0);
    beginHead(frame);
    endHead();
    expect(frame.room).toBeUndefined();
  });

  it("the hook: else 96 on up to two lines, down by 8 to 72", () => {
    const ctx = ctxOf();
    const counter = { value: "7", unit: "/ 7", label: "rings left" };
    const room = headLayout(ctx, head({ hook: "x", counter }), g).leftWidth;
    const glyphsAt = (size: number) => Math.floor(room / (0.56 * size));
    // one line at 96: more glyphs than fit at 112, no more than fit at 96
    const one = "a".repeat(glyphsAt(112) + 1);
    expect(headLayout(ctx, head({ hook: one, counter }), g)).toMatchObject({ size: 96, lines: [one] });
    // two lines at 96
    const half = "a".repeat(glyphsAt(96));
    expect(headLayout(ctx, head({ hook: `${half} ${half}`, counter }), g)).toMatchObject({ size: 96, lines: [half, half] });
    // each step down: 88, 80, 72
    for (const size of [88, 80, 72]) {
      const word = "a".repeat(glyphsAt(size));
      expect(glyphsAt(size)).toBeGreaterThan(glyphsAt(size + 8));
      expect(headLayout(ctx, head({ hook: `${word} ${word}`, counter }), g), String(size)).toMatchObject({ size, lines: [word, word] });
    }
    // past the floor: still two lines, smaller, never under 55 % of the floor
    const long = "a".repeat(glyphsAt(72) + 3);
    const tight = headLayout(ctx, head({ hook: `${long} ${long}`, counter }), g);
    expect(tight.lines).toHaveLength(2);
    expect(tight.size).toBeLessThan(72);
    expect(tight.size).toBeGreaterThanOrEqual(0.55 * 72);
  });

  it("the hook has the whole width with nothing on the right", () => {
    const lay = headLayout(ctxOf(), head({ hook: "Will it fit?" }), g);
    expect([lay.rightWidth, lay.leftWidth]).toEqual([0, 952]);
  });

  it("the verdict: 150 down to 96 in steps of 6 on one line, then two lines", () => {
    const ctx = ctxOf();
    expect(headLayout(ctx, head({ verdict: { text: "Escaped." } }), g)).toMatchObject({ size: 150, lines: ["Escaped."], verdict: true, swatch: 0 });
    // 952 wide: 11 glyphs at 150 are 924, 12 are 1008; 12 fit at 138 (927)
    expect(headLayout(ctx, head({ verdict: { text: "a".repeat(11) } }), g).size).toBe(150);
    expect(headLayout(ctx, head({ verdict: { text: "a".repeat(12) } }), g).size).toBe(138);
    // 17 glyphs fit at 96 (914), not at 102 (971)
    expect(headLayout(ctx, head({ verdict: { text: "a".repeat(17) } }), g)).toMatchObject({ size: 96, lines: ["a".repeat(17)] });
    // 2 × 10 glyphs: 21 with the space do not fit one line at 96; two lines do
    const two = headLayout(ctx, head({ verdict: { text: `${"a".repeat(10)} ${"b".repeat(10)}` } }), g);
    expect(two).toMatchObject({ size: 96, lines: ["a".repeat(10), "b".repeat(10)], verdict: true });
    // the verdict wins over the hook
    expect(headLayout(ctx, head({ hook: "Will it fit?", verdict: { text: "Full." } }), g).lines).toEqual(["Full."]);
  });

  it("a name's colour is a square beside it, half the verdict's size, and the words make room for it", () => {
    const ctx = ctxOf();
    const lay = headLayout(ctx, head({ verdict: { text: "Red wins.", swatch: CLIP.vermilion } }), g);
    expect(lay).toMatchObject({ size: 150, swatch: 75 });
    // 11 glyphs at 150 fit 952 alone (924), not with the square (75 + 26)
    expect(headLayout(ctx, head({ verdict: { text: "a".repeat(11), swatch: CLIP.amber } }), g)).toMatchObject({ size: 138, swatch: 69 });
  });

  it("the right side is nothing, a counter, or a quiet line of at most 45 % of the block", () => {
    const ctx = ctxOf();
    expect(headRightWidth(ctx, head({}), g)).toBe(0);
    expect(headRightWidth(ctx, head({ counter: { value: "88" } }), g)).toBeCloseTo(2 * 0.56 * 132, 6);
    expect(headRightWidth(ctx, head({ note: "Red, Blue" }), g)).toBeCloseTo(9 * 0.56 * 34, 6);
    expect(headRightWidth(ctx, head({ note: "a".repeat(200) }), g)).toBeCloseTo(0.45 * 952, 6);
  });
});

describe("the head block drawn", () => {
  const g = headPlace(1080, 1920).geometry;

  it("draws nothing for a frame without words", () => {
    const canvas = fakeCanvas(1080, 1920);
    const rect = drawHead(ctxOf(canvas), emptyHead(), g);
    expect(canvas.ctx.calls).toEqual([]);
    expect([rect.width, rect.height]).toEqual([0, 0]);
  });

  it("the hook from the left edge and the counter to the right edge on one baseline, the label 116 above it; words bone, unit and label dim", () => {
    const canvas = fakeCanvas(1080, 1920);
    const fonts: Record<string, string> = {};
    const fills: Record<string, unknown> = {};
    const fillText = canvas.ctx.fillText as (...a: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      fonts[String(args[0])] = canvas.ctx.font;
      fills[String(args[0])] = canvas.ctx.fillStyle;
      fillText(...args);
    };
    const rect = drawHead(ctxOf(canvas), head({ hook: "Will it?", counter: { value: "7", unit: "/ 7", label: "rings left" } }), g);
    const words = wordsOf(canvas.ctx);
    const at = (text: string) => words.find((w) => w.text === text)!;
    expect(words.map((w) => w.text).sort()).toEqual(["/ 7", "7", "Will it?", "rings left"]);
    expect(at("Will it?")).toMatchObject({ x: 64, y: 384 });
    expect(at("/ 7")).toMatchObject({ x: 1016, y: 384 });
    expect(at("7").y).toBe(384);
    // the numeral ends where the unit begins, less the gap: its cell is drawn from the left
    expect(at("7").x).toBeCloseTo(1016 - (0.56 * 3 * 50 + 14) - 0.56 * 132, 6);
    expect(at("rings left")).toMatchObject({ x: 1016, y: 384 - 116 });
    expect(fonts).toEqual({ "Will it?": clipFont(112, 600), "7": clipFont(132, 600), "/ 7": clipFont(50, 500), "rings left": textFont(34, 500) });
    expect(fills).toEqual({ "Will it?": CLIP.bone, "7": CLIP.bone, "/ 7": CLIP.dim, "rings left": CLIP.dim });
    // nothing under the baseline but a descender's room, nothing in the world's square (y 420)
    expect(rect.y).toBe(384 - 150);
    expect(rect.y + rect.height).toBeLessThan(420);
    expect([rect.x, rect.width]).toEqual([64, 952]);
    // no plate, box or line: words only
    expect(canvas.ctx.calls.some((c) => ["fillRect", "stroke", "strokeText", "roundRect", "rect", "arc"].includes(c.name))).toBe(false);
  });

  it("two lines of a hook end on the baseline, and the quiet line sits over the first", () => {
    const canvas = fakeCanvas(1080, 1920);
    const word = "a".repeat(17);
    drawHead(ctxOf(canvas), head({ hook: `${word} ${word}`, sub: "watch the gap" }), g);
    const words = wordsOf(canvas.ctx);
    expect(words.filter((w) => w.text === word).map((w) => [w.x, w.y])).toEqual([[64, 384 - 0.98 * 96], [64, 384]]);
    const sub = words.find((w) => w.text === "watch the gap")!;
    expect(sub.x).toBe(64);
    expect(sub.y).toBeLessThan(384 - 0.98 * 96 - 0.76 * 96);
  });

  it("the quiet line is set on two lines when one does not hold it, and cut only when two do not", () => {
    const ctx = ctxOf();
    // (34 px, 0.56 em a glyph: 19.04 px a letter, so a column of 420 px holds 22 letters)
    expect(HEAD_SUB_LEADING).toBe(1.2);
    expect(headSubLines(ctx, "", 420, 1)).toEqual([]);
    expect(headSubLines(ctx, "   ", 420, 1)).toEqual([]);
    expect(headSubLines(ctx, "five stars close", 420, 1)).toEqual(["five stars close"]);
    expect(headSubLines(ctx, "  five  stars close ", 420, 1)).toEqual(["five stars close"]);
    // too long for one line: the two most even lines, whole
    expect(headSubLines(ctx, "five stars, each closes in its own time", 420, 1)).toEqual(["five stars, each", "closes in its own time"]);
    for (const line of headSubLines(ctx, "five stars, each closes in its own time", 420, 1)) expect(line.length * 19.04).toBeLessThanOrEqual(420);
    // too long for two: two lines, the second cut by an ellipsis, both inside the column
    const cut = headSubLines(ctx, "one two three four five six seven eight nine ten eleven twelve", 420, 1);
    expect(cut).toHaveLength(2);
    expect(cut[0]).toBe("one two three four");
    expect(cut[1].endsWith("…")).toBe(true);
    expect(cut[1].startsWith("five six")).toBe(true);
    for (const line of cut) expect(line.length * 19.04).toBeLessThanOrEqual(420);
    // one word no column holds: cut on its one line
    expect(headSubLines(ctx, "a".repeat(40), 420, 1)).toEqual([`${"a".repeat(21)}…`]);
    // where only one line has room (the live stage's strip): one line, cut
    const one = headSubLines(ctx, "five stars, each closes in its own time", 420, 1, 1);
    expect(one).toHaveLength(1);
    expect(one[0].endsWith("…")).toBe(true);
    expect(one[0].length * 19.04).toBeLessThanOrEqual(420);
  });

  it("draws a long quiet line whole on two lines over the hook's first line, in the hook's column, and one line where a second would leave the strip", () => {
    const canvas = fakeCanvas(1080, 1920);
    const frame = head({ hook: "Five stars, one drawing", sub: "five stars, each closes in its own time, all at once", counter: { value: "5", label: "stars closed" } });
    const lay = headLayout(ctxOf(), frame, g);
    expect(lay.lines).toHaveLength(2);
    drawHead(ctxOf(canvas), frame, g);
    const words = wordsOf(canvas.ctx);
    const quiet = words.filter((w) => w.text !== "5" && w.text !== "stars closed" && !lay.lines.includes(w.text));
    expect(quiet.map((w) => w.text).join(" ")).toBe("five stars, each closes in its own time, all at once");
    expect(quiet).toHaveLength(2);
    for (const line of quiet) expect(line.text.length * 19.04).toBeLessThanOrEqual(lay.leftWidth);
    const first = 384 - 0.98 * lay.size;
    expect(quiet.map((w) => w.x)).toEqual([64, 64]);
    expect(quiet[1].y).toBeCloseTo(first - 0.86 * lay.size - 14, 9);
    expect(quiet[0].y).toBeCloseTo(quiet[1].y - 1.2 * 34, 9);
    // the block's rectangle reaches the top of the upper line
    const rect = drawHead(ctxOf(fakeCanvas(1080, 1920)), frame, g);
    expect(rect.y).toBeCloseTo(quiet[0].y - 34, 9);
    expect(rect.y).toBeGreaterThan(0);
    // a geometry with a top edge (the live stage's strip) that a second line would cross: one line, cut
    const tight = fakeCanvas(1080, 1920);
    drawHead(ctxOf(tight), frame, { ...g, top: quiet[1].y - 1.2 * 34 - 34 + 1 });
    const kept = wordsOf(tight.ctx).filter((w) => w.text !== "5" && w.text !== "stars closed" && !lay.lines.includes(w.text));
    expect(kept).toHaveLength(1);
    expect(kept[0].text.endsWith("…")).toBe(true);
    expect(kept[0].y).toBeCloseTo(quiet[1].y, 9);
    // and with room above that edge, two again
    const roomy = fakeCanvas(1080, 1920);
    drawHead(ctxOf(roomy), frame, { ...g, top: quiet[1].y - 1.2 * 34 - 34 });
    expect(wordsOf(roomy.ctx).filter((w) => w.text !== "5" && w.text !== "stars closed" && !lay.lines.includes(w.text))).toHaveLength(2);
    // the live stage's strip has such an edge: its own top
    const stage = headStage(364, 364, 364, 182)!;
    expect(stage.geometry.top).toBeCloseTo(stage.bottom - 122 * (364 / 1080), 9);
    expect(headPlace(1080, 1920).geometry.top).toBeUndefined();
    expect(headPlace(1080, 1080).geometry.top).toBeUndefined();
  });

  it("with no hook the quiet line stands in the hook's place on the baseline, dim, at the label's size; a verdict takes its place", () => {
    const canvas = fakeCanvas(1080, 1920);
    const seen: Record<string, [string, unknown, number]> = {};
    const fillText = canvas.ctx.fillText as (...a: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      seen[String(args[0])] = [canvas.ctx.font, canvas.ctx.fillStyle, canvas.ctx.globalAlpha];
      fillText(...args);
    };
    const rect = drawHead(ctxOf(canvas), head({ sub: "0.59 turns a second", counter: { value: "3", unit: "/ 9", label: "beads up" } }), g);
    const words = wordsOf(canvas.ctx);
    expect(words.find((w) => w.text === "0.59 turns a second")).toMatchObject({ x: 64, y: 384 });
    expect(seen["0.59 turns a second"]).toEqual([textFont(34, 500), CLIP.dim, 1]);
    expect(rect.y).toBe(384 - 150); // (the counter's label is the block's top, as with a hook)
    // alone in the block: the rectangle is the line's own
    const alone = fakeCanvas(1080, 1920);
    expect(drawHead(ctxOf(alone), head({ sub: "0.59 turns a second" }), g).y).toBe(384 - 34);
    expect(wordsOf(alone.ctx)).toEqual([{ text: "0.59 turns a second", x: 64, y: 384 }]);
    // a long one: two lines, the last on the baseline
    const long = fakeCanvas(1080, 1920);
    drawHead(ctxOf(long), head({ sub: "one two three four five six seven eight nine ten eleven twelve thirteen" }), g);
    expect(wordsOf(long.ctx).map((w) => [w.x, w.y])).toEqual([[64, 384 - 1.2 * 34], [64, 384]]);
    // the verdict takes the line's place, with and without a hook
    const ended = fakeCanvas(1080, 1920);
    drawHead(ctxOf(ended), head({ sub: "0.59 turns a second", verdict: { text: "All up." } }), g);
    expect(wordsOf(ended.ctx).map((w) => w.text)).toEqual(["All up."]);
    const endedHook = fakeCanvas(1080, 1920);
    drawHead(ctxOf(endedHook), head({ hook: "Will they climb?", sub: "0.59 turns a second", verdict: { text: "All up." } }), g);
    expect(wordsOf(endedHook.ctx).map((w) => w.text)).toEqual(["All up."]);
  });

  it("the verdict: the colour's square, then the words in the words' colour; the result on the right", () => {
    const canvas = fakeCanvas(1080, 1920);
    const frame = beginHead(emptyHead());
    handVerdict("RED WINS!", "", CLIP.vermilion);
    endHead();
    const fills: unknown[] = [];
    const fillText = canvas.ctx.fillText as (...a: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      if (args[0] === "Red wins.") fills.push(canvas.ctx.fillStyle);
      fillText(...args);
    };
    let squareFill: unknown = null;
    const fillRect = canvas.ctx.fillRect as (...a: unknown[]) => void;
    canvas.ctx.fillRect = (...args: unknown[]) => {
      squareFill = canvas.ctx.fillStyle;
      fillRect(...args);
    };
    drawHead(ctxOf(canvas), frame, g);
    const squares = canvas.ctx.calls.filter((c) => c.name === "fillRect");
    expect(squares).toHaveLength(1);
    const [x, y, w, h] = squares[0].args as number[];
    expect([x, w, h]).toEqual([64, 75, 75]);
    expect(y + h).toBeLessThanOrEqual(384);
    expect(squareFill).toBe(CLIP.vermilion);
    expect(fills).toEqual([CLIP.bone]); // never a coloured word
    const verdict = wordsOf(canvas.ctx).find((w) => w.text === "Red wins.")!;
    expect(verdict).toMatchObject({ x: 64 + 75 + 26, y: 384 });
    // with a result beside it, the verdict makes room and the result is set as a counter
    const withResult = fakeCanvas(1080, 1920);
    beginHead(frame);
    handVerdict("RED WINS!", "3 rings to 2", CLIP.vermilion);
    endHead();
    drawHead(ctxOf(withResult), frame, g);
    expect(wordsOf(withResult.ctx).map((w) => w.text).sort()).toEqual(["2", "3 rings to", "Red wins."]);
    expect(headLayout(ctxOf(), frame, g).size).toBeLessThan(150);
  });

  // --- heavy-rules ---
  it("slides a verdict up whole with its result, cut off under the baseline: out of sight at first, in its place at the end", () => {
    const canvas = fakeCanvas(1080, 1920);
    const g = headPlace(1080, 1920).geometry;
    const drawn = (alpha: number) => {
      const frame = beginHead(emptyHead());
      handVerdict("Thor wins.", { value: "8", label: "health left" }, "#b3b7c1", alpha, true);
      const from = canvas.ctx.calls.length;
      drawHead(canvas.ctx as unknown as CanvasRenderingContext2D, frame, g);
      return canvas.ctx.calls.slice(from);
    };
    const start = drawn(0);
    const clip = start.find((c) => c.name === "rect")!.args as number[];
    const down = start.find((c) => c.name === "translate")!.args as number[];
    expect(down[0]).toBe(0);
    // (the highest of its words, the label, starts under the line where the block is cut off)
    expect(g.base - (HEAD.labelRise + HEAD.label) * g.k + down[1]).toBeGreaterThan(clip[1] + clip[3]);
    expect(clip[1] + clip[3]).toBeGreaterThan(g.base);
    expect((drawn(0.5).find((c) => c.name === "translate")!.args as number[])[1]).toBeCloseTo(down[1] / 2, 6);
    expect(drawn(1).some((c) => c.name === "clip")).toBe(false);
    endHead();
  });

  it("keeps each winner's name on one line of a fight's verdict; any other verdict breaks as before", () => {
    const g = headPlace(1080, 1920).geometry;
    const lines = (text: string, slide: boolean) => {
      const frame = beginHead(emptyHead());
      handVerdict(text, "", "#b3b7c1", 1, slide);
      const found = headLayout(ctxOf(), frame, g).lines;
      endHead();
      return found;
    };
    expect(lines("Leatherface + Mr. Incredible + Sonic win.", true)).toEqual(["Leatherface +", "Mr. Incredible + Sonic win."]);
    expect(lines("Wonder Woman + Iron Man + Omni-Man win.", true)[0].endsWith(" +")).toBe(true);
    expect(lines("Thor wins.", true)).toEqual(["Thor wins."]);
    expect(lines("Leatherface + Mr. Incredible + Sonic win.", false)[0]).toBe("Leatherface + Mr.");
  });

  it("fades the hook and the verdict in by their alpha, and never the counter", () => {
    const canvas = fakeCanvas(1080, 1920);
    const alphas: Record<string, number> = {};
    const fillText = canvas.ctx.fillText as (...a: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      alphas[String(args[0])] = canvas.ctx.globalAlpha;
      fillText(...args);
    };
    drawHead(ctxOf(canvas), head({ hook: "Will it fit?", hookAlpha: 0.25, counter: { value: "7" } }), g);
    expect(alphas).toEqual({ "7": 1, "Will it fit?": 0.25 });
  });

  it("on a light ground the words are dark, and the preview over the picture outlines every word in the ground's colour", () => {
    const canvas = fakeCanvas(1080, 1920);
    let fill: unknown = null;
    const fillText = canvas.ctx.fillText as (...a: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      if (args[0] === "Will it fit?") fill = canvas.ctx.fillStyle;
      fillText(...args);
    };
    drawHead(ctxOf(canvas), head({ hook: "Will it fit?", counter: { value: "7", unit: "s" }, ink: CLIP_INK_LIGHT }), g, "#ffffff");
    expect(fill).toBe(CLIP_INK_LIGHT.text);
    const outlined = canvas.ctx.calls.filter((c) => c.name === "strokeText").map((c) => c.args[0]);
    expect(outlined.sort()).toEqual(["7", "Will it fit?", "s"]);
  });

  it("is the same block at the strip's scale in a square frame", () => {
    const place = headPlace(1080, 1080);
    const canvas = fakeCanvas(1080, 1080);
    const fonts: Record<string, string> = {};
    const fillText = canvas.ctx.fillText as (...a: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      fonts[String(args[0])] = canvas.ctx.font;
      fillText(...args);
    };
    const rect = drawHead(ctxOf(canvas), head({ hook: "Will it fit?", counter: { value: "7", label: "rings left" } }), place.geometry);
    expect(/^600 ([\d.]+)px/.exec(fonts["Will it fit?"])![1]).toBe(String(112 * 0.82));
    expect(wordsOf(canvas.ctx).find((w) => w.text === "Will it fit?")).toMatchObject({ x: 64, y: 226 });
    expect(rect.y).toBeGreaterThan(0);
    expect(rect.y + rect.height).toBeLessThan(place.square.y);
  });
});

describe("the compositor draws the published head block at export resolution", () => {
  const frameOf = (w: number, h: number, source: ReturnType<typeof fakeCanvas>, options: Parameters<typeof drawRecordingFrame>[5] = {}) => {
    const frame = fakeCanvas(w, h);
    drawRecordingFrame(frame.ctx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, w, h, "#0b0b0d", options, recordingTextLayout(w, h), { seal: null, clipMs: 0 });
    return frame;
  };
  const imageOf = (frame: ReturnType<typeof fakeCanvas>, source: unknown) => (frame.ctx.calls.find((c) => c.name === "drawImage" && c.args[0] === source)!.args.slice(5) as number[]);
  const words = (frame: ReturnType<typeof fakeCanvas>) => wordsOf(frame.ctx).map((w) => w.text);

  it("9:16: the picture where it always was, the block in the bar above it", () => {
    vi.stubGlobal("document", fakeDocument());
    const source = fakeCanvas(600, 600);
    const plain = frameOf(1080, 1920, source);
    publishHead(source, head({ hook: "Will it fit?", counter: { value: "7", unit: "/ 7", label: "rings left" } }));
    const house = frameOf(1080, 1920, source);
    expect(imageOf(house, source)).toEqual(imageOf(plain, source));
    expect(imageOf(house, source)).toEqual([0, 420, 1080, 1080]);
    expect(words(plain)).not.toContain("Will it fit?");
    expect(wordsOf(house.ctx).find((w) => w.text === "Will it fit?")).toMatchObject({ x: 64, y: 384 });
    expect(words(house)).toEqual(expect.arrayContaining(["7", "/ 7", "rings left"]));
  });

  it("a square and a wide frame: the picture under the strip, where headPlace() puts it", () => {
    vi.stubGlobal("document", fakeDocument());
    const source = fakeCanvas(600, 600);
    publishHead(source, head({ hook: "Will it fit?" }));
    expect(imageOf(frameOf(1080, 1080, source), source)).toEqual([150, 262, 780, 780]);
    expect(imageOf(frameOf(1920, 1080, source), source)).toEqual([570, 262, 780, 780]);
    expect(wordsOf(frameOf(1080, 1080, source).ctx).find((w) => w.text === "Will it fit?")).toMatchObject({ x: 64, y: 226 });
  });

  it("a frame with a head block leaves the loop HUD's own lines and room out: its words are in the block", () => {
    vi.stubGlobal("document", fakeDocument());
    const source = fakeCanvas(600, 600);
    const lines = { title: "it grows", subtitle: "will it fill?", counter: "12 bounces", light: false, picture: 1 as const };
    const old = frameOf(1080, 1080, source, { loopHud: () => lines });
    expect(words(old)).toEqual(expect.arrayContaining(["it grows", "12 bounces"]));
    expect(imageOf(old, source)[3]).toBeCloseTo(1080 * loopHudRoom(1080, 1080, lines)!.scale, 6);
    publishHead(source, head({ hook: "It grows", counter: { value: "12", unit: "bounces" } }));
    const house = frameOf(1080, 1080, source, { loopHud: () => lines });
    expect(words(house)).not.toContain("it grows");
    expect(words(house)).not.toContain("12 bounces");
    expect(words(house).sort()).toEqual(["1", "2", "It grows", "bounces"]); // (a numeral is drawn digit by digit, each in its cell)
    expect(imageOf(house, source)).toEqual([150, 262, 780, 780]);
  });

  it("keeps a visitor's Top and Bottom Text where they lie against the picture, and stamps the watermark over the picture it drew", () => {
    vi.stubGlobal("document", fakeDocument());
    const source = fakeCanvas(600, 600);
    publishHead(source, head({ hook: "Will it fit?" }));
    const layout = recordingTextLayout(1080, 1080);
    const frame = fakeCanvas(1080, 1080);
    drawRecordingFrame(frame.ctx as unknown as CanvasRenderingContext2D, source as unknown as HTMLCanvasElement, 1080, 1080, "#0b0b0d", { textOverlay: { topText: "Top", bottomText: "Bottom" } }, layout, { seal: null, clipMs: 0 });
    const y = (text: string) => wordsOf(frame.ctx).find((w) => w.text === text)!.y;
    const k = 780 / 1080;
    const centre = 262 + 390;
    expect(y("Top")).toBeCloseTo(centre + (layout.topY - 540) * k, 6);
    expect(y("Bottom")).toBeCloseTo(centre + (layout.bottomY - 540) * k, 6);
    expect(y("Top")).toBeGreaterThan(262);
    expect(y("Bottom")).toBeLessThan(262 + 780);
    // the free mark is drawn after the block: the last word drawn is not the hook
    const order = frame.ctx.calls.map((c, i) => ({ c, i }));
    const hook = order.find((o) => o.c.name === "fillText" && o.c.args[0] === "Will it fit?")!.i;
    expect(order.some((o) => o.i > hook && ["drawImage", "fillText", "fill"].includes(o.c.name))).toBe(true);
  });

  it("a canvas that published nothing is composed exactly as before", () => {
    vi.stubGlobal("document", fakeDocument());
    const source = fakeCanvas(600, 600);
    const before = frameOf(1080, 1080, source).ctx.calls.map((c) => c.name);
    publishHead(source, head({ hook: "Will it fit?" }));
    publishHead(source, null);
    expect(frameOf(1080, 1080, source).ctx.calls.map((c) => c.name)).toEqual(before);
    expect(imageOf(frameOf(1080, 1080, source), source)).toEqual([0, 0, 1080, 1080]);
  });
});

describe("the decimal mark of the words drawn in the world", () => {
  it("is the head block's: a comma in Polish and Spanish, a point in English, and a grouped thousand is left alone", () => {
    expect(localDecimals("12.37 s", "pl")).toBe("12,37 s");
    expect(localDecimals("+0.4", "es")).toBe("+0,4");
    expect(localDecimals("x1.5 +2.25", "pl")).toBe("x1,5 +2,25");
    expect(localDecimals("12.37 s", "en")).toBe("12.37 s");
    expect(localDecimals("12.37 s")).toBe("12.37 s");
    expect(localDecimals("10.204", "es")).toBe("10.204");
    expect(localDecimals("1. Red", "pl")).toBe("1. Red");
  });
});

describe("the counter's tick (--- plate-redesign --- the feed's strength)", () => {
  const frameAt = (frame: HeadFrame, ms: number | undefined, value: string) => {
    beginHead(frame, undefined, "en", ms);
    handCounter({ value, unit: "/ 7", label: "rings left" });
    endHead();
    return frame.tick ?? 0;
  };

  it("is whole at the change and gone in HEAD_TICK.ms", () => {
    expect(HEAD_TICK).toEqual({ ms: 240, step: 0.16, rest: 480, quiet: 300, cap: 0.69 });
    expect(headTick(0)).toBe(1);
    expect(headTick(120)).toBeCloseTo(0.25, 9);
    expect(headTick(239)).toBeLessThan(0.001);
    for (const ms of [240, 1000, -1, Number.NaN]) expect(headTick(ms)).toBe(0);
  });

  it("ticks when the count changes, on the simulation clock, and not for the run's first count", () => {
    const frame = emptyHead();
    expect(frameAt(frame, 0, "7")).toBe(0);
    expect(frameAt(frame, 500, "7")).toBe(0);
    expect(frameAt(frame, 1000, "6")).toBe(1);
    expect(frameAt(frame, 1120, "6")).toBeCloseTo(0.25, 9);
    expect(frameAt(frame, 1240, "6")).toBe(0);
    // the same frame drawn again (a paused clip) keeps its tick
    expect(frameAt(frame, 1120, "6")).toBe(0); // (the clock ran back: a new run, whose first count does not tick)
    expect(frameAt(frame, 2000, "5")).toBe(1);
    expect(frameAt(frame, 2000, "5")).toBe(1);
  });

  it("does not tick for a count that runs: a change within HEAD_TICK.quiet ms of the last starts none, and never for a time or a decimal", () => {
    const frame = emptyHead();
    frameAt(frame, 0, "1");
    expect(frameAt(frame, 1000, "2")).toBe(1);
    expect(frameAt(frame, 1100, "3")).toBeCloseTo(headTick(100), 9); // (the tick that runs plays out: it does not start over)
    expect(frameAt(frame, 1300, "4")).toBe(0);
    expect(frameAt(frame, 1479, "5")).toBe(0);
    expect(frameAt(frame, 1480, "6")).toBe(0); // (the rest is over, but the count still runs: it stands at its size and is read)
    // a count that changes every frame never ticks again, for as long as it runs
    let last = 1480;
    for (let ms = 1500; ms < 4000; ms += 16) expect(frameAt(frame, (last = ms), String(ms))).toBe(0);
    // once it has stood for HEAD_TICK.quiet ms, the next change ticks
    expect(frameAt(frame, last + HEAD_TICK.quiet - 1, "7")).toBe(0);
    expect(frameAt(frame, last + 2 * HEAD_TICK.quiet - 1, "8")).toBe(1);
    // two calm changes less than HEAD_TICK.rest apart: one tick, played out
    const calm = emptyHead();
    frameAt(calm, 0, "1");
    expect(frameAt(calm, 1000, "2")).toBe(1);
    expect(frameAt(calm, 1000 + HEAD_TICK.quiet, "3")).toBe(0);
    expect(frameAt(calm, 1000 + HEAD_TICK.quiet + HEAD_TICK.rest, "4")).toBe(1);
    const clock = emptyHead();
    frameAt(clock, 0, "0.0");
    for (let ms = 16; ms < 2000; ms += 16) expect(frameAt(clock, ms, (ms / 1000).toFixed(1))).toBe(0);
    const time = emptyHead();
    frameAt(time, 0, "0:07");
    expect(frameAt(time, 1000, "0:08")).toBe(0);
    const grouped = emptyHead();
    frameAt(grouped, 0, "1\u00a0204");
    expect(frameAt(grouped, 1000, "1\u00a0205")).toBe(1);
  });

  it("ticks at every count round a thousand, in the three languages, and never for a decimal", () => {
    for (const locale of ["en", "pl", "es"]) {
      for (const base of [998, 9998]) {
        const frame = emptyHead();
        frameAt(frame, 0, houseCount(base, locale));
        for (let i = 1; i <= 3; i++) expect(frameAt(frame, i * 1000, houseCount(base + i, locale)), `${locale} ${base + i}`).toBe(1);
      }
    }
    for (const [from, to] of [["12,4", "12,5"], ["1.25", "1.26"], ["1,20", "1,21"], ["1:204", "1:205"]]) {
      const frame = emptyHead();
      frameAt(frame, 0, from);
      expect(frameAt(frame, 1000, to), to).toBe(0);
    }
  });

  it("ticks for a score of two when a side scores (\"2 : 1\", its colon set off by spaces), as for a whole count", () => {
    const score = emptyHead();
    frameAt(score, 0, "0 : 0");
    expect(frameAt(score, 500, "0 : 0")).toBe(0);
    expect(frameAt(score, 1000, "1 : 0")).toBe(1);
    expect(frameAt(score, 1120, "1 : 0")).toBeCloseTo(0.25, 9);
    expect(frameAt(score, 3000, "1 : 1")).toBe(1);
    expect(frameAt(score, 6000, "10 : 1")).toBe(1);
  });

  it("does not tick without a clock (a still, a frame from a test), and a frame with no counter keeps none", () => {
    const frame = emptyHead();
    frameAt(frame, undefined, "7");
    expect(frameAt(frame, undefined, "6")).toBe(0);
    expect(frameAt(frame, Number.NaN, "5")).toBe(0);
    beginHead(frame, undefined, "en", 100);
    expect(endHead()!.tick).toBe(0);
  });

  it("draws the numeral a step larger from its own right end about its middle height, clear of its label, and leaves the hook where it was", () => {
    const g = headPlace(1080, 1920).geometry;
    const draw = (tick: number) => {
      const frame = emptyHead();
      beginHead(frame, undefined, "en");
      handHook("Will it get out?");
      handCounter({ value: "6", unit: "/ 7", label: "rings left" });
      endHead();
      frame.tick = tick;
      const canvas = fakeCanvas(1080, 1920);
      const rect = drawHead(canvas.ctx as unknown as CanvasRenderingContext2D, frame, g);
      return { calls: canvas.ctx.calls, rect, lay: headLayout(canvas.ctx as unknown as CanvasRenderingContext2D, frame, g) };
    };
    const still = draw(0);
    const ticking = draw(1);
    expect(still.calls.some((c) => c.name === "scale")).toBe(false);
    const scales = ticking.calls.filter((c) => c.name === "scale").map((c) => c.args);
    expect(scales).toEqual([[1 + HEAD_TICK.step, 1 + HEAD_TICK.step]]);
    const at = ticking.calls.findIndex((c) => c.name === "scale");
    expect(ticking.calls[at - 1].name).toBe("translate");
    const digit = HEAD_TICK.cap * HEAD.numeral * g.k; // (a digit's height)
    const foot = (ticking.calls[at - 1].args as number[])[1];
    expect(foot).toBeCloseTo(g.base + 0.5 * HEAD_TICK.step * digit, 9);
    // the swollen numeral's top stays under the label's descenders with air between them (grown from the baseline it left 4 px)
    expect(foot - (1 + HEAD_TICK.step) * digit - (g.base - (HEAD.labelRise - 0.22 * HEAD.label) * g.k)).toBeGreaterThanOrEqual(8 * g.k);
    expect((ticking.calls[at - 1].args as number[])[0]).toBeLessThan(g.x1); // (the numeral's right end: left of its unit)
    // the hook's lines, size and place are the same with and without the tick
    expect(ticking.lay).toEqual(still.lay);
    const words = (calls: typeof still.calls) => calls.filter((c) => c.name === "fillText" && c.args[0] === "Will it get out?").map((c) => c.args);
    expect(words(ticking.calls)).toEqual(words(still.calls));
    expect(ticking.rect).toEqual(still.rect);
    expect(ticking.calls.filter((c) => c.name === "save").length).toBe(ticking.calls.filter((c) => c.name === "restore").length);
  });
});

// --- heavy-rules --- a hook that names its sides, a colour square before each name (Fight League's head)
describe("a hook in parts", () => {
  const duel = [{ text: "Thor or ", swatch: "#c9ccd9" }, { text: "Loki?", swatch: "#4cc38a" }];
  const given = (parts: { text: string; swatch?: string }[], over: Partial<HeadFrame> = {}): HeadFrame => {
    const frame = emptyHead();
    beginHead(frame);
    handHookParts(parts);
    endHead();
    return Object.assign(frame, over);
  };
  /** The squares drawn, by colour. */
  function squaresOf(ctx: FakeContext) {
    return ctx.calls.filter((c) => c.name === "fillRect").map((c) => c.args as number[]);
  }

  it("a frame without them is laid out and drawn exactly as one that never knew of them", () => {
    for (const over of [{ hook: "Who wins?" }, { hook: "Will they ever all land at once in the same place again?", sub: "run 4", counter: { value: "12", unit: "/ 40", label: "left" } }, { hook: "Who wins?", verdict: { text: "Amber wins.", swatch: "#e8c268" }, note: "in time" }]) {
      for (const [w, h] of [[1080, 1920], [1080, 1080], [1920, 1080]]) {
        const g = headPlace(w, h).geometry;
        const [plain, empty, stale] = [fakeCanvas(w, h), fakeCanvas(w, h), fakeCanvas(w, h)];
        drawHead(ctxOf(plain), head(over), g);
        drawHead(ctxOf(empty), head({ ...over, hookParts: undefined }), g);
        // (parts whose words the hook no longer says are nothing: a split screen's row takes the hook away and keeps the rest)
        drawHead(ctxOf(stale), head({ ...over, hookParts: duel }), g);
        expect(empty.ctx.calls).toEqual(plain.ctx.calls);
        expect(stale.ctx.calls).toEqual(plain.ctx.calls);
        expect(headLayout(ctxOf(plain), head(over), g).parts).toBeUndefined();
      }
    }
  });

  it("is the frame's hook as one text too, without emoji or exclamation marks, a name's capitals kept; a hook handed later takes its place", () => {
    expect(handHookParts(duel)).toBe(false); // (no head block open: the caller draws its own)
    const frame = emptyHead();
    beginHead(frame);
    expect(handHookParts([{ text: "SCP-173! \u{1F480} or ", swatch: "#fff" }, { text: "Loki?", swatch: "#000" }])).toBe(true);
    expect(frame.hook).toBe("SCP-173 or Loki?");
    expect(frame.hookParts).toEqual([{ text: "SCP-173 or ", swatch: "#fff" }, { text: "Loki?", swatch: "#000" }]);
    handHook("");
    expect(frame.hookParts).toBeDefined();
    handHook("My own words");
    expect(frame.hook).toBe("My own words");
    expect(frame.hookParts).toBeUndefined();
    handHookParts([{ text: "", swatch: "#fff" }]);
    expect(frame.hook).toBe("My own words");
    beginHead(frame);
    expect([frame.hook, frame.hookParts]).toEqual(["", undefined]);
  });

  it("one line at 112 in a 9:16 frame: a square of 0.52 of the letters before each name, 0.2 from it, its top edge 0.61 over the baseline", () => {
    const canvas = fakeCanvas(1080, 1920);
    const g = headPlace(1080, 1920).geometry;
    drawHead(ctxOf(canvas), given([{ text: "Rei or ", swatch: "#fff" }, { text: "Kai?", swatch: "#000" }]), g);
    const words = wordsOf(canvas.ctx);
    expect(words.map((w) => [w.text, w.y])).toEqual([["Rei or ", 384], ["Kai?", 384]]);
    const [a, b] = squaresOf(canvas.ctx);
    expect(a[0]).toBe(64);
    expect(a[1]).toBeCloseTo(384 - 0.61 * 112, 6);
    expect(a.slice(2)).toEqual([0.52 * 112, 0.52 * 112]);
    expect(words[0].x).toBeCloseTo(64 + 0.72 * 112, 6);
    // the second square stands clear of the word before it, its name 0.2 after it
    expect(b[0]).toBeCloseTo(words[0].x + 0.56 * 7 * 112 + 0.2 * 112, 6);
    expect(words[1].x).toBeCloseTo(b[0] + 0.72 * 112, 6);
  });

  it("shrinks to 60 before it takes a second line; two lines are 96 or less, the first 1.02 lines higher; no name is ever cut", () => {
    const g = headPlace(1080, 1920).geometry;
    const ctx = ctxOf();
    const long = headLayout(ctx, given([{ text: "Rick Sanchez or ", swatch: "#fff" }, { text: "Megatron?", swatch: "#000" }]), g);
    expect(long.lines).toHaveLength(1);
    expect(long.size).toBeLessThan(HEAD.hook);
    expect(long.size).toBeGreaterThanOrEqual(HEAD_PARTS.floor);
    const canvas = fakeCanvas(1080, 1920);
    const two = given([{ text: "Spider-Man + Batman or\n", swatch: "#fff" }, { text: "Venom + Joker?", swatch: "#000" }]);
    const lay = headLayout(ctx, two, g);
    expect(lay.lines).toEqual(["Spider-Man + Batman or", "Venom + Joker?"]);
    expect(lay.size).toBeLessThanOrEqual(HEAD_PARTS.two);
    drawHead(ctxOf(canvas), two, g);
    const words = wordsOf(canvas.ctx);
    expect(words[1].y).toBe(384);
    expect(words[0].y).toBeCloseTo(384 - 1.02 * lay.size, 6);
    // names no two lines hold at the floor go on shrinking, whole
    const names = ["Extraordinarily Long Name", "Another Very Long Name Indeed", "A Third Name As Long", "And The Fourth Of Them All"];
    const four = headLayout(ctx, given(names.map((n, i) => ({ text: i < 3 ? `${n}, ` : `${n}?`, swatch: "#fff" }))), g);
    expect(four.size).toBeLessThan(HEAD_PARTS.floor);
    expect(four.lines).toHaveLength(2);
    expect(four.lines.join(" ")).toBe(`${names.join(", ")}?`);
  });

  it("the block of a wide frame is the 952 px over its world (x 484 of 1920), the verdict and the number in it; a live stage's strip and a square keep their own width", () => {
    const wide = headPlace(1920, 1080).geometry;
    const at = (frame: HeadFrame, g = wide) => {
      const canvas = fakeCanvas(1920, 1080);
      drawHead(ctxOf(canvas), frame, g);
      return { squares: squaresOf(canvas.ctx), words: wordsOf(canvas.ctx) };
    };
    expect(at(given(duel)).squares[0][0]).toBeCloseTo(484, 6);
    expect(headLayout(ctxOf(), given(duel), wide).leftWidth).toBeCloseTo(952, 6);
    expect(at(given(duel, { verdict: { text: "Thor wins.", swatch: "#fff" } })).squares[0][0]).toBeCloseTo(484, 6);
    const number = at(given(duel, { counter: { value: "3" } })).words.find((w) => w.text === "3")!;
    expect(number.x).toBeLessThan(484 + 952);
    expect(number.x).toBeGreaterThan(484 + 952 - 0.7 * HEAD.numeral);
    const square = headPlace(1080, 1080).geometry;
    expect(at(given(duel), square).squares[0][0]).toBeCloseTo(64, 6);
    const live = headStage(850, 477, 477, 238.5)!.geometry;
    expect(at(given(duel), live).squares[0][0]).toBeCloseTo(live.x0, 6);
    // --- heavy-rules --- (a frame that asks for that column has it whatever its hook says, for that frame alone; a live strip is it already)
    const asked = beginHead(emptyHead());
    keepHeadColumn();
    handHook("Who wins?", 1);
    endHead();
    expect(asked.column).toBe(true);
    expect(at(asked).words[0].x).toBeCloseTo(484, 6);
    expect(at(asked, live).words[0].x).toBeCloseTo(live.x0, 6);
    expect(at(asked, square).words[0].x).toBeCloseTo(64, 6);
    expect(beginHead(asked).column).toBeUndefined();
    endHead();
    keepHeadColumn(); // (no frame open: nothing)
    // (and without parts the block keeps the column headPlace() gives)
    expect(at(head({ hook: "Who wins?" })).words[0].x).toBeCloseTo(wide.x0, 6);
  });
});
