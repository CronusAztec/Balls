/*
 * --- plate-redesign --- The canvas' type (src/components/simulator/clipType.ts over src/lib/recording/clipText.ts): the two
 * faces' font strings, the loader's contract without a document, tabular figures, the fit rules (shrink in steps, wrap to
 * two lines) and the case of a clip's words. And the promise that the lane's files draw no word in a system stack.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIP_FONT_FAMILY, FONT_FAMILY } from "@/app/fonts";
import {
  capitalFirst,
  CLIP_FAMILY,
  CLIP_STACK,
  TEXT_FAMILY,
  TEXT_STACK,
  clipFont,
  clipFontEpoch,
  clipFontsLoaded,
  clipFontsReady,
  clipWidth,
  cutLine,
  fillTabular,
  fitLines,
  fitSteps,
  plainWords,
  sentenceCase,
  stripEmoji,
  tabularCell,
  tabularWidth,
  textFont,
  verdictWords,
  wrapTwo,
  wrapWords,
} from "@/components/simulator/clipType";

/** A context that measures every glyph at 0.5 em, the digit 1 at 0.3 em, and records what it draws. */
function measurer() {
  const drawn: { text: string; x: number; y: number; align: string }[] = [];
  const ctx = {
    font: "10px sans-serif",
    textAlign: "left" as CanvasTextAlign,
    measureText(text: string) {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10);
      let w = 0;
      for (const ch of text) w += (ch === "1" ? 0.3 : 0.5) * size;
      return { width: w };
    },
    fillText(text: string, x: number, y: number) {
      drawn.push({ text, x, y, align: this.textAlign });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn };
}

describe("the clip's faces", () => {
  it("names the families the site's stylesheet declares, the narrow one first for a clip's words", () => {
    expect([TEXT_FAMILY, CLIP_FAMILY]).toEqual([FONT_FAMILY, CLIP_FONT_FAMILY]);
    expect(CLIP_STACK).toBe('"Archivo Clip", "Archivo", sans-serif');
    expect(TEXT_STACK).toBe('"Archivo", sans-serif');
    expect(clipFont(96)).toBe('600 96px "Archivo Clip", "Archivo", sans-serif');
    expect(clipFont(50, 500)).toBe('500 50px "Archivo Clip", "Archivo", sans-serif');
    expect(textFont(34)).toBe('500 34px "Archivo", sans-serif');
    // a fitted size is kept as it is: rounding it up would run a fitted line past its room
    expect(clipFont(43.27)).toBe('600 43.27px "Archivo Clip", "Archivo", sans-serif');
  });

  it("is loaded at once where there is no document, so a test and a worker draw without waiting", async () => {
    const before = clipFontEpoch();
    await clipFontsReady();
    expect(clipFontsLoaded()).toBe(true);
    expect(clipFontEpoch()).toBeGreaterThanOrEqual(before);
    expect(clipFontsReady()).toBe(clipFontsReady());
  });

  it("asks the browser for both files of both families: letters of the latin and of the latin-ext (Polish) file", () => {
    const source = readFileSync(path.join(process.cwd(), "src/components/simulator/clipType.ts"), "utf8");
    expect(source).toMatch(/fonts\.load\(face, SAMPLE\)/);
    const sample = /const SAMPLE = "([^"]+)"/.exec(source)![1];
    for (const letter of ["A", "0", "ą", "ł", "ż", "ñ", "é"]) expect(sample, letter).toContain(letter);
    expect(source).toMatch(/`600 40px "\$\{CLIP_FAMILY\}"`/);
    expect(source).toMatch(/`500 40px "\$\{TEXT_FAMILY\}"`/);
  });

  it("is what the fast export waits for before its first frame, and what the canvas asks for at mount", () => {
    const canvas = readFileSync(path.join(process.cwd(), "src/components/simulator/Canvas.tsx"), "utf8");
    expect(canvas).toContain("void clipFontsReady();");
    expect(canvas).toMatch(/return clipFontsLoaded\(\) [^\n]*&& \(!pics\.ballImage \|\| imageLoadedRef\.current\)/);
  });
});

