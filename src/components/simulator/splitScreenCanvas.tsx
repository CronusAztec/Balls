"use client";

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ForwardedRef, type ForwardRefExoticComponent, type RefAttributes } from "react";
import type { CanvasHandle, CanvasProps } from "./Canvas";
import type { OfflineCanvasDriver, OfflineFrameRenderer } from "@/lib/recording/fastRender";
import type { PhysicsEngine } from "@/lib/physics/engine";
import type { MultiArenaRunner } from "@/lib/simulation/multi";
import { SPLIT_FINISH_HOLD_MS, arenaViewports, bannerAnchor, formatRaceSeconds, type ArenaLayout, type ArenaViewport } from "@/lib/splitScreen";
import { CaptionLayer, type CaptionView } from "./captionsRenderer";
import { drawEdgeText /* --- edge-text-fit --- */, edgeTextBounds, emptyEdgeTextLines, exportEdgeTextLines, liveEdgeTextLines } from "@/lib/captions";
import { recordingTextLayout, type RecordingCrop } from "@/lib/recording/recorder";
import { BackgroundPainter, type BackgroundLook } from "./themeRenderer";
import { DEFAULT_BACKGROUND_COLORS } from "@/lib/themes";
import { CLIP, clipAlpha } from "@/lib/clipLook"; // --- plate-redesign ---
import { clipFont, clipFontsLoaded, textFont } from "./clipType"; // --- plate-redesign ---
import { drawHead, headPreview, headStage, localDecimals, publishHead, publishedHead, type HeadFrame, type HeadStage } from "@/lib/recording/headBlock"; // --- plate-redesign ---
import { capitalFirst, plainWords } from "@/lib/recording/clipText"; // --- plate-redesign ---
import { SPLIT_BANNER_RISE, splitLabelSize, splitStageHead, splitTile, splitTileHead, splitTileX } from "@/lib/recording/splitHeads"; // --- plate-redesign ---
import { paintAround, shrinkHud, shrinkStage, shrunkCrop, unshrunkX, type GroundPainter } from "./shrinkStage"; // --- plate-redesign ---
import { StageLayer } from "./stageLayer"; // --- plate-redesign ---
import { FrameGate } from "./renderBudget"; // --- review fix (performance) ---
import { RealTimeLanes, type RealTimeInput } from "@/lib/simulation/realTime"; // --- slow-motion ---
import { liveWorldOf } from "@/lib/simulation/world"; // --- world ---
import { LiveHud, primeLiveWatermark, stampLiveFrame, type LiveFrame } from "@/lib/watermark/live"; // --- watermark-everywhere ---
import { noteCornerReadouts, noteEdgeText } from "./liveMarkHud"; // --- watermark-everywhere ---
import { DEFAULT_UNLIMITED_LABELS, RaceRealTimeBadge } from "./unlimitedRenderer"; // --- slow-motion --- (review fix) the race's real-time badge

/*
 * --- split-screen --- The page's canvas during a split-screen race (lib/splitScreen.ts, lib/simulation/multi.ts). Every
 * arena is drawn by its own hidden instance of the page's canvas – the very same draw routine a single arena uses, with
 * every prop the page gives the canvas – in offline mode (fast-render's driver: no loop of its own, its world at its
 * viewport's scale), into a canvas of its viewport's size. This stage runs the one animation loop: each frame it lets the
 * runner catch restarts, has every arena step and draw, and composes them into the visible canvas – the viewports tile
 * the centred square the recorder crops, so a recording holds the whole race – with the arena labels, the race banner
 * (who escaped / finished first, and when), the watermark, the Top / Bottom Text and the captions on top.
 * --- plate-redesign --- In the house look the arenas hand their words to head blocks, which their own canvases never draw:
 * the stage draws each arena's in its tile (lib/recording/splitHeads.ts) and publishes the race's hook as its own.
 * Canvas.tsx exports its component wrapped in this; with one arena it renders the canvas as it always did.
 */

type CanvasComponent = ForwardRefExoticComponent<CanvasProps & RefAttributes<CanvasHandle>>;

/** The banner's words, from the page (translated). */
export interface SplitScreenLabels {
  escaped: (label: string) => string;
  finished: (label: string) => string;
  tie: (labels: string) => string;
  seconds: (seconds: string) => string;
}

/** What the page hands the canvas during a race (null / one engine: the single canvas). */
export interface SplitScreenCanvasOptions {
  runner: MultiArenaRunner;
  /** The arenas' engines, the page's first. */
  engines: readonly PhysicsEngine[];
  layout: ArenaLayout;
  /** Each arena's label and colour (its ball colour). */
  labels: readonly string[];
  colors: readonly string[];
  /** Every arena's sounds are heard (else the first arena's only: the others' character chirps stay quiet too). */
  soundAll: boolean;
  text?: SplitScreenLabels;
}

const DEFAULT_TEXT: SplitScreenLabels = {
  escaped: (label) => `${label} escaped first.`,
  finished: (label) => `${label} finished first.`,
  tie: (labels) => `${labels} tie.`,
  seconds: (s) => `${s} s`,
};
const TWO_PI = Math.PI * 2;
/** How often (ms) the race's numbers are mirrored onto the element (data-split-*) for tools and the smoke test. */
const DATASET_MS = 150;
/** --- plate-redesign --- How long the hook stays off the stage for a recording about to start (Canvas.tsx `prepareRecording()`). */
const HEAD_OFF_MS = 2000;

