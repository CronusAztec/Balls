import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FIGHT_LEAGUE_LABELS, FIGHT_LEAGUE_DATA_KEYS, FightLeagueDataset, FightLeagueLayer, flNameColor as layerNameColor, type FightLeagueRenderOptions } from "@/components/simulator/fightLeagueRenderer";
import { FL_PARTICLE_CAP, FL_PRIM_FX } from "@/components/simulator/fightLeague/fx";
import { DEFAULT_FL_STATE_LABELS, FL_NOIR_ARENA_FRAC, FL_NOIR_ARENA_TOP, FL_NOIR_BLOCK_TOP, FL_NOIR_LINE_FS, FL_NOIR_LINE_Y, FL_NOIR_WRAP_FS, FL_NOIR_WRAP_Y, FlNoirHudPainter, flStateOf } from "@/components/simulator/fightLeague/noir"; // --- fl-noir --- (--- fl-noir-names --- the block's rows)
import { FL_NOIR_ACCENT_LUMINANCE, STAGE_PALETTES, TEAM_COLORS, flNoirAccent, luminance } from "@/components/simulator/fightLeague/palette";
import { CinematicCamera } from "@/components/simulator/cameraRenderer"; // --- fl-heavy ---
import { slowMoTimeScale } from "@/lib/simulation/camera"; // --- fl-heavy ---
import en from "../messages/en.json"; // --- fl-heavy --- the callouts' words
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import { drawShot, drawSummon } from "@/components/simulator/fightLeague/projectiles";
import { drawAirCurl, drawBow, drawCaster, drawChainHead, drawClaws, drawEnergyHand, drawFist, drawGun, drawHammerHead, drawShield, drawShieldFace, drawSword, drawTail, type FlPaint } from "@/components/simulator/fightLeague/weapons";
import {
  EV_DAMAGE,
  EV_HEAVY, // --- fl-heavy ---
  EV_HIT,
  EV_TURN,
  FB_COUNT,
  FB_FIGHT,
  FB_FINAL_KO,
  FB_FIRST_BLOOD,
  FB_VS,
  FB_WIN,
  FIGHT_LEAGUE_URL_KEYS,
  FL_ARENA_FRAC,
  FL_ARENA_STYLES,
  FL_BANNER_CAP,
  FL_EVENT_CAP,
  FL_FINALE_MS,
  FL_INTRO_MS,
  FL_STAGES,
  FL_TIME_BANNER_MS,
  FL_WIN_HOLD_SEC,
  FlEvent,
  PK_BOMB, // (--- fl-overhaul --- Stage 7)
  flHoldEndMs,
  flHoldStartMs,
  flWinnerShownMs,
  type FightLeagueSettings,
  type FightLeagueView,
  type FlFighter,
} from "@/lib/physics/modes/fightLeague";
import {
  FL_DAMAGE_MERGE_MS,
  FL_FINALE_BANNER_MS,
  FL_FINALE_SLOW,
  FL_FLOOR,
  FL_INK,
  FL_SHAKE_CLAMP,
  FL_SHAKE_HEAVY_HZ,
  FL_SHAKE_DEFAULT,
  FL_SHAKE_REDUCED,
  FL_VS_COUNT_MS,
  bodyRimWidth,
  FL_BOX_NAME_MIN,
  FL_BOX_NAME_SQUEEZE,
  FL_BOX_STAT_MIN, // --- fl-noir-names ---
  flBoxContentBottom,
  flContrast,
  flFitBoxName,
  flFitAbilityLines, // --- fl-noir-names ---
  flEffectNow,
  flFfaChipRect,
  flFinaleScale,
  flFinaleWarp,
  flFinaleZoom,
  flHudLayout,
  flNameColor,
  flPlateLayout,
  flShakeAt,
  flShakeStrength,
  // --- fl-heavy --- (Stop The World)
  FL_HEAVY_FRAC,
  FL_HEAVY_ZOOM_MS,
  FL_HITSTOP_FACTOR,
  FL_HITSTOP_KO_MS,
  FL_HITSTOP_MS,
  FL_KO_FLIP_MS,
  FL_NUMBER_HEAVY_SCALE,
  FL_NUMBER_SLAM,
  FL_HEAVY_FLASH_CAP_MS,
  FL_HEAVY_WASH_NOIR,
  FL_HEAVY_WASH_REAL_MS,
  FL_OPENER_MS,
  FL_SHAKES,
  flHeavyShare,
  flHeavyZoom,
  flNumberBlow,
  flNumberFs,
  flNumberHeavyMs,
  flNumberSlam,
  flShakeTerm,
} from "@/lib/physics/modes/fightLeagueFx";
import { FL_ABILITY_PRIMITIVES, FL_BY_ID, FL_DIVISION_LABELS, FL_GUN_LOOKS, FL_HAMMER_LOOKS, FL_ROSTER, FL_SHAPES, FL_SUMMON_SHAPES, FL_SWORD_LOOKS, FL_WEAPON_KINDS, flHeavyAbility, type FlAbility, type FlShape, type FlWeaponSpec } from "@/lib/physics/modes/fightLeagueRoster";
import { defaultSettings, engineSettingKeys, settingsFromSearchParams, settingsToSearchParams, uncappedEngaged, type SimulatorSettings } from "@/lib/settings";
import { BADGE_HEIGHT, BADGE_INSET, badgeMetrics, badgeRect, exportSquare, intersect, type FrameRect } from "@/lib/watermark/layout";
import { fakeCanvas, fakeDocument, type FakeCanvas, type FakeContext } from "./fakeCanvas";
import { PROBE_INTRO_MS, PROBE_STEP, dummyDuel, probeEngine, probeRun } from "./flProbes";

/*
 * --- fl-overhaul --- (Stage 3) Fight League's visual overhaul, headlessly (tests/fakeCanvas.ts stands in for every canvas):
 *
 * - the render contract: after 60 warm-up frames of the four-shooter FFA and of the heavy kit, every frame of the page's
 *   canvas has no gradient or pattern made, no shadowBlur, balanced save/restore, ≤ 450 drawImage and ≤ 40 fillText – the
 *   sprites (bodies, weapons, text, glows, the arena plate) are built once on their own canvases and drawn as images;
 * - the looks: every row's name readable on its ink stroke, every body that melts into the floor rimmed; every projectile
 *   shape, summon, blade, hammer head, gun and held kind drawn as our own vector silhouette – in a sketch and in play;
 *   every ability primitive's telegraph preview, fire and sustain;
 * - the maths of fightLeagueFx.ts: the shake (0 when off, bounded, pure), the KO finale's curve (survivors ≤ 0.3× their cruise
 *   while it holds), damage merging (one number a shotgun volley), the banners (first blood once; 3-2-1 and FIGHT! on the
 *   intro's clock), the trails (sampled per 60 Hz step: the same at any frame rate), the HUD's readability at 1080 px and
 *   its boxes clear of the watermark badge, the 9:16 plates clear of the square;
 * - no clock and no random numbers in the renderer; the spectacle's settings round-trip through the URL and stay out of the
 *   fight (never one of the engine's keys); the data attributes.
 */

const W = 800;
const H = 450;
const SIDE = Math.min(W, H);
const OPTS: FightLeagueRenderOptions = { dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS, quality: "full" };
const FOUR_SHOOTERS: Partial<FightLeagueSettings> = { fighters: ["ironman", "doomslayer", "legolas", "jinx"], match: "ffa4", hp: 300, timeCap: 0 };
const HEAVY_KIT: Partial<FightLeagueSettings> = { fighters: ["charizard", "walterwhite", "superman", "naruto"], match: "ffa4", hp: 300, timeCap: 0 };
const asCtx = (ctx: FakeContext) => ctx as unknown as CanvasRenderingContext2D;

/** A stand-in document handing out fake canvases (the sprites, the text, the plate); every canvas it made is in the set. */
function stubDocument(): Set<unknown> {
  const doc = fakeDocument();
  const canvases = new Set<unknown>();
  const make = doc.createElement;
  doc.createElement = (tag: string) => {
    const made = make(tag);
    canvases.add(made);
    return made;
  };
  vi.stubGlobal("document", doc);
  return canvases;
}

/** The page's canvas context; `blur.max` is the largest shadowBlur ever set on it (the contract: never above 0). */
function mainContext() {
  const ctx = fakeCanvas(W, H).ctx;
  const blur = { max: 0 };
  Object.defineProperty(ctx, "shadowBlur", { get: () => 0, set: (b: number) => void (blur.max = Math.max(blur.max, b)) });
  return { ctx, blur };
}

/** One frame as the page draws it (Canvas.tsx): the stage's backdrop, the world (the shake, the display scale), the arena, the fighters, the HUD. */
function drawFrame(layer: FightLeagueLayer, ctx: FakeContext, view: FightLeagueView, opts: FightLeagueRenderOptions = OPTS, portrait = false) {
  const c = asCtx(ctx);
  layer.drawBackdrop(c, view, W, H);
  c.save();
  layer.applyWorld(c, view, opts, SIDE);
  layer.drawStage(c, view, opts);
  layer.drawBodies(c, view, opts);
  c.restore();
  layer.drawOverlay(c, view, opts, { width: W, height: H, inset: 0, portrait });
}

interface Tally {
  drawImage: number;
  fillText: number;
  gradients: number;
  patterns: number;
  saves: number;
  restores: number;
  /** drawImage calls of anything but a canvas the renderer made (an image asset). */
  foreign: number;
}

/** What one frame did on the page's context (its log is cleared for the next frame). */
function tally(ctx: FakeContext, canvases: ReadonlySet<unknown>): Tally {
  const t: Tally = { drawImage: 0, fillText: 0, gradients: 0, patterns: 0, saves: 0, restores: 0, foreign: 0 };
  for (const call of ctx.calls) {
    switch (call.name) {
      case "drawImage":
        t.drawImage++;
        if (!canvases.has(call.args[0])) t.foreign++;
        break;
      case "fillText":
      case "strokeText":
        t.fillText++;
        break;
      case "createLinearGradient":
      case "createRadialGradient":
        t.gradients++;
        break;
      case "createPattern":
        t.patterns++;
        break;
      case "save":
        t.saves++;
        break;
      case "restore":
        t.restores++;
        break;
      default:
        break;
    }
  }
  ctx.calls.length = 0;
  return t;
}

const WARM_UP_FRAMES = 60;

/**
 * A match drawn frame by frame (60 fps) to the end of the winner's hold; the worst frame after the warm-up. --- fl-heavy ---
 * `inject` runs before every frame is drawn (the synthetic heavy hits and lead turns of the storm runs).
 */
function contractRun(fl: Partial<FightLeagueSettings>, seed: number, opts: FightLeagueRenderOptions = OPTS, limitMs = 120_000, portrait = false, inject?: (view: FightLeagueView, frame: number) => void) {
  const canvases = stubDocument();
  const engine = probeEngine(fl, seed);
  const view = engine.getFightLeagueView();
  const layer = new FightLeagueLayer();
  const { ctx, blur } = mainContext();
  const worst = { drawImage: 0, fillText: 0, gradients: 0, patterns: 0, unbalanced: 0, foreign: 0 };
  let frames = 0;
  let madeAtWarmUp = 0;
  for (;;) {
    inject?.(view, frames);
    drawFrame(layer, ctx, view, opts, portrait);
    const t = tally(ctx, canvases);
    frames++;
    worst.drawImage = Math.max(worst.drawImage, t.drawImage);
    worst.fillText = Math.max(worst.fillText, t.fillText);
    worst.foreign += t.foreign;
    if (t.saves !== t.restores) worst.unbalanced++;
    if (frames === WARM_UP_FRAMES) madeAtWarmUp = canvases.size;
    if (frames > WARM_UP_FRAMES) {
      worst.gradients += t.gradients;
      worst.patterns += t.patterns;
    }
    if (engine.getElapsedMs() >= limitMs || (view.finished && view.timeMs >= flHoldEndMs(view) + 500)) break;
    engine.update(PROBE_STEP, 0);
    engine.consumeSoundEvents();
  }
  return { view, layer, worst, blur: blur.max, frames, madeAfterWarmUp: canvases.size - madeAtWarmUp };
}

/**
 * A call log's fingerprint (the calls and their rounded numbers – with `colours`, the fill and stroke colours set too): two
 * sketches with the same geometric one have the same silhouette.
 */
function fingerprint(ctx: FakeContext, colours = false): string {
  return ctx.calls
    .filter((c) => colours || !c.name.startsWith("set:"))
    .map((c) => `${c.name}(${c.args.map((a) => (typeof a === "number" ? a.toFixed(2) : typeof a === "string" ? a : typeof a)).join(",")})`)
    .join(";");
}

/** A vector builder drawn into a fresh fake canvas (whose fill and stroke colours are logged as "set:" calls). */
function sketch(draw: (g: CanvasRenderingContext2D) => void): FakeContext {
  const canvas = fakeCanvas(128, 128);
  const ctx = canvas.ctx;
  for (const key of ["fillStyle", "strokeStyle"] as const) {
    let value: unknown = ctx[key];
    Object.defineProperty(ctx, key, {
      get: () => value,
      set: (next: unknown) => {
        value = next;
        ctx.calls.push({ name: `set:${key}`, args: [typeof next === "string" ? next : "gradient"] });
      },
    });
  }
  draw(asCtx(ctx));
  return ctx;
}

/**
 * Thor – his kit swapped for `patch` – against the inert dummy (tests/flProbes.ts) for `ms` after FIGHT!, every frame drawn:
 * the most weapons and projectiles a frame drew, image assets drawn, unbalanced frames.
 */
function playPatched(patch: { weapons?: readonly FlWeaponSpec[]; ability?: FlAbility }, ms: number, fl: Partial<FightLeagueSettings> = {}) {
  const row = FL_BY_ID.get("thor")!;
  const saved = { weapons: row.weapons, ability: row.ability };
  if (patch.weapons) row.weapons = patch.weapons;
  if (patch.ability) row.ability = patch.ability;
  try {
    const canvases = stubDocument();
    const engine = dummyDuel("thor", 1, fl);
    const layer = new FightLeagueLayer();
    const { ctx, blur } = mainContext();
    const seen = { weapons: 0, projectiles: 0, minions: 0, foreign: 0, unbalanced: 0, frames: 0 };
    const view = probeRun(
      engine,
      PROBE_INTRO_MS + ms,
      (v) => {
        drawFrame(layer, ctx, v);
        const t = tally(ctx, canvases);
        seen.frames++;
        seen.weapons = Math.max(seen.weapons, layer.weaponsDrawn);
        seen.projectiles = Math.max(seen.projectiles, layer.projectilesDrawn);
        seen.minions = Math.max(seen.minions, v.minions.filter((m) => m.active).length);
        seen.foreign += t.foreign;
        if (t.saves !== t.restores) seen.unbalanced++;
      },
      false,
    );
    return { view, layer, seen, blur: blur.max };
  } finally {
    row.weapons = saved.weapons;
    row.ability = saved.ability;
  }
}

/* --- fl-heavy --- (Stop The World) synthetic events: pushed into the view's ring as the mode's pushEvent() does (the ring is
 * visual only – no rule reads it – so a test can fire the heavy effects before the mode pushes them in a real run) */

/** Pushes `kind` with its fields into the ring (`t` the event's time). */
function pushSynthetic(view: Pick<FightLeagueView, "events" | "eventSerial">, kind: number, p: { t: number; x?: number; y?: number; x2?: number; y2?: number; value?: number; slot?: number; color?: string; src?: number; aux?: number }): FlEvent {
  const e = view.events[view.eventSerial % FL_EVENT_CAP];
  view.eventSerial++;
  e.kind = kind;
  e.t = p.t;
  e.x = p.x ?? 0;
  e.y = p.y ?? 0;
  e.x2 = p.x2 ?? 0;
  e.y2 = p.y2 ?? 0;
  e.value = p.value ?? 0;
  e.slot = p.slot ?? -1;
  e.color = p.color ?? "#fff";
  e.src = p.src ?? -1;
  e.aux = p.aux ?? 0;
  return e;
}

/** A heavy hit of `share` of the target's maximum HP by `attacker` on `target` at `t`, as hit() pushes it (aux 0 heavy, 1 critical, 2 lethal). */
function pushHeavy(view: FightLeagueView, attacker: FlFighter, target: FlFighter, share: number, aux: number, t = view.timeMs): FlEvent {
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const d = Math.hypot(dx, dy) || 1;
  return pushSynthetic(view, EV_HEAVY, { t, x: target.x, y: target.y, x2: dx / d, y2: dy / d, value: share * target.maxHp, slot: target.slot, color: attacker.row.accent, src: (attacker.slot & 7) * 8 + 7, aux });
}

/** A lead turn by `attacker` on `target` at `t`, as stepLead() pushes it. */
function pushTurn(view: FightLeagueView, attacker: FlFighter, target: FlFighter, t = view.timeMs): FlEvent {
  return pushSynthetic(view, EV_TURN, { t, x: attacker.x, y: attacker.y, x2: target.x, y2: target.y, value: 0.2, slot: attacker.slot, color: attacker.row.accent, src: (attacker.slot & 7) * 8 + 7, aux: attacker.hp < 0.25 * attacker.maxHp ? 1 : 0 });
}

/**
 * The storm: from the warm-up on, a heavy hit every 40 frames (its tier cycling heavy, critical, lethal) with its huge number,
 * and a lead turn every 150 frames, between two living fighters.
 */
function heavyStorm(view: FightLeagueView, frame: number) {
  if (frame < WARM_UP_FRAMES || view.matchOver) return;
  const alive = view.fighters.filter((f) => f.alive);
  if (alive.length < 2) return;
  if (frame % 40 === 0) {
    const n = frame / 40;
    const a = alive[n % alive.length];
    const t = alive.find((f) => f !== a)!;
    const aux = n % 3;
    const share = aux === 1 ? 0.45 : 0.3;
    pushHeavy(view, a, t, share, aux);
    pushSynthetic(view, EV_DAMAGE, { t: view.timeMs, x: t.x, y: t.y, value: share * t.maxHp, slot: t.slot, color: a.row.accent, src: (a.slot & 7) * 8 + 7, aux: 1 });
  }
  if (frame % 150 === 0) {
    const n = frame / 150;
    const a = alive[n % alive.length];
    const t = alive.find((f) => f !== a)!;
    pushTurn(view, a, t);
  }
}

afterEach(() => vi.unstubAllGlobals());

/* ------------------------------------------------------------------ the render contract */