describe("no system font stack is left in the core's files", () => {
  const FILES = [
    "src/components/simulator/endBanner.ts",
    "src/components/simulator/captionsRenderer.ts",
    "src/components/simulator/themeRenderer.ts",
    "src/components/simulator/liveMarkHud.ts",
    "src/components/simulator/riggedRenderer.ts",
    "src/components/simulator/fastRenderCanvas.tsx",
    "src/components/simulator/splitScreenCanvas.tsx",
    "src/lib/loop/hud.ts",
    "src/lib/captions.ts",
    "src/lib/recording/recorder.ts",
    "src/lib/recording/fastRender.ts",
    "src/lib/recording/headBlock.ts",
    // --- plate-redesign --- every renderer that draws in the house look, and the look's own files
    "src/components/simulator/ringHouseRenderer.ts",
    "src/components/simulator/houseFeed.ts",
    "src/components/simulator/houseEvents.ts",
    "src/components/simulator/ringModesRenderer.ts",
    "src/components/simulator/exitSplatRenderer.ts",
    "src/components/simulator/shatterRenderer.ts",
    "src/components/simulator/multiplySwarmRenderer.ts",
    "src/components/simulator/growRenderer.ts",
    "src/components/simulator/linesRenderer.ts",
    "src/components/simulator/paintRenderer.ts",
    "src/components/simulator/portalRenderer.ts",
    "src/components/simulator/powerLayersRenderer.ts",
    "src/components/simulator/multiplierRenderer.ts",
    "src/components/simulator/colourSortRenderer.ts",
    "src/components/simulator/conveyorRenderer.ts",
    "src/components/simulator/dropRenderer.ts",
    "src/components/simulator/beatDropRenderer.ts",
    "src/components/simulator/beatMachineRenderer.ts",
    "src/components/simulator/songRingRenderer.ts",
    "src/components/simulator/vortexRenderer.ts",
    "src/components/simulator/funnelRenderer.ts",
    "src/components/simulator/pendulumRenderer.ts",
    "src/components/simulator/polyrhythmRenderer.ts",
    "src/components/simulator/phaseSpiralRenderer.ts",
    "src/components/simulator/doublePendulumRenderer.ts",
    "src/components/simulator/chaosFanRenderer.ts",
    "src/components/simulator/orbGridRenderer.ts",
    "src/components/simulator/orbRhythmRenderer.ts",
    "src/components/simulator/starChordsRenderer.ts",
    "src/components/simulator/hoopsRenderer.ts",
    "src/components/simulator/ellipseFociRenderer.ts",
    // (Fight League, the Beat Runner, the Journey and Mode Lab: A3-special; fightLeague/text.ts is the fighters' own loader of the same faces)
    "src/components/simulator/fightLeagueRenderer.ts",
    "src/components/simulator/fightLeague/house.ts",
    "src/components/simulator/runnerHouseRenderer.ts",
    "src/components/simulator/journeyRenderer.ts",
    "src/components/simulator/journeyHouseRenderer.ts",
    "src/components/simulator/blueprintRenderer.ts",
    "src/components/simulator/blueprintHouseRenderer.ts",
    // (the battle modes: A1-battle)
    "src/components/simulator/sideHouse.ts",
    "src/components/simulator/arenaRenderer.ts",
    "src/components/simulator/battleHouseRenderer.ts",
    "src/components/simulator/territoryRenderer.ts",
    "src/components/simulator/territoryHouseRenderer.ts",
    "src/components/simulator/stringBattleRenderer.ts",
    "src/components/simulator/stringBattleHouseRenderer.ts",
    "src/components/simulator/stringCircleRenderer.ts",
    "src/components/simulator/stringDuelRenderer.ts",
    "src/components/simulator/landClaimRenderer.ts",
    "src/components/simulator/landClaimHouseRenderer.ts",
    // (the fields with their own lines: A2-field)
    "src/components/simulator/ctfHouseRenderer.ts",
    "src/components/simulator/mazeRenderer.ts",
    "src/components/simulator/mazeHouseRenderer.ts",
    "src/components/simulator/raceHouseRenderer.ts",
    "src/components/simulator/jdmRhythmRenderer.ts",
    "src/components/simulator/paddleHouseRenderer.ts",
    "src/components/simulator/bullseyeRenderer.ts",
    "src/components/simulator/brickRebuildRenderer.ts",
    "src/components/simulator/boxRenderer.ts",
    "src/components/simulator/collideRenderer.ts",
    "src/components/simulator/illusionRenderer.ts",
    "src/components/simulator/waveTankRenderer.ts",
    "src/components/simulator/sandPlateRenderer.ts",
    "src/components/simulator/drawingMachineRenderer.ts",
    "src/components/simulator/mergeRingRenderer.ts",
    "src/components/simulator/perfectFitRenderer.ts",
    "src/components/simulator/spiralGlassRenderer.ts",
    "src/components/simulator/glassRenderer.ts",
  ];
  it("draws every word through the clip's type: no sans-serif, serif, monospace or Georgia literal", () => {
    for (const file of FILES) {
      const source = readFileSync(path.join(process.cwd(), file), "utf8");
      expect(source, file).not.toMatch(/px (?:sans-serif|serif|monospace)|Georgia|ui-monospace|Times New Roman/);
    }
  });

  it("keeps two glyph sprites in a system face on purpose: an emoji is no word (the ball's and a team's own emoji)", () => {
    const canvas = readFileSync(path.join(process.cwd(), "src/components/simulator/Canvas.tsx"), "utf8");
    const teams = readFileSync(path.join(process.cwd(), "src/components/simulator/teamsRenderer.ts"), "utf8");
    expect(canvas.match(/px (?:sans-serif|serif|monospace)/g)).toEqual(["px serif"]);
    expect(teams.match(/px (?:sans-serif|serif|monospace)/g)).toEqual(["px serif", "px serif"]);
    expect(teams).not.toMatch(/ui-monospace|Menlo|Consolas/);
  });

  // --- plate-redesign --- (A2-field) the race draws its words in the clip's type too; a roster's own emoji is its one sprite
  it("keeps one glyph sprite in a system face in the race: a team's own emoji, and no word", () => {
    const race = readFileSync(path.join(process.cwd(), "src/components/simulator/raceRenderer.ts"), "utf8");
    expect(race.match(/px (?:sans-serif|serif|monospace)/g)).toEqual(["px serif"]);
    expect(race).toMatch(/g\.font = "52px serif";/);
    expect(race).not.toMatch(/Georgia|ui-monospace|Times New Roman|Menlo|Consolas/);
  });
});

