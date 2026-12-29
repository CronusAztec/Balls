"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { assetPath } from "@/lib/site";
import { cx } from "@/components/ui/cx";
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { cardHref } from "@/lib/thumbnails/heroMoments"; // --- card-looks ---
import { heroStillPath, type HeroMode, type HeroStillWords } from "@/lib/heroStills"; // --- plate-redesign ---
import type { LiveFrame } from "@/lib/watermark/live"; // --- watermark-everywhere ---
import { playOnArrivalClick } from "@/lib/playOnArrival"; // --- play-on-arrival ---
import { pendingClick } from "@/lib/linkPending"; // --- link-pending ---
import type { PreviewWords } from "./livePreviewEngine"; // --- plate-redesign ---

/*
 * --- site-redesign --- The hero's live, muted mini simulation in a 9:16 phone frame: the real engine with a fixed seed
 * (livePreviewEngine.ts, loaded after the page is up), rotating through a few modes every 8 s. It pauses while it is
 * scrolled out of view or the tab is hidden. With prefers-reduced-motion, or when the engine cannot start, the frame shows
 * the mode's preview picture instead (a background picture, not an <img>: the mode cards stay the page's only <img> of
 * each preview). A click opens the playing mode in the studio.
 * --- card-looks --- (E1 review) in the look and on the seed its card opens (heroMoments.ts cardHref): the frame shows the
 * card's picture under reduced motion, Save-Data, a slow connection or a failed engine, and until the engine has drawn, and
 * the picture the visitor liked opens as it was pictured.
 * --- studio-first-open --- The picture is always there, under the canvas, and the canvas covers it once it has drawn
 * its first frame (it was black for seconds while the engine loaded). The engine's chunk loads only when at least half the
 * frame is in view and the browser is idle (4 s at most), so it never freezes a first screen it is not on; with Save-Data or
 * a slow connection (2g, 3g) the picture stays, as with reduced motion. (The dots that stood under the frame, a button a
 * mode, are the slate's Next now.)
 * --- link-pending --- (round four S1.3) The frame's link dims at the tap until the studio arrives (lib/linkPending.ts), through a
 * capture handler of its own beside the play-on-arrival click.
 * --- review fix (studio-first-open) --- The start comes in steps, each a task of its own with the browser free in between
 * (a tap or a scroll is handled there): the engine's code in parts (ENGINE_STEPS), the preview's own module and the
 * watermark's, the engine, and its first frame. The code in one import ran for about half a second at once on a mid-range
 * phone, and the engine with its first frame for a quarter more, while the visitor was scrolling to the frame. Each later
 * mode the frame rotates to gets its engine and first frame the same way.
 * --- preview-pause --- (round four S3.2, WCAG 2.2.2) A pause button under the frame stops the frame and the rotation: the canvas
 * keeps its last frame (the watermark already in its pixels), the caption keeps its mode, and the badge says Preview, not Live.
 * Under reduced motion the frame starts paused, so nothing changes by itself. Next still shows its mode (its first frame,
 * paused). Play goes on where the run stopped.
 * --- plate-redesign --- The frame is a plate: square corners, no border, as wide as its column (four of twelve beside the
 * hero's text, the text's width up to 420 px below 1024 px), and the canvas keeps one picture point a screen point there
 * (its backing store follows the frame's width; the drawing is the same). Under it the slate, one line: Playing (Preview
 * while it stands still), the mode's name, a rule that fills over the 8 s a mode is shown, the time in tabular figures,
 * Pause and Next. The badges over the frame and the dots are gone: Next shows the next mode, as a dot did (paused, its first
 * frame). Pause is named for what a press does (Pause preview, then Play preview), and its word is the first of that name.
 * The 8 s are counted here in quarter seconds, while the page is in view and the frame is not paused: a pause holds the
 * rule and the time where they are, and Play goes on from there. Under reduced motion the frame starts paused, so the rule
 * and the time stand still.
 * --- plate-redesign --- (review fix) The frame itself is the plate ground, inside the link: the link stands on the paper and
 * its focus ring is the paper's ink (on the wrapper it took the plate's bone, which cannot be seen on paper). The frame and
 * the run's ground are the plate's own near-black, not pure black. The engine starts once a tenth of the frame is in view
 * (IN_VIEW_SHARE): a phone's first screen holds a quarter to a half of it, and at a half it never played there. The card's
 * --- plate-redesign --- (the run as a clip) The frame plays the run its link opens, as the clip it makes: the card's settings
 * and seed in the house look, the hook and the count over the square (`words`: the canvas' own messages, read on the server
 * by Hero.tsx, so the page's HTML does not carry the canvas' catalogue). Until the canvas has drawn, and wherever it does not
 * play, the frame shows the run's own first frame: a still of it with the free watermark (lib/heroStills.ts) and the hook and the count
 * set over it as the clip's head block sets them, so the frame is a finished clip from the first paint. The canvas opens
 * on that very frame, so it takes the still's place at once: faded in over it, the run had two balls for half a second.
 * --- plate-redesign --- (phones) Below 1024 px the frame rests on that still: the engine and all fifty modes are some 650 KB on
 * the wire, and a visitor who opens the page and leaves has not asked for them. It wakes at the first scroll that has a tenth
 * of the frame in view, or at a press of Play or Next in the slate; at rest the slate says Preview and offers Play, and the
 * 8 s do not run. From 1024 px, where the frame is the first screen's right half, it starts by itself as before.
 */