describe("the render contract: sprites built once, no gradients or shadows a frame", () => {
  // (seeds whose last KO is a single one: the finale and the winner's card are drawn too)
  const MATCHES: [string, Partial<FightLeagueSettings>, number][] = [
    ["the four-shooter FFA (Iron Man, Doom Slayer, Legolas, Jinx)", FOUR_SHOOTERS, 2],
    ["the heavy kit (Charizard's fire, Walter White's flasks, Superman's beam, Naruto's clones)", HEAVY_KIT, 1],
  ];
  for (const [name, fl, seed] of MATCHES) {
    it(`${name}: after 60 warm-up frames 0 gradients/patterns, no shadowBlur, save/restore balanced, ≤ 450 drawImage and ≤ 40 fillText a frame`, { timeout: 120_000 }, () => {
      const r = contractRun(fl, seed);
      console.log(`${name}: ${r.frames} frames, worst drawImage ${r.worst.drawImage}, fillText ${r.worst.fillText}, canvases made after the warm-up ${r.madeAfterWarmUp}`);
      // the whole match: the VS card, the fight, the KOs, the finale and the winner's card
      expect(r.view.finished).toBe(true);
      expect(r.view.finale.from).toBeGreaterThanOrEqual(0);
      expect(r.frames).toBeGreaterThan(1200);
      expect(r.worst).toMatchObject({ gradients: 0, patterns: 0, unbalanced: 0, foreign: 0 });
      expect(r.blur).toBe(0);
      expect(r.worst.drawImage).toBeLessThanOrEqual(450);
      expect(r.worst.fillText).toBeLessThanOrEqual(40);
      // the caches hold: a sprite is built for a new radius, label or effect – never once a frame
      expect(r.madeAfterWarmUp).toBeLessThan(400);
    });
  }

  it("holds on every stage and arena style, in a portrait export's layout and with the hit shapes on", { timeout: 120_000 }, () => {
    for (const stage of FL_STAGES) {
      for (const arenaStyle of FL_ARENA_STYLES) {
        const opts: FightLeagueRenderOptions = { ...OPTS, debug: stage === "night" };
        const r = contractRun({ fighters: ["thor", "loki", "random", "random"], match: "1v1", stage, arenaStyle }, 2, opts, 12_000, arenaStyle === "neon");
        const label = `${stage}/${arenaStyle}`;
        expect([label, r.worst.gradients, r.worst.patterns, r.worst.unbalanced, r.worst.foreign, r.blur]).toEqual([label, 0, 0, 0, 0, 0]);
        expect([label, r.worst.drawImage <= 450, r.worst.fillText <= 40]).toEqual([label, true, true]);
        expect([label, r.layer.debugOn]).toEqual([label, stage === "night"]);
      }
    }
  });
});

/* ------------------------------------------------------------------ looks, silhouettes, primitives */

describe("the looks: readable names, rimmed bodies, our own silhouettes for every shape, kind and look", () => {
  it("names hold 4.5:1 on their ink stroke and a body under 1.5:1 on the floor gets the 0.12 R ink rim – all 147 rows", () => {
    expect(FL_ROSTER).toHaveLength(147);
    expect(layerNameColor).toBe(flNameColor);
    let rimmed = 0;
    for (const row of FL_ROSTER) {
      const name = flNameColor(row.body, row.accent);
      expect([row.id, flContrast(name, FL_INK) >= 4.5]).toEqual([row.id, true]);
      // a body colour that already reads is kept as it is
      if (flContrast(row.body, FL_INK) >= 4.5) expect([row.id, name]).toEqual([row.id, row.body]);
      const melts = flContrast(row.body, FL_FLOOR) < 1.5;
      expect([row.id, bodyRimWidth(row)]).toEqual([row.id, melts ? 0.12 : 0.07]);
      if (melts) rimmed++;
    }
    expect(rimmed).toBeGreaterThan(0); // (white and pale bodies exist: the rule is exercised)
    // a dark pair is lightened until it reads; anything that is not "#rrggbb" falls back to a light grey
    expect(flContrast(flNameColor("#1e1b2e", "#111827"), FL_INK)).toBeGreaterThanOrEqual(4.5);
    expect(flNameColor("tomato", "nope")).toBe("#f4f4f5");
  });

  it("sketches every projectile shape, summon, blade, hammer head, gun and held part as a vector drawing – no image asset", () => {
    stubDocument();
    const paint: FlPaint = { body: "#2563eb", accent: "#facc15", color: "#ef4444" };
    const prints = new Map<string, string>();
    const coloured = new Map<string, string>();
    const check = (label: string, ctx: FakeContext) => {
      expect([label, ctx.drawn, ctx.calls.filter((c) => c.name === "drawImage").length]).toEqual([label, true, 0]);
      prints.set(label, fingerprint(ctx));
      coloured.set(label, fingerprint(ctx, true));
    };
    const distinct = (labels: string[]) => expect(new Set(labels.map((l) => prints.get(l))).size).toBe(labels.length);
    for (const shape of FL_SHAPES) check(`shot:${shape}`, sketch((g) => drawShot(g, shape, 6, paint.color, paint)));
    // the overhaul's silhouettes (Stage 2's kinds and primitives) are each their own
    const fresh = FL_SHAPES.slice(FL_SHAPES.indexOf("lash"));
    expect(fresh.length).toBeGreaterThanOrEqual(24);
    for (const shape of fresh) {
      const twins = FL_SHAPES.filter((other) => other !== shape && prints.get(`shot:${other}`) === prints.get(`shot:${shape}`));
      expect([shape, twins]).toEqual([shape, []]);
    }
    for (const shape of FL_SUMMON_SHAPES) check(`summon:${shape}`, sketch((g) => drawSummon(g, 10, shape, paint.color)));
    distinct(FL_SUMMON_SHAPES.map((s) => `summon:${s}`));
    for (const look of FL_SWORD_LOOKS) for (const frame of [0, 1, 2]) check(`sword:${look}:${frame}`, sketch((g) => drawSword(g, 10, 1.9, 0.2, look, paint, frame)));
    distinct(FL_SWORD_LOOKS.map((l) => `sword:${l}:0`));
    expect(prints.get("sword:chainsaw:1")).not.toBe(prints.get("sword:chainsaw:0")); // the teeth scroll
    for (const look of FL_HAMMER_LOOKS) check(`hammer:${look}`, sketch((g) => drawHammerHead(g, 10, 0.55, paint, 14, look)));
    distinct(FL_HAMMER_LOOKS.map((l) => `hammer:${l}`));
    for (const look of FL_GUN_LOOKS) for (const shotgun of [false, true]) for (const frame of [0, 1, 2]) check(`gun:${look}:${shotgun}:${frame}`, sketch((g) => drawGun(g, 10, look, shotgun, paint, frame)));
    distinct(FL_GUN_LOOKS.map((l) => `gun:${l}:false:0`));
    expect(coloured.get("gun:minigun:false:1")).not.toBe(coloured.get("gun:minigun:false:0")); // the barrel turns (its highlight walks)
    for (const shape of ["spear", "blades", "hammer"] as FlShape[]) check(`chain:${shape}`, sketch((g) => drawChainHead(g, 10, 0.42, shape, paint)));
    for (const kick of [false, true]) check(`fist:${kick}`, sketch((g) => drawFist(g, 10, 0.36, paint, kick)));
    check("air", sketch((g) => drawAirCurl(g, 6, paint)));
    check("claws", sketch((g) => drawClaws(g, 10, 0.42, paint)));
    for (const nocked of [false, true]) check(`bow:${nocked}`, sketch((g) => drawBow(g, 10, paint, nocked)));
    expect(prints.get("bow:true")).not.toBe(prints.get("bow:false")); // the draw-back
    check("hand", sketch((g) => drawEnergyHand(g, 10, paint)));
    for (const kind of ["wand", "staff", "book"] as const) for (const open of [false, true]) check(`caster:${kind}:${open}`, sketch((g) => drawCaster(g, 10, kind, paint, open)));
    expect(prints.get("caster:book:true")).not.toBe(prints.get("caster:book:false")); // the book's 2-frame open sprite
    for (const bracers of [false, true]) check(`shield:${bracers}`, sketch((g) => drawShield(g, 10, 0.7, bracers, paint)));
    check("shieldFace", sketch((g) => drawShieldFace(g, 7, paint)));
    for (const blade of [false, true]) check(`tail:${blade}`, sketch((g) => drawTail(g, 10, 2.3, 0.22, blade, paint)));
  });

  it("draws every weapon kind, every look and every projectile shape in play – held, swung, fired, thrown – from its own canvases", { timeout: 180_000 }, () => {
    const SHOOTS = new Set<string>(["bow", "gun", "shotgun", "wand", "staff", "book", "web", "ice", "bomb"]);
    for (const kind of FL_WEAPON_KINDS) {
      const r = playPatched({ weapons: [{ kind }] }, 4000);
      expect([kind, r.seen.weapons > 0, r.seen.foreign, r.seen.unbalanced, r.blur]).toEqual([kind, true, 0, 0, 0]);
      if (SHOOTS.has(kind)) expect([kind, r.seen.projectiles > 0]).toEqual([kind, true]);
    }
    const looks: FlWeaponSpec[] = [...FL_SWORD_LOOKS.map((look): FlWeaponSpec => ({ kind: "sword", look })), ...FL_HAMMER_LOOKS.map((look): FlWeaponSpec => ({ kind: "hammer", look })), ...FL_GUN_LOOKS.map((look): FlWeaponSpec => ({ kind: "gun", look }))];
    for (const spec of looks) {
      const r = playPatched({ weapons: [spec] }, 3000);
      const label = `${spec.kind}:${spec.look}`;
      expect([label, r.seen.weapons > 0, r.seen.foreign, r.seen.unbalanced, r.blur]).toEqual([label, true, 0, 0, 0]);
    }
    for (const shape of FL_SHAPES) {
      const r = playPatched({ weapons: [{ kind: "gun", shape }] }, 2500);
      expect([shape, r.seen.projectiles > 0, r.seen.foreign, r.seen.unbalanced]).toEqual([shape, true, 0, 0]);
    }
  });

  it("plays every ability primitive – its telegraph preview, its fire and sustain – every summon, and an ultimate's super flash", { timeout: 180_000 }, () => {
    expect(Object.keys(FL_PRIM_FX).sort()).toEqual([...FL_ABILITY_PRIMITIVES].sort());
    const fast: Partial<FightLeagueSettings> = { cast: [40, 0.05, 1, 1] };
    for (const p of FL_ABILITY_PRIMITIVES) {
      const donor = FL_ROSTER.find((row) => row.ability.effects.some((e) => e.p === p));
      expect([p, donor !== undefined]).toEqual([p, true]);
      const r = playPatched({ ability: donor!.ability }, 5000, fast);
      expect([p, r.view.fighters[0].casts > 0, r.layer.telegraphs > 0, r.seen.foreign, r.seen.unbalanced, r.blur]).toEqual([p, true, true, 0, 0, 0]);
    }
    const summoner = FL_ROSTER.find((row) => row.ability.effects.some((e) => e.p === "summon"))!.ability;
    for (const shape of FL_SUMMON_SHAPES) {
      const ability: FlAbility = { ...summoner, effects: summoner.effects.map((e) => (e.p === "summon" ? { ...e, shape } : e)) };
      const r = playPatched({ ability }, 4000, fast);
      expect([shape, r.seen.minions > 0, r.seen.foreign, r.seen.unbalanced]).toEqual([shape, true, 0, 0]);
    }
    const ultimate = FL_ROSTER.find((row) => row.ability.ultimate)!;
    const r = playPatched({ ability: ultimate.ability }, 5000, fast);
    expect([ultimate.id, r.layer.callouts.has("ultimate"), r.layer.callouts.has("cast")]).toEqual([ultimate.id, true, true]);
  });
});

/* ------------------------------------------------------------------ the shake, the finale, the numbers, the banners, the trails */