describe("tabular figures", () => {
  it("gives every digit the widest digit's cell, so a ticking number never moves its neighbours", () => {
    const { ctx } = measurer();
    ctx.font = clipFont(100);
    expect(tabularCell(ctx)).toBe(50);
    expect(ctx.measureText("111").width).toBe(90);
    expect(tabularWidth(ctx, "111")).toBe(150);
    expect(tabularWidth(ctx, "808")).toBe(150);
    expect(tabularWidth(ctx, "1.1 s")).toBe(50 + 50 + 50 + 100);
    expect(tabularWidth(ctx, "")).toBe(0);
  });

  it("draws each digit centred in its cell, from the left, the centre or the right, and leaves the alignment as it was", () => {
    const { ctx, drawn } = measurer();
    ctx.font = clipFont(100);
    ctx.textAlign = "center";
    expect(fillTabular(ctx, "17", 1000, 40, "right")).toBe(100);
    expect(drawn).toEqual([
      { text: "1", x: 900 + 10, y: 40, align: "left" },
      { text: "7", x: 950, y: 40, align: "left" },
    ]);
    expect(ctx.textAlign).toBe("center");
    drawn.length = 0;
    fillTabular(ctx, "x1", 0, 0, "left");
    expect(drawn.map((d) => [d.text, d.x])).toEqual([["x", 0], ["1", 60]]);
    drawn.length = 0;
    fillTabular(ctx, "88", 500, 0, "center");
    expect(drawn.map((d) => d.x)).toEqual([450, 500]);
  });
});

