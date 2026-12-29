/*
 * --- plate-redesign --- The house look through the core's renderers: the end banner and the teams' winner banner hand
 * their verdict to the head block and draw no plate, trophy or confetti in it, and draw their plate as before in every
 * other look; the canvas' wiring of the look (its switches, the frame it publishes); and the words the core draws, in
 * sentence case with a full stop in en, pl and es.
 */
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EndBannerLayer } from "@/components/simulator/endBanner";
import { TeamLayer, type CanvasTeamOptions, type TeamLabels } from "@/components/simulator/teamsRenderer";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { CLIP } from "@/lib/clipLook";
import { emptyStats, type BallStats } from "@/lib/physics/ballStats";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { beginHead, emptyHead, endHead } from "@/lib/recording/headBlock";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { THEMES, applyTheme, themeById } from "@/lib/themes";
import { fakeCanvas, fakeDocument } from "./fakeCanvas";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

afterEach(() => {
  endHead();
  vi.unstubAllGlobals();
});

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const DRAWS = ["fill", "stroke", "fillRect", "fillText", "strokeText", "drawImage", "roundRect", "rect", "arc"];

describe("the theme of the house look", () => {
  it("is the row plate: bone lines, a vermilion ball, cobalt second, the flat ground, no gradient", () => {
    const plate = themeById("plate")!;
    expect(plate).toMatchObject({
      id: "plate",
      nameKey: "themePlate",
      circleColor: CLIP.bone,
      ballColor: CLIP.vermilion,
      ballColor2: CLIP.cobalt,
      lineColor: CLIP.bone,
      background: { type: "solid", colors: [CLIP.ground, CLIP.ground] },
      trailColors: [CLIP.vermilion, CLIP.vermilion],
    });
    expect(THEMES[0]).toBe(plate); // the first card after Spectrum
    const look = applyTheme(defaultSettings("classic"), "plate");
    expect(look.themeId).toBe("plate");
    expect([look.backgroundType, look.backgroundColors]).toEqual(["solid", [CLIP.ground, CLIP.ground]]);
  });

  it("is named Plate, in the words of each language, and the look without a theme is shown as Spectrum", () => {
    const names = (m: { Controls: Record<string, unknown> }) => [m.Controls.themePlate, m.Controls.themeDefault];
    expect(names(en as never)).toEqual(["Plate", "Spectrum"]);
    expect(names(pl as never)).toEqual(["Plansza", "Spektrum"]);
    expect(names(es as never)).toEqual(["Lámina", "Espectro"]);
  });
});