const MODES: readonly HeroMode[] = ["classic", "multiply", "drop", "grow"];
/** --- plate-redesign --- A mode's words: the clip's own, and where they stand over its still picture. */
export interface HeroWords extends PreviewWords {
  still: HeroStillWords;
}
const ROTATE_MS = 8000;
/** --- plate-redesign --- How often the slate's rule and time move on. */
const TICK_MS = 250;
/** --- plate-redesign --- The frame is never drawn larger than this many canvas points a picture point (a 3× phone, a wide column). */
const MAX_BACKING_SCALE = 3;
/** --- plate-redesign --- The letters the slate's words may hold together (state, longest name, Pause or Play, Next) for the state word to stand in the line. */
const SLATE_ROOM = 30;
const FRAME_W = 270;
const FRAME_H = 480;
/** --- plate-redesign --- (review fix) The share of the frame that has to be in view for the engine to start: a tenth, about 60 px of a phone's frame. */
const IN_VIEW_SHARE = 0.1;

/** --- plate-redesign --- Where the frame starts by itself: beside the hero's text, from Tailwind's lg. Below it, it rests until it is asked for. */
const STARTS_ITSELF = "(min-width: 1024px)";

/** --- studio-first-open --- The two modules the live frame needs, loaded together once the frame is in view (IN_VIEW_SHARE). */
type PreviewModules = typeof import("./livePreviewEngine") & Pick<typeof import("@/lib/watermark/live"), "stampLiveFrame">;

/**
 * --- review fix (studio-first-open) --- The engine's code in steps, each run in a task of its own: the largest modes one by
 * one, the other modes, the settings (with the rest of what they read), the engine. Each import runs only the code the ones
 * before it have not run, and all of them name one chunk group ("live-preview"): the build splits the studio's code no
 * further than for one import, and the chunks are fetched once.
 * --- studio-chunk-split --- (finding g3-7) `webpackExports: []`: the steps only run the modules. An import() that takes the
 * whole module keeps every export name of it, and of all it re-exports, unshortened in every chunk that uses them – the
 * studio's too, where `new X.PhysicsEngine(` then shipped, because the obfuscator keeps property names.
 */
const ENGINE_STEPS: readonly (() => Promise<unknown>)[] = [
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/physics/modes/fightLeague"),
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/physics/modes/landClaim"),
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/physics/modes/stringBattle"),
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/physics/modes/orbGrid"),
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/physics/modes/territory"),
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/physics/modes"),
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/settings"),
  () => import(/* webpackChunkName: "live-preview", webpackExports: [] */ "@/lib/physics/engine"),
];