describe("the mode's visual maths (fightLeagueFx.ts)", () => {
  it("shakes nothing when off, never past FL_SHAKE_CLAMP (0.03) × side × strength, the same for the same view and clock – and a fight does shake", { timeout: 60_000 }, () => {
    const engine = probeEngine(FOUR_SHOOTERS, 1);
    const out = { x: 0, y: 0 };
    const again = { x: 0, y: 0 };
    const count = { frames: 0, shaken: 0, offNonZero: 0, past: 0, impure: 0, nonLinear: 0 };
    probeRun(engine, 40_000, (v) => {
      count.frames++;
      for (const side of [SIDE, 1080]) {
        flShakeAt(v, v.timeMs, side, 0, out);
        if (out.x !== 0 || out.y !== 0) count.offNonZero++;
        flShakeAt(v, v.timeMs, side, 1, again);
        const unit = { x: again.x, y: again.y };
        for (const strength of [FL_SHAKE_DEFAULT, 1, 2]) {
          flShakeAt(v, v.timeMs, side, strength, out);
          const m = Math.hypot(out.x, out.y);
          if (m > FL_SHAKE_CLAMP * side * strength + 1e-9) count.past++;
          if (m > 0) count.shaken++;
          flShakeAt(v, v.timeMs, side, strength, again);
          if (again.x !== out.x || again.y !== out.y) count.impure++;
          if (Math.abs(out.x - strength * unit.x) > 1e-9 || Math.abs(out.y - strength * unit.y) > 1e-9) count.nonLinear++;
        }
      }
    });
    expect(count.frames).toBeGreaterThan(1000);
    expect(count).toMatchObject({ offNonZero: 0, past: 0, impure: 0, nonLinear: 0 });
    expect(count.shaken).toBeGreaterThan(0);
    // the strength: the setting, × 0.3 under reduced motion at its default, none while the camera's own shake is on
    expect(flShakeStrength(FL_SHAKE_DEFAULT, false, false)).toBe(FL_SHAKE_DEFAULT);
    expect(flShakeStrength(FL_SHAKE_DEFAULT, true, false)).toBeCloseTo(FL_SHAKE_DEFAULT * FL_SHAKE_REDUCED, 12);
    expect(flShakeStrength(1.5, true, false)).toBe(1.5);
    expect(flShakeStrength(1.5, false, true)).toBe(0);
    expect(flShakeStrength(0, false, false)).toBe(0);
    expect(flShakeStrength(9, false, false)).toBe(9); // uncapped
  });

  it("runs the KO finale's clock: 1 → 0.25 in 80 ms, held to 800 ms, back to 1 at 1200 ms; the effects' warp is its integral; the push-in peaks at 1.12", () => {
    expect([flFinaleScale(-5), flFinaleScale(0), flFinaleScale(FL_FINALE_MS), flFinaleScale(9000)]).toEqual([1, 1, 1, 1]);
    expect(flFinaleScale(80)).toBeCloseTo(FL_FINALE_SLOW, 12);
    for (let ms = 1; ms <= 80; ms++) expect(flFinaleScale(ms)).toBeLessThanOrEqual(flFinaleScale(ms - 1));
    for (let ms = 80; ms < 800; ms += 5) expect(flFinaleScale(ms)).toBe(FL_FINALE_SLOW);
    for (let ms = 801; ms <= FL_FINALE_MS; ms++) expect(flFinaleScale(ms)).toBeGreaterThanOrEqual(flFinaleScale(ms - 1));
    let integral = 0;
    for (let step = 0; step < 6400; step++) {
      const ms = step / 4;
      integral += 0.125 * (flFinaleScale(ms) + flFinaleScale(ms + 0.25));
      if ((step + 1) % 400 === 0) expect(flFinaleWarp(ms + 0.25)).toBeCloseTo(integral, 1);
    }
    expect(flFinaleWarp(-10)).toBe(-10);
    expect(flFinaleWarp(2000) - flFinaleWarp(1500)).toBeCloseTo(500, 9); // real time after the finale
    expect(flFinaleZoom(0)).toBe(1);
    expect(flFinaleZoom(250)).toBeCloseTo(1.12, 9);
    expect(flFinaleZoom(600)).toBeCloseTo(1.12, 9);
    expect(flFinaleZoom(FL_FINALE_MS)).toBe(1);
    const view = { finale: { from: 1000, until: 1000 + FL_FINALE_MS } } as Pick<FightLeagueView, "finale">;
    expect(flEffectNow(view, 900)).toBe(900);
    expect(flEffectNow(view, 1500)).toBeCloseTo(1000 + flFinaleWarp(500), 9);
    expect(flEffectNow({ finale: { ...view.finale, from: -1, until: -1 } } as Pick<FightLeagueView, "finale">, 1500)).toBe(1500);
  });

  it("drifts the survivors at ≤ 0.3× their cruise while the finale holds; FINAL KO at the verdict, the winner's card 900 ms in, held from the finale's end", { timeout: 60_000 }, () => {
    let checked = 0;
    for (const seed of [1, 2, 3, 4]) {
      const engine = probeEngine({ fighters: ["thor", "loki", "random", "random"], match: "1v1", hp: 60, timeCap: 0 }, seed);
      const v = probeRun(engine, 120_000);
      if (!v.finished || v.doubleKo || v.byTime || v.winnerTeam < 0) continue;
      checked++;
      expect([seed, v.finale.from, v.finale.until]).toEqual([seed, v.finishMs, v.finishMs + FL_FINALE_MS]);
      const survivors = v.fighters.filter((f) => f.alive);
      const cruise = survivors.map((f) => f.cruise);
      const prev = survivors.map((f) => ({ x: f.finX, y: f.finY }));
      let worst = 0;
      let moved = 0;
      probeRun(
        engine,
        v.finishMs + FL_FINALE_MS + 1000,
        (view) => {
          const t = view.timeMs - view.finishMs;
          survivors.forEach((f, i) => {
            const speed = Math.hypot(f.finX - prev[i].x, f.finY - prev[i].y) / (PROBE_STEP / 1000);
            prev[i].x = f.finX;
            prev[i].y = f.finY;
            if (t > 80 + PROBE_STEP && t <= 800) {
              worst = Math.max(worst, speed / Math.max(1e-9, cruise[i]));
              if (speed > 0) moved++;
            }
          });
        },
        false,
      );
      expect([seed, worst <= 0.3]).toEqual([seed, true]);
      expect([seed, moved > 0]).toEqual([seed, true]);
      const kinds: { kind: number; t: number }[] = [];
      for (let s = Math.max(0, v.bannerSerial - FL_BANNER_CAP); s < v.bannerSerial; s++) kinds.push({ kind: v.banners[s % FL_BANNER_CAP].kind, t: v.banners[s % FL_BANNER_CAP].t });
      expect(kinds.find((b) => b.kind === FB_FINAL_KO)?.t).toBe(v.finishMs);
      expect(kinds.find((b) => b.kind === FB_WIN)?.t).toBe(v.finishMs + FL_FINALE_BANNER_MS);
      expect(flWinnerShownMs(v)).toBe(v.finishMs + FL_FINALE_BANNER_MS);
      // the page holds the card from the finale's end (3.3 s on screen): a found fight records its length + the finale + the hold
      expect(flHoldStartMs(v)).toBe(v.finishMs + FL_FINALE_MS);
      expect(flHoldEndMs(v)).toBe(v.finishMs + FL_FINALE_MS + 1000 * FL_WIN_HOLD_SEC);
    }
    expect(checked).toBeGreaterThan(0);
    // without the finale (flSm off, a double KO) the hold starts with the card at the verdict; at the time cap after TIME!
    const plain = { finishMs: 5000, finale: { from: -1, until: -1, x: 0, y: 0, slot: -1 }, byTime: false };
    expect([flHoldStartMs(plain), flHoldEndMs(plain)]).toEqual([5000, 5000 + 1000 * FL_WIN_HOLD_SEC]);
    expect([flHoldStartMs({ ...plain, byTime: true }), flWinnerShownMs({ ...plain, byTime: true })]).toEqual([5000 + FL_TIME_BANNER_MS, 5000 + FL_TIME_BANNER_MS]);
    // --- heavy-rules --- the heavy rules: the verdict at once, also at the time cap, and 1.5 s of hold from it
    const heavy = { ...plain, rules: "heavy" as const };
    for (const byTime of [false, true]) expect([flWinnerShownMs({ ...heavy, byTime }), flHoldStartMs({ ...heavy, byTime }), flHoldEndMs({ ...heavy, byTime })]).toEqual([5000, 5000, 6500]);
    expect(flHoldEndMs({ ...plain, rules: "classic" })).toBe(flHoldEndMs(plain));
  });

  it("adds a shotgun volley's pellets into one damage number (same target, same attacker, ≤ 150 ms apart)", { timeout: 60_000 }, () => {
    const engine = dummyDuel("doomslayer", 2);
    const v = engine.getFightLeagueView();
    interface Volley {
      last: number;
      hits: number;
      sum: number;
      numbers: number;
      number: FlEvent | null;
      serial: number;
    }
    const volleys: Volley[] = [];
    let serial = 0;
    let pending: { e: FlEvent; serial: number } | null = null;
    let checkedSums = 0;
    const close = (vol: Volley) => {
      // the number – still in the ring – holds the whole volley
      if (vol.number && v.eventSerial - vol.serial < FL_EVENT_CAP && vol.number.kind === EV_DAMAGE) {
        expect(vol.number.value).toBeCloseTo(vol.sum, 6);
        checkedSums++;
      }
    };
    probeRun(engine, PROBE_INTRO_MS + 20_000, () => {
      for (let s = Math.max(serial, v.eventSerial - FL_EVENT_CAP); s < v.eventSerial; s++) {
        const e = v.events[s % FL_EVENT_CAP];
        if (e.kind === EV_DAMAGE && e.slot === 1 && e.src >= 0 && e.src >> 3 === 0) pending = { e, serial: s };
        if (e.kind !== EV_HIT || e.slot !== 0) continue;
        let cur = volleys[volleys.length - 1];
        if (!cur || e.t - cur.last > FL_DAMAGE_MERGE_MS) {
          if (cur) close(cur);
          cur = { last: e.t, hits: 0, sum: 0, numbers: 0, number: null, serial: -1 };
          volleys.push(cur);
        }
        cur.hits++;
        cur.sum += e.value;
        cur.last = e.t;
        if (pending) {
          cur.numbers++;
          cur.number = pending.e;
          cur.serial = pending.serial;
          pending = null;
        }
      }
      serial = v.eventSerial;
    });
    expect(volleys.length).toBeGreaterThanOrEqual(5);
    expect(volleys.filter((vol) => vol.hits >= 2).length).toBeGreaterThan(0); // volleys of several pellets landed
    for (const vol of volleys) expect([vol.hits, vol.numbers]).toEqual([vol.hits, 1]);
    expect(checkedSums).toBeGreaterThan(0);
  });

  it("writes the banners on the intro's clock – VS 0, 3-2-1 at 450/800/1150 ms, FIGHT! at 1500 ms – and first blood exactly once a match", { timeout: 60_000 }, () => {
    const matches: [Partial<FightLeagueSettings>, number][] = [
      [FOUR_SHOOTERS, 1],
      [{ fighters: ["thor", "loki", "random", "random"], match: "1v1" }, 5],
      [{ fighters: ["goku", "vegeta", "naruto", "sasuke"], match: "2v2", hp: 80 }, 3],
    ];
    expect([...FL_VS_COUNT_MS]).toEqual([450, 800, 1150]);
    for (const [fl, seed] of matches) {
      const engine = probeEngine(fl, seed);
      const v = engine.getFightLeagueView();
      const seen: { kind: number; t: number; value: number; slot: number; at: number }[] = [];
      let serial = 0;
      const take = () => {
        for (let s = Math.max(serial, v.bannerSerial - FL_BANNER_CAP); s < v.bannerSerial; s++) {
          const b = v.banners[s % FL_BANNER_CAP];
          seen.push({ kind: b.kind, t: b.t, value: b.value, slot: b.slot, at: v.timeMs });
        }
        serial = v.bannerSerial;
      };
      probeRun(
        engine,
        200_000,
        () => {
          take();
          return v.finished && v.timeMs > flHoldEndMs(v);
        },
        false,
      );
      const label = `${fl.match}#${seed}`;
      expect([label, v.finished]).toEqual([label, true]);
      expect(seen.filter((b) => b.kind === FB_VS).map((b) => b.t)).toEqual([0]);
      expect(seen.filter((b) => b.kind === FB_COUNT).map((b) => [b.t, b.value])).toEqual([
        [450, 3],
        [800, 2],
        [1150, 1],
      ]);
      expect(seen.filter((b) => b.kind === FB_FIGHT).map((b) => b.t)).toEqual([1500]);
      // each written in the tick its cue sounds (never ahead of it, never a step late)
      for (const b of seen.filter((x) => x.kind === FB_VS || x.kind === FB_COUNT || x.kind === FB_FIGHT)) expect([label, b.t, b.at - b.t > -1e-6 && b.at - b.t <= PROBE_STEP + 1e-6]).toEqual([label, b.t, true]);
      const blood = seen.filter((b) => b.kind === FB_FIRST_BLOOD);
      expect([label, blood.length]).toEqual([label, 1]);
      expect([label, blood[0].slot, blood[0].t > 1500]).toEqual([label, v.firstBloodSlot, true]);
    }
  });

  it("samples the trails once per 60 Hz step: the same rings at 30, 60 and 144 fps", { timeout: 60_000 }, () => {
    const rings = (fps: number) => {
      const engine = probeEngine(FOUR_SHOOTERS, 1);
      const v = engine.getFightLeagueView();
      const out = new Map<string, string>();
      while (engine.getElapsedMs() < 9000) {
        engine.update(1000 / fps, 0);
        engine.consumeSoundEvents();
        const fighters = v.fighters.map((f) => `${f.trailHead}/${f.trailCount}:${Array.from(f.trail, (x) => x.toFixed(2)).join(",")}`).join("|");
        const shots = v.projectiles
          .filter((p) => p.active)
          .map((p) => `${p.trailHead}/${p.trailCount}:${Array.from(p.trail, (x) => x.toFixed(2)).join(",")}`)
          .join("|");
        out.set(v.timeMs.toFixed(3), `${fighters}#${shots}`);
      }
      return out;
    };
    const at30 = rings(30);
    const at60 = rings(60);
    const at144 = rings(144);
    let common = 0;
    let full = 0;
    for (const [t, ring] of at30) {
      if (!at60.has(t) || !at144.has(t)) continue;
      common++;
      if (ring.includes("/10:")) full++;
      expect([t, at60.get(t)]).toEqual([t, ring]);
      expect([t, at144.get(t)]).toEqual([t, ring]);
    }
    expect(common).toBeGreaterThan(200);
    expect(full).toBeGreaterThan(100); // full rings: the fighters were flying
  });
});

/* ------------------------------------------------------------------ the HUD's layout, the watermark, the plates */