describe("the fit rules", () => {
  const font = (size: number) => clipFont(size);

  it("shrinks in steps to the first size that fits, and stops at the floor", () => {
    const { ctx } = measurer();
    // 10 glyphs: 5 em wide
    expect(fitSteps(ctx, "abcdefghij", font, 150, 96, 6, 750)).toBe(150);
    expect(fitSteps(ctx, "abcdefghij", font, 150, 96, 6, 700)).toBe(138);
    expect(fitSteps(ctx, "abcdefghij", font, 150, 96, 6, 481)).toBe(96);
    expect(fitSteps(ctx, "abcdefghij", font, 150, 96, 6, 10)).toBe(96);
    expect(clipWidth(ctx, "abcd", font(100))).toBe(200);
  });

  it("wraps at spaces, and to the two most even lines that both fit", () => {
    const { ctx } = measurer();
    ctx.font = font(100);
    expect(wrapWords(ctx, "aa bb cc dd", 260)).toEqual(["aa bb", "cc dd"]);
    expect(wrapWords(ctx, "aaaaaaaaaa bb", 200)).toEqual(["aaaaaaaaaa", "bb"]);
    expect(wrapTwo(ctx, "aa bb", 1000)).toEqual(["aa bb"]);
    expect(wrapTwo(ctx, "aa bb cc dd", 300)).toEqual(["aa bb", "cc dd"]);
    expect(wrapTwo(ctx, "aa bb cc dddddd", 420)).toEqual(["aa bb cc", "dddddd"]);
    expect(wrapTwo(ctx, "aa bb cc dddddd", 399)).toBeNull();
    expect(wrapTwo(ctx, "aaaaaaaaaaaa", 300)).toBeNull();
    expect(wrapTwo(ctx, "aaaa bbbb cccc dddd eeee", 300)).toBeNull();
    expect(wrapTwo(ctx, "   ", 300)).toEqual([]);
  });

  it("breaks the names of a side after a plus only: no name stands on two lines", () => {
    const { ctx } = measurer();
    ctx.font = font(100);
    const win = "Leatherface + Mr. Incredible + Sonic win.";
    expect(wrapTwo(ctx, win, 1300)).toEqual(["Leatherface + Mr.", "Incredible + Sonic win."]);
    expect(wrapTwo(ctx, win, 1400, true)).toEqual(["Leatherface +", "Mr. Incredible + Sonic win."]);
    expect(wrapTwo(ctx, win, 1300, true)).toBeNull();
    expect(fitLines(ctx, win, font, 100, 100, 72, 8, 1300, true).lines).toEqual(["Leatherface +", "Mr. Incredible + Sonic win."]);
    expect(wrapTwo(ctx, win, 5000, true)).toEqual([win]);
    // (names no size holds whole break as any words do)
    const long = "aaaa bbbb cccc dddd eeee ffff + g win.";
    expect(fitLines(ctx, long, font, 100, 100, 72, 8, 400, true)).toEqual(fitLines(ctx, long, font, 100, 100, 72, 8, 400));
  });

  it("sets a line at its one-line size when it fits, else on two lines from the two-line size down by the step to the floor", () => {
    const { ctx } = measurer();
    // 20 glyphs with the spaces: 10 em
    const words = "aaaa bbbb cccc ddddd";
    expect(fitLines(ctx, words, font, 112, 96, 72, 8, 1120)).toEqual({ size: 112, lines: [words] });
    // one line still, at the two-line size, where that fits: "up to two lines"
    expect(fitLines(ctx, words, font, 112, 96, 72, 8, 1119)).toEqual({ size: 96, lines: [words] });
    expect(fitLines(ctx, words, font, 112, 96, 72, 8, 959)).toEqual({ size: 96, lines: ["aaaa bbbb", "cccc ddddd"] });
    // two lines of 10 glyphs (5 em): 96 needs 480, 88 needs 440, 80 needs 400, 72 needs 360
    expect(fitLines(ctx, words, font, 112, 96, 72, 8, 479).size).toBe(88);
    expect(fitLines(ctx, words, font, 112, 96, 72, 8, 439).size).toBe(80);
    expect(fitLines(ctx, words, font, 112, 96, 72, 8, 399).size).toBe(72);
    expect(fitLines(ctx, words, font, 112, 96, 72, 8, 360)).toEqual({ size: 72, lines: ["aaaa bbbb", "cccc ddddd"] });
  });

  it("past the floor keeps two lines: smaller, never under 55 % of the floor, then an ellipsis", () => {
    const { ctx } = measurer();
    const words = "aaaa bbbb cccc ddddd";
    const tight = fitLines(ctx, words, font, 112, 96, 72, 8, 300);
    expect(tight.lines).toEqual(["aaaa bbbb", "cccc ddddd"]);
    expect(tight.size).toBeLessThan(72);
    expect(tight.size).toBeGreaterThanOrEqual(0.55 * 72);
    const lost = fitLines(ctx, "aaaa bbbb cccc dddd eeee ffff gggg hhhh", font, 112, 96, 72, 8, 200);
    expect(lost.lines).toHaveLength(2);
    expect(lost.lines[1].endsWith("…")).toBe(true);
    expect(lost.size).toBeCloseTo(0.55 * 72, 6);
    expect(fitLines(ctx, "", font, 112, 96, 72, 8, 200)).toEqual({ size: 112, lines: [] });
  });

  it("never draws a line wider than its room: words without spaces break between characters, a word too long goes on in the next line", () => {
    const { ctx } = measurer();
    const fits = (text: string, width: number) => {
      const fit = fitLines(ctx, text, font, 112, 96, 72, 8, width);
      ctx.font = font(fit.size);
      expect(fit.lines.length, text).toBeLessThanOrEqual(2);
      for (const line of fit.lines) expect(ctx.measureText(line).width, `${text} | ${line}`).toBeLessThanOrEqual(width);
      return fit;
    };
    // Japanese and Chinese: two whole lines at a size of the rule, no character lost, no line starting with a stop
    const japanese = "このボールは最後の輪から抜け出せるのか、最後まで見て。";
    const two = fits(japanese, 760);
    expect(two.lines.join("")).toBe(japanese);
    expect(two.size).toBeGreaterThanOrEqual(0.55 * 72);
    for (const line of two.lines) expect(line).not.toMatch(/^[、。]/);
    expect(fits("球能逃出最后一个圆环吗", 480).lines.join("")).toBe("球能逃出最后一个圆环吗");
    // one long word: both lines are used, and what is still too long ends in an ellipsis
    const long = fits("w".repeat(60), 400);
    expect(long.lines).toHaveLength(2);
    expect(long.lines[0]).toMatch(/^w+$/);
    expect(long.lines[1]).toMatch(/^w+…$/);
    fits(`${"w".repeat(40)} and more words after it`, 400);
    fits(`a ${"w".repeat(60)}`, 400);
    // an emoji or an accented letter is cut whole
    const emoji = fits("👩‍🚀".repeat(20), 400);
    expect(emoji.lines.join("").replace("…", "").replaceAll("👩‍🚀", "")).toBe("");
    expect(cutLine(ctx, "👍🏽👍🏽👍🏽👍🏽👍🏽👍🏽", 200).replace("…", "").replaceAll("👍🏽", "")).toBe("");
  });
});