describe("the end banner in the house look", () => {
  const words = { title: "ESCAPED!", sub: "7 rings in 23.4s", color: "#a3e635" };

  it("hands the verdict to the head block and draws nothing over the picture: no plate, no border, no words", () => {
    const canvas = fakeCanvas(1080, 1080);
    const frame = beginHead(emptyHead());
    const layer = new EndBannerLayer();
    layer.draw(canvas.ctx as unknown as CanvasRenderingContext2D, words, 540, 540, 1080, 1000 / 60);
    expect(canvas.ctx.calls.filter((c) => DRAWS.includes(c.name))).toEqual([]);
    expect(frame.verdict!.text).toBe("Escaped.");
    expect(frame.counter).toEqual({ value: "23.4", unit: "s", label: "7 rings in" });
    // the plate has no size where it would have been: nothing for the watermark's badge to avoid
    expect(layer.rect).toEqual({ x: 540, y: 540, w: 0, h: 0 });
  });

  it("keeps the layer's clock, its hold and what it tells the page: shown after the frame, the entrance fading the verdict in", () => {
    const canvas = fakeCanvas(1080, 1080);
    const g = canvas.ctx as unknown as CanvasRenderingContext2D;
    const layer = new EndBannerLayer();
    const frame = emptyHead();
    beginHead(frame);
    layer.draw(g, words, 540, 540, 1080, 1000 / 60);
    layer.endFrame();
    const first = frame.verdict!.alpha!;
    expect(layer.shown).toBe(true);
    expect(layer.fresh()).toBe(true);
    expect(first).toBeGreaterThan(0.2);
    expect(first).toBeLessThan(1);
    for (let i = 0; i < 40; i++) {
      beginHead(frame);
      layer.draw(g, words, 540, 540, 1080, 1000 / 60);
      layer.endFrame();
    }
    expect(frame.verdict!.alpha).toBe(1);
    // a frame without the banner: gone, and the next showing fades in again
    beginHead(frame);
    layer.endFrame();
    expect(layer.shown).toBe(false);
    beginHead(frame);
    layer.draw(g, words, 540, 540, 1080, 1000 / 60);
    expect(frame.verdict!.alpha).toBe(first);
  });

  it("joins the line and the note under the title into the result, and passes a name's colour as the square", () => {
    const frame = beginHead(emptyHead());
    const layer = new EndBannerLayer();
    const g = fakeCanvas(1080, 1080).ctx as unknown as CanvasRenderingContext2D;
    layer.draw(g, { title: "Amber wins.", sub: "3 rounds to 2", note: "seed 7", color: "#ffffff", swatch: CLIP.amber }, 540, 540, 1080, 16);
    expect(frame.verdict).toMatchObject({ text: "Amber wins.", swatch: CLIP.amber });
    expect(frame.counter).toEqual({ value: "7", label: "3 rounds to 2 · seed" });
  });

  it("draws its plate as before in every other look: the same words, in the clip's faces", () => {
    const canvas = fakeCanvas(1080, 1080);
    const fonts: string[] = [];
    const fillText = canvas.ctx.fillText as (...a: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      fonts.push(canvas.ctx.font);
      fillText(...args);
    };
    const layer = new EndBannerLayer();
    layer.draw(canvas.ctx as unknown as CanvasRenderingContext2D, words, 540, 540, 1080, 16);
    expect(canvas.ctx.calls.filter((c) => c.name === "fillText").map((c) => c.args[0])).toEqual(["ESCAPED!", "7 rings in 23.4s"]);
    expect(canvas.ctx.calls.filter((c) => c.name === "fill")).toHaveLength(1);
    expect(layer.rect.w).toBeGreaterThan(300);
    expect(fonts[0]).toMatch(/^600 [\d.]+px "Archivo Clip", "Archivo", sans-serif$/);
    expect(fonts[1]).toMatch(/^500 [\d.]+px "Archivo", sans-serif$/);
  });
});