interface ArenaSlot {
  renderer: OfflineFrameRenderer | null;
  /** The stage clock when this arena drew its first frame (its own clock counts from there); NaN before. */
  origin: number;
}

export function withSplitScreen(Inner: CanvasComponent): CanvasComponent {
  const CanvasWithSplitScreen = forwardRef<CanvasHandle, CanvasProps>(function CanvasWithSplitScreen(props, ref) {
    const split = props.splitScreen ?? null;
    if (!split || split.engines.length < 2) return <Inner {...props} ref={ref} />;
    return <SplitScreenStage props={props} split={split} Inner={Inner} handleRef={ref} />;
  });
  return CanvasWithSplitScreen;
}

/** --- review fix (modes-gerald-odd) --- The most real time the camera's slow motion has added to any of the first `n` arenas' runs (ms). */
function slowLagOf(slots: readonly (ArenaSlot | undefined)[], n: number): number {
  let lag = 0;
  for (let i = 0; i < n && i < slots.length; i++) lag = Math.max(lag, slots[i]?.renderer?.slowLagMs() ?? 0);
  return lag;
}

/** The page's background look (the canvas' sides and the recording's letterbox bars show it, like a single canvas). */
function lookOf(p: CanvasProps, image: HTMLImageElement | null): BackgroundLook {
  return { type: p.backgroundType ?? "solid", colors: p.backgroundColors ?? DEFAULT_BACKGROUND_COLORS, dim: p.backgroundDim ?? 0.35, image };
}