describe("the case of a clip's words", () => {
  it("turns capitals into sentence case and leaves a line with a lower-case letter as written", () => {
    expect(sentenceCase("ESCAPED!")).toBe("Escaped!");
    expect(sentenceCase("GAME OVER")).toBe("Game over");
    expect(sentenceCase("IT WAS A CIRCLE!")).toBe("It was a circle!");
    expect(sentenceCase("9 Gerald made it home")).toBe("9 Gerald made it home");
    expect(sentenceCase("Red wins")).toBe("Red wins");
    expect(sentenceCase("¡ESCAPÓ!")).toBe("¡Escapó!");
    expect(sentenceCase("UCIEKŁA!", "pl")).toBe("Uciekła!");
    expect(sentenceCase("12 / 40")).toBe("12 / 40");
  });

  it("gives a hook its capital first letter past any mark before it, and leaves the rest as written", () => {
    expect(capitalFirst("it grows")).toBe("It grows");
    expect(capitalFirst("¿conseguirá salir antes de que Gerald llegue?")).toBe("¿Conseguirá salir antes de que Gerald llegue?");
    expect(capitalFirst("“czy się wydostanie?”", "pl")).toBe("“Czy się wydostanie?”");
    expect(capitalFirst("łódź płynie", "pl")).toBe("Łódź płynie");
    expect(capitalFirst("Will it fit?")).toBe("Will it fit?");
    expect(capitalFirst("7 rings, one ball")).toBe("7 rings, one ball");
    expect(capitalFirst("12 / 40")).toBe("12 / 40");
    expect(capitalFirst("x2 x4 x8… until it breaks.")).toBe("x2 x4 x8… until it breaks.");
    expect(capitalFirst("xylophone")).toBe("Xylophone");
    expect(capitalFirst("")).toBe("");
  });

  it("says a verdict with a full stop: no exclamation mark, no emoji, a question keeps its mark", () => {
    expect(verdictWords("ESCAPED!")).toBe("Escaped.");
    expect(verdictWords("Escaped.")).toBe("Escaped.");
    expect(verdictWords("¡ESCAPÓ!")).toBe("Escapó.");
    expect(verdictWords("🏆 Red wins!")).toBe("Red wins.");
    expect(verdictWords("🏆 🇵🇱 Poland wins!")).toBe("Poland wins.");
    expect(verdictWords("OUTGREW THE ARENA")).toBe("Outgrew the arena.");
    expect(verdictWords("Who wins?")).toBe("Who wins?");
    expect(verdictWords("KO!")).toBe("Ko.");
    expect(verdictWords("SWAP! Red ⇄ Blue")).toBe("SWAP Red ⇄ Blue.");
    expect(verdictWords("  ")).toBe("");
    expect(verdictWords("🏆")).toBe("");
  });

  it("strips emoji and exclamation marks from a counter's or a result's words and keeps the rest", () => {
    expect(stripEmoji("⚡ 900 px/s")).toBe("900 px/s");
    expect(stripEmoji("Poland 🇵🇱")).toBe("Poland");
    expect(plainWords("7 rings in 23.4s")).toBe("7 rings in 23.4s");
    expect(plainWords("3 TELEPORTS!")).toBe("3 Teleports");
    expect(plainWords("¡12 rebotes!")).toBe("12 rebotes");
  });
});