describe("the teams' winner banner in the house look", () => {
  const LABELS: TeamLabels = { bounces: "Bounces", walls: "Walls", escapes: "Escapes", kills: "Kills", win: "Win", wins: (name) => `${name} wins.`, tie: "It's a tie.", team: (n) => `Team ${n}` };
  const options: CanvasTeamOptions = { roster: [{ name: "Red", color: "#ef4444", emoji: "" }, { name: "Blue", color: "#3b82f6", emoji: "" }], showNames: true, showScoreboard: true, position: "top-left", labels: LABELS };
  const view = { width: 800, height: 450, dtMs: 16, inset: 0, modeBanner: false };

  function finished(): PhysicsEngine {
    const f = finderRequestOfSettings({ ...defaultSettings("classic"), ballCount: 2 } as SimulatorSettings, { width: 800, height: 450 }, 180);
    const e = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, 2) as PhysicsEngine;
    for (let frame = 0; frame < 180 * 60 && !e.isSimulationFinished(); frame++) e.update(1000 / 60, 0);
    expect(e.isSimulationFinished()).toBe(true);
    return e;
  }

  it("is the verdict line with the winner's colour as a square: no plate, no trophy, no confetti", () => {
    vi.stubGlobal("document", fakeDocument());
    const e = finished();
    // every other look: the banner on its plate, the winner's name in it, no trophy
    const plain = new TeamLayer();
    plain.beginFrame(e, options);
    const old = fakeCanvas(800, 450);
    plain.drawOverlay(old.ctx as unknown as CanvasRenderingContext2D, e, view);
    const winner = plain.winnerText();
    expect(["Red", "Blue"]).toContain(winner);
    const oldWords = old.ctx.calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0]));
    expect(oldWords).toContain(`${winner} wins.`);
    expect(oldWords.join(" ")).not.toContain("🏆");
    const confettiOf = (layer: TeamLayer) => (layer as unknown as { confettiCount: number }).confettiCount;
    expect(confettiOf(plain)).toBeGreaterThan(0);
    // the house look, on a fresh layer and run
    const e2 = finished();
    const house = new TeamLayer();
    const frame = beginHead(emptyHead());
    house.beginFrame(e2, options);
    const canvas = fakeCanvas(800, 450);
    house.drawOverlay(canvas.ctx as unknown as CanvasRenderingContext2D, e2, view);
    expect(frame.verdict).toMatchObject({ text: `${winner} wins.`, swatch: winner === "Red" ? "#ef4444" : "#3b82f6" });
    expect(house.verdictTitle).toBe(`${winner} wins.`);
    // the result is one count under one label, the one that decided, not the plate's line of three: both teams are out once here,
    // so it is the walls ("escapes" over 1 is as true of the team that lost)
    const [won, lost] = [winner === "Red" ? 0 : 1, winner === "Red" ? 1 : 0].map((i) => house.statsText(e2).split(",")[i].split("/"));
    expect([Number(won[2]), won[2]]).toEqual([1, lost[2]]);
    expect(Number(won[1])).toBeGreaterThan(Number(lost[1]));
    expect(frame.counter).toEqual({ value: won[1], label: "walls" });
    expect(canvas.ctx.calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0]))).not.toContain(`${winner} wins.`);
    expect(confettiOf(house)).toBe(0);
    // no plate either: the only filled boxes are the scoreboard's, as on a frame before the end
    expect(canvas.ctx.calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0])).join(" ")).not.toMatch(/wins|🏆/u);
  }, 60_000);

  it("keeps the standings as a ruled list, and the leading team's count is the head block's counter", () => {
    vi.stubGlobal("document", fakeDocument());
    const f = finderRequestOfSettings({ ...defaultSettings("classic"), ballCount: 2 } as SimulatorSettings, { width: 800, height: 800 }, 180);
    const e = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, 2) as PhysicsEngine;
    const square = { ...view, height: 800 };
    const text = (c: ReturnType<typeof fakeCanvas>) => c.ctx.calls.filter((call) => call.name === "fillText").map((call) => String(call.args[0]));
    const drawn = (house: boolean, ownCounter = false) => {
      const layer = new TeamLayer();
      const frame = house ? beginHead(emptyHead()) : null;
      layer.beginFrame(e, options);
      const canvas = fakeCanvas(800, 800);
      const box = { x: 0, y: 0, w: 0, h: 0 };
      layer.scoreboardRect(canvas.ctx as unknown as CanvasRenderingContext2D, 800, 800, 0, box);
      layer.drawOverlay(canvas.ctx as unknown as CanvasRenderingContext2D, e, { ...square, ownCounter });
      expect(layer.scoreboardBottom).toBe(box.y + box.h); // what keeps clear of it measures the board that is drawn
      endHead();
      return { canvas, frame, box };
    };
    for (let i = 0; i < 60 * 180 && !engineLed(e); i++) e.update(1000 / 60, 0);
    expect(e.isSimulationFinished()).toBe(false);
    const stats = e.getTeamStats();
    const lead = stats[0].walls >= stats[1].walls ? 0 : 1;

    const plain = drawn(false);
    const house = drawn(true);
    for (const words of [text(plain.canvas), text(house.canvas)]) expect(words).toEqual(expect.arrayContaining(["Bounces", "Walls", "Escapes", "Red", "Blue"]));
    // no rounded plate, no pill, no dot: rectangles only (the field, two hairlines, two squares), and larger type
    expect(plain.canvas.ctx.calls.some((c) => c.name === "arc")).toBe(true);
    expect(house.canvas.ctx.calls.some((c) => ["arc", "fill", "stroke"].includes(c.name))).toBe(false);
    expect(house.canvas.ctx.calls.filter((c) => c.name === "fillRect")).toHaveLength(5);
    expect(house.box.h).toBeGreaterThan(plain.box.h);
    // who leads: its square, what it leads with
    expect(house.frame!.counter).toEqual({ value: String(stats[lead].walls), label: "walls", swatch: lead === 0 ? "#ef4444" : "#3b82f6" });
    // the names over the balls are the look's ink, never a coloured word; every other look keeps the team's colour
    const named = (house: boolean) => {
      const layer = new TeamLayer();
      const frame = house ? beginHead(emptyHead()) : null;
      layer.beginFrame(e, options);
      const canvas = fakeCanvas(800, 800);
      const fills: string[] = [];
      const ctx = canvas.ctx as unknown as CanvasRenderingContext2D;
      const fillText = ctx.fillText.bind(ctx);
      ctx.fillText = (words: string, x: number, y: number) => (fills.push(`${words} ${String(ctx.fillStyle)}`), fillText(words, x, y));
      for (const ball of e.getBalls()) layer.drawBallExtras(ctx, ball, true, false);
      endHead();
      return { fills, ink: frame?.ink.text };
    };
    const inked = named(true);
    expect(inked.fills.length).toBeGreaterThan(0);
    for (const fill of inked.fills) expect(fill.endsWith(` ${inked.ink}`), fill).toBe(true);
    for (const fill of named(false).fills) expect(fill.endsWith(` ${inked.ink}`), fill).toBe(false);
    // the loop HUD's own counter is handed after this layer: the team's keeps out of its way
    expect(drawn(true, true).frame!.counter).toBeNull();
  }, 60_000);

  it("names the count that decided: teams level on escapes are told apart by their walls, then their bounces", () => {
    vi.stubGlobal("document", fakeDocument());
    const stats = (escapes: number, walls: number, bounces: number, firstEscapeMs = -1) => ({ ...emptyStats(), escapes, walls, bounces, firstEscapeMs });
    // a run that is over or not, with the two teams' counts as they are given
    const run = (over: boolean, red: BallStats, blue: BallStats) =>
      ({ isSimulationFinished: () => over, getCurrentModeName: () => "classic", getStatsGeneration: () => 1, getTeamStats: () => [red, blue, ...Array.from({ length: 4 }, () => emptyStats())], config: { ballCount: 2 }, isStringBattleMode: () => false, isTerritoryMode: () => false, isMazeMode: () => false, isFightLeagueMode: () => false, isLandClaimMode: () => false }) as unknown as PhysicsEngine;
    const counterOf = (over: boolean, red: BallStats, blue: BallStats) => {
      const layer = new TeamLayer();
      const frame = beginHead(emptyHead());
      const e = run(over, red, blue);
      layer.beginFrame(e, options);
      layer.drawOverlay(fakeCanvas(800, 800).ctx as unknown as CanvasRenderingContext2D, e, { ...view, height: 800 });
      endHead();
      return frame.counter;
    };
    const red = "#ef4444";
    for (const [a, b, value, label] of [
      [stats(2, 3, 9), stats(1, 5, 9), "2", "escapes"],
      [stats(1, 4, 9), stats(1, 3, 8), "4", "walls"],
      [stats(1, 4, 9), stats(1, 4, 8), "9", "bounces"],
      [stats(0, 0, 7), stats(0, 0, 5), "7", "bounces"],
      // (level on all three: the first one out won, so the count it has)
      [stats(1, 4, 9, 100), stats(1, 4, 9, 200), "1", "escapes"],
    ] as const) {
      expect(counterOf(false, a, b), `${label} while it plays`).toEqual({ value, label, swatch: red });
      expect(counterOf(true, a, b), `${label} at the end`).toEqual({ value, label });
    }
  });
});