function SplitScreenStage({ props, split, Inner, handleRef }: { props: CanvasProps; split: SplitScreenCanvasOptions; Inner: CanvasComponent; handleRef: ForwardedRef<CanvasHandle> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ width: number; height: number; dpr: number } | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const splitRef = useRef(split);
  splitRef.current = split;
  const slotsRef = useRef<ArenaSlot[]>([]);
  /** The stage clock (performance.now() of the frame being drawn), which every arena's driver reads relative to its origin. */
  const clockRef = useRef(0);
  const fpsRef = useRef(60);
  const framesDrawnRef = useRef(0); // --- review fix (performance) ---
  const recordingRef = useRef(false);
  const recordingTapRef = useRef<((hud: LiveHud | null) => void) | null>(null); // --- low-findings --- (the page recorder's tap: Canvas.tsx setRecordingTap)
  const clipStartRef = useRef(0);
  const clipLag0Ref = useRef(0); // --- review fix (modes-gerald-odd) --- the arenas' slow-motion lag when the recording started
  const exportSizeRef = useRef<{ width: number; height: number } | null>(null);
  // --- plate-redesign --- (whether the last frame made its picture smaller for the race's hook, and until when none does)
  const headOnStageRef = useRef(false);
  const headOffUntilRef = useRef(0);
  const stageShrinkRef = useRef(1); // (pictureX(): how much smaller the last frame drew its picture)
  const songProgressRef = useRef<number | null>(null);
  const captionLayerRef = useRef<CaptionLayer | null>(null);
  const painterRef = useRef<BackgroundPainter | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);

  // The background picture (the letterbox bars and the canvas' sides show it, like a single canvas).
  const backgroundImage = props.backgroundImage ?? null;
  useEffect(() => {
    if (!backgroundImage) {
      bgImageRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      bgImageRef.current = img;
    };
    img.src = backgroundImage;
    return () => {
      img.onload = null;
    };
  }, [backgroundImage]);

  // The canvas' size (CSS px) and device pixel ratio; the runner lays the arenas' worlds out from it.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!(r.width > 0 && r.height > 0)) return;
      setSize((prev) => (prev && Math.abs(prev.width - r.width) < 0.5 && Math.abs(prev.height - r.height) < 0.5 && prev.dpr === dpr ? prev : { width: r.width, height: r.height, dpr }));
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(canvas);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // The Grand Prix cup scores the page's (the first arena's) race: the other arenas show their podium without the table.
  const race = props.race;
  const raceWithoutCup = useMemo(() => (race && race.cupEnabled ? { ...race, cupEnabled: false } : race), [race]);
  const count = split.engines.length;
  // --- world --- the page's world (lib/simulation/world.ts): the arenas tile it in world px, and the stage draws it at its scale
  const world = useMemo(() => (size ? liveWorldOf(size) : null), [size]);
  const viewports = useMemo<ArenaViewport[]>(() => (world ? arenaViewports(world.width, world.height, count, split.layout) : []), [world, count, split.layout]);
  // Before the arenas draw (their effects are passive): the engines get their worlds (a run that has not started starts over in it).
  const runner = split.runner;
  useLayoutEffect(() => {
    if (world) runner.setCanvasSize(world.width, world.height);
  }, [runner, world, count, split.layout]);

  // One driver per arena: its world, drawn at the viewport's scale in device px, on the stage clock from its first frame.
  const drivers = useMemo<OfflineCanvasDriver[]>(() => {
    const dpr = (size?.dpr ?? 1) * (world?.scale ?? 1); // device px per world px
    return viewports.map((vp, i) => {
      const slot = (slotsRef.current[i] ??= { renderer: null, origin: NaN });
      return {
        worldWidth: vp.world.width,
        worldHeight: vp.world.height,
        scale: dpr * vp.scale,
        exportWidth: vp.world.width,
        exportHeight: vp.world.height,
        frameMs: 1000 / 60,
        now: () => clockRef.current - (Number.isNaN(slot.origin) ? clockRef.current : slot.origin),
        attach: (renderer) => {
          slot.renderer = renderer;
          slot.origin = NaN;
        },
        pacesSteps: true, // --- slow-motion --- (with the switch off the stage steps every arena on one real-time clock)
      };
    });
  }, [viewports, size?.dpr, world?.scale]);

  useImperativeHandle(handleRef, () => ({
    getCanvas: () => canvasRef.current,
    setRecording: (v: boolean, exportSize?: { width: number; height: number }) => {
      if (v && !recordingRef.current) {
        clipStartRef.current = performance.now();
        clipLag0Ref.current = slowLagOf(slotsRef.current, splitRef.current.engines.length); // --- review fix (modes-gerald-odd) ---
      }
      recordingRef.current = v;
      exportSizeRef.current = v ? (exportSize ?? null) : null;
    },
    // --- plate-redesign ---
    prepareRecording: () => {
      headOffUntilRef.current = performance.now() + HEAD_OFF_MS;
      return headOnStageRef.current;
    },
    // (the pointer steers the first arena, whose picture may be smaller in its tile)
    pictureX: (x: number) => {
      const on = unshrunkX(x, world?.width ?? 0, stageShrinkRef.current);
      const first = slotsRef.current[0]?.renderer;
      const vp = viewports[0];
      return vp && first && publishedHead(first.canvas) ? vp.x + splitTileX(on - vp.x, vp.width, vp.height) : on;
    },
    setAudioIntensity: () => {},
    setSongProgress: (v: number | null) => {
      songProgressRef.current = v;
      slotsRef.current[0]?.renderer?.setSongProgress(v);
    },
    fpsRef,
    framesDrawn: () => framesDrawnRef.current, // --- review fix (performance) --- (the composed frames)
    setRecordingTap: (tap: ((hud: LiveHud | null) => void) | null) => void (recordingTapRef.current = tap), // --- low-findings ---
    noteWallBreak: () => slotsRef.current[0]?.renderer?.noteWallBreak(),
    paintRecordingBackground: (c: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop) => {
      // --- plate-redesign --- (the house look: the ground the arenas are drawn on, in the bars too)
      const first = slotsRef.current[0]?.renderer;
      if (first && publishedHead(first.canvas)) first.paintBackground(c, width, height, crop);
      else (painterRef.current ??= new BackgroundPainter()).paintExport(c, width, height, crop, lookOf(propsRef.current, bgImageRef.current));
    },
    holdsEndScreen: () =>
      slotsRef.current.some((s, i) => i < splitRef.current.engines.length && !!s.renderer?.holdsEndScreen()) ||
      (captionLayerRef.current?.holdsEndScreen() ?? false) ||
      splitRef.current.runner.holding(performance.now(), SPLIT_FINISH_HOLD_MS),
    getSlowLagMs: () => slowLagOf(slotsRef.current, splitRef.current.engines.length), // --- review fix (modes-gerald-odd) --- (the slowest arena)
  }));

  // The one loop: restarts caught, every arena stepped and drawn, the frame composed.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size || !world) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // --- world --- the stage is laid out in world px (the page's fixed world) and drawn at the canvas' scale
    const k = world.scale;
    const dpr = size.dpr * k;
    canvas.width = Math.round(size.width * size.dpr);
    canvas.height = Math.round(size.height * size.dpr);
    const W = world.width;
    const H = world.height;
    if (canvas.dataset.world !== `${W}x${H}`) canvas.dataset.world = `${W}x${H}`;
    const side = Math.min(W, H);
    const ox = (W - side) / 2;
    const oy = (H - side) / 2;
    const captionLayer = (captionLayerRef.current ??= new CaptionLayer());
    const painter = (painterRef.current ??= new BackgroundPainter());
    const captionView: CaptionView = { width: W, height: H, insetTop: 0, insetBottom: 0, topMin: 0, bottomMax: Infinity, dtMs: 0, clipTimeSec: -1 };
    const edgeLines = emptyEdgeTextLines();
    const exportText = { fontSize: 0, topY: 0, bottomY: 0 };
    let raf = 0;
    let last = 0;
    let lastData = 0;
    let bannerVersion = -1;
    let bannerNames: readonly string[] | null = null;
    let bannerLocale: string | undefined;
    let bannerText = "";
    let bannerSub = "";
    let bannerSince = 0; // when the banner (re)appeared: it pops in
    let labelTexts: string[] = [];
    let labelPlaces: number[] = [];
    const setData = (key: string, value: string) => {
      if (canvas.dataset[key] !== value) canvas.dataset[key] = value;
    };

    // --- watermark-everywhere --- the composed frame's live watermark (one per frame, never per arena): its HUD report, the
    // recorder's text lines mapped onto the stage while it records, and the frame handed over (nothing allocated per frame)
    const liveHud = new LiveHud();
    const liveText = { fontSize: 0, topY: 0, bottomY: 0 };
    const liveEdge = emptyEdgeTextLines();
    const liveRecording = { startMs: 0, width: 0, height: 0 };
    const liveFrame: LiveFrame = { canvas, ctx, nowMs: 0, recording: null, hud: liveHud };
    void primeLiveWatermark();
    // --- plate-redesign --- the layer over the stage's frame (stageLayer.ts), as a single canvas has it
    const layerCanvas = propsRef.current.stageLayer?.current;
    const frameLayer = layerCanvas ? new StageLayer(layerCanvas, canvas) : null;
    /** The ground in the bars: the arenas' own in the house look, else the page's. */
    const ground: GroundPainter = (c, width, height, crop) => {
      const first = slotsRef.current[0]?.renderer;
      if (first && publishedHead(first.canvas)) first.paintBackground(c, width, height, crop);
      else painter.paintExport(c, width, height, crop, lookOf(propsRef.current, bgImageRef.current));
    };
    const gate = new FrameGate(); // --- review fix (performance) ---
    // --- slow-motion --- With the Slow motion switch off the race plays in real time (lib/simulation/realTime.ts RealTimeLanes):
    // one wall clock, one budget and one draw decision for every arena, a debt per arena paid by its own whole steps (a step the
    // engine's time dilation shortened pays its share), round-robin so the arenas' clocks stay level and none starves; the frame
    // gate decides only the draws, and each arena's renderFrame() then only draws (its driver paces the steps)
    const lanes = new RealTimeLanes();
    let lanesLive = false;
    const laneInput: RealTimeInput = { running: false, simSpeed: 1, drawDue: false, frameBudget: false }; // (--- review fix --- the arenas' old loop had no frame budget: a drawn frame runs at least its steps)
    const laneSteps: (() => number)[] = [];
    const noStep = () => 1; // (an arena whose canvas has not mounted yet: it owes nothing it could run)
    // --- slow-motion --- (review fix) the race's real-time badge: the arenas draw offline with none of their own, so the stage
    // keeps the race's frame budget on the lanes' clock and draws the badge once, bottom right of the recorded square
    const raceBadge = new RaceRealTimeBadge();
    const badgeSquare = { x0: ox, y0: oy, side };
    const frame = (ts?: number) => {
      raf = requestAnimationFrame(frame);
      // --- review fix (performance) --- a 60 fps budget on the rAF timestamps (not a 15 ms minimum gap: 37–55 fps at 75–165 Hz)
      const now = ts ?? performance.now();
      // --- slow-motion --- (every arena off: a moment when the page's engine and an arena's disagree runs no step twice)
      const realTime = splitRef.current.engines.length > 0 && splitRef.current.engines.every((e) => !e.slowMotionOn());
      let dt: number;
      let paintStart = 0;
      if (realTime) {
        // --- slow-motion --- every callback steps; only a frame the clock lets draw goes on
        const sp = splitRef.current;
        const p = propsRef.current;
        const n = Math.min(viewports.length, sp.engines.length);
        if (!lanesLive) {
          lanes.reset();
          lanesLive = true;
        }
        laneSteps.length = n;
        for (let i = 0; i < n; i++) laneSteps[i] = slotsRef.current[i]?.renderer?.stepOnce ?? noStep;
        laneInput.running = !p.isPaused && !!p.isStarted;
        laneInput.simSpeed = p.simSpeed ?? 1;
        laneInput.drawDue = gate.due(now);
        laneInput.runMs = sp.engines[0]?.getElapsedMs(); // --- review fix --- (a restarted race – its page engine's clock back – starts the clock over)
        sp.runner.beforeFrame();
        const tick = lanes.tick(now, laneInput, laneSteps, () => performance.now());
        sp.runner.afterFrame(now);
        raceBadge.note(tick, laneInput.running && !sp.runner.allFinished()); // --- review fix --- (a finished race's clocks stand still: no badge)
        if (!tick.draw) return;
        dt = tick.frameMs;
        paintStart = performance.now(); // --- review fix --- (what the composed frame takes: lanes.drew() below)
      } else {
        lanesLive = false;
        raceBadge.reset(); // --- review fix --- (the switch on: the arenas' own loops, no real-time badge)
        if (!gate.due(now)) return;
        dt = last > 0 ? Math.min(now - last, 100) : 16.7;
      }
      framesDrawnRef.current++;
      last = now;
      const sp = splitRef.current;
      const p = propsRef.current;
      const runner = sp.runner;
      const slots = slotsRef.current;
      const n = Math.min(viewports.length, sp.engines.length);
      clockRef.current = now;
      if (!realTime) runner.beforeFrame(); // (--- slow-motion --- off, the clock above caught restarts before its steps)
      for (let i = 0; i < n; i++) {
        const slot = slots[i];
        if (!slot?.renderer) continue;
        if (Number.isNaN(slot.origin)) slot.origin = now;
        if (i > 0 && runner.takeWallBreaks(i) > 0) slot.renderer.noteWallBreak(); // the faces' wide eyes (the page notes the first arena's)
        slot.renderer.renderFrame();
      }
      if (!realTime) runner.afterFrame(now); // (--- slow-motion --- off, after the clock's steps above)

      // The frame: the background (the canvas' sides show it), the arenas, their borders and labels.
      // --- stage-edge --- the flat colour over the whole backing store, in device px, before the scale is set (was: W × H world
      // px, which end a fraction of a pixel short of the canvas at every size, and the column no frame painted collected the
      // watermark as white specks). A gradient or a picture still ends at the world: its hair is this flat colour
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = p.backgroundColor ?? "#0a0a0a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      liveHud.reset(dpr); // --- watermark-everywhere --- (the labels, the text lines and the captions below report themselves)
      painter.paint(ctx, W, H, lookOf(p, bgImageRef.current), dpr);
      // --- plate-redesign --- an arena in the house look carries its words in the head block it publishes: drawn in its tile,
      // above its world (in a tile without that room its picture is drawn smaller under a strip, as any frame's is)
      let stageHead: HeadFrame | null = null;
      let house = false;
      let words = "";
      let locale: string | undefined; // (the head blocks' own: the race's times take the same decimal mark)
      for (let i = 0; i < n; i++) {
        const r = slots[i]?.renderer;
        const vp = viewports[i];
        if (!r || !(r.canvas.width > 0 && r.canvas.height > 0)) continue;
        const head = publishedHead(r.canvas);
        if (!head) {
          ctx.drawImage(r.canvas, vp.x, vp.y, vp.width, vp.height);
          continue;
        }
        const tile = splitTile(vp.width, vp.height);
        const pic = tile.picture;
        house = true;
        locale = head.locale;
        if (i === 0) stageHead = splitStageHead(head);
        ctx.save();
        ctx.beginPath();
        ctx.rect(vp.x, vp.y, vp.width, vp.height);
        ctx.clip();
        ctx.translate(vp.x, vp.y);
        ctx.drawImage(r.canvas, pic.x, pic.y, pic.width, pic.height);
        if (tile.strip) paintAround(ctx, vp.width, vp.height, pic, shrunkCrop(vp.width, vp.height, pic.x, pic.y, pic.width / vp.width), r.paintBackground);
        const own = splitTileHead(head);
        const rect = drawHead(ctx, own, tile.geometry);
        ctx.restore();
        if (rect.height > 0) liveHud.block(vp.x + rect.x, vp.y + rect.y, rect.width, rect.height); // (the badge keeps clear of the words)
        words += `${i > 0 ? "/" : ""}${own.verdict?.text ?? ""}|${own.counter ? [own.counter.label ?? "", own.counter.value, own.counter.unit ?? ""].join(";") : own.note}`;
      }
      publishHead(canvas, stageHead); // (the race's hook, which the recorder draws at export resolution)
      const lineW = Math.max(1.5, 0.004 * side);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = lineW;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const vp = viewports[i];
        if (vp.x + vp.width < ox + side - 1) {
          ctx.moveTo(vp.x + vp.width, vp.y + 4);
          ctx.lineTo(vp.x + vp.width, vp.y + vp.height - 4);
        }
        if (vp.y + vp.height < oy + side - 1) {
          ctx.moveTo(vp.x + 4, vp.y + vp.height);
          ctx.lineTo(vp.x + vp.width - 4, vp.y + vp.height);
        }
      }
      ctx.stroke();
      ctx.restore();

      // The race: arena labels with each arena's time and place, the banner of the first escape / finish.
      const standings = runner.standings();
      const version = runner.version();
      if (version !== bannerVersion || sp.labels !== bannerNames || locale !== bannerLocale) {
        bannerLocale = locale;
        const secondsOf = (ms: number) => localDecimals(formatRaceSeconds(ms), locale);
        bannerVersion = version;
        bannerNames = sp.labels;
        const text = sp.text ?? DEFAULT_TEXT;
        const marks = runner.marksOf();
        labelPlaces = sp.labels.map((_, i) => standings.order.indexOf(i));
        // Each arena's label, with its place and time once it escaped or finished (built here, not every frame).
        labelTexts = sp.labels.map((label, i) => {
          const m = marks[i];
          const ms = m ? (m.escapeMs >= 0 ? m.escapeMs : m.finishMs) : -1;
          const place = labelPlaces[i];
          return place >= 0 && ms >= 0 ? `${place + 1}. ${label} · ${text.seconds(secondsOf(ms))}` : label;
        });
        let next = "";
        if (standings.winners.length > 0) {
          const names = standings.winners.map((i) => sp.labels[i] ?? String(i + 1));
          next = names.length > 1 ? text.tie(names.join(" & ")) : standings.kind === "escaped" ? text.escaped(names[0]) : text.finished(names[0]);
          bannerSub = text.seconds(secondsOf(standings.timeMs));
        }
        if (next !== bannerText) bannerSince = now;
        bannerText = next;
      }
      // Live, a canvas about as wide as it is tall has the page's buttons over its corners: the labels keep clear of them.
      // (--- plate-redesign --- the house look's stage has no buttons over it, and its names are small where words stand under them)
      const live = !house && !recordingRef.current && ((W - side) / 2) * k < 170;
      for (let i = 0; i < n; i++) {
        const vp = viewports[i];
        const strip = house && splitTile(vp.width, vp.height).strip;
        const fs = splitLabelSize(vp.width, vp.height, strip);
        const edge = (strip ? 0.2 : 0.35) * fs;
        // The bottom row's labels sit at its bottom edge, away from the banner between the rows.
        const bottomRow = vp.y > oy + 1 && vp.y + vp.height >= oy + side - 1;
        const place = labelPlaces[i] ?? -1;
        const text = labelTexts[i] ?? sp.labels[i] ?? String(i + 1);
        ctx.save();
        ctx.font = clipFont(fs, 600);
        ctx.textBaseline = "middle";
        const pad = 0.45 * fs;
        const dot = 0.55 * fs;
        const w = ctx.measureText(text).width + 2 * pad + dot + 0.4 * fs;
        const h = 1.6 * fs;
        const x = vp.x + edge;
        const y = bottomRow ? vp.y + vp.height - edge - h - (live ? 56 : 0) : vp.y + edge + (live && vp.y <= oy + 1 ? 52 : 0);
        liveHud.block(x, y, w, h); // --- watermark-everywhere --- (the badge keeps clear of the arena labels)
        // --- plate-redesign --- a flat plate, turned over for the arena that came first
        ctx.fillStyle = place === 0 ? CLIP.bone : clipAlpha(CLIP.ground, 0.72);
        ctx.fillRect(x, y, w, h);
        ctx.beginPath();
        ctx.arc(x + pad + dot / 2, y + h / 2, dot / 2, 0, TWO_PI);
        ctx.fillStyle = sp.colors[i] ?? CLIP.vermilion;
        ctx.fill();
        ctx.fillStyle = place === 0 ? CLIP.ground : CLIP.bone;
        ctx.fillText(text, x + pad + dot + 0.4 * fs, y + h / 2 + 0.5);
        ctx.restore();
      }
      // The watermark, once, faint in the middle of the square (the arenas draw none of their own).
      if (p.watermarkText) {
        ctx.save();
        const fs = Math.max(14, 0.045 * side);
        ctx.font = clipFont(fs, 600);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(p.watermarkText, ox + side / 2, bannerText && sp.layout === "grid" ? oy + 0.5 * side + 1.6 * fs : oy + side / 2);
        ctx.restore();
      }

      if (bannerText) {
        const fs = Math.max(14, 0.05 * side);
        const age = now - bannerSince;
        const pop = age < 280 ? 0.7 + 0.3 * Math.sin((Math.PI / 2) * (age / 280)) : 1;
        const cy = oy + (bannerAnchor(sp.layout, n) - (house && sp.layout === "grid" ? SPLIT_BANNER_RISE : 0)) * side; // (--- plate-redesign --- off the second row's words)
        ctx.save();
        ctx.translate(ox + side / 2, cy);
        ctx.scale(pop, pop);
        ctx.font = clipFont(fs, 600);
        const w1 = ctx.measureText(bannerText).width;
        ctx.font = textFont(0.6 * fs, 500);
        const w2 = ctx.measureText(bannerSub).width;
        const w = Math.min(0.96 * side, Math.max(w1, w2) + 1.6 * fs);
        const h = 2.3 * fs;
        // --- plate-redesign --- (a flat plate: no outline, no glow)
        ctx.fillStyle = clipAlpha(CLIP.ground, 0.88);
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = CLIP.bone;
        ctx.font = clipFont(fs, 600);
        ctx.fillText(bannerText, 0, -0.38 * fs, 0.92 * side);
        ctx.fillStyle = CLIP.dim;
        ctx.font = textFont(0.6 * fs, 500);
        ctx.fillText(bannerSub, 0, 0.62 * fs);
        ctx.restore();
      }

      // Top / Bottom Text (the recorder draws its own copy at export resolution while it records).
      const cy = oy + side / 2;
      const hasTop = !!p.topText;
      const hasBottom = !!p.bottomText;
      liveEdgeTextLines(side, cy, 0.85 * (side / 2), p.textSize ?? 1, hasTop, hasBottom, edgeLines);
      if ((hasTop || hasBottom) && !recordingRef.current) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = 0.95;
        ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
        ctx.shadowBlur = 8;
        const textWidth = Math.min(W, side * (p.textFrame ?? 1)); // --- edge-text-fit ---
        if (p.topText) drawEdgeText(ctx, p.topText, W / 2, edgeLines.topY, edgeLines.fontSize, textWidth);
        if (p.bottomText) drawEdgeText(ctx, p.bottomText, W / 2, edgeLines.bottomY, edgeLines.fontSize, textWidth);
        ctx.restore();
      }

      // The captions over the whole square, on the first arena's run (its clock, walls and finish).
      const captionOptions = p.captions ?? null;
      const playing = !p.isPaused && !!p.isStarted;
      if (captionOptions && sp.engines[0]) {
        const live = !house && !recordingRef.current && ((W - side) / 2) * k < 170;
        const exportSize = recordingRef.current ? exportSizeRef.current : null;
        if (exportSize && (hasTop || hasBottom)) {
          recordingTextLayout(exportSize.width, exportSize.height, p.textSize ?? 1, exportText);
          exportEdgeTextLines(exportText, exportSize.width, exportSize.height, side, oy, hasTop, hasBottom, edgeLines);
        }
        captionView.insetTop = live ? 52 : 0;
        captionView.insetBottom = live ? 56 : 0;
        edgeTextBounds(edgeLines, 0, captionView);
        captionView.dtMs = playing ? dt : 0;
        captionView.clipTimeSec = recordingRef.current ? Math.max(0, now - clipStartRef.current - Math.max(0, slowLagOf(slots, n) - clipLag0Ref.current)) / 1000 : -1; // --- review fix (modes-gerald-odd) --- (on the run's pace)
        captionView.house = house; // --- plate-redesign --- (a planned clip's words are the head blocks': its hook the race's)
        captionLayer.draw(ctx, sp.engines[0], captionOptions, captionView);
        if (stageHead && captionLayer.head.hook && !(p.loopHud?.house?.title ?? p.houseHook?.title)?.trim()) stageHead.hook = capitalFirst(plainWords(captionLayer.head.hook, locale), locale); // --- plate-redesign ---
      } else captionLayer.clear();

      // --- slow-motion --- (review fix) the real-time badge, once for the race, where the page's canvas draws it (live, above the
      // playback-speed buttons; never in a recording, which crops them away)
      const badgeInset = !recordingRef.current ? 52 : 0;
      const realTimeBadge = realTime && raceBadge.draw(ctx, p.labels?.unlimited ?? DEFAULT_UNLIMITED_LABELS, ox, oy, side, now, badgeInset);

      // --- plate-redesign --- the race's hook on the live stage, as Canvas.tsx draws a run's: in the bar above the square where
      // there is one, else in a strip that the finished picture, drawn a little smaller, leaves above it. Never in a square that
      // is being recorded: the compositor draws it there
      headOnStageRef.current = false;
      stageShrinkRef.current = 1;
      let headBottom = 0; // (the strip's end: 0 with no strip)
      let stripView: HeadStage | null = null; // (the strip the layer shows over a canvas a recorder reads)
      if (stageHead) {
        const preview = headPreview(W, H, side, oy + side / 2);
        const inBar = frameLayer?.hasBar() ?? false; // (the layer holds the hook there, as the clip does)
        const room = !inBar && canvas.width > 0 && canvas.height > 0 ? headStage(W, H, side, oy + side / 2) : null;
        const strip = !recordingRef.current && now >= headOffUntilRef.current ? room : null;
        if (!strip) stripView = room;
        if (strip) {
          shrinkStage(ctx, canvas, strip.shrink, ground);
          stageShrinkRef.current = strip.shrink;
          drawHead(ctx, stageHead, strip.geometry);
          headBottom = strip.bottom;
          headOnStageRef.current = true;
        } else if (!inBar && !preview.overSquare) drawHead(ctx, stageHead, preview.geometry);
      }

      // --- watermark-everywhere --- The composed frame's last pass: the watermark of a visitor without a Pro licence, once for
      // the whole race (lib/watermark/live.ts – the arenas' own canvases are offline and carry none), clear of the arena labels,
      // the Top / Bottom Text (the recorder's lines while it records) and the captions; the recorder copies it with the frame.
      {
        const recExport = recordingRef.current ? exportSizeRef.current : null;
        if (hasTop || hasBottom) {
          if (recExport) {
            recordingTextLayout(recExport.width, recExport.height, p.textSize ?? 1, liveText);
            exportEdgeTextLines(liveText, recExport.width, recExport.height, side, oy, hasTop, hasBottom, liveEdge);
            noteEdgeText(liveHud, W / 2, liveEdge, p.topText ?? "", p.bottomText ?? "", p.loopHud && recExport.height <= recExport.width ? side : 0 /* --- hud-room --- */);
          } else noteEdgeText(liveHud, W / 2, edgeLines, p.topText ?? "", p.bottomText ?? "");
        }
        if (captionLayer.usesTop) liveHud.topBand(captionLayer.stackEdges.top);
        if (captionLayer.usesBottom) liveHud.bottomBand(captionLayer.stackEdges.bottom);
        if (realTimeBadge) noteCornerReadouts(liveHud, badgeSquare, true, 1, badgeInset); // --- slow-motion --- (the race's real-time badge)
        // --- plate-redesign --- the words above lie in the picture: where the stage drew it smaller, they went with it
        shrinkHud(liveHud, canvas.width, canvas.height, stageShrinkRef.current);
        if (headBottom > 0) liveHud.topBand(headBottom);
        liveFrame.nowMs = now;
        if (recExport) {
          liveRecording.startMs = clipStartRef.current;
          liveRecording.width = recExport.width;
          liveRecording.height = recExport.height;
          liveFrame.recording = liveRecording;
        } else liveFrame.recording = null;
        if (recordingRef.current) recordingTapRef.current?.(liveHud); // --- low-findings --- (the recorder's copy, before the live mark)
        stampLiveFrame(liveFrame);
      }
      // --- end watermark-everywhere ---
      // --- plate-redesign --- the layer over the frame, once the canvas is done: the page's view only, never in a recorded frame
      if (frameLayer) {
        const look = lookOf(p, bgImageRef.current);
        frameLayer.paint({ head: stageHead, strip: stripView, worldWidth: W, ground, groundKey: `${look.type}|${look.colors.join()}|${look.dim}|${house}`, groundImage: look.image, faces: clipFontsLoaded() });
        if (stripView) stageShrinkRef.current = stripView.shrink; // (pictureX(): a pointer follows the picture that is seen)
      }

      // The race's numbers on the element, for tools and the smoke test.
      if (now - lastData >= DATASET_MS) {
        lastData = now;
        const engines = sp.engines;
        setData("split", String(n));
        setData("splitLayout", sp.layout);
        setData("splitSound", sp.soundAll ? "all" : "first");
        setData("splitViewports", viewports.map((v) => `${Math.round(v.x)},${Math.round(v.y)},${Math.round(v.width)},${Math.round(v.height)}`).join(";"));
        setData("splitWorlds", engines.map((e) => `${Math.round(e.config.width)}x${Math.round(e.config.height)}`).join(";"));
        setData("splitDrawn", String(slots.slice(0, n).filter((s) => s?.renderer && !Number.isNaN(s.origin)).length));
        setData("splitElapsed", engines.map((e) => String(Math.round(e.getElapsedMs()))).join(","));
        setData("splitSeeds", engines.map((e) => String(e.getSeed())).join(","));
        setData("splitModes", engines.map((e) => e.getCurrentModeName()).join(","));
        setData("splitGravity", engines.map((e) => String(e.config.gravity)).join(","));
        setData("splitSpeed", engines.map((e) => String(e.config.ballSpeed)).join(","));
        setData("splitBalls", engines.map((e) => String(e.getBalls().length)).join(","));
        setData("splitParticles", String(engines.reduce((sum, e) => sum + e.getParticles().length, 0)));
        setData("splitLabels", sp.labels.join(","));
        setData("splitMarks", runner.marksOf().map((m) => (m.escapeMs >= 0 ? `e${Math.round(m.escapeMs)}` : m.finishMs >= 0 ? `f${Math.round(m.finishMs)}` : "-")).join(","));
        setData("splitFinish", runner.marksOf().map((m) => (m.finishMs >= 0 ? String(Math.round(m.finishMs)) : "-")).join(","));
        setData("splitWinner", standings.winners.map((i) => sp.labels[i] ?? String(i + 1)).join("&"));
        setData("splitWinnerMs", standings.timeMs >= 0 ? String(Math.round(standings.timeMs)) : "");
        setData("splitKind", standings.kind ?? "");
        setData("splitBanner", bannerText ? "1" : "0");
        // --- plate-redesign --- (each arena's verdict and counter, as its tile drew them; the race's hook)
        if (house) setData("splitHeads", words);
        else delete canvas.dataset.splitHeads;
        if (stageHead) setData("head", `${stageHead.hook}|`);
        else delete canvas.dataset.head;
        setData("splitFinished", runner.allFinished() ? "1" : "0");
        // --- slow-motion --- with the switch off: the arenas' steps on the real-time clock and the time it could not simulate
        if (realTime) {
          setData("splitSlowMotion", "0");
          setData("splitRealtimeSteps", lanes.lanes.map((l) => String(l.steps)).join(","));
          setData("splitRealtimeLostMs", String(Math.round(lanes.lostMs)));
          setData("splitRealtimeRatio", raceBadge.time.ratio.toFixed(3)); // --- review fix --- (the race's badge: its rate and whether it shows)
          setData("splitRealtimeSlow", raceBadge.slow ? "1" : "0");
        } else if (canvas.dataset.splitSlowMotion !== undefined) {
          delete canvas.dataset.splitSlowMotion;
          delete canvas.dataset.splitRealtimeSteps;
          delete canvas.dataset.splitRealtimeLostMs;
          delete canvas.dataset.splitRealtimeRatio;
          delete canvas.dataset.splitRealtimeSlow;
        }
      }
      fpsRef.current = 0.9 * fpsRef.current + 0.1 * (1000 / Math.max(1, dt));
      if (realTime) lanes.drew(performance.now() - paintStart); // --- review fix --- (the arenas' pictures and the stage's)
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      frameLayer?.dispose(); // --- plate-redesign ---
    };
  }, [size, world, viewports]);

  // The data attributes go with the race.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (!canvas) return;
      publishHead(canvas, null); // --- plate-redesign ---
      for (const key of Object.keys(canvas.dataset)) if (key.startsWith("split") || key === "head") delete canvas.dataset[key];
    };
  }, []);

  return (
    <>
      {/* --- canvas-label --- the race's stage is the visible canvas: an image with the page's name for it (the arenas below are offline and take none) */}
      <canvas ref={canvasRef} className="w-full h-full rounded-lg" style={{ display: "block" }} data-testid="split-screen-canvas" role={props.stageLabel ? "img" : undefined} aria-label={props.stageLabel || undefined} />
      {drivers.map((driver, i) => {
        const engine = split.engines[i];
        if (!engine) return null;
        return (
          <Inner
            key={i}
            {...props}
            physicsEngine={engine}
            offline={driver}
            fastRender={null}
            splitScreen={null}
            captions={null}
            watermarkText=""
            topText=""
            bottomText=""
            audioIntensity={0}
            obstacleEditing={false}
            onObstaclesChange={undefined}
            onCharacterChirp={i === 0 || split.soundAll ? props.onCharacterChirp : undefined}
            race={i === 0 ? race : raceWithoutCup}
            orbArenas={split.engines.length} // --- orb-grid --- (the arenas' orbs share the frame: one quality level for all of them)
          />
        );
      })}
    </>
  );
}