describe("the HUD at the 1080 px square, the watermark badge and the 9:16 plates", () => {
  it("meets the readability minimums: names ≥ 54 px (1v1) / ≥ 30 px (3v3), the HP number ≥ 34 px and ≥ 0.8 R, damage ≥ 30, box names ≥ 26, stat lines ≥ 20, tags ≥ 22, banners ≥ 90", () => {
    const S = 1080;
    const v = probeEngine({}, 1).getFightLeagueView();
    const f = v.fighters[0];
    // a size-1 fighter's radius on the 1080 px square (display px)
    const R = (f.baseR / f.row.stats.size) * (v.field?.dk ?? 1) * (S / SIDE);
    expect(R).toBeGreaterThan(10);
    const duel = flHudLayout(S, 2, "1v1", false, R);
    expect(duel.nameFs).toBeGreaterThanOrEqual(54);
    expect(flHudLayout(S, 6, "3v3", false, R).nameFs).toBeGreaterThanOrEqual(30);
    const layouts = [duel, flHudLayout(S, 3, "ffa3", false, R), flHudLayout(S, 4, "ffa4", false, R), flHudLayout(S, 4, "2v2", false, R), flHudLayout(S, 6, "3v3", false, R), flHudLayout(S, 2, "1v1", true, R)];
    for (const lay of layouts) {
      expect(lay.ballHpFs).toBeGreaterThanOrEqual(34);
      expect(lay.ballHpFs).toBeGreaterThanOrEqual(0.8 * R);
      expect(lay.damageFs).toBeGreaterThanOrEqual(30);
      expect(lay.tagFs).toBeGreaterThanOrEqual(22);
      expect(lay.bannerFs).toBeGreaterThanOrEqual(90);
      for (const b of lay.boxes) {
        expect(b.nameFs).toBeGreaterThanOrEqual(26);
        expect(b.statFs).toBeGreaterThanOrEqual(20);
        // the rows fit their box
        expect(flBoxContentBottom(b)).toBeLessThanOrEqual(b.box.y + b.box.h + 1e-6);
      }
    }
    // the duel and the 2v2 keep all four stats (a 2v2's slim boxes: two lines of two); the free-for-alls and the 3v3 a compact
    // pair – one line in a free-for-all of 3, a column of two single cells in the two-row layouts
    expect(duel.boxes.every((b) => b.stats.length === 2 && !b.compact && b.statCells === 2)).toBe(true);
    expect(flHudLayout(S, 4, "2v2", false, R).boxes.every((b) => b.stats.length === 2 && !b.compact && b.statCells === 2)).toBe(true);
    expect(flHudLayout(S, 3, "ffa3", false, R).boxes.every((b) => b.stats.length === 1 && b.compact)).toBe(true);
    for (const [n, match] of [
      [4, "ffa4"],
      [6, "3v3"],
    ] as const)
      expect(flHudLayout(S, n, match, false, R).boxes.every((b) => b.stats.length === 2 && b.compact && b.statCells === 1)).toBe(true);
  });

  // --- fl-overhaul --- (fl-overhaul fix) a long ability name was squeezed uniformly into its column – 'Super Mega Death Rocket'
  // drawn at 7 px in a 3v3's one row of six boxes: the boxes take two rows for four and six fighters, and a name is fitted
  // without ever going under the 26 px floor
  it("lays the boxes out in one row for two and three fighters and two rows of slim boxes for four and six – inside the band, apart, in the names band's order, with wide name columns", () => {
    const S = 1080;
    const cases: [number, string][] = [
      [2, "1v1"],
      [3, "ffa3"],
      [4, "ffa4"],
      [4, "2v2"],
      [6, "3v3"],
    ];
    for (const portrait of [false, true]) {
      for (const [n, match] of cases) {
        const label = `${match}${portrait ? " 9:16" : ""}`;
        const lay = flHudLayout(S, n, match, portrait, 0.04 * S);
        expect([label, lay.boxRows, lay.boxes.length]).toEqual([label, n >= 4 ? 2 : 1, n]);
        const inside = (r: { x: number; y: number; w: number; h: number }, o: { x: number; y: number; w: number; h: number }) =>
          r.x >= o.x - 1e-6 && r.y >= o.y - 1e-6 && r.x + r.w <= o.x + o.w + 1e-6 && r.y + r.h <= o.y + o.h + 1e-6;
        const band = { x: lay.left, y: lay.boxesTop, w: lay.right - lay.left, h: lay.boxesBottom - lay.boxesTop };
        for (const [i, b] of lay.boxes.entries()) {
          expect([label, i, inside(b.box, band)]).toEqual([label, i, true]);
          for (const r of [b.name, b.meter, b.portrait, ...b.stats]) expect([label, i, inside(r, b.box)]).toEqual([label, i, true]);
          // the name and the meter end before the stats start (the slim boxes' stats stand at the right edge)
          if (lay.boxRows > 1) for (const st of b.stats) expect([label, i, b.name.x + b.name.w <= st.x + 1e-6, b.meter.x + b.meter.w <= st.x + 1e-6]).toEqual([label, i, true, true]);
          // a name column at least half again as wide as the old 3v3's 95 px
          expect([label, i, b.name.w >= 150]).toEqual([label, i, true]);
          expect(b.nameMin).toBeCloseTo(FL_BOX_NAME_MIN * S, 9);
          for (const [j, o] of lay.boxes.entries()) {
            if (j <= i) continue;
            const overlap = intersect({ x: b.box.x, y: b.box.y, width: b.box.w, height: b.box.h }, { x: o.box.x, y: o.box.y, width: o.box.w, height: o.box.h });
            expect([label, i, j, overlap.width * overlap.height]).toEqual([label, i, j, 0]);
          }
        }
        // the names band's order: a 3v3's teams in rows (A B C over D E F), a 2v2's in columns (A over B, C over D), a
        // free-for-all's corners (A B over C D), one row otherwise
        const cells = lay.boxes.map((b) => [b.row, b.col]);
        const expected =
          match === "3v3"
            ? [0, 1, 2, 3, 4, 5].map((s) => [s < 3 ? 0 : 1, s % 3])
            : match === "2v2"
              ? [0, 1, 2, 3].map((s) => [s % 2, s < 2 ? 0 : 1])
              : match === "ffa4"
                ? [0, 1, 2, 3].map((s) => [Math.floor(s / 2), s % 2])
                : lay.boxes.map((_, s) => [0, s]);
        expect([label, cells]).toEqual([label, expected]);
        // the first row starts at the band's top, a later one under every box above it; a later column right of the earlier
        for (const b of lay.boxes) {
          const above = lay.boxes.filter((o) => o.row < b.row);
          const before = lay.boxes.filter((o) => o.row === b.row && o.col < b.col);
          expect([label, b.row === 0 ? Math.abs(b.box.y - lay.boxesTop) < 1e-6 : above.every((o) => o.box.y + o.box.h <= b.box.y + 1e-6), before.every((o) => o.box.x + o.box.w <= b.box.x + 1e-6)]).toEqual([label, true, true]);
        }
      }
    }
  });

  it("fits an ability name without drawing it under the floor: smaller down to the floor, then condensed to 75 % at most, then ellipsised", () => {
    const measure = (text: string, size: number) => 0.5 * text.length * size;
    const name = "Super Mega Death Rocket"; // 23 letters: 11.5 em
    // fits as set
    expect(flFitBoxName(name, 30, 26, 400, measure)).toEqual({ text: name, size: 30, squeeze: 1, cut: false });
    // smaller, still above the floor (345 px at 30 → 28 px in 322 px)
    const smaller = flFitBoxName(name, 30, 26, 322, measure);
    expect(smaller.cut).toBe(false);
    expect(smaller.squeeze).toBe(1);
    expect(smaller.size).toBeCloseTo(28, 9);
    // at the floor, condensed (299 px at 26 → 0.87 of it in 260 px)
    const condensed = flFitBoxName(name, 30, 26, 260, measure);
    expect([condensed.text, condensed.size, condensed.cut]).toEqual([name, 26, false]);
    expect(condensed.squeeze).toBeCloseTo(260 / 299, 9);
    // ellipsised at a word's end when that costs at most three letters ('Super Mega Death R…' → 'Super Mega Death…')
    expect(flFitBoxName(name, 30, 26, 0.75 * 19 * 13 + 0.5, measure)).toMatchObject({ text: "Super Mega Death…", size: 26, cut: true });
    // every width: never under the floor, never narrower than 75 %, never wider than the column, a cut name its own start
    for (let maxWidth = 40; maxWidth <= 420; maxWidth += 7) {
      for (const n of [name, "Electric Wind God Fist", "Gum-Gum Gatling", "BFG", "Unibeam"]) {
        const fit = flFitBoxName(n, 30, 26, maxWidth, measure);
        const label = `${n} in ${maxWidth}`;
        expect([label, fit.size >= 26, fit.squeeze >= FL_BOX_NAME_SQUEEZE - 1e-9, measure(fit.text, fit.size) * fit.squeeze <= maxWidth + 1e-6]).toEqual([label, true, true, true]);
        if (fit.cut) expect([label, fit.text.endsWith("…"), n.startsWith(fit.text.slice(0, -1)), /[\s-]…$/.test(fit.text)]).toEqual([label, true, true, false]);
        else expect([label, fit.text]).toEqual([label, n]);
      }
    }
  });

  // --- fl-noir-names --- the noir stats block drew a long ability name squeezed uniformly into its column (Jinx's 'Super Mega
  // Death Rocket' at 6 px in a 3v3, 10 px in a four-way): now it keeps the boxes' floor, over two lines when one is too narrow
  it("fits a noir ability name over at most two lines without drawing it under the floor: beside its meter when it fits, else its start on a line of its own", () => {
    const measure = (text: string, size: number) => 0.5 * text.length * size;
    // fits beside the meter: one line, as flFitBoxName() sets it
    expect(flFitAbilityLines("Unibeam", 30, 26, 300, 200, measure)).toEqual({ top: null, beside: { text: "Unibeam", size: 30, squeeze: 1, cut: false }, size: 30, squeeze: 1, cut: false });
    // too long beside the meter: two lines at one size – the split with the widest squeeze ('Super Mega Death' 208 px at 26 in
    // 200 px: 0.96; 'Rocket' beside it), every word whole
    const two = flFitAbilityLines("Super Mega Death Rocket", 30, 26, 200, 120, measure);
    expect([two.top?.text, two.beside?.text, two.size, two.cut]).toEqual(["Super Mega Death", "Rocket", 26, false]);
    expect(two.squeeze).toBeCloseTo(200 / 208, 9);
    // a split that keeps the set size wins over one at the floor ('Fulminated' over 'Mercury', both at 30)
    expect(flFitAbilityLines("Fulminated Mercury", 30, 26, 160, 110, measure)).toMatchObject({ top: { text: "Fulminated", size: 30, squeeze: 1 }, beside: { text: "Mercury", size: 30, squeeze: 1 }, size: 30, cut: false });
    // one long word: on its own line, the meter alone under it
    expect(flFitAbilityLines("Kamehameha", 30, 26, 150, 80, measure)).toMatchObject({ top: { text: "Kamehameha", cut: false }, beside: null, cut: false });
    // nothing fits whole: the name's end is cut, not its middle ('Super Mega' over 'Death…', never 'Super Mega…' over 'Rocket')
    const cut = flFitAbilityLines("Super Mega Death Rocket", 30, 26, 120, 70, measure);
    expect([cut.top?.text, cut.beside?.text, cut.cut]).toEqual(["Super Mega", "Death…", true]);
    // every width: never under the floor, never narrower than 75 %, never wider than its line; whole names read whole
    for (let full = 60; full <= 420; full += 9) {
      for (const k of [0.45, 0.6, 0.75]) {
        const beside = k * full;
        for (const n of ["Super Mega Death Rocket", "Electric Wind God Fist", "Gum-Gum Gatling", "BFG", "Unibeam", "Petrificus Totalus"]) {
          const fit = flFitAbilityLines(n, 30, 26, full, beside, measure);
          const label = `${n} in ${full}/${Math.round(beside)}`;
          const lines = [fit.top, fit.beside].filter((l): l is NonNullable<typeof l> => l !== null);
          for (const [line, width] of [[fit.top, full], [fit.beside, beside]] as const) {
            if (!line) continue;
            expect([label, line.size, line.size >= 26, line.squeeze >= FL_BOX_NAME_SQUEEZE - 1e-9, measure(line.text, line.size) * line.squeeze <= width + 1e-6]).toEqual([label, fit.size, true, true, true]);
          }
          expect([label, fit.cut, fit.squeeze]).toEqual([label, lines.some((l) => l.cut), Math.min(...lines.map((l) => l.squeeze))]);
          if (!fit.cut) expect([label, lines.map((l) => l.text).join(" ")]).toEqual([label, n]);
          else expect([label, n.startsWith(lines.map((l) => l.text).join(" ").slice(0, -1))]).toEqual([label, true]);
        }
      }
    }
  });

  it("draws every box's ability name at 26 px or more at the 1080 px square – the roster's longest names in a duel, free-for-alls of 3 and 4, a 2v2 and a 3v3, square and 9:16 – condensed to no less than 75 %", { timeout: 60_000 }, () => {
    stubDocument();
    const floor = FL_BOX_NAME_MIN * 1080;
    // the six longest ability names (fakeCanvas measures 0.56 em a letter: the longest are the widest)
    const longest = [...FL_ROSTER].sort((a, b) => b.ability.name.length - a.ability.name.length || a.id.localeCompare(b.id)).slice(0, 6);
    expect(longest[0].ability.name).toBe("Super Mega Death Rocket");
    const cases: [string, number][] = [
      ["1v1", 2],
      ["ffa3", 3],
      ["ffa4", 4],
      ["2v2", 4],
      ["3v3", 6],
    ];
    for (const portrait of [false, true]) {
      for (const [match, n] of cases) {
        const label = `${match}${portrait ? " 9:16" : ""}`;
        const engine = probeEngine({ fighters: longest.map((r) => r.id), match: match as FightLeagueSettings["match"], hp: 300, timeCap: 0, stage: "lilac" /* --- fl-noir --- the boxes' stage */ }, 1);
        const view = probeRun(engine, 2500); // past the VS card
        expect([label, view.fighters.map((f) => f.row.ability.name)]).toEqual([label, longest.slice(0, n).map((r) => r.ability.name)]);
        const width = 1080;
        const height = portrait ? 1920 : 1080;
        const layer = new FightLeagueLayer();
        const main = fakeCanvas(width, height).ctx;
        layer.drawOverlay(asCtx(main), view, OPTS, { width, height, inset: 0, portrait });
        const lay = layer.hudLayout(view, 1080, portrait);
        const oy = (height - 1080) / 2;
        expect([label, layer.boxRows]).toEqual([label, n >= 4 ? 2 : 1]);
        let cut = 0;
        for (const f of view.fighters) {
          const b = lay.boxes[f.slot];
          const name = f.row.ability.name;
          // the box's name sprite: drawn inside its box, its text the name or the name's start ellipsised
          const draw = main.calls.find((c) => {
            if (c.name !== "drawImage") return false;
            const sprite = c.args[0] as FakeCanvas;
            const text = sprite.ctx?.calls.find((k) => k.name === "fillText")?.args[0];
            if (typeof text !== "string" || !(text === name || (text.endsWith("…") && name.startsWith(text.slice(0, -1))))) return false;
            const cy = (c.args[2] as number) + (c.args[4] as number) / 2;
            return cy >= oy + b.box.y && cy <= oy + b.box.y + b.box.h;
          });
          expect([label, name, !!draw]).toEqual([label, name, true]);
          if (!draw) continue;
          const sprite = draw.args[0] as FakeCanvas;
          const text = String(sprite.ctx.calls.find((k) => k.name === "fillText")?.args[0]);
          const fontPx = Number(/(\d+(?:\.\d+)?)px/.exec(sprite.ctx.font)?.[1]);
          const [dx, , dw, dh] = draw.args.slice(1) as number[];
          const ky = dh / sprite.height;
          const kx = dw / sprite.width;
          const size = fontPx * ky; // the letters' drawn size
          const squeeze = kx / ky;
          const textRight = dx + (2 + 0.56 * text.length * fontPx) * kx; // (the sprite's 2 px pad, then the text)
          expect([label, name, text, size >= floor - 1e-6, squeeze >= FL_BOX_NAME_SQUEEZE - 1e-6, textRight <= b.name.x + b.name.w + 0.5]).toEqual([label, name, text, true, true, true]);
          if (text !== name) {
            cut++;
            expect([label, name, text, text.length - 1 >= 10]).toEqual([label, name, text, true]);
          }
        }
        // what the layer reports (data-fl-box-name-fs, -squeeze, -names-cut)
        expect([label, layer.boxNameMin * 1080 >= floor - 1e-6, layer.boxNameSqueeze >= FL_BOX_NAME_SQUEEZE - 1e-6, layer.boxNamesCut]).toEqual([label, true, true, cut]);
        // the duel and the two-row boxes of a landscape square show every name whole
        if (match === "1v1" || (!portrait && n >= 4 && match !== "3v3")) expect([label, cut]).toEqual([label, 0]);
      }
    }
  });

  // --- low-findings-2 --- the names band fitted its names by squeezing them uniformly into their column: the roster's longest
  // names went under the 54 px floor of a duel; now they keep the floor (condensed to no less than 75 %, ellipsised past that)
  it("draws every fighter's name in the band at its floor or more at the 1080 px square – 54 px in a duel, 30 px stacked – condensed to no less than 75 %", { timeout: 60_000 }, () => {
    stubDocument();
    const longest = [...FL_ROSTER].sort((a, b) => b.name.length - a.name.length || a.id.localeCompare(b.id)).slice(0, 6);
    const cases: [string, number, number][] = [
      ["1v1", 2, 54],
      ["ffa3", 3, 30],
      ["2v2", 4, 30],
    ];
    for (const portrait of [false, true]) {
      for (const [match, n, floor] of cases) {
        const label = `${match}${portrait ? " 9:16" : ""}`;
        const engine = probeEngine({ fighters: longest.map((r) => r.id), match: match as FightLeagueSettings["match"], hp: 300, timeCap: 0, stage: "lilac" /* --- fl-noir --- the band's stage */ }, 1);
        const view = probeRun(engine, 2500); // past the VS card
        const width = 1080;
        const height = portrait ? 1920 : 1080;
        const layer = new FightLeagueLayer();
        const main = fakeCanvas(width, height).ctx;
        layer.drawOverlay(asCtx(main), view, OPTS, { width, height, inset: 0, portrait });
        const lay = layer.hudLayout(view, 1080, portrait);
        expect([label, lay.nameMin]).toEqual([label, expect.closeTo(Math.min(lay.nameFs, floor), 0)]);
        expect([label, lay.nameMin >= floor - 0.5]).toEqual([label, true]);
        for (const f of view.fighters.slice(0, n)) {
          const name = f.row.name;
          const draw = main.calls.find((c) => {
            if (c.name !== "drawImage") return false;
            const sprite = c.args[0] as FakeCanvas;
            const text = sprite.ctx?.calls.find((k) => k.name === "fillText")?.args[0];
            return typeof text === "string" && (text === name || (text.endsWith("…") && name.startsWith(text.slice(0, -1))));
          });
          expect([label, name, !!draw]).toEqual([label, name, true]);
          if (!draw) continue;
          const sprite = draw.args[0] as FakeCanvas;
          const fontPx = Number(/(\d+(?:\.\d+)?)px/.exec(sprite.ctx.font)?.[1]);
          const [, , dw, dh] = draw.args.slice(1) as number[];
          const ky = dh / sprite.height;
          const kx = dw / sprite.width;
          expect([label, name, fontPx * ky >= floor - 0.5, kx / ky >= FL_BOX_NAME_SQUEEZE - 1e-6]).toEqual([label, name, true, true]);
        }
        expect([label, layer.bandNameMin * 1080 >= floor - 0.5]).toEqual([label, true]);
      }
    }
  });

  it("keeps the meters and stat lines clear of the watermark badge in both bottom corners of a portrait export, and its right 10 % free of text", () => {
    const sizes: [number, number][] = [
      [1080, 1920],
      [720, 1280],
    ];
    const matches: [number, string][] = [
      [2, "1v1"],
      [3, "ffa3"],
      [4, "ffa4"],
      [4, "2v2"],
      [6, "3v3"], // --- fl-overhaul --- (fl-overhaul fix: two rows of slim boxes)
    ];
    for (const [w, h] of sizes) {
      const square = exportSquare(w, h);
      const S = square.width;
      const m = badgeMetrics(S);
      for (const [n, match] of matches) {
        const lay = flHudLayout(S, n, match, true, 0.04 * S);
        for (const corner of ["bottom-left", "bottom-right"] as const) {
          // (a generous badge: wider than the real one)
          const badge = badgeRect(w, h, { width: Math.round(0.45 * S), height: m.height, inset: m.inset }, corner, square);
          for (const b of lay.boxes) {
            for (const r of [b.meter, ...b.stats]) {
              const rect: FrameRect = { x: square.x + r.x, y: square.y + r.y, width: r.w, height: r.h };
              const o = intersect(rect, badge);
              expect([`${w}x${h}`, match, corner, o.width * o.height]).toEqual([`${w}x${h}`, match, corner, 0]);
            }
            expect(square.y + flBoxContentBottom(b)).toBeLessThanOrEqual(badge.y);
          }
        }
        for (const b of lay.boxes) expect(b.box.x + b.box.w).toBeLessThanOrEqual(0.88 * S + 1e-6);
        expect(lay.right).toBeCloseTo(0.88 * S, 9);
      }
    }
  });

  it("plates a 9:16 export's bars – the names and the division above, Who wins? then the winner below – clear of the square and the edges", { timeout: 60_000 }, () => {
    stubDocument();
    const engine = probeEngine({ fighters: ["thor", "loki", "random", "random"], match: "1v1", hp: 60, timeCap: 0 }, 1);
    const view = engine.getFightLeagueView();
    const layer = new FightLeagueLayer();
    const crop = { sx: 175, sy: 0, side: 450, dx: 0, dy: 420, dw: 1080, dh: 1080, sourceWidth: 800, sourceHeight: 450 };
    const plates = () => {
      layer.drawStage(asCtx(fakeCanvas(W, H).ctx), view, OPTS); // (the layer reads the view and the labels as it draws)
      const frame = fakeCanvas(1080, 1920);
      layer.paintExportBackdrop(asCtx(frame.ctx), 1080, 1920, crop);
      // (the text sprites: the backdrop's two bar blits – from its pre-rendered canvas – are not plates)
      const draws = frame.ctx.calls.filter((c) => c.name === "drawImage" && (c.args[0] as FakeCanvas).ctx.calls.some((k) => k.name === "fillText"));
      const texts = draws.map((d) => String((d.args[0] as FakeCanvas).ctx.calls.find((c) => c.name === "fillText")?.args[0] ?? ""));
      const bars = frame.ctx.calls.filter((c) => c.name === "drawImage" && !draws.includes(c)).map((c) => c.args.slice(5));
      return { draws, texts, bars };
    };
    probeRun(engine, 6000);
    const during = plates();
    expect(layer.platesShown).toBe(true);
    expect(during.texts).toEqual(expect.arrayContaining(["Thor", " vs ", "Loki", FL_DIVISION_LABELS.marvel, "Who wins?"])); // --- plate-redesign --- (sentence case in every look)
    // the stage fills only the bars round the square (two blits of its pre-rendered backdrop)
    expect(during.bars).toEqual([
      [0, 0, 1080, 420],
      [0, 1500, 1080, 420],
    ]);
    const lay = flPlateLayout(1080, 1920, crop.dy, crop.dy + crop.dh);
    for (const d of during.draws) {
      const y = d.args[2] as number;
      const h = d.args[4] as number;
      expect(y + h <= crop.dy + 1e-6 || y >= crop.dy + crop.dh - 1e-6).toBe(true); // never over the square
      expect(y).toBeGreaterThanOrEqual(0.06 * 1920 - 0.2 * lay.fontSize); // (the sprite's stroke padding)
      expect(y + h).toBeLessThanOrEqual(1920 - 0.06 * 1920 + 0.2 * lay.fontSize);
    }
    probeRun(engine, 120_000);
    probeRun(engine, flWinnerShownMs(view) + 100, undefined, false);
    const winner = view.fighters.find((f) => f.team === view.winnerTeam)!;
    expect(plates().texts).toContain(`${winner.row.name} wins`);
    // off: the bars keep only the stage
    view.settings.plates = false;
    expect(plates().draws).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------ determinism, settings, data attributes */

describe("the renderer's determinism, the spectacle's settings and the data attributes", () => {
  it("draws the live hit shapes with flDbg=1 (a hammer's head among them) and nothing of them without it", { timeout: 60_000 }, () => {
    stubDocument();
    const view = probeRun(dummyDuel("thor", 1), PROBE_INTRO_MS + 2000, undefined, false);
    const hammer = view.fighters[0].weapons[0];
    expect(hammer.spec.kind).toBe("hammer");
    expect(view.timeMs - hammer.shapesMs).toBeLessThanOrEqual(34); // its head was tested this step
    const layer = new FightLeagueLayer();
    const arcs = (debug: boolean) => {
      const ctx = fakeCanvas(W, H).ctx;
      layer.drawBodies(asCtx(ctx), view, { ...OPTS, debug });
      return { debugOn: layer.debugOn, arcs: ctx.calls.filter((c) => c.name === "arc").length };
    };
    const off = arcs(false);
    const on = arcs(true);
    expect([off.debugOn, on.debugOn]).toEqual([false, true]);
    expect(on.arcs).toBeGreaterThan(off.arcs);
  });

  it("draws without a clock or random numbers: no Math.random, Date.now or performance.now in the renderer", () => {
    const dir = path.join(__dirname, "../src/components/simulator/fightLeague");
    const modules = fs.readdirSync(dir).filter((f) => f.endsWith(".ts"));
    for (const name of ["palette", "text", "stage", "bodies", "weapons", "projectiles", "fx", "hud", "cards", "plates", "debug"]) expect(modules).toContain(`${name}.ts`);
    const files = [...modules.map((f) => path.join(dir, f)), path.join(__dirname, "../src/components/simulator/fightLeagueRenderer.ts")];
    for (const file of files) expect([path.basename(file), /Math\.random|Date\.now|performance\.now/.test(fs.readFileSync(file, "utf8"))]).toEqual([path.basename(file), false]);
  });

  it("round-trips the spectacle through the URL (flSt, flAs, flSh, flSm, flIf, flDn, flPp, flTg), writes nothing at the defaults and stays out of the fight", () => {
    const KEYS = ["flSt", "flAs", "flSh", "flSm", "flIf", "flDn", "flPp", "flTg"];
    const FIELDS = ["flStage", "flArenaStyle", "flShake", "flSlowMo", "flImpact", "flDmgNumbers", "flPlates", "flTags"] as const;
    for (const key of KEYS) expect(FIGHT_LEAGUE_URL_KEYS).toContain(key);
    const base = defaultSettings("fightLeague");
    expect(base).toMatchObject({ flStage: "noir" /* --- fl-noir --- */, flArenaStyle: "clean", flShake: FL_SHAKE_DEFAULT, flSlowMo: true, flImpact: true, flDmgNumbers: true, flPlates: true, flTags: "auto" });
    const plain = settingsToSearchParams(base);
    for (const key of KEYS) expect([key, plain.has(key)]).toEqual([key, false]);
    const s: SimulatorSettings = { ...base, flStage: "night", flArenaStyle: "neon", flShake: 1.4, flSlowMo: false, flImpact: false, flDmgNumbers: false, flPlates: false, flTags: "on" };
    const params = settingsToSearchParams(s);
    expect(Object.fromEntries(KEYS.map((k) => [k, params.get(k)]))).toEqual({ flSt: "night", flAs: "neon", flSh: "1.4", flSm: "0", flIf: "0", flDn: "0", flPp: "0", flTg: "on" });
    const back = settingsFromSearchParams(params);
    for (const field of FIELDS) expect([field, back[field]]).toEqual([field, s[field]]);
    const bad = settingsFromSearchParams(new URLSearchParams("mode=fightLeague&flSt=pink&flAs=lava&flTg=maybe&flSm=2&flSh=abc"));
    expect(bad).toMatchObject({ flStage: "noir", flArenaStyle: "clean", flTags: "auto", flSlowMo: true, flShake: FL_SHAKE_DEFAULT });
    expect(settingsFromSearchParams(new URLSearchParams("mode=fightLeague&flSh=-3")).flShake).toBe(0);
    expect(settingsFromSearchParams(new URLSearchParams("mode=fightLeague&flSh=7.5")).flShake).toBe(7.5); // uncapped
    // presentational: none is an engine key, so a shake past its comfort range engages nothing (a fight's own setting does)
    for (const field of FIELDS) expect(engineSettingKeys("fightLeague")).not.toContain(field);
    expect(uncappedEngaged({ ...base, flShake: 12 })).toBe(false);
    expect(uncappedEngaged({ ...base, flHp: 5000 })).toBe(true);
  });

  it("publishes the overhaul's data attributes – the stage, the render cost, the banners and callouts shown, the counters", { timeout: 60_000 }, () => {
    const keys = ["flStage", "flArenaStyle", "flRenderMs", "flBanners", "flFirstBlood", "flPerfect", "flClutch", "flFinale", "flShakes", "flTrails", "flTelegraphs", "flDodges", "flPlates", "flDebug", "flCallouts", "flClashes2", "flGrazes", "flParticles", "flHitstops" /* --- fl-heavy --- */];
    for (const key of keys) expect(FIGHT_LEAGUE_DATA_KEYS).toContain(key);
    const canvases = stubDocument();
    const engine = probeEngine({ ...FOUR_SHOOTERS, stage: "lilac" /* --- fl-noir --- the VS card's banners are the lilac stage's */ }, 1);
    const layer = new FightLeagueLayer();
    const { ctx } = mainContext();
    const opts: FightLeagueRenderOptions = { ...OPTS, debug: true };
    const view = probeRun(engine, 15_000, (v) => {
      drawFrame(layer, ctx, v, opts);
      tally(ctx, canvases);
    });
    layer.noteRenderMs(4);
    layer.noteRenderMs(2);
    layer.noteRenderMs(Number.NaN);
    const data: Record<string, string> = {};
    new FightLeagueDataset().write(view, layer, (k, value) => (data[k] = value));
    for (const key of FIGHT_LEAGUE_DATA_KEYS) expect([key, key in data]).toEqual([key, true]);
    expect(data).toMatchObject({ flStage: "lilac", flArenaStyle: "clean", flRenderMs: "3.80", flDebug: "1", flPlates: "0", flFinale: "0", flPerfect: "0", flClutch: "0" });
    expect(data.flBanners.split(",")).toEqual(expect.arrayContaining(["vs", "count", "fight", "firstBlood"]));
    expect(data.flFirstBlood).toBe(view.fighters[view.firstBloodSlot].row.name);
    expect(data.flCallouts.length).toBeGreaterThan(0);
    expect(Number(data.flShakes)).toBeGreaterThan(0);
    expect(Number(data.flTrails)).toBeGreaterThan(0);
    expect(Number(data.flTelegraphs)).toBeGreaterThan(0);
    expect(Number(data.flParticles)).toBeGreaterThan(0); // --- fl-noir --- the hit particles play on every stage
  });
});

/* ------------------------------------------------------------------ --- fl-noir --- the noir stage */

describe("the noir stage: the reel layout and the hit particles (--- fl-noir ---)", () => {
  /** Every text a run's sprites were built from (the sprites' own canvases take the fillText calls). */
  const spriteTexts = (canvases: ReadonlySet<unknown>): string[] => {
    const texts: string[] = [];
    for (const c of canvases) {
      const calls = (c as FakeCanvas).ctx?.calls ?? [];
      for (const call of calls) if (call.name === "fillText") texts.push(String(call.args[0]));
    }
    return texts;
  };

  it("is the default stage: black backdrop, a thin white outline, no VS card – the fight is on from the first frame, FIGHT! still flashes", { timeout: 60_000 }, () => {
    const canvases = stubDocument();
    const engine = probeEngine({}, 1);
    const view = engine.getFightLeagueView();
    expect(view.settings.stage).toBe("noir");
    const layer = new FightLeagueLayer();
    const { ctx } = mainContext();
    const banners = new Set<string>();
    probeRun(engine, 2500, (v) => {
      drawFrame(layer, ctx, v);
      for (const b of layer.bannersShown) banners.add(b);
    });
    expect(layer.vsShown).toBe(false);
    expect(banners.has("vs")).toBe(false);
    expect(banners.has("count")).toBe(false);
    expect(banners.has("fight")).toBe(true);
    expect(layer.noirOn).toBe(true);
    // the backdrop: one flat black blit, no gradient made for it
    expect(STAGE_PALETTES.noir).toMatchObject({ backdropTop: "#000000", backdropBottom: "#000000", floor: "#000000", rim: "#ffffff", shadow: null, noir: true });
    expect(STAGE_PALETTES.noir.rimK).toBeLessThan(STAGE_PALETTES.lilac.rimK / 3);
    expect(canvases.size).toBeGreaterThan(0);
  });

  it("draws the reel layout: the title in the fighters' colours with its vs in white, the weapon icons, and the stats block's lines – names with HP, the damage, the state tags, the abilities", { timeout: 60_000 }, () => {
    const canvases = stubDocument();
    const engine = probeEngine({ fighters: ["thor", "loki"], match: "1v1" }, 3);
    const layer = new FightLeagueLayer();
    const { ctx } = mainContext();
    const view = probeRun(engine, 6000, (v) => {
      drawFrame(layer, ctx, v);
      tally(ctx, canvases);
    });
    expect(layer.namesDrawn).toBe(2);
    expect(layer.boxesDrawn).toBe(2); // the ability lines stand in for the boxes
    expect(layer.boxesTop).toBeCloseTo((H - SIDE) / 2 + FL_NOIR_BLOCK_TOP * SIDE, 6);
    const texts = spriteTexts(canvases);
    expect(texts).toContain("Thor:"); // --- plate-redesign --- (sentence case in every look)
    expect(texts).toContain("Loki:");
    expect(texts).toContain("Damage:");
    expect(texts).toContain("[Normal]");
    expect(texts).toContain("Thunder Strike");
    expect(texts).toContain("Illusion");
    // the title: the shared type (--- plate-redesign ---: it was a pixel face), the names in their colours, vs white
    const parts = new FlNoirHudPainter().titleParts(view, DEFAULT_FIGHT_LEAGUE_LABELS);
    expect(parts.map((p) => p.text)).toEqual(["Thor", "vs", "Loki"]);
    expect(parts[0].color).toBe(layerNameColor(view.fighters[0].row.body, view.fighters[0].row.accent));
    expect(parts[2].color).toBe(layerNameColor(view.fighters[1].row.body, view.fighters[1].row.accent));
    expect(parts[1].color).toBe("#ffffff");
    expect(texts).toContain("Thor"); // (the title's own text sprites, whole words in one face)
    expect(texts).toContain("vs");
    // the weapon icons: the held weapons' sprites drawn on screen (the weapons painter counts its draws in play; here the layer drew two more)
    expect(layer.weaponsDrawn).toBeGreaterThanOrEqual(2);
    // every state has a tag and a colour; the mapping reads the statuses
    const f = view.fighters[0];
    expect(flStateOf(f, view.timeMs)).toMatch(/^(normal|knockback|stunned|casting|shielded|slowed|buffed|dead)$/);
    const fake = { ...f, alive: false } as typeof f;
    expect(flStateOf(fake, view.timeMs)).toBe("dead");
    expect(flStateOf({ ...f, alive: true, frozenUntil: view.timeMs + 100, heldBy: -1, pinUntil: -Infinity } as typeof f, view.timeMs)).toBe("stunned");
    expect(flStateOf({ ...f, alive: true, frozenUntil: -Infinity, heldBy: -1, pinUntil: -Infinity, telegraphUntil: view.timeMs + 100 } as typeof f, view.timeMs)).toBe("casting");
    expect(flStateOf({ ...f, alive: true, frozenUntil: -Infinity, heldBy: -1, pinUntil: -Infinity, telegraphUntil: -1, invulnUntil: view.timeMs + 100 } as typeof f, view.timeMs)).toBe("shielded");
    expect(flStateOf({ ...f, alive: true, frozenUntil: -Infinity, heldBy: -1, pinUntil: -Infinity, telegraphUntil: -1, invulnUntil: -Infinity, reflectUntil: -Infinity, hitMs: view.timeMs - 100, vx: 50 * f.cruise, vy: 0 } as typeof f, view.timeMs)).toBe("knockback");
    for (const code of Object.keys(DEFAULT_FL_STATE_LABELS)) expect(typeof DEFAULT_FL_STATE_LABELS[code as keyof typeof DEFAULT_FL_STATE_LABELS]).toBe("string");
  });

  // --- fl-noir-names --- the block's ability names kept to the boxes' readability floor (README: box names ≥ 26 px as drawn)
  it("draws every ability name in the stats block at 26 px or more at the 1080 px square – the roster's longest names in a duel, free-for-alls of 3 and 4, a 2v2 and a 3v3, square and 9:16 – condensed to no less than 75 %, inside its column and above the badge's strip", { timeout: 60_000 }, () => {
    stubDocument();
    const floor = FL_BOX_NAME_MIN * 1080;
    const longest = [...FL_ROSTER].sort((a, b) => b.ability.name.length - a.ability.name.length || a.id.localeCompare(b.id)).slice(0, 6);
    expect(longest[0].ability.name).toBe("Super Mega Death Rocket");
    const cases: [string, number][] = [
      ["1v1", 2],
      ["ffa3", 3],
      ["ffa4", 4],
      ["2v2", 4],
      ["3v3", 6],
    ];
    for (const portrait of [false, true]) {
      for (const [match, n] of cases) {
        const label = `noir ${match}${portrait ? " 9:16" : ""}`;
        const engine = probeEngine({ fighters: longest.map((r) => r.id), match: match as FightLeagueSettings["match"], hp: 300, timeCap: 0, stage: "noir" }, 1);
        const view = probeRun(engine, 2500);
        const width = 1080;
        const height = portrait ? 1920 : 1080;
        const S = 1080;
        const layer = new FightLeagueLayer();
        const main = fakeCanvas(width, height).ctx;
        layer.drawOverlay(asCtx(main), view, OPTS, { width, height, inset: 0, portrait });
        expect([label, layer.noirOn, layer.boxesDrawn, layer.boxRows]).toEqual([label, true, n, 1]);
        const lay = layer.hudLayout(view, S, portrait);
        const oy = (height - S) / 2;
        const colW = (lay.right - lay.left) / n;
        const pad = 0.014 * S;
        const badgeTop = oy + (1 - BADGE_INSET - BADGE_HEIGHT) * S;
        // the sprites under the arena, each line a fillText on its own canvas
        const lines = main.calls
          .filter((c) => c.name === "drawImage")
          .map((c) => {
            const sprite = c.args[0] as FakeCanvas;
            const text = sprite.ctx?.calls.find((k) => k.name === "fillText")?.args[0];
            const fontPx = Number(/(\d+(?:\.\d+)?)px/.exec(sprite.ctx?.font ?? "")?.[1]);
            const [dx, dy, dw, dh] = c.args.slice(1) as number[];
            const ky = dh / sprite.height;
            const kx = dw / sprite.width;
            return { text: typeof text === "string" ? text : "", size: fontPx * ky, squeeze: kx / ky, left: dx + 2 * kx, right: dx + (2 + 0.56 * String(text).length * fontPx) * kx, cy: dy + dh / 2 };
          })
          .filter((l) => l.cy > oy + 0.85 * S && l.text.length > 0);
        let cut = 0;
        for (const f of view.fighters) {
          const name = f.row.ability.name; // --- plate-redesign --- (as the roster writes it)
          const col = lay.left + f.slot * colW;
          // its lines: a part of its name (or a part's start ellipsised), inside its column
          const mine = lines.filter((l) => name.includes(l.text.replace(/…$/u, "")) && l.left >= col + pad - 0.5 && l.right <= col + colW - pad + 0.5).sort((a, b) => a.cy - b.cy);
          const text = mine.map((l) => l.text).join(" ");
          // the name whole, or its start ellipsised (the end cut, at least ten letters kept)
          const whole = text === name;
          if (!whole) cut++;
          expect([label, name, mine.length >= 1 && mine.length <= 2, whole || (text.endsWith("…") && name.startsWith(text.slice(0, -1)) && text.replace(/[\s…]/g, "").length >= 10)]).toEqual([label, name, true, true]);
          for (const l of mine) expect([label, l.text, l.size >= floor - 1e-6, l.squeeze >= FL_BOX_NAME_SQUEEZE - 1e-6, l.cy + 0.4 * l.size <= badgeTop]).toEqual([label, l.text, true, true, true]);
        }
        // what the layer reports (data-fl-box-name-fs, -squeeze, -names-cut)
        expect([label, layer.boxNameMin * 1080 >= floor - 1e-6, layer.boxNameSqueeze >= FL_BOX_NAME_SQUEEZE - 1e-6, layer.boxNamesCut]).toEqual([label, true, true, cut]);
        // up to four fighters every name reads whole, square and 9:16
        if (n <= 4) expect([label, cut]).toEqual([label, 0]);
      }
    }
  });

  it("keeps the four-line block when every ability name fits beside its meter (the default Thor vs Loki), and takes five rows – the first and the last where the four lines' are, every row clear of the arena and the badge's strip – when one needs two lines", { timeout: 60_000 }, () => {
    stubDocument();
    const rowsOf = (fl: Partial<FightLeagueSettings>) => {
      const view = probeRun(probeEngine({ ...fl, stage: "noir" }, 1), 2500);
      const layer = new FightLeagueLayer();
      layer.drawOverlay(asCtx(fakeCanvas(1080, 1080).ctx), view, OPTS, { width: 1080, height: 1080, inset: 0 });
      return layer.noirAbilityRows;
    };
    expect(rowsOf({ fighters: ["thor", "loki"], match: "1v1" })).toBe(1);
    expect(rowsOf({ fighters: ["venom", "walterwhite", "jonesy", "jinx"], match: "ffa4", hp: 300, timeCap: 0 })).toBe(2);
    // both layouts' rows: from the block's top to the badge's strip (its letters end by 0.921 S, as the boxes'), each row's
    // capitals (0.73 em, centred 0.04 em under the row's line: the text sprites' middle baseline) clear of the next
    const caps = (y: number, fs: number) => [y + 0.04 * fs - 0.365 * fs, y + 0.04 * fs + 0.365 * fs];
    const arenaBottom = FL_NOIR_ARENA_TOP + FL_NOIR_ARENA_FRAC;
    for (const [fsRows, yRows] of [
      [FL_NOIR_LINE_FS, FL_NOIR_LINE_Y],
      [FL_NOIR_WRAP_FS, FL_NOIR_WRAP_Y],
    ] as const) {
      const rows = yRows.map((y, i) => caps(y, fsRows[i]));
      expect(rows[0][0]).toBeGreaterThanOrEqual(Math.max(arenaBottom, FL_NOIR_BLOCK_TOP));
      expect(rows[rows.length - 1][1]).toBeLessThanOrEqual(1 - BADGE_INSET - BADGE_HEIGHT - 0.002);
      for (let i = 1; i < rows.length; i++) expect([i, rows[i][0] - rows[i - 1][1] >= 0.004]).toEqual([i, true]);
    }
    // the five-row block's stat rows keep the stat lines' floor; its ability rows the boxes' nominal size
    expect(Math.min(FL_NOIR_WRAP_FS[1], FL_NOIR_WRAP_FS[2])).toBeGreaterThanOrEqual(FL_BOX_STAT_MIN);
    expect(FL_NOIR_WRAP_FS[3]).toBe(FL_NOIR_LINE_FS[3]);
  });

  it("keeps the render contract in a portrait layout with the heavy kits, with four and six fighters (a column each) and a show's column", { timeout: 180_000 }, () => {
    const kits: [string, Partial<FightLeagueSettings>, number, number][] = [
      ["the heavy kit", { ...HEAVY_KIT, stage: "noir" }, 1, 15_000],
      ["the final stage's heavy kit", { fighters: ["venom", "walterwhite", "jonesy", "jinx"], match: "ffa4", hp: 300, timeCap: 0, stage: "noir" }, 1, 15_000],
      ["a 3v3 of six", { fighters: ["thor", "loki", "ironman", "hulk", "thanos", "spiderman"], match: "3v3", hp: 200, timeCap: 0, stage: "noir" }, 2, 12_000],
      ["a best-of-3", { fighters: ["thor", "loki"], match: "1v1", bestOf: 3, stage: "noir" }, 2, 12_000],
    ];
    for (const [name, fl, seed, ms] of kits) {
      const r = contractRun(fl, seed, OPTS, ms, true);
      expect([name, r.worst.gradients, r.worst.patterns, r.worst.unbalanced, r.worst.foreign, r.blur]).toEqual([name, 0, 0, 0, 0, 0]);
      expect([name, r.worst.drawImage <= 450, r.worst.fillText <= 40]).toEqual([name, true, true]);
      expect([name, r.layer.noirOn, r.layer.boxesDrawn]).toEqual([name, true, r.view.fighters.length]);
      expect(r.layer.particles).toBeGreaterThan(0);
      console.log(`noir ${name}: ${r.frames} frames, worst drawImage ${r.worst.drawImage}, fillText ${r.worst.fillText}, particles ${r.layer.particles}`);
    }
  });

  // --- fl-card-badge --- (round two, B7b) what the watermark's HUD report reads at the end (liveMarkHud.ts `noteFightLeagueCard()`)
  it("reports the end card over the arena while it shows, where the boxes or the stats block end, and the fan-made line in the strip under them", { timeout: 60_000 }, () => {
    stubDocument();
    for (const stage of ["noir", "lilac"] as const) {
      const engine = probeEngine({ fighters: ["thor", "loki"], match: "1v1", hp: 60, timeCap: 0, stage }, 1);
      const layer = new FightLeagueLayer();
      const { ctx } = mainContext();
      const oy = (H - SIDE) / 2;
      const ox = (W - SIDE) / 2;
      // mid-fight: no card; the boxes' bottom and the fan-made line, centred in the strip under them
      const v = probeRun(engine, 2500);
      drawFrame(layer, ctx, v);
      const lay = layer.hudLayout(v, SIDE, false);
      expect([stage, layer.card.w, layer.bannerShown]).toEqual([stage, 0, false]);
      expect(layer.boxesBottom).toBeCloseTo(oy + lay.boxesBottom, 6);
      expect(layer.boxesBottom).toBeCloseTo(oy + (1 - BADGE_INSET - BADGE_HEIGHT - 0.002) * SIDE, 6);
      expect(layer.fanLine.w).toBeGreaterThan(0);
      expect(layer.fanLine.x + layer.fanLine.w / 2).toBeCloseTo(ox + SIDE / 2, 6);
      expect(layer.fanLine.y).toBeGreaterThan(layer.boxesBottom);
      expect(layer.fanLine.y + layer.fanLine.h).toBeLessThanOrEqual(oy + SIDE);
      // the end: the card is the arena's rect for every frame it is drawn, and gone with it
      probeRun(engine, 120_000);
      expect(v.finished).toBe(true);
      let shown = 0;
      probeRun(
        engine,
        v.finishMs + FL_FINALE_MS + 1000 * FL_WIN_HOLD_SEC,
        (view) => {
          drawFrame(layer, ctx, view);
          if (!layer.bannerShown) {
            expect([stage, view.timeMs, layer.card.w]).toEqual([stage, view.timeMs, 0]);
            return;
          }
          shown++;
          expect([stage, layer.card.x, layer.card.y, layer.card.w, layer.card.h]).toEqual([stage, ox + lay.arena.x, oy + lay.arena.y, lay.arena.w, lay.arena.h]);
        },
        false,
      );
      expect([stage, shown > 60]).toEqual([stage, true]);
      // the HUD off: no boxes, so nothing for the strip either
      const off = probeRun(probeEngine({ fighters: ["thor", "loki"], match: "1v1", stage, hud: false }, 1), 2000);
      drawFrame(layer, ctx, off);
      expect([stage, layer.boxesTop, layer.boxesBottom]).toEqual([stage, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]);
    }
  });

  it("spawns the hit particles from the events, the same at any frame rate, within the pool – and the stage never touches the fight", { timeout: 60_000 }, () => {
    stubDocument();
    const run = (stage: FightLeagueSettings["stage"], step: number) => {
      const engine = probeEngine({ fighters: ["thor", "loki"], match: "1v1", stage }, 4);
      const layer = new FightLeagueLayer();
      const { ctx } = mainContext();
      const view = engine.getFightLeagueView();
      while (engine.getElapsedMs() < 8000) {
        engine.update(step, 0);
        engine.consumeSoundEvents();
        drawFrame(layer, ctx, view);
      }
      return { view, layer };
    };
    const a = run("noir", 1000 / 60);
    const b = run("lilac", 1000 / 60);
    // the physics are the stage's business never: the same fight on noir and lilac
    expect(a.view.fighters.map((f) => [f.hp, f.x, f.y, f.hits])).toEqual(b.view.fighters.map((f) => [f.hp, f.x, f.y, f.hits]));
    expect(a.view.eventSerial).toBe(b.view.eventSerial);
    // the particles follow the events: the same count on both stages, and at 30 fps
    expect(a.layer.particles).toBe(b.layer.particles);
    expect(a.layer.particles).toBeGreaterThan(50);
    const c = run("noir", 1000 / 30);
    expect(c.layer.particles).toBe(a.layer.particles);
    expect(FL_PARTICLE_CAP).toBeGreaterThanOrEqual(256);
  });
});

/* ------------------------------------------------------------------ the VS card's chips and panels (--- fl-overhaul --- Stage 3) */

describe("the VS card: a free-for-all's chips over their fighters' corners, a 2v2's panels in the team colours", () => {
  it("puts each free-for-all chip in the corner its fighter starts in (FFA4: the diagonal formation, FFA3: the triangle), sliding in from its side", () => {
    const A = { x: 100, y: 40, w: 330, h: 330 };
    const box = { x: 0, y: 0, w: 0, h: 0 };
    const side = (v: number, dead: number) => (Math.abs(v) <= dead ? 0 : Math.sign(v));
    for (const [match, fighters] of [
      ["ffa4", ["ironman", "doomslayer", "legolas", "jinx"]],
      ["ffa3", ["goku", "vegeta", "naruto", "random"]],
    ] as const) {
      const view = probeEngine({ fighters: [...fighters], match }, 3).getFightLeagueView();
      const field = view.field!;
      const rects: { x: number; y: number; w: number; h: number }[] = [];
      for (const f of view.fighters) {
        const r = { ...flFfaChipRect(f.homeSx, f.homeSy, A, 1, box) };
        rects.push(r);
        // the chip's centre is on the side of the arena its fighter stands on at the start (the formation, not the jitter)
        const chipSide = [side(r.x + r.w / 2 - (A.x + A.w / 2), 1e-6), side(r.y + r.h / 2 - (A.y + A.h / 2), 1e-6)];
        const ballSide = [side(f.x - field.cx, 0.2 * field.half), side(f.y - field.cy, 0.2 * field.half)];
        expect([match, f.row.id, chipSide]).toEqual([match, f.row.id, ballSide]);
        // in place it lies inside the arena; at slide 0 it waits outside it, on its own side
        expect(r.x >= A.x && r.x + r.w <= A.x + A.w && r.y >= A.y && r.y + r.h <= A.y + A.h).toBe(true);
        const out = flFfaChipRect(f.homeSx, f.homeSy, A, 0, box);
        expect(out.x + out.w <= A.x + 1e-6 || out.x >= A.x + A.w - 1e-6 || out.y + out.h <= A.y + 1e-6 || out.y >= A.y + A.h - 1e-6).toBe(true);
      }
      // no two chips overlap
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i];
          const b = rects[j];
          const overlap = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
          expect([match, i, j, overlap]).toEqual([match, i, j, 0]);
        }
    }
  });

  it("fills a 2v2's panels with the team colours (the rings'), each member on a chip of its own colours; a duel's panels with its fighters' bodies", { timeout: 60_000 }, () => {
    const fills = (fl: Partial<FightLeagueSettings>, opts: FightLeagueRenderOptions = OPTS) => {
      stubDocument();
      const view = probeRun(probeEngine({ stage: "lilac" /* --- fl-noir --- the VS card's stage */, ...fl }, 3), 1000, undefined, false);
      const { ctx } = mainContext();
      const seen = new Set<string>();
      ctx.fill = (...args: unknown[]) => {
        ctx.calls.push({ name: "fill", args });
        if (typeof ctx.fillStyle === "string") seen.add(ctx.fillStyle.toLowerCase());
      };
      drawFrame(new FightLeagueLayer(), ctx, view, opts);
      return { view, seen };
    };
    const teams = fills({ fighters: ["goku", "vegeta", "naruto", "sasuke"], match: "2v2" });
    expect(teams.view.timeMs).toBeLessThan(PROBE_INTRO_MS);
    for (const c of TEAM_COLORS.slice(0, 2)) expect([c, teams.seen.has(c)]).toEqual([c, true]);
    for (const f of teams.view.fighters) expect([f.row.id, teams.seen.has(f.row.body.toLowerCase())]).toEqual([f.row.id, true]);
    // the Teams roster's colours when the page hands them in
    const roster = fills({ fighters: ["goku", "vegeta", "naruto", "sasuke"], match: "2v2" }, { ...OPTS, teamColors: ["#123456", "#abcdef"] });
    expect([roster.seen.has("#123456"), roster.seen.has("#abcdef")]).toEqual([true, true]);
    const duel = fills({ fighters: ["thor", "loki", "random", "random"], match: "1v1" });
    for (const f of duel.view.fighters) expect([f.row.id, duel.seen.has(f.row.body.toLowerCase())]).toEqual([f.row.id, true]);
  });
});

/* ------------------------------------------------------------------ --- fl-overhaul --- (Stage 7) the performance pass's heavy kit */

describe("the final stage's heavy kit: Venom's whip, Walter White's bombs, Jonesy's wall and shotgun, Jinx's minigun", () => {
  const STAGE7_KIT: Partial<FightLeagueSettings> = { fighters: ["venom", "walterwhite", "jonesy", "jinx"], match: "ffa4", hp: 300, timeCap: 0 };

  it("keeps the render contract for 20 s of fighting and counts its walls and ground hazards (data-fl-walls, data-fl-traps)", { timeout: 60_000 }, () => {
    const r = contractRun(STAGE7_KIT, 1, OPTS, 20_000);
    expect(r.worst).toMatchObject({ gradients: 0, patterns: 0, unbalanced: 0, foreign: 0 });
    expect(r.blur).toBe(0);
    expect(r.worst.drawImage).toBeLessThanOrEqual(450);
    expect(r.worst.fillText).toBeLessThanOrEqual(40);
    console.log(`Stage 7 heavy kit: ${r.frames} frames, worst drawImage ${r.worst.drawImage}, fillText ${r.worst.fillText}, canvases made after the warm-up ${r.madeAfterWarmUp}`);
    // the peaks are the dataset's: written once a frame along a run, they keep the run's most walls and hazards at once
    const engine = probeEngine(STAGE7_KIT, 1);
    const dataset = new FightLeagueDataset();
    const layer = new FightLeagueLayer();
    const data: Record<string, string> = {};
    let walls = 0;
    let hazards = 0;
    probeRun(engine, 20_000, (v) => {
      dataset.write(v, layer, (k, value) => (data[k] = value));
      walls = Math.max(walls, v.walls.filter((w) => w.active).length);
      hazards = Math.max(hazards, v.minions.filter((m) => m.active && m.trap).length + v.projectiles.filter((p) => p.active && p.kind === PK_BOMB).length);
    });
    expect(Number(data.flWalls)).toBe(walls);
    expect(Number(data.flTraps)).toBe(hazards);
    expect(walls).toBeGreaterThan(0); // Jonesy's Build Wall
    expect(hazards).toBeGreaterThan(0); // Walter White's flasks on their way down
    expect(Number(data.flShots)).toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------------ --- fl-heavy --- (Stop The World) the heavy hits */

describe("the heavy hits (--- fl-heavy ---): the hit stop, the zoom punch, the rings, the huge number, the ink flip, the lead turn, the noir opener", () => {
  /** The twelve rows whose descriptions the copy contract rewrites (a share of the foe's maximum HP). */
  const HEAVY_ROWS = ["captainfalcon", "littlemac", "ryu", "saitama", "ken", "kazuya", "leesin", "deku", "buzz", "jerry", "ghostface", "link"];
  const noirDuel = (seed: number) => probeEngine({ fighters: ["thor", "loki"], match: "1v1", stage: "noir" }, seed);

  it("asks the camera for a 90 ms hit stop at factor 0.05 on a new heavy hit, 150 ms on the lethal blow – once, never under reduced motion or with Impact Frames off – starting already slowed", () => {
    const engine = noirDuel(1);
    const view = probeRun(engine, 2000);
    const [thor, loki] = view.fighters;
    const layer = new FightLeagueLayer();
    expect(layer.cameraCue(view, false)).toBeNull();
    pushHeavy(view, thor, loki, 0.3, 0);
    expect(layer.cameraCue(view, false)).toEqual({ dipMs: FL_HITSTOP_MS, factor: FL_HITSTOP_FACTOR, rampInMs: 0, lethal: false });
    expect([FL_HITSTOP_MS, FL_HITSTOP_KO_MS, FL_HITSTOP_FACTOR]).toEqual([90, 150, 0.05]);
    expect(layer.cameraCue(view, false)).toBeNull(); // nothing new
    pushHeavy(view, thor, loki, 0.1, 2);
    expect(layer.cameraCue(view, false)).toEqual({ dipMs: FL_HITSTOP_KO_MS, factor: FL_HITSTOP_FACTOR, rampInMs: 0, lethal: true });
    expect(layer.hitstops).toBe(2);
    // the longest of a frame with several
    pushHeavy(view, thor, loki, 0.3, 0);
    pushHeavy(view, loki, thor, 0.3, 2);
    expect(layer.cameraCue(view, false)?.dipMs).toBe(FL_HITSTOP_KO_MS);
    // reduced motion and Impact Frames off: no dip (the serial still moves on, so the hit never fires late)
    pushHeavy(view, thor, loki, 0.3, 0);
    expect(layer.cameraCue(view, true)).toBeNull();
    expect(layer.cameraCue(view, false)).toBeNull();
    pushHeavy(view, thor, loki, 0.3, 1);
    const impact = view.settings.impact;
    view.settings.impact = false;
    expect(layer.cameraCue(view, false)).toBeNull();
    view.settings.impact = impact;
    expect(layer.hitstops).toBe(3);
    // a fresh layer (a new generation) reads the ring from its start: the heavy hits in it are new to it, once
    const fresh = new FightLeagueLayer();
    expect(fresh.cameraCue(view, false)?.dipMs).toBe(FL_HITSTOP_KO_MS);
    expect(fresh.cameraCue(view, false)).toBeNull();
    expect(fresh.hitstops).toBe(1);
    // the camera: a wall-clock dip with no ease-in (the cue's rampInMs 0), the engine's clock untouched: its first sample is already
    // the factor (the slow motion's own 18 ms ease-in would sample 1 there: a full frame of simulation on the frame after the hit)
    expect(slowMoTimeScale(0, FL_HITSTOP_MS, FL_HITSTOP_FACTOR)).toBe(1);
    expect(slowMoTimeScale(0, FL_HITSTOP_MS, FL_HITSTOP_FACTOR, 0)).toBeCloseTo(FL_HITSTOP_FACTOR, 12);
    const cam = new CinematicCamera();
    cam.dip(FL_HITSTOP_MS, FL_HITSTOP_FACTOR, 0);
    const scales: number[] = [];
    for (let i = 0; i < 10; i++) {
      scales.push(cam.timeScale());
      (cam as unknown as { dipElapsed: number }).dipElapsed += 16;
    }
    expect(scales[0]).toBeCloseTo(FL_HITSTOP_FACTOR, 12);
    expect(Math.min(...scales)).toBeLessThanOrEqual(0.06);
    expect(cam.timeScale()).toBe(1);
  });

  it("holds the impact frame in the page's loop (Canvas.tsx's order: timeScale, the fixed steps, cam.frame, cameraCue, cam.dip, drawStage) at 60 and 30 fps, and the noir ink flip lasts FL_KO_FLIP_MS real ms", { timeout: 60_000 }, () => {
    /** The real time a frame's samples of the dip let through, from its start (no carried remainder): per fps and dip length. */
    const insideSim: Record<number, Record<number, number>> = {};
    const summary: string[] = [];
    for (const fps of [60, 30]) {
      stubDocument();
      const engine = probeEngine({ fighters: ["captainfalcon", "littlemac", "random", "random"], match: "1v1", stage: "noir" }, 1);
      const view = engine.getFightLeagueView();
      const cam = new CinematicCamera();
      const layer = new FightLeagueLayer();
      const { ctx } = mainContext();
      const frameMs = 1000 / fps;
      let acc = 0;
      let koStopMs = Infinity;
      let flipFrames = 0;
      const flips: number[] = [];
      const dips: { dipMs: number; accAtCue: number; firstScale: number; firstSteps: number; steps: number; sim: number; frames: number; elapsed: number }[] = [];
      let open: (typeof dips)[number] | null = null;
      while (engine.getElapsedMs() < 22_000) {
        // Canvas.tsx's draw(): the slowed clock feeds the fixed steps, the camera moves on, the cue starts the dip and the flip's clock
        const scale = cam.timeScale();
        acc += frameMs * scale;
        if (acc > 250) acc = 250;
        let steps = 0;
        while (acc >= 16.666) {
          engine.update(16.666, 0);
          cam.afterStep(engine);
          acc -= 16.666;
          steps++;
        }
        cam.frame(engine, frameMs, true);
        if (open) {
          if (open.frames === 0) {
            open.firstScale = scale;
            open.firstSteps = steps;
          }
          open.frames++;
          if (open.elapsed < open.dipMs) {
            open.steps += steps;
            open.sim += frameMs * scale;
          }
          open.elapsed += frameMs;
          if (open.elapsed >= open.dipMs - 1e-9) open = null;
        }
        koStopMs += frameMs;
        const cue = layer.cameraCue(view, false);
        if (cue) {
          expect(open).toBeNull(); // (no dip inside a dip in this duel)
          cam.dip(cue.dipMs, cue.factor, cue.rampInMs);
          if (cue.lethal) koStopMs = 0;
          open = { dipMs: cue.dipMs, accAtCue: acc, firstScale: NaN, firstSteps: -1, steps: 0, sim: 0, frames: 0, elapsed: 0 };
          dips.push(open);
        }
        engine.consumeSoundEvents();
        ctx.calls.length = 0;
        layer.drawStage(asCtx(ctx), view, { ...OPTS, koStopMs });
        if (layer.flipOn) flipFrames++;
        else if (flipFrames > 0) {
          flips.push(flipFrames);
          flipFrames = 0;
        }
      }
      vi.unstubAllGlobals();
      // three heavy hits and the lethal blow, each cued once
      expect([fps, dips.map((d) => d.dipMs)]).toEqual([fps, [FL_HITSTOP_MS, FL_HITSTOP_MS, FL_HITSTOP_MS, FL_HITSTOP_KO_MS]]);
      expect(layer.hitstops).toBe(4);
      for (const d of dips) {
        // the frame after the cue already runs at the factor: it feeds 0.05 × frameMs, so no fixed step unless the remainder the
        // accumulator carried into the cue was within that of a step (never in this duel at 60 or 30 fps)
        expect([fps, d.dipMs, d.firstScale]).toEqual([fps, d.dipMs, expect.closeTo(FL_HITSTOP_FACTOR, 12)]);
        expect([fps, d.dipMs, d.firstSteps]).toEqual([fps, d.dipMs, d.accAtCue + FL_HITSTOP_FACTOR * frameMs >= 16.666 ? 1 : 0]);
        expect([fps, d.dipMs, d.firstSteps]).toEqual([fps, d.dipMs, 0]);
        (insideSim[fps] ??= {})[d.dipMs] = d.sim;
      }
      // the fixed steps inside the dip: at 60 fps one in the 90 ms (two after a carried remainder over 12.5 ms), at 30 fps none or one;
      // one or two in the 150 ms at both
      const stepsOf = (ms: number) => dips.filter((d) => d.dipMs === ms).map((d) => d.steps);
      for (const n of stepsOf(FL_HITSTOP_MS)) expect([fps, n >= (fps === 60 ? 1 : 0) && n <= (fps === 60 ? 2 : 1)]).toEqual([fps, true]);
      for (const n of stepsOf(FL_HITSTOP_KO_MS)) expect([fps, n >= 1 && n <= 2]).toEqual([fps, true]);
      // the ink flip: one, FL_KO_FLIP_MS of real time (6 frames at 60 fps, 3 at 30) – the simulation's clock all but stands still meanwhile
      expect([fps, flips.map((f) => f * frameMs)]).toEqual([fps, [expect.closeTo(FL_KO_FLIP_MS, 6)]]);
      summary.push(`@${fps} fps: steps inside the 90 ms ${stepsOf(FL_HITSTOP_MS).join("/")}, inside the 150 ms ${stepsOf(FL_HITSTOP_KO_MS).join("/")}, flip ${flips.join("/")} frames`);
    }
    // the simulation time the dip's frames feed (from a zero remainder): about 21 and 23 ms at 60 fps, 9 and 32 ms at 30 fps
    expect(insideSim[60][FL_HITSTOP_MS]).toBeCloseTo(20.8, 0);
    expect(insideSim[60][FL_HITSTOP_KO_MS]).toBeCloseTo(23.3, 0);
    expect(insideSim[30][FL_HITSTOP_MS]).toBeCloseTo(9.0, 0);
    expect(insideSim[30][FL_HITSTOP_KO_MS]).toBeCloseTo(31.8, 0);
    console.log(`hit stop page loop: ${summary.join("; ")}; sim fed inside the dips 60 fps ${insideSim[60][FL_HITSTOP_MS].toFixed(1)}/${insideSim[60][FL_HITSTOP_KO_MS].toFixed(1)} ms, 30 fps ${insideSim[30][FL_HITSTOP_MS].toFixed(1)}/${insideSim[30][FL_HITSTOP_KO_MS].toFixed(1)} ms`);
  });

  // --- slow-motion --- the page's Slow motion switch off: the camera skips the hit stop, everything else of the heavy hit goes on
  it("skips the hit stop with the Slow motion switch off: the same cues and counters, the camera's clock real time on every frame, and the ink flip still FL_KO_FLIP_MS real ms", { timeout: 60_000 }, () => {
    // Canvas.tsx's draw() (the camera told the switch, cam.slowMotion = false) on the same duel as the test above: the cues come from
    // the run's heavy hits, which the camera never changes, so the four of them (three heavy hits, the lethal blow) come as with it on
    stubDocument();
    const engine = probeEngine({ fighters: ["captainfalcon", "littlemac", "random", "random"], match: "1v1", stage: "noir" }, 1);
    const view = engine.getFightLeagueView();
    const cam = new CinematicCamera();
    cam.slowMotion = false;
    const layer = new FightLeagueLayer();
    const { ctx } = mainContext();
    const frameMs = 1000 / 60;
    let acc = 0;
    let koStopMs = Infinity;
    let heavyStopMs = Infinity;
    let flipFrames = 0;
    const flips: number[] = [];
    const cues: number[] = [];
    let slowest = 1;
    let frames = 0;
    let steps = 0;
    while (engine.getElapsedMs() < 22_000) {
      const scale = cam.timeScale();
      slowest = Math.min(slowest, scale);
      acc += frameMs * scale;
      if (acc > 250) acc = 250;
      while (acc >= 16.666) {
        engine.update(16.666, 0);
        cam.afterStep(engine);
        acc -= 16.666;
        steps++;
      }
      cam.frame(engine, frameMs, true);
      frames++;
      koStopMs += frameMs;
      heavyStopMs += frameMs;
      const cue = layer.cameraCue(view, false);
      if (cue) {
        cam.dip(cue.dipMs, cue.factor, cue.rampInMs);
        cues.push(cue.dipMs);
        heavyStopMs = 0;
        if (cue.lethal) koStopMs = 0;
      }
      engine.consumeSoundEvents();
      ctx.calls.length = 0;
      layer.drawStage(asCtx(ctx), view, { ...OPTS, koStopMs, heavyStopMs });
      if (layer.flipOn) flipFrames++;
      else if (flipFrames > 0) {
        flips.push(flipFrames);
        flipFrames = 0;
      }
    }
    vi.unstubAllGlobals();
    expect(cues).toEqual([FL_HITSTOP_MS, FL_HITSTOP_MS, FL_HITSTOP_MS, FL_HITSTOP_KO_MS]);
    expect(layer.hitstops).toBe(4); // the renderer's counter advances…
    expect([cam.dips, cam.dipsSkipped]).toEqual([0, 4]); // …and the camera counts the dips it skipped, never applying one
    expect(slowest).toBe(1);
    expect(cam.getSlowLagMs()).toBe(0);
    // real time: every frame fed its 16.667 ms, one fixed step a frame (the 0.001 ms a frame over 16.666 adds up to one more now and then)
    expect(steps).toBeGreaterThanOrEqual(frames - 1);
    expect(steps).toBeLessThanOrEqual(frames + 1);
    // the noir ink flip runs on the page's real clocks (the lethal cue still starts it): one flip, FL_KO_FLIP_MS long
    expect(flips.map((f) => f * frameMs)).toEqual([expect.closeTo(FL_KO_FLIP_MS, 6)]);
  });
  // --- end slow-motion ---

  it("does the heavy maths: the zoom punch, the number's slam and size (noir matching the other stages), the share, the directional shake of a heavy hit", () => {
    expect(flHeavyZoom(0, false)).toBeCloseTo(1.07, 12);
    expect(flHeavyZoom(0, true)).toBeCloseTo(1.1, 12);
    expect(flHeavyZoom(FL_HEAVY_ZOOM_MS, false)).toBe(1);
    expect(flHeavyZoom(-1, false)).toBe(1);
    expect(flHeavyZoom(200, false)).toBeGreaterThan(1);
    expect(flHeavyZoom(200, false)).toBeLessThan(1.07);
    expect(flFinaleZoom(0)).toBe(1); // (the punch is its own curve: the finale's push-in stays 1 outside the finale)
    expect(flNumberSlam(0)).toBe(1.8); // (FL_NUMBER_SLAM: at 2.6 × the 2.4 tier the held frame's number hid both fighters)
    expect(flNumberSlam(70)).toBeCloseTo(0.94, 9);
    expect(flNumberSlam(140)).toBe(1);
    expect(flNumberSlam(1000)).toBe(1);
    expect(flHeavyShare(25, 100)).toBe(0.25);
    expect(flHeavyShare(24.9, 100)).toBeLessThan(FL_HEAVY_FRAC);
    expect(FL_HEAVY_FRAC).toBe(0.25);
    // the number's size at the 1080 px square: the probe's 450 px world scaled up, dk the display scale, noirK the noir arena's
    const field = probeEngine({}, 1).getFightLeagueView().field!;
    const S = 1080;
    const unit = 0.065 * field.side * (S / field.sqSide);
    const dk = field.dk || 1;
    const noirK = FL_NOIR_ARENA_FRAC / FL_ARENA_FRAC;
    const onScreen = (value: number, k: number) => flNumberFs(value, 100, unit, S, dk, k) * dk * k;
    // noir matches the other stages on screen; the heavy tier is 1.9× the base and at least 54 px; a plain number is at least 27 px
    for (const value of [5, 12, 25, 30, 50]) expect(onScreen(value, noirK)).toBeCloseTo(onScreen(value, 1), 9);
    expect(onScreen(50, noirK)).toBeGreaterThanOrEqual(54);
    expect(onScreen(25, noirK)).toBeGreaterThanOrEqual(54);
    expect(onScreen(24.9, noirK)).toBeLessThan(40);
    expect(onScreen(5, noirK)).toBeGreaterThanOrEqual(27);
    expect(onScreen(50, noirK) / onScreen(24.9, noirK)).toBeCloseTo(FL_NUMBER_HEAVY_SCALE / (0.85 + 0.35 * Math.min(1, 24.9 / 25)), 9);
    // the tier reads the largest one-step blow merged into the number (EV_DAMAGE's y2), not the merged value: Thunder Strike's
    // 18.76 and the hammer's 14.74 a few steps apart read 33.50 in one number at the plain size; Death Ball's orb and burst in one
    // step (a blow of 40.4) at the heavy one; a number with no blow (a reflected or synthetic one) reads its value
    expect(flNumberBlow(33.5, 18.76)).toBe(18.76);
    expect(flNumberBlow(40.4, 0)).toBe(40.4);
    const fsAt = (value: number, blow: number) => flNumberFs(value, 100, unit, S, dk, noirK, blow);
    expect(fsAt(33.5, 18.76)).toBeCloseTo(flNumberFs(24.9, 100, unit, S, dk, noirK) * (0.85 + 0.35) / (0.85 + 0.35 * (24.9 / 25)), 9);
    expect(fsAt(40.4, 40.4)).toBeCloseTo(flNumberFs(50, 100, unit, S, dk, noirK), 9);
    // a four-way's heavy numbers live shorter (they and their CRITICAL! callouts piled up in one cluster)
    expect([flNumberHeavyMs(2), flNumberHeavyMs(3), flNumberHeavyMs(4)]).toEqual([1400, 900, 900]);
    console.log(`heavy number on screen at 1080 (noir): plain 5 → ${onScreen(5, noirK).toFixed(1)} px, plain 24.9 → ${onScreen(24.9, noirK).toFixed(1)} px, heavy 50 → ${onScreen(50, noirK).toFixed(1)} px`);
    // the shake of a heavy hit: along the hit (x2, y2), FL_SHAKES.heavy, the lethal blow FL_SHAKES.heavyKo; a zero vector falls back to (0, 1)
    expect(FL_SHAKES.heavy).toEqual({ amp: 0.024, ms: 320 });
    expect(FL_SHAKES.heavyKo).toEqual({ amp: 0.028, ms: 320 });
    const ring = () => ({ events: Array.from({ length: FL_EVENT_CAP }, () => new FlEvent()), eventSerial: 0 });
    const out = { x: 0, y: 0 };
    const want = { x: 0, y: 0 };
    const side = 1000;
    for (const [aux, s] of [
      [0, FL_SHAKES.heavy],
      [1, FL_SHAKES.heavy],
      [2, FL_SHAKES.heavyKo],
    ] as const) {
      const v = ring();
      pushSynthetic(v, EV_HEAVY, { t: 0, x: 10, y: 10, x2: 0.6, y2: 0.8, value: 30, slot: 1, aux });
      flShakeAt(v, 100, side, 1, out);
      want.x = 0;
      want.y = 0;
      flShakeTerm(100, s.ms, s.amp * side, 0.6, 0.8, want, FL_SHAKE_HEAVY_HZ);
      expect([aux, Math.hypot(out.x, out.y) > 0]).toEqual([aux, true]);
      expect(out.x).toBeCloseTo(want.x, 9);
      expect(out.y).toBeCloseTo(want.y, 9);
      expect(out.x * 0.8 - out.y * 0.6).toBeCloseTo(0, 9); // along the hit
      // one push along the hit for its first half period (50 ms at 10 Hz: about 3 frames at 60 fps), then the spring back
      const along = (ms: number) => (flShakeAt(v, ms, side, 1, out), out.x * 0.6 + out.y * 0.8);
      expect([aux, [1, 17, 33, 49].every((ms) => along(ms) > 0), along(60) < 0]).toEqual([aux, true, true]);
      flShakeAt(v, 100 + s.ms, side, 1, out);
      expect(Math.hypot(out.x, out.y)).toBe(0); // over
    }
    // both heavy shakes stay under the clamp, so the lethal blow shakes harder than a heavy hit (under 0.02 both were cut to it)
    expect(FL_SHAKE_CLAMP).toBe(0.03);
    expect(FL_SHAKE_HEAVY_HZ).toBe(10);
    expect(FL_SHAKES.heavy.amp).toBeLessThan(FL_SHAKE_CLAMP);
    expect(FL_SHAKES.heavyKo.amp).toBeLessThan(FL_SHAKE_CLAMP);
    {
      const peak = (aux: number) => {
        const v = ring();
        pushSynthetic(v, EV_HEAVY, { t: 0, x2: 1, y2: 0, value: 30, slot: 1, aux });
        flShakeAt(v, 25, side, 1, out);
        return Math.hypot(out.x, out.y);
      };
      expect(peak(2)).toBeGreaterThan(peak(0) * 1.1);
    }
    const zero = ring();
    pushSynthetic(zero, EV_HEAVY, { t: 0, x2: 0, y2: 0, value: 30, slot: 1, aux: 0 });
    flShakeAt(zero, 100, side, 1, out);
    expect(out.x).toBeCloseTo(0, 9);
    expect(Math.abs(out.y)).toBeGreaterThan(0);
    // the heavy wind-up's gate: an ultimate, or a giant hit worth a quarter of the bar or more
    expect(flHeavyAbility({ ultimate: true, effects: [] })).toBe(true);
    expect(flHeavyAbility({ effects: [{ p: "giantHit", mult: 1, maxHpFrac: 0.25 }] } as Pick<FlAbility, "ultimate" | "effects">)).toBe(true);
    expect(flHeavyAbility({ effects: [{ p: "giantHit", mult: 1, maxHpFrac: 0.1 }] } as Pick<FlAbility, "ultimate" | "effects">)).toBe(false);
    expect(flHeavyAbility({ effects: [{ p: "giantHit", mult: 3 }] } as Pick<FlAbility, "ultimate" | "effects">)).toBe(false);
    expect(flHeavyAbility(FL_BY_ID.get("saitama")!.ability)).toBe(true);
    expect(flHeavyAbility(FL_BY_ID.get("thor")!.ability)).toBe(false);
  });

  it("lightens a dark accent for the noir stage until it reads on black (luminance ≥ 0.3) and keeps a light one as it is – all 147 rows", () => {
    expect(FL_NOIR_ACCENT_LUMINANCE).toBe(0.3);
    let lifted = 0;
    for (const row of FL_ROSTER) {
      const c = flNoirAccent(row);
      expect([row.id, luminance(c) >= FL_NOIR_ACCENT_LUMINANCE - 1e-9]).toEqual([row.id, true]);
      if (luminance(row.accent) >= FL_NOIR_ACCENT_LUMINANCE) expect([row.id, c]).toEqual([row.id, row.accent]);
      else {
        lifted++;
        expect([row.id, c === row.accent]).toEqual([row.id, false]);
      }
    }
    expect(lifted).toBeGreaterThan(10);
    for (const id of ["littlemac", "hulk"]) {
      const row = FL_BY_ID.get(id)!;
      expect([id, luminance(row.accent) < FL_NOIR_ACCENT_LUMINANCE]).toEqual([id, true]);
      expect(luminance(flNoirAccent(row))).toBeGreaterThanOrEqual(FL_NOIR_ACCENT_LUMINANCE);
    }
    expect(flNoirAccent({ accent: "#ffffff" })).toBe("#ffffff");
    expect(flNoirAccent({ accent: "#facc15" })).toBe("#facc15");
    console.log(`flNoirAccent: ${lifted} of ${FL_ROSTER.length} accents lightened for noir`);
  });

  it("opens the noir stage with the discs sliding in from 1.3 × half outside the arena along the centre vector, in place at 450 ms – nothing on lilac, no particle before FIGHT!", () => {
    stubDocument();
    for (const stage of ["noir", "lilac"] as const) {
      const engine = probeEngine({ fighters: ["thor", "loki"], match: "1v1", stage }, 1);
      const view = engine.getFightLeagueView();
      const field = view.field!;
      const layer = new FightLeagueLayer();
      const { ctx } = mainContext();
      expect(view.timeMs).toBe(0);
      drawFrame(layer, ctx, view);
      const faces = layer.faceBalls(engine.getBalls(), view);
      for (const f of view.fighters) {
        const b = faces.find((x) => x.id === f.ballId)!;
        expect(b).toBeDefined();
        if (stage === "noir") {
          const d = Math.hypot(b.x - f.x, b.y - f.y);
          expect([f.row.id, d]).toEqual([f.row.id, expect.closeTo(1.3 * field.half, 6)]);
          const nx = f.x - field.cx;
          const ny = f.y - field.cy;
          const n = Math.hypot(nx, ny);
          expect(n).toBeGreaterThan(1);
          expect(((b.x - f.x) * nx + (b.y - f.y) * ny) / (d * n)).toBeCloseTo(1, 6); // outward, through the fighter
        } else {
          expect([f.row.id, b.x, b.y]).toEqual([f.row.id, f.x, f.y]);
        }
      }
      // half way through the slide: easeInOutCubic, so most of the motion ends on the arrival's squash at FL_OPENER_MS
      probeRun(engine, FL_OPENER_MS / 2);
      drawFrame(layer, ctx, view);
      const mid = layer.faceBalls(engine.getBalls(), view);
      const u = view.timeMs / FL_OPENER_MS;
      const inOut = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
      expect(u).toBeGreaterThan(0.4);
      expect(u).toBeLessThan(0.6);
      for (const f of view.fighters) {
        const b = mid.find((x) => x.id === f.ballId)!;
        const d = Math.hypot(b.x - f.x, b.y - f.y);
        expect([stage, f.row.id, d]).toEqual([stage, f.row.id, expect.closeTo(stage === "noir" ? (1 - inOut) * 1.3 * field.half : 0, 6)]);
      }
      // at FL_OPENER_MS every disc is where it is (the frozen spawn)
      probeRun(engine, FL_OPENER_MS + 10);
      expect(view.timeMs).toBeGreaterThanOrEqual(FL_OPENER_MS);
      expect(view.timeMs).toBeLessThan(FL_INTRO_MS);
      drawFrame(layer, ctx, view);
      const arrived = layer.faceBalls(engine.getBalls(), view);
      for (const f of view.fighters) {
        const b = arrived.find((x) => x.id === f.ballId)!;
        expect(b.x).toBeCloseTo(f.x, 9);
        expect(b.y).toBeCloseTo(f.y, 9);
      }
      // the opener draws through the intro (the arrival ring, the rim dash, the launch wash) and spawns no particle
      probeRun(engine, FL_INTRO_MS - PROBE_STEP, (v) => {
        drawFrame(layer, ctx, v);
      });
      expect([stage, layer.particles]).toEqual([stage, 0]);
      expect(view.timeMs).toBeLessThan(FL_INTRO_MS);
    }
    expect(FL_OPENER_MS).toBe(450);
  });

  it("draws every new event kind on noir: the heavy hit's rings, cone, rim pop, wash and zoom punch, CRITICAL!, the lethal blow's ink flip, the lead turn's rim sweep with COMEBACK! and the name flash, the huge number on the attacker's accent", { timeout: 60_000 }, () => {
    const canvases = stubDocument();
    const engine = noirDuel(2);
    const view = probeRun(engine, 3000);
    const [thor, loki] = view.fighters;
    expect([thor.alive, loki.alive]).toEqual([true, true]);
    const layer = new FightLeagueLayer();
    const { ctx } = mainContext();
    const count = (name: string) => ctx.calls.filter((c) => c.name === name).length;
    const frame = (opts: FightLeagueRenderOptions = OPTS) => {
      ctx.calls.length = 0;
      drawFrame(layer, ctx, view, opts);
      return { stroke: count("stroke"), fill: count("fill"), dash: count("setLineDash"), drawImage: count("drawImage"), fillText: count("fillText") };
    };
    const balls = engine.getBalls();
    const radius = () => layer.faceBalls(balls, view).find((b) => b.id === loki.ballId)!.radius;
    let base = frame();
    const r0 = radius();
    // a heavy hit (30 % of Loki's bar) by Thor: the white ring, the cone and the rim pop (strokes) at once, the accent ring 60 ms
    // later, the wash (a fill), the zoom punch about Loki, a shake
    const shakes = layer.shakes;
    pushHeavy(view, thor, loki, 0.3, 0);
    let t = frame();
    expect(t.stroke).toBeGreaterThanOrEqual(base.stroke + 3);
    expect(t.fill).toBeGreaterThanOrEqual(base.fill + 1);
    expect(t.fillText).toBe(0);
    expect(layer.shakes).toBe(shakes + 1);
    expect(radius()).toBeCloseTo(r0 * flHeavyZoom(0, false), 6);
    base = frame();
    pushHeavy(view, loki, thor, 0.3, 0, view.timeMs - 100);
    t = frame();
    expect(t.stroke).toBeGreaterThanOrEqual(base.stroke + 4);
    expect(radius()).toBeCloseTo(r0 * flHeavyZoom(0, false), 6); // (the newest heavy hit keeps the punch)
    expect(layer.callouts.has("critical")).toBe(false);
    expect(layer.flipOn).toBe(false);
    // a critical one (45 %): CRITICAL! over the huge number once its slam has landed (from 140 ms; a text sprite: one drawImage,
    // no fillText on the page)
    const crit = pushHeavy(view, thor, loki, 0.45, 1);
    t = frame();
    expect(layer.callouts.has("critical")).toBe(false);
    probeRun(engine, view.timeMs + 140 + PROBE_STEP);
    crit.aux = 0; // (the same frame without the callout: the baseline)
    base = frame();
    crit.aux = 1;
    t = frame();
    expect(layer.callouts.has("critical")).toBe(true);
    expect(t.drawImage).toBeGreaterThan(base.drawImage);
    expect(t.fillText).toBe(0);
    // the lethal blow: the ink flip for FL_KO_FLIP_MS real ms, the zoom punch 1.10 – not under reduced motion, not with Impact Frames off
    pushHeavy(view, thor, loki, 0.1, 2);
    frame();
    expect(layer.flipOn).toBe(true);
    expect(radius()).toBeCloseTo(r0 * flHeavyZoom(0, true), 6);
    pushHeavy(view, thor, loki, 0.1, 2);
    frame({ ...OPTS, reducedMotion: true });
    expect(layer.flipOn).toBe(false);
    const impact = view.settings.impact;
    view.settings.impact = false;
    pushHeavy(view, thor, loki, 0.1, 2);
    frame();
    expect(layer.flipOn).toBe(false);
    view.settings.impact = impact;
    pushHeavy(view, thor, loki, 0.1, 2);
    frame();
    expect(layer.flipOn).toBe(true);
    probeRun(engine, view.timeMs + FL_KO_FLIP_MS + 2 * PROBE_STEP);
    frame();
    expect(layer.flipOn).toBe(false);
    // the lead turn: the accent's dash sweeping the rim (setLineDash) and COMEBACK! over the attacker; the noir block's name line of
    // the new leader's side goes white
    base = frame();
    pushTurn(view, thor, loki);
    t = frame();
    expect(t.dash).toBeGreaterThanOrEqual(base.dash + 2); // (set and reset)
    expect(layer.callouts.has("comeback")).toBe(true);
    const whiteName = [...canvases].some((c) => {
      const k = (c as FakeCanvas).ctx;
      return !!k && k.calls.some((x) => x.name === "fillText" && x.args[0] === "Thor:") && k.fillStyle === "#ffffff";
    });
    expect(whiteName).toBe(true);
    // the huge number: a share-based blow draws white digits from an atlas stroked in Thor's accent at 0.18 (a line 0.36 × the size)
    base = frame();
    pushSynthetic(view, EV_DAMAGE, { t: view.timeMs, x: loki.x, y: loki.y, value: 0.4 * loki.maxHp, slot: loki.slot, color: thor.row.accent, src: (thor.slot & 7) * 8 + 7, aux: 1, x2: 0 });
    t = frame();
    expect(t.drawImage).toBeGreaterThanOrEqual(base.drawImage + 3);
    expect(t.fillText).toBe(0);
    const accentAtlases = [...canvases].filter((c) => {
      const k = (c as FakeCanvas).ctx;
      if (!k || !k.calls.some((x) => x.name === "strokeText")) return false;
      const px = Number(/(\d+(?:\.\d+)?)px/.exec(k.font)?.[1]);
      return Math.abs(k.lineWidth - Math.max(1.5, 0.36 * px)) < 1e-6 && k.calls.some((x) => x.name === "fillText" && x.args[0] === "5");
    });
    expect(accentAtlases.length).toBeGreaterThan(0);
    // the data attributes: the callouts, the shakes, the hit stops
    const data: Record<string, string> = {};
    new FightLeagueDataset().write(view, layer, (k, value) => (data[k] = value));
    expect(data.flCallouts.split(",")).toEqual(expect.arrayContaining(["critical", "comeback"]));
    expect(Number(data.flShakes)).toBeGreaterThan(shakes);
    expect(data.flHitstops).toBe("0"); // (the page's camera cue is never asked here)
    expect(FIGHT_LEAGUE_DATA_KEYS).toContain("flHitstops");
  });

  it("runs the heavy hit's wash and its victim's short white flash on the page's real clock, draws the HP digits over the particles, keeps the cone and the KO flash off the ink flip, stands the wind-up's name down over a huge number at the arena's top, tints no square edge on noir and beats the low-HP heart visibly", { timeout: 60_000 }, () => {
    stubDocument();
    const { ctx } = mainContext();
    // every fill, stroke and fillRect with its style, alpha and line width and the arc its path ended on (null: none)
    type Mark = { name: string; style: unknown; alpha: number; lw: number; arc: number[] | null };
    const marks: Mark[] = [];
    let arc: number[] | null = null;
    const c = ctx as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const name of ["beginPath", "arc", "fill", "stroke", "fillRect"]) {
      const fn = c[name];
      c[name] = (...a: unknown[]) => {
        if (name === "beginPath") arc = null;
        else if (name === "arc") arc = a as number[];
        else marks.push({ name, style: name === "stroke" ? ctx.strokeStyle : ctx.fillStyle, alpha: ctx.globalAlpha, lw: ctx.lineWidth, arc });
        return fn(...a);
      };
    }
    const frame = (layer: FightLeagueLayer, view: FightLeagueView, opts: FightLeagueRenderOptions = OPTS) => {
      marks.length = 0;
      ctx.calls.length = 0;
      drawFrame(layer, ctx, view, opts);
      return marks.slice();
    };
    const white = (m: Mark) => m.style === "#ffffff";
    const at = (layer: FightLeagueLayer, f: FlFighter) => {
      const fr = (layer as unknown as { fr: { x(g: FlFighter): number; y(g: FlFighter): number } }).fr;
      return { x: fr.x(f), y: fr.y(f) };
    };
    const centredOn = (m: Mark, p: { x: number; y: number }) => !!m.arc && Math.abs(m.arc[0] - p.x) < 1e-6 && Math.abs(m.arc[1] - p.y) < 1e-6;

    const engine = noirDuel(2);
    const view = probeRun(engine, 3000);
    const [thor, loki] = view.fighters;
    expect([thor.alive, loki.alive]).toEqual([true, true]);
    // (1) a heavy hit on Loki: the wash (the arena's shape, no arc) at FL_HEAVY_WASH_NOIR × (1 − t)² over FL_HEAVY_WASH_REAL_MS
    // of the page's real clock from the camera's cue, and Loki's white flash for FL_HEAVY_FLASH_CAP_MS of it, then its colour
    const layer = new FightLeagueLayer();
    frame(layer, view);
    loki.hitMs = view.timeMs;
    pushHeavy(view, thor, loki, 0.3, 0);
    const washes = (ms: Mark[]) => ms.filter((m) => m.name === "fill" && white(m) && m.arc === null).map((m) => m.alpha);
    const flashes = (ms: Mark[]) => ms.filter((m) => m.name === "fill" && white(m) && Math.abs(m.alpha - 0.9) < 1e-9 && centredOn(m, at(layer, loki))).length;
    for (const [stop, wash, flash] of [
      [0, FL_HEAVY_WASH_NOIR, 1],
      [FL_HEAVY_FLASH_CAP_MS - 5, FL_HEAVY_WASH_NOIR * (1 - (FL_HEAVY_FLASH_CAP_MS - 5) / FL_HEAVY_WASH_REAL_MS) ** 2, 1],
      [FL_HEAVY_FLASH_CAP_MS + 5, FL_HEAVY_WASH_NOIR * (1 - (FL_HEAVY_FLASH_CAP_MS + 5) / FL_HEAVY_WASH_REAL_MS) ** 2, 0],
      [FL_HEAVY_WASH_REAL_MS + 10, 0, 0],
    ] as const) {
      const ms = frame(layer, view, { ...OPTS, heavyStopMs: stop });
      expect([stop, washes(ms).map((a) => a.toFixed(6)), flashes(ms)]).toEqual([stop, wash > 0 ? [wash.toFixed(6)] : [], flash]);
    }
    // no page camera (no dip: the clocks are real time) – the effects' and the simulation's clocks; reduced motion: 0.3, no real clock
    let ms = frame(layer, view);
    expect([washes(ms).map((a) => a.toFixed(6)), flashes(ms)]).toEqual([[FL_HEAVY_WASH_NOIR.toFixed(6)], 1]);
    ms = frame(layer, view, { ...OPTS, heavyStopMs: FL_HEAVY_WASH_REAL_MS + 10, reducedMotion: true });
    expect([washes(ms).map((a) => a.toFixed(6)), flashes(ms)]).toEqual([["0.300000"], 1]);
    // (2) the hit particles, then the HP digits over them, then the rest of the events
    const order: string[] = [];
    const parts = layer as unknown as { bodies: Record<string, (...a: unknown[]) => unknown>; fx: Record<string, (...a: unknown[]) => unknown> };
    for (const [o, name] of [
      [parts.bodies, "drawHp"],
      [parts.fx, "drawParticleLayer"],
      [parts.fx, "drawEvents"],
    ] as const) {
      const fn = o[name].bind(o);
      o[name] = (...a: unknown[]) => (order.push(name), fn(...a));
    }
    frame(layer, view);
    expect(order).toEqual(["drawParticleLayer", "drawHp", "drawHp", "drawEvents"]);
    // (3) a lethal heavy blow: no cone (white strokes with no arc at 0.8) under the ink flip, the cones once the flip is over (the
    // lethal blow's and the heavy hit's of (1), both at age 0); the
    // KO flash stands down for the KO whose blow flipped the arena (the flip was its flash) – drawn for a KO without the flip
    const lethal = pushHeavy(view, thor, loki, 0.5, 2);
    const cones = (ms: Mark[]) => ms.filter((m) => m.name === "stroke" && white(m) && m.arc === null && Math.abs(m.alpha - 0.8) < 1e-9).length;
    const koFlashes = (ms: Mark[]) => ms.filter((m) => m.name === "fillRect" && white(m) && Math.abs(m.alpha - 0.3) < 1e-9).length;
    const lastKo = view.lastKoMs;
    view.lastKoMs = view.timeMs;
    const flipLayer = new FightLeagueLayer();
    ms = frame(flipLayer, view, { ...OPTS, koStopMs: 0, heavyStopMs: 0 });
    expect([flipLayer.flipOn, cones(ms), koFlashes(ms)]).toEqual([true, 0, 0]);
    ms = frame(flipLayer, view, { ...OPTS, koStopMs: FL_KO_FLIP_MS + 20, heavyStopMs: FL_KO_FLIP_MS + 20 });
    expect([flipLayer.flipOn, cones(ms), koFlashes(ms)]).toEqual([false, 2, 0]);
    lethal.aux = 0; // (the same KO without a lethal blow's flip: the flash is the KO's)
    ms = frame(new FightLeagueLayer(), view, { ...OPTS, koStopMs: FL_KO_FLIP_MS + 20, heavyStopMs: FL_KO_FLIP_MS + 20 });
    expect(koFlashes(ms)).toBe(1);
    lethal.aux = 2;
    view.lastKoMs = lastKo;
    // (4) the low-HP heartbeat: a white ring 0.2 R wide at 0.85 round the disc, R × (1.15 + 0.12 sin) away
    const hp = loki.hp;
    loki.hp = 0.2 * loki.maxHp;
    const beatLayer = new FightLeagueLayer();
    ms = frame(beatLayer, view, { ...OPTS, koStopMs: FL_KO_FLIP_MS + 20 }); // (past the lethal blow's ink flip of (3): the ring is white)
    const beats = ms.filter((m) => m.name === "stroke" && white(m) && Math.abs(m.alpha - 0.85) < 1e-9 && centredOn(m, at(beatLayer, loki)));
    expect(beats.length).toBe(1);
    const ringR = beats[0].arc![2];
    expect(beats[0].lw / ringR).toBeGreaterThan(0.2 / 1.28);
    expect(beats[0].lw / ringR).toBeLessThan(0.2 / 1.02);
    loki.hp = hp;

    // (5) the wind-up's name at the arena's top stands down while a huge number sits there, and comes back when it is lower
    const duel = probeEngine({ fighters: ["captainfalcon", "littlemac"], match: "1v1", stage: "noir" }, 1);
    const v2 = probeRun(duel, 3000);
    const [falcon, mac] = v2.fighters;
    expect([falcon.alive, mac.alive, flHeavyAbility(falcon.row.ability)]).toEqual([true, true, true]);
    falcon.telegraphStart = v2.timeMs - 100;
    falcon.telegraphUntil = v2.timeMs + 700;
    mac.telegraphUntil = -1;
    mac.giantLeft = 0;
    mac.lastCastMs = -Infinity;
    const named = () => {
      const l = new FightLeagueLayer();
      frame(l, v2);
      return l.callouts.has("cast");
    };
    expect(named()).toBe(true);
    const field = v2.field!;
    const unit = Math.max(6, field.side * 0.065);
    const value = 0.3 * mac.maxHp; // (heavy, not critical: no CRITICAL! room asked above the number)
    const fs = flNumberFs(value, mac.maxHp, unit, field.sqSide, field.dk || 1, FL_NOIR_ARENA_FRAC / FL_ARENA_FRAC, value);
    const num = pushSynthetic(v2, EV_DAMAGE, { t: v2.timeMs, x: field.cx, y: field.cy - field.half + mac.r + 1.05 * fs * FL_NUMBER_SLAM + 1, value, slot: mac.slot, color: falcon.row.accent, src: (falcon.slot & 7) * 8 + 7, aux: 1, x2: 0, y2: value });
    expect(named()).toBe(false);
    num.y = field.cy + 0.3 * field.half;
    expect(named()).toBe(true);
    // (6) an ultimate's super flash tints the square's edges on lilac, not on noir (a muddy frame on black)
    falcon.telegraphUntil = -1;
    falcon.lastCastMs = v2.timeMs - 100;
    const edges = (ms: Mark[]) => ms.filter((m) => m.name === "stroke" && m.style === falcon.row.accent && Math.abs(m.lw - 0.02 * SIDE) < 1e-9).length;
    expect(edges(frame(new FightLeagueLayer(), v2))).toBe(0);
    const lilac = probeRun(probeEngine({ fighters: ["captainfalcon", "littlemac"], match: "1v1", stage: "lilac" }, 1), 3000);
    lilac.fighters[0].telegraphUntil = -1;
    lilac.fighters[0].lastCastMs = lilac.timeMs - 100;
    expect(edges(frame(new FightLeagueLayer(), lilac))).toBe(1);
  });

  it("keeps the render contract on noir with the heavy hits, criticals, lethal blows and lead turns firing (a synthetic storm until the mode pushes them)", { timeout: 180_000 }, () => {
    const kits: [string, Partial<FightLeagueSettings>, number, number][] = [
      ["the heavy kit", { ...HEAVY_KIT, stage: "noir" }, 1, 15_000],
      ["a 3v3 of six", { fighters: ["thor", "loki", "ironman", "hulk", "thanos", "spiderman"], match: "3v3", hp: 200, timeCap: 0, stage: "noir" }, 2, 12_000],
      ["Thor vs Loki to the end", { fighters: ["thor", "loki"], match: "1v1", hp: 60, timeCap: 0, stage: "noir" }, 1, 120_000],
    ];
    for (const [name, fl, seed, ms] of kits) {
      const r = contractRun(fl, seed, OPTS, ms, true, heavyStorm);
      expect([name, r.worst.gradients, r.worst.patterns, r.worst.unbalanced, r.worst.foreign, r.blur]).toEqual([name, 0, 0, 0, 0, 0]);
      expect([name, r.worst.drawImage <= 450, r.worst.fillText <= 40]).toEqual([name, true, true]);
      expect([name, r.madeAfterWarmUp < 400]).toEqual([name, true]);
      expect([name, r.layer.callouts.has("critical"), r.layer.callouts.has("comeback")]).toEqual([name, true, true]);
      expect(r.layer.shakes).toBeGreaterThan(0);
      console.log(`noir heavy storm, ${name}: ${r.frames} frames, worst drawImage ${r.worst.drawImage}, fillText ${r.worst.fillText}, canvases made after the warm-up ${r.madeAfterWarmUp}, particles ${r.layer.particles}`);
    }
  });

  it("names the callouts in every language – CRITICAL! and COMEBACK! in en, pl and es – and the twelve heavy rows' descriptions say the share, with no dash or semicolon", () => {
    type Messages = Record<string, Record<string, string>>;
    const langs: [string, Messages][] = [
      ["en", en as unknown as Messages],
      ["pl", pl as unknown as Messages],
      ["es", es as unknown as Messages],
    ];
    const base = langs[0][1];
    const clean = (s: string) => !/[—;]/.test(s) && !/ – /.test(s);
    for (const [lang, m] of langs) {
      for (const key of ["canvasCritical", "canvasComeback"]) {
        const s = m.FightLeague[key];
        expect([lang, key, typeof s === "string" && s.length > 0 && clean(s)]).toEqual([lang, key, true]);
        if (lang !== "en") expect([lang, key, s === base.FightLeague[key]]).toEqual([lang, key, false]);
      }
      for (const id of HEAVY_ROWS) {
        const row = FL_BY_ID.get(id)!;
        const s = m.FightLeague[`fighter_${id}`];
        expect([lang, id, typeof s === "string" && clean(s) && s.includes(row.ability.name)]).toEqual([lang, id, true]);
        if (lang !== "en") expect([lang, id, s === base.FightLeague[`fighter_${id}`]]).toEqual([lang, id, false]);
      }
    }
    expect(DEFAULT_FIGHT_LEAGUE_LABELS.critical).toBe(base.FightLeague.canvasCritical);
    expect(base.FightLeague.canvasCritical).toBe("Critical.");
    expect((pl as unknown as Messages).FightLeague.canvasCritical).toBe("Krytyczny.");
    expect((es as unknown as Messages).FightLeague.canvasCritical).toBe("Crítico.");
    // the English lines of the copy contract: the share of the foe's maximum HP (Link's: it hits every foe in reach hard)
    for (const id of HEAVY_ROWS) expect([id, /maximum HP|hard\.$/.test(base.FightLeague[`fighter_${id}`])]).toEqual([id, true]);
    expect(base.FightLeague.fighter_captainfalcon).toBe("Fast fists and a fast car's worth of speed. The Falcon Punch takes half the foe's maximum HP in one blow.");
    expect(base.FightLeague.fighter_saitama).toBe("One slow punch at triple damage. The Serious Punch is worth half the foe's maximum HP.");
  });
});