/** One team is through more rings than the other, and nobody is out yet. */
const engineLed = (e: PhysicsEngine) => {
  const [a, b] = e.getTeamStats();
  return a.walls !== b.walls && a.escapes + b.escapes === 0;
};

describe("the canvas' wiring of the house look", () => {
  const canvas = read("src/components/simulator/Canvas.tsx");

  it("asks the one predicate, by the theme id the page hands it", () => {
    expect(canvas).toMatch(/houseRef\.current = isHouseLook\(\{ themeId \}\)/);
    expect(read("src/components/simulator/Simulator.tsx")).toContain("themeId={s.themeId}");
    expect(canvas.match(/= isHouseLook\(/g)).toHaveLength(1);
    expect(canvas).not.toMatch(/=== "plate"|HOUSE_THEME_ID/);
  });

  it("draws the look only on a mode whose renderer has it, so the head block's bands never frame a picture that is not in the look", () => {
    // (in every style and layout such a mode has: tests/houseStyles.test.ts draws String Battle's and Land Claim's others)
    expect(canvas).toContain("const house = houseRef.current && houseLookDraws(engine.getCurrentModeName());");
    expect(canvas.match(/const house = /g)).toHaveLength(1);
    expect(canvas).not.toContain("const house = houseRef.current;");
    // every switch of the frame reads that one flag: the head block is opened and published by it
    expect(canvas).toContain("publishHead(canvas, house ? head : null);");
  });

  it("never draws a hue circle in the look: with Rainbow Walls on (a link that names the theme and no colour) the lines are bone", () => {
    expect(canvas).toMatch(/Object\.assign\(houseProps, pIn\);[^]{0,260}if \(houseProps\.rainbowWalls\) \{\s+houseProps\.rainbowWalls = false;\s+houseProps\.circleColor = CLIP\.bone;\s+\}/);
  });

  it("turns the look's light off through the switches the mode renderers already read, and sets the line weight", () => {
    for (const line of ["houseProps.showGlow = false;", "houseProps.showWallGlow = false;", "houseProps.reactiveBackground = false;", "houseProps.wallThickness = houseStartWeight(clipLine(Math.min(sizeRef.current.width, sizeRef.current.height)), houseStruck, houseGap);"]) expect(canvas).toContain(line);
    // a copy, never the page's own props: the visitor's settings are not written
    expect(canvas).toContain("Object.assign(houseProps, pIn);");
    expect(canvas).not.toMatch(/propsRef\.current\.(showGlow|showWallGlow|wallThickness) = /);
  });

  it("opens the head block for a house frame only and publishes it under the canvas, so every other look is composed as before", () => {
    expect(canvas).toMatch(/beginHead\(head, clipInk\(/);
    expect(canvas).toContain("} else endHead();");
    expect(canvas).toContain("publishHead(canvas, house ? head : null);");
  });

  it("gives the live stage's preview a strip above the world, not the picture's top: the frame's own pixels drawn smaller, never offline, in a recording or while obstacles are edited", () => {
    expect(canvas).toContain("shrinkStage(ctx, canvas, stage.shrink, paintGround);");
    expect(read("src/components/simulator/shrinkStage.ts")).toContain("ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, x, y, w, h);");
    expect(canvas).toContain("drawHead(ctx, block, stage.geometry);");
    expect(canvas).toContain("headBottom = stage.bottom;");
    // the strip comes before the live watermark pass, which is the canvas' last and keeps its own size
    expect(canvas.indexOf("shrinkStage(ctx, canvas, stage.shrink, paintGround);")).toBeLessThan(canvas.indexOf("if (headBottom > 0) hud.topBand(headBottom);"));
    // a recording's first frame is the canvas as it stands: the preview leaves the stage first, and the page waits for that frame
    expect(canvas).toContain("const strip = !offline && !obstacleEditingRef.current && !inBar ? headStage(size.width, size.height, sq, cy) : null;");
    expect(canvas).toContain("const stage = !recordingRef.current && !headOff ? strip : null;");
    expect(canvas).toContain("} else if (inBar || (headOff && preview.overSquare)) {"); // (the frame's own bar has the block: stageLayer.ts)
    expect(canvas).toContain("headOffUntilRef.current = performance.now() + HEAD_OFF_MS;");
    const page = read("src/components/simulator/Simulator.tsx");
    const wait = "if (canvasRef.current?.prepareRecording?.()) await waitForDrawnFrame(() => canvasRef.current?.framesDrawn() ?? Infinity, canvasRef.current?.framesDrawn() ?? 0, 500);";
    expect(page).toContain(wait);
    expect(page.indexOf(wait)).toBeLessThan(page.indexOf("canvasRef.current?.setRecording(true, resolution);"));
    // the block over the picture is left for the frames the strip cannot serve
    expect(canvas).toContain("} else if (!offline && (!preview.overSquare || !recordingRef.current)) {");
  });

  it("draws no last line and no end disc while the escape replay plays, and notes no way from it", () => {
    expect(canvas).toMatch(/if \(houseVerdict && houseLook && housePath\.x\.length > 1 && [^\n/]* && !replay [^\n]*drawHousePath\(ctx, housePath, /);
    expect(canvas).toMatch(/if \(replay\) \{\s*\/\/[^\n]*\n\s*\} else if \(!houseCrowd && balls\.length === 1 && [^\n]*noteClipPath\(housePath, /);
  });

  it("previews the block on the live stage only: an offline frame leaves it to the compositor, and a recording keeps it off the picture", () => {
    expect(canvas).toMatch(/if \(!offline && \(!preview\.overSquare \|\| !recordingRef\.current\)\) \{/);
  });

  it("leaves the watermark's calls alone: one live stamp in the canvas, one stamp in the compositor, after the head block", () => {
    expect(canvas.match(/stampLiveFrame\(liveFrame\);/g)).toHaveLength(1);
    const recorder = read("src/lib/recording/recorder.ts");
    expect(recorder.match(/stampFrame\(ctx, /g)).toHaveLength(1);
    expect(recorder.indexOf("drawHead(ctx, head, place.geometry)")).toBeGreaterThan(0);
    expect(recorder.indexOf("drawHead(ctx, head, place.geometry)")).toBeLessThan(recorder.indexOf("stampFrame(ctx, "));
    expect(canvas.indexOf("const block = endHead();")).toBeLessThan(canvas.indexOf("stampLiveFrame(liveFrame);"));
  });
});

describe("the words the core draws at the end", () => {
  const KEYS = ["canvasEscaped", "canvasGrowFull", "canvasShattered", "canvasMatched", "canvasComplete", "canvasSettled", "canvasBoxDone", "canvasPendulumDone", "canvasPolyrhythmDone", "canvasCollideEmpty", "canvasPaintFull", "canvasLinesDone", "canvasTeamWins", "canvasTeamTie", "canvasGlassHomeTitle", "canvasMpOutgrew", "canvasDpDone", "canvasIllusionCircle"];

  it("are sentence case with a full stop in en, pl and es: no capitals run, no exclamation mark, no emoji", () => {
    for (const [locale, messages] of Object.entries({ en, pl, es })) {
      const sim = (messages as unknown as { Simulator: Record<string, string> }).Simulator;
      for (const key of KEYS) {
        const text = sim[key];
        expect(typeof text, `${locale} ${key}`).toBe("string");
        expect(text, `${locale} ${key}`).not.toMatch(/[!¡]|\p{Extended_Pictographic}/u);
        expect(text.endsWith("."), `${locale} ${key}: ${text}`).toBe(true);
        expect(text, `${locale} ${key}`).not.toMatch(/\p{Lu}{3}/u);
      }
      expect(sim.canvasRingsLeft, locale).toMatch(/^\p{Ll}[\p{L} ]+$/u);
      expect(sim.canvasPaintBeat, locale).toBe("[bpm] BPM");
    }
  });

  it("are what the canvas falls back to without the page's labels", () => {
    const canvas = read("src/components/simulator/Canvas.tsx");
    const block = canvas.slice(canvas.indexOf("const DEFAULT_LABELS"), canvas.indexOf("};", canvas.indexOf("const DEFAULT_LABELS")));
    const sim = (en as unknown as { Simulator: Record<string, string> }).Simulator;
    for (const key of ["canvasEscaped", "canvasGrowFull", "canvasShattered", "canvasMatched", "canvasComplete", "canvasSettled", "canvasBoxDone", "canvasPendulumDone", "canvasPolyrhythmDone", "canvasCollideEmpty", "canvasPaintFull", "canvasLinesDone"]) expect(block, key).toContain(`"${sim[key]}"`);
    expect(block).toContain(`ringsLeft: "${sim.canvasRingsLeft}"`);
  });
});