/** --- review fix (studio-first-open) --- Hands the rest of this turn to whatever waits (input, a frame): the caller goes on in a task of its own. */
function nextTask(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (typeof scheduler?.yield === "function") return scheduler.yield();
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

/** --- review fix (studio-first-open) --- Runs `step` when the browser is idle (within `timeout` ms; without idle callbacks, after `fallbackMs`); returns its cancel. */
function whenIdle(step: () => void, timeout: number, fallbackMs: number): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(step, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(step, fallbackMs);
  return () => window.clearTimeout(id);
}

/** --- plate-redesign --- The word with more letters. */
const longer = (a: string, b: string): string => (b.length > a.length ? b : a);

/** --- plate-redesign --- The slate's time: whole seconds as m:ss. */
function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** --- studio-first-open --- The visitor asks to save data, or the connection is slow: the picture stays. */
function lightweight(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!connection && (connection.saveData === true || /^(slow-2g|2g|3g)$/.test(connection.effectiveType ?? ""));
}

export default function LivePreview({ words }: { words: Readonly<Record<HeroMode, HeroWords>> }) {
  const locale = useLocale();
  const t = useTranslations("SiteRedesign");
  const modes = useTranslations("Modes");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const modulesRef = useRef<PreviewModules | null>(null); // --- studio-first-open ---
  const [index, setIndex] = useState(0);
  const [rotation, setRotation] = useState(0); // --- studio-first-open --- (a mode picked starts the 8 s again)
  const [elapsed, setElapsed] = useState(0); // --- plate-redesign --- how long this mode has been shown, in ms (the slate's rule and time)
  // null until mounted (the static HTML shows the picture); then "still" (reduced motion, Save-Data, a slow connection, an
  // engine that cannot start), "rest" (--- plate-redesign --- a phone's picture, until the first scroll or press), "wait" (the
  // picture, until the frame is in view and the browser idle) or "live".
  const [view, setView] = useState<"live" | "wait" | "rest" | "still" | null>(null);
  const awakeRef = useRef(false); // --- plate-redesign --- (a frame that was asked for does not go back to rest)
  // --- studio-first-open --- the mode whose picture is under the canvas once the canvas has drawn (null before): the canvas
  // covers it from then on, so the picture stops following the rotation
  const [drawn, setDrawn] = useState<HeroMode | null>(null);
  // --- preview-pause --- paused by the visitor, or from the start under reduced motion; the ref is what the frame loop reads,
  // set at the press itself (no frame after it), and `resumeRef` restarts a loop that has been set up
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const resumeRef = useRef<(() => void) | null>(null);
  const pauseTo = (next: boolean) => {
    pausedRef.current = next;
    setPaused(next);
    if (!next) resumeRef.current?.();
  };
  /** --- plate-redesign --- The visitor asks for the run: a press in the slate, or a scroll with the frame in view. */
  const wake = () => {
    awakeRef.current = true;
    setView((v) => (v === "rest" ? "wait" : v));
  };
  const mode = MODES[index];

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wide = window.matchMedia(STARTS_ITSELF);
    const decide = () => {
      setView(reduce.matches || lightweight() ? "still" : modulesRef.current ? "live" : wide.matches || awakeRef.current ? "wait" : "rest");
      // --- preview-pause --- reduced motion: nothing moves by itself (the visitor may still press play)
      if (reduce.matches) {
        pausedRef.current = true;
        setPaused(true);
      }
    };
    decide();
    reduce.addEventListener("change", decide);
    wide.addEventListener("change", decide);
    return () => {
      reduce.removeEventListener("change", decide);
      wide.removeEventListener("change", decide);
    };
  }, []);

  // --- plate-redesign --- at rest nothing of the engine is fetched: the page's first scroll starts the watch, and the frame in
  // view (IN_VIEW_SHARE) ends the rest
  useEffect(() => {
    const frame = frameRef.current;
    if (view !== "rest" || !frame) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry && entry.intersectionRatio >= IN_VIEW_SHARE) wake();
      },
      { threshold: IN_VIEW_SHARE },
    );
    const onScroll = () => observer.observe(frame);
    // (a page reloaded or gone back to where it was scrolled has had its scroll before this ran)
    if (window.scrollY > 0) onScroll();
    else window.addEventListener("scroll", onScroll, { passive: true, once: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [view]);

  // Rotate through the modes (also in the still view, so the picture changes with the caption). --- preview-pause --- (not
  // while paused) --- plate-redesign --- The 8 s are counted in steps the slate shows: a mode's time starts at its first
  // showing, stands still while paused or while the tab is hidden, and the next mode comes when it is up.
  useEffect(() => setElapsed(0), [index, rotation]);
  useEffect(() => {
    if (view === null || view === "rest" || paused) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setElapsed((ms) => ms + TICK_MS);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [view, paused]);
  useEffect(() => {
    if (elapsed < ROTATE_MS) return;
    setIndex((i) => (i + 1) % MODES.length);
    setRotation((r) => r + 1);
  }, [elapsed]);

  // --- studio-first-open --- the engine's chunk: once the frame is in view, when the browser is idle
  // --- plate-redesign --- (review fix) in view by a tenth (IN_VIEW_SHARE; it was a half, which a phone's first screen never shows)
  useEffect(() => {
    if (view !== "wait") return;
    const frame = frameRef.current;
    if (!frame) return;
    let cancelled = false;
    let cancelIdle = () => {};
    // (--- watermark-everywhere --- with the live watermark's module)
    // --- review fix (studio-first-open) --- the engine's code in steps (ENGINE_STEPS) with the browser free in between, then the
    // preview's and the watermark's modules, then the frame, each in a task of its own
    const load = async () => {
      try {
        for (const step of ENGINE_STEPS) {
          await step();
          await nextTask();
          if (cancelled) return;
        }
        const [engine, { stampLiveFrame }] = await Promise.all([import(/* webpackChunkName: "live-preview" */ "./livePreviewEngine"), import(/* webpackChunkName: "live-preview" */ "@/lib/watermark/live")]);
        await nextTask();
        if (cancelled) return;
        modulesRef.current = { ...engine, stampLiveFrame };
        setView("live");
      } catch (err: unknown) {
        console.warn("Live preview unavailable:", err);
        if (!cancelled) setView("still");
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry || entry.intersectionRatio < IN_VIEW_SHARE) return;
        observer.disconnect();
        cancelIdle = whenIdle(() => void load(), 4000, 300);
      },
      { threshold: IN_VIEW_SHARE },
    );
    observer.observe(frame);
    return () => {
      cancelled = true;
      observer.disconnect();
      cancelIdle();
    };
  }, [view]);

  useEffect(() => {
    if (view !== "live") return;
    const modules = modulesRef.current;
    const canvas = canvasRef.current;
    const frame = frameRef.current;
    if (!modules || !canvas || !frame) return;
    const { createPreviewEngine, drawPreview, stepPreview, stampLiveFrame } = modules;
    let cancelled = false;
    let raf = 0;
    let visible = true;
    let last = 0;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
    });
    const schedule = () => {
      if (!raf && visible && document.visibilityState === "visible" && !cancelled && !pausedRef.current) raf = requestAnimationFrame(tick); // --- preview-pause ---
    };
    let tick: (now: number) => void = () => {};
    const onVisibility = () => {
      last = 0;
      schedule();
    };
    const fail = (err: unknown) => {
      console.warn("Live preview unavailable:", err);
      if (!cancelled) setView("still");
    };
    // --- review fix (studio-first-open) --- the engine when the browser is idle, its first frame at the next idle moment, then
    // the loop: each a task of its own (the canvas keeps the last mode's frame, or stays unseen, until then)
    let cancelStep = whenIdle(
      () => {
        if (cancelled) return;
        let run: ReturnType<typeof createPreviewEngine>;
        try {
          run = createPreviewEngine(mode, words[mode], locale);
        } catch (err: unknown) {
          fail(err);
          return;
        }
        cancelStep = whenIdle(
          () => {
            if (cancelled) return;
            try {
              const ctx = canvas.getContext("2d");
              if (!ctx) throw new Error("no 2d context");
              // --- plate-redesign --- the frame is as wide as its column, up to 420 px: the backing store follows it, so the
              // picture is as sharp as at 270 px (the drawing still works in the 270 × 480 space)
              const dpr = Math.min(MAX_BACKING_SCALE, Math.min(window.devicePixelRatio || 1, 2) * Math.max(1, frame.clientWidth / FRAME_W));
              canvas.width = Math.round(FRAME_W * dpr);
              canvas.height = Math.round(FRAME_H * dpr);
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              // --- plate-redesign --- the clip's own three colours (lib/clipLook.ts): the frame shows what a clip looks like
              const palette = { background: CLIP.ground, wall: CLIP.bone, ball: CLIP.vermilion };
              const { engine, scene } = run;
              const state = { acc: 0 };
              // --- watermark-everywhere --- a free visitor's preview carries the watermark too, drawn into its pixels after each frame
              // (lib/watermark/live.ts – the same gate and mark as the studio's canvas; the whole phone frame is its area)
              const mark: LiveFrame = { canvas, ctx, nowMs: performance.now(), area: { x: 0, y: 0, width: canvas.width, height: canvas.height } };
              drawPreview(ctx, engine, FRAME_W, FRAME_H, palette, scene);
              stampLiveFrame(mark);
              setDrawn((shown) => shown ?? mode); // --- studio-first-open --- the first frame is drawn (and marked): the canvas shows
              tick = (now: number) => {
                raf = 0;
                if (cancelled || !visible || document.visibilityState !== "visible" || pausedRef.current) return; // --- preview-pause ---
                const frameMs = last ? Math.min(now - last, 100) : 16.666;
                last = now;
                stepPreview(engine, state, frameMs);
                drawPreview(ctx, engine, FRAME_W, FRAME_H, palette, scene);
                mark.nowMs = now;
                stampLiveFrame(mark); // --- watermark-everywhere --- (the frame's last pass)
                schedule();
              };
              // --- preview-pause --- Play goes on from this frame (as after a hidden tab: no catch-up step)
              resumeRef.current = onVisibility;
              observer.observe(frame);
              document.addEventListener("visibilitychange", onVisibility);
              schedule();
            } catch (err: unknown) {
              fail(err);
            }
          },
          500,
          0,
        );
      },
      1000,
      0,
    );
    return () => {
      cancelled = true;
      cancelStep();
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (resumeRef.current === onVisibility) resumeRef.current = null; // --- preview-pause ---
    };
  }, [view, mode, words, locale]);

  const name = modes(`${mode}.name`);
  const shown = view === "live" && drawn !== null;
  const live = shown && !paused; // --- preview-pause --- (a paused frame is a preview, not Live)
  const picture = shown && drawn ? drawn : mode; // --- studio-first-open --- (the picture under a drawn canvas stays put)
  const stopped = paused || view === "rest"; // --- plate-redesign --- (what a press does: it plays)
  const still = words[picture].still; // --- plate-redesign --- (the words over that picture)
  // --- plate-redesign --- the slate is one line. Its state word stands in it only where the catalog's words are short
  // enough to share the line with the longest of the four names (in English they are; in Polish and Spanish the name, the
  // time and the two controls fill it), and the narrow columns drop the word or the run's length rather than cut a name.
  const longest = (...words: string[]) => Math.max(...words.map((w) => w.length));
  const roomy = longest(t("hero.live"), t("hero.preview")) + longest(...MODES.map((id) => modes(`${id}.name`))) + longest(t("hero.pause"), t("hero.play")) + t("hero.next").length <= SLATE_ROOM;
  const slateLink = "text-link font-medium cursor-pointer [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center";
  return (
    <figure className="w-full max-w-[420px] min-w-0 md:max-lg:[@media(min-height:501px)]:max-w-none lg:col-span-4 lg:max-w-none" aria-label={t(live ? "hero.liveLabel" : "hero.previewLabel", { mode: name }) /* --- first-screen --- (closing fix) the slate's own word */}>
      {/* --- plate-redesign --- the frame is a plate on a paper page: the run drawn in it (the walls in the ink, the ball in
          vermilion, on its ground) is a clip in the house look. The link carries no text and is
          named by its label (--- perf-pass --- WCAG 2.5.3): the slate's words stand under the frame, outside the link.
          (review fix) The plate ground starts at the frame, so the link around it keeps the paper's ink for its focus ring. */}
      <div className="relative">
        {/* --- play-on-arrival --- (round two C2) the run plays as the studio opens (lib/playOnArrival.ts) */}
        {/* --- link-pending --- (round four S1.3) and the frame dims until it arrives (lib/linkPending.ts) */}
        <Link href={cardHref(mode)} onClick={(e) => playOnArrivalClick(e, cardHref(mode))} onClickCapture={pendingClick} className="block" aria-label={t("hero.previewOpen", { mode: name })} data-testid="live-preview">
          <div ref={frameRef} data-ground="plate" className="relative aspect-[9/16] overflow-hidden">
            <div aria-hidden="true" className="absolute inset-0 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url("${assetPath(heroStillPath(picture))}")` }} />
            {/* --- plate-redesign --- the head block over the still, where the clip has it (headBlock.ts `headPlace()`, `HEAD`: the
                baseline a fifth of the frame down, the sizes in units of the frame's width / 1080, here cqw of the block's 952):
                the hook in the lines and at the size the block gives it (lib/heroStills.ts), the numeral at 132, its unit at 50, its label at 34. The canvas draws its own over them once it runs (its ground is opaque). Not read out: the link's name says
                what the frame is. */}
            <span aria-hidden="true" className="@container absolute inset-x-[5.9%] bottom-[78.93%]" style={{ color: CLIP.bone }}>
              <span className="flex items-end justify-between gap-[5cqw] supports-[align-items:last_baseline]:items-baseline-last">
                <span className="min-w-0 text-balance leading-[0.98] font-semibold [font-stretch:62%]" style={{ fontSize: `${still.size / 9.52}cqw` }}>
                  {still.lines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </span>
                <span className="shrink-0 text-right whitespace-nowrap" data-still-count="">
                  <span className="block text-[3.57cqw] leading-none font-medium" style={{ color: CLIP.dim }}>
                    {words[picture].count}
                  </span>
                  <span className="block text-[13.87cqw] leading-none font-semibold [font-stretch:62%]">
                    <span className="num">{still.value}</span>
                    <span className="ml-[1.47cqw] text-[5.25cqw] font-medium" style={{ color: CLIP.dim }}>
                      {still.unit}
                    </span>
                  </span>
                </span>
              </span>
            </span>
            {view === "live" && <canvas ref={canvasRef} className={cx("absolute inset-0 h-full w-full", drawn ? "opacity-100" : "opacity-0")} aria-hidden="true" />}
          </div>
        </Link>
      </div>
      {/* --- plate-redesign --- the slate: what plays, how far the 8 s are, and the two controls (outside the frame's link) */}
      {/* (the narrowest phones: the longest names with the longer words keep their last letters at a closer set) */}
      <figcaption className={cx("mt-2.5 flex items-center gap-2.5 text-sm whitespace-nowrap sm:gap-3 md:max-lg:[@media(min-height:501px)]:gap-2.5 lg:max-xl:gap-2.5 [@media(pointer:coarse)]:mt-0", !roomy && "max-[339px]:gap-1.5")}>
        <span className={cx("text-ink-3", roomy ? "max-[359px]:hidden md:max-lg:[@media(min-height:501px)]:hidden lg:max-xl:hidden" : "hidden")} data-live-state="">
          {live ? t("hero.live") : t("hero.preview")}
        </span>
        <span className="min-w-0 truncate font-semibold text-ink" data-live-name="">
          {name}
        </span>
        <span aria-hidden="true" className="relative h-px min-w-3 flex-1 bg-line-strong">
          <span className="absolute -top-px left-0 h-[3px] bg-ink" style={{ width: `${Math.min(100, (elapsed / ROTATE_MS) * 100)}%` }} />
        </span>
        <span className="num text-ink-2">
          {clock(elapsed)}
          <span className={roomy ? undefined : "max-[399px]:hidden md:max-lg:[@media(min-height:501px)]:hidden lg:max-xl:hidden"}> / {clock(ROTATE_MS)}</span>
        </span>
        {/* --- preview-pause --- stops the frame and the 8 s; named for what a press does, its word the first of that name */}
        {/* --- plate-redesign --- (its room is the wider of its two words, unseen under the word: Next does not move at a press) */}
        <button
          type="button"
          onClick={() => {
            pauseTo(!stopped);
            wake();
          }}
          aria-label={t(stopped ? "hero.previewPlay" : "hero.previewPause")}
          data-wide={longer(t("hero.pause"), t("hero.play"))}
          className={cx(slateLink, "text-right after:block after:h-0 after:overflow-hidden after:invisible after:content-[attr(data-wide)] [@media(pointer:coarse)]:flex-col [@media(pointer:coarse)]:items-end [@media(pointer:coarse)]:justify-center")}
          data-testid="live-preview-pause"
        >
          {t(stopped ? "hero.play" : "hero.pause")}
        </button>
        {/* --- studio-first-open --- shows the next mode in the frame (and its 8 s start) */}
        <button
          type="button"
          onClick={() => {
            setIndex((i) => (i + 1) % MODES.length);
            setRotation((r) => r + 1);
            wake(); // --- plate-redesign --- (a press asks for the run)
          }}
          className={slateLink}
          data-testid="live-preview-next"
        >
          {t("hero.next")}
        </button>
      </figcaption>
    </figure>
  );
}
