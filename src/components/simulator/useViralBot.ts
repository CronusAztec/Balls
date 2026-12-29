"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SimulatorSettings } from "@/lib/settings";
import { downloadExport } from "@/lib/recording/fastRender";
import { SITE_SLUG } from "@/lib/site";
import { zipBlobs } from "@/lib/recording/zip";
import type { BotCopy, BotLocale } from "@/lib/bot/copy";
import type { BotWorld } from "@/lib/bot/finderRequest";
import { batchTextFiles, type ModeNames, type RenderedClip } from "@/lib/bot/output";
import { isBotFamily, isBotPlatform, isEndingChoice, isLengthBucket, type BotPlatform } from "@/lib/bot/playbook";
import { localIsoDate, parseIsoDate, planDaySteps, planTemplateSteps, rerollClipSteps, type ClipPlan, type PlanOptions } from "@/lib/bot/planner";
import { clipAtDoor, planAtDoor, startAtDoor, type DoorPage } from "@/lib/bot/clipDoor"; // --- plate-redesign ---
import { forSettledWorld } from "@/lib/simulation/world"; // --- settled-world ---
import { MAKE_CLIP_ENDING, makeClipPick, type MakeClipFind, type MakeClipKind, type MakeClipPick } from "@/lib/bot/makeClip"; // --- make-clip --- (--- make-clip-start --- the kinds and a start clip's Find)
import { labGameOf } from "@/lib/labGame"; // --- make-clip-lab --- (round four M3.3: the Mode Lab game a press keeps)
import type { ClipWords } from "@/lib/publish/copy"; // --- words-from-clip --- (a type only: the words a made clip keeps of its plan)
import type { ModeId } from "@/lib/physics/types"; // --- make-clip ---
import { BOT_COUNT_RANGE, defaultBotOptions, loadBotState, panelLengthAndEnding, panelPlanChoice, saveBotState, type BotOptions, type BotState, type BotStoredPlan } from "@/lib/bot/store";
import { clarityJudges } from "@/lib/bot/templates"; // --- bot-templates ---
import type { PlanClarity } from "@/lib/bot/clarityLines"; // --- bot-templates --- (a type only: the module loads when a clip's lines are opened)
import type { BatchRunState, CustomBatchFile, CustomBatchJob } from "./useBatchRender";
import { CLIP_CEILING } from "@/lib/uncap"; // --- uncap-all ---
import { scrollBehavior } from "@/lib/reducedMotion"; // --- review fix (ui-i18n) --- no smooth scrolling under reduced motion
// --- paywall-gate --- the CLI reads the licence's state through the page's handle (--- free-watermark --- the bot renders for
// everyone; without a Pro licence its clips carry the watermark, which the fast export's own seal decides)
import { getEntitlementStore, type EntitlementStatus } from "@/lib/billing/entitlement";
import { linkSeed, resolveLinkSettings } from "@/lib/recording/batch"; // --- agent-cli ---
import { presetToSettings } from "@/lib/settings"; // --- agent-cli ---
import type { FastRenderResult } from "@/lib/recording/fastRender"; // --- agent-cli ---

/*
 * --- viral-bot --- The page's side of the viral video bot (the Bot block of the Recording section, sections/BotSection.tsx):
 * plans clips with the planner (lib/bot/planner.ts) in slices so the page stays responsive, keeps the last plan in
 * localStorage, opens a planned clip in the simulator (its settings, its melody, its seed), re-rolls one, and renders the
 * whole plan through the batch renderer (useBatchRender's `runJobs`) into a ZIP with the videos, a caption file per clip,
 * manifest.json and posting-schedule.md. It also exposes itself as `window.__jumpingBallsBot` for the headless CLI
 * (scripts/viral-bot.mjs), which plans and renders through it.
 */

export type BotPlanning = { current: number; total: number; seeds: number } | null;
/** --- bot-templates --- `watermarked`: the clips of the last render whose frames carry the watermark (the fast export's own seal). */
export type BotRenderState = { status: "idle" | "running" | "done" | "failed"; total: number; done: number; zip: boolean; watermarked: number };
/** --- bot-templates --- A clip's clarity lines in "Why this clip": being checked, checked, or not to be had (the run failed). */
export type BotClarity = PlanClarity | "checking" | "failed";

export interface BotPanelProps {
  options: BotOptions;
  setOptions: (patch: Partial<BotOptions>) => void;
  plan: BotStoredPlan | null;
  planning: BotPlanning;
  /** Id of the clip being re-rolled. */
  rerolling: string | null;
  render: BotRenderState;
  /** Clip being rendered (1-based), progress of its export (0–1). */
  renderCurrent: number;
  renderProgress: number | null;
  /** The window was resized since the plan was made: its seeds were timed for the old canvas. */
  worldChanged: boolean;
  supported: boolean | null;
  disabled: boolean;
  /** --- split-screen --- The page is a split-screen race: rendering is off (the fast export draws one arena). */
  splitRace: boolean;
  onPlan: () => void;
  onToday: () => void;
  onCancel: () => void;
  onOpen: (id: string) => void;
  onReroll: (id: string) => void;
  onRenderAll: () => void;
  onStop: () => void;
  onClear: () => void;
  /** --- bot-templates --- A clip's clarity lines (null: not asked for yet); `onClarity` asks for them (its "Why this clip" opened). */
  clarity: (clip: ClipPlan) => BotClarity | null;
  onClarity: (id: string) => void;
  /**
   * --- make-clip --- "Make me a clip": makes one clip of `mode` (lib/bot/makeClip.ts picks it; each press after the first is
   * "Another", the next turn) and opens it on the page: a template's plan as Open in simulator does, or (--- make-clip-start ---
   * round two A7) the mode's start look on a run the page's Find found. Resolves with the clip, or null when nothing was made
   * (the page busy, nothing found, the press stopped). Makes nothing while `disabled` or another plan runs.
   */
  makeClip: (mode: ModeId) => Promise<MadeClip | null>;
  /** --- make-clip --- A clip is being made. */
  making: boolean;
  /** --- make-clip --- The last clip made on this page (null: none yet). */
  lastMade: MadeClip | null;
}

/**
 * --- make-clip --- A clip made on the page: its kind, its mode and the seed pinned for it (a template's plan or a found run).
 * --- words-from-clip --- With the words of a template's plan (its hook and its post, never its series): the Publish block
 * opens that run's clip with them. A start clip has no plan, so no words.
 */
export interface MadeClip {
  kind: MakeClipKind;
  mode: ModeId;
  seed: number;
  words?: ClipWords;
}

export interface UseViralBotOptions {
  locale: BotLocale;
  /** The `ViralBot` namespace of the page's messages. */
  copy: BotCopy;
  /**
   * --- bot-templates --- (studio2 review round 2, 25) The site's name of each mode (output.ts botModeNames of the page's messages):
   * the caption files and the posting schedule name a template's clips "{Mode name} · {Format name}", as the panel does.
   */
  modeNames?: ModeNames;
  /** The page engine's world (its canvas in CSS px), null before there is one. */
  getWorld: () => BotWorld | null;
  /** Puts a whole settings object on the page (the preset loader). */
  applySettings: (settings: SimulatorSettings) => void;
  /** --- find-target-follows --- (1.21.1) A planned clip goes on the page (Make me a clip, Open): Find's target is its length. */
  onClipOnPage?: (clip: ClipPlan) => void;
  /** Loads a built-in melody (a songs.ts id) or clears it (null). */
  selectMelody: (id: string | null) => Promise<void> | void;
  /** The melody loaded now (restored after a render). */
  currentMelody: string | null;
  /** Sets the page's run up on this seed, paused at its start (like a found simulation). */
  pinSeed: (seed: number) => void;
  /**
   * --- make-clip-start --- (round two A7) Runs the page's own Find Simulation on the settings on the page at `find`'s target, as
   * the Find button does (the found seed pinned, the clip length set to the run and its end hold), for a start clip of Make me a
   * clip. Resolves with the found seed, or null (nothing found, the search stopped); `signal` stops the search.
   */
  findRun?: (find: MakeClipFind, signal: AbortSignal) => Promise<number | null>;
  /** --- make-clip-start --- (A-g4 review) The settings on the page now: a start clip that finds nothing, or is stopped, puts them back. */
  currentSettings?: SimulatorSettings;
  /** --- plate-redesign --- The page's visitor chose a look without a theme (the Spectrum card, a saved look): a clip keeps it (lib/bot/clipDoor.ts). */
  plainLookChosen?: () => boolean;
  /** --- make-clip-start --- (A-g4 review) The seed the page's run is pinned to now (null: none), put back with the settings. */
  currentSeed?: () => number | null;
  /**
   * --- make-clip-start --- (A-g4 review) Takes off what the page holds beside its settings and melody that the start look of
   * `mode` has not (Paint's picture: a picture run never ends, so Find finds nothing), and returns what puts it back.
   */
  clearExtras?: (mode: ModeId) => () => void;
  runJobs: (jobs: CustomBatchJob[]) => Promise<CustomBatchFile[]>;
  stopBatch: () => void;
  batchRun: BatchRunState;
  jobProgress: number | null;
  supported: boolean | null;
  disabled: boolean;
  /** --- split-screen --- The page is a split-screen race (2 or 4 arenas). */
  splitRace?: boolean;
}

/** Real time the planner runs before it lets the page breathe (ms). */
const SLICE_MS = 24;
/** How often the planning progress is shown (ms). */
const PROGRESS_MS = 150;
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

class PlanCancelled extends Error {}

/** Runs a planning generator in slices; `onStep` sees every yield. Rejects with PlanCancelled once `signal` aborts. */
async function runSliced<Y, T>(steps: Generator<Y, T>, onStep: (step: Y) => void, signal: AbortSignal): Promise<T> {
  for (;;) {
    const t0 = performance.now();
    do {
      if (signal.aborted) throw new PlanCancelled();
      const next = steps.next();
      if (next.done) return next.value;
      onStep(next.value);
    } while (performance.now() - t0 < SLICE_MS);
    await pause();
  }
}

/** What the CLI asks the page for. */
interface BotCliPlanRequest {
  date?: string;
  platform?: string;
  count?: number;
  family?: string;
  bucket?: string;
  ending?: string;
  maxSeeds?: number;
}

// --- agent-cli --- One link, one clip, for the agent toolbox (scripts/agent/browser.mjs, `npm run agent -- render`)
/** What `renderLink()` takes: the clip's length (s; default the link's own) and a seed when the link names none. */
export interface BotLinkRenderRequest {
  seconds?: number;
  seed?: number;
  /**
   * --- studio --- (version 3) The built-in melody the clip plays on its bounces (a lib/audio/songs.ts id, as a planned clip's
   * melodyId), null for none; absent: whatever the page has loaded. Loaded before the export, the page's own restored after.
   */
  melodyId?: string | null;
}

/** What `renderLink()` gives back: the clip (in the page) with the fast export's result, or why there is none. */
export type BotLinkRenderResult =
  | {
      status: "done";
      file: string;
      blob: Blob;
      durationSec: number;
      seed: number;
      mode: string;
      result: Omit<FastRenderResult, "blob"> | null;
      /** --- studio --- (version 3) The page's world the clip ran in (its canvas in CSS px), null before there is one. */
      world: BotWorld | null;
      /** --- studio --- (version 3) The melody the page had loaded when the export ended (null: none). */
      melodyId: string | null;
    }
  | { status: "failed"; error: string };

/** Longest clip renderLink() makes (s): a short check, not a production render. */
export const LINK_RENDER_MAX_SEC = 60;
// --- end agent-cli ---

declare global {
  interface Window {
    __jumpingBallsBot?: {
      /**
       * 1: plan, render, textFiles, world, licence; --- agent-cli --- 2: also renderLink; --- studio --- 3: renderLink plays the
       * melody it is given (a planned clip's) and reports the page's world and the melody it played.
       */
      version: number;
      plan: (request?: BotCliPlanRequest) => Promise<ClipPlan[]>;
      render: (request?: { download?: "each" | "zip" }) => Promise<RenderedClip[]>;
      textFiles: () => { name: string; text: string }[];
      world: () => BotWorld | null;
      /** --- paywall-gate --- The page's licence: the CLI waits for "free" or "pro" before it renders (--- free-watermark --- Free: watermarked clips). */
      licence?: () => { status: EntitlementStatus; plan: string | null; expiresAt: number | null; testMode: boolean };
      /**
       * --- agent-cli --- (version 2) Renders one share link (long or `?c=` short) through the same batch path as `render()` –
       * the page's own fast export, so the clip carries the watermark exactly when a free visitor's would (the export's seal
       * decides) – and hands back the clip and its render result. Nothing is downloaded.
       */
      renderLink?: (link: string, request?: BotLinkRenderRequest) => Promise<BotLinkRenderResult>;
    };
  }
}

export function useViralBot(o: UseViralBotOptions): BotPanelProps {
  const latest = useRef(o);
  latest.current = o;

  /* ---------------------------------------------------------- state (kept in localStorage) */
  const [state, setState] = useState<BotState>(() => ({ options: defaultBotOptions(), plan: null }));
  useEffect(() => setState(loadBotState()), []);
  const stateRef = useRef(state);
  stateRef.current = state;
  const commit = useCallback((next: BotState) => {
    stateRef.current = next;
    setState(next);
    saveBotState(next);
  }, []);
  const setOptions = useCallback((patch: Partial<BotOptions>) => commit({ ...stateRef.current, options: { ...stateRef.current.options, ...patch } }), [commit]);

  /* ---------------------------------------------------------- waiting for the page to commit new settings */
  const [, setTick] = useState(0);
  const waiters = useRef<(() => void)[]>([]);
  useEffect(() => {
    if (waiters.current.length === 0) return;
    for (const resolve of waiters.current.splice(0)) resolve();
  });
  const nextCommit = useCallback(() => new Promise<void>((resolve) => {
    waiters.current.push(resolve);
    setTick((n) => n + 1);
  }), []);

  // --- plate-redesign --- the look a clip goes on the page in: the page's own (lib/bot/clipDoor.ts), read as the clip arrives
  const doorPage = useCallback((): DoorPage => ({ settings: latest.current.currentSettings, plainChosen: latest.current.plainLookChosen?.() ?? false }), []);

  /* ---------------------------------------------------------- planning */
  const [planning, setPlanning] = useState<BotPlanning>(null);
  const [rerolling, setRerolling] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const baseOptions = useCallback((): Omit<PlanOptions, "episode" | "index" | "date"> => {
    const l = latest.current;
    return { copy: l.copy, locale: l.locale, world: l.getWorld() ?? undefined };
  }, []);

  const planWith = useCallback(
    async (kind: "today" | "custom", request?: BotCliPlanRequest, salt = ""): Promise<ClipPlan[]> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const opts = stateRef.current.options;
      const platform: BotPlatform = request?.platform && isBotPlatform(request.platform) ? request.platform : opts.platform;
      const wanted = Math.round(request?.count ?? opts.count);
      const count = !(wanted >= BOT_COUNT_RANGE.min) ? BOT_COUNT_RANGE.min : wanted > CLIP_CEILING ? CLIP_CEILING : wanted; // --- uncap-all --- (the clips' memory-safety ceiling, not the slider's 20)
      const date = request?.date && parseIsoDate(request.date) ? request.date : localIsoDate(new Date());
      const custom = kind === "custom";
      const family = request?.family !== undefined ? (isBotFamily(request.family) || request.family === "default" ? request.family : "all") : custom ? opts.family : "all"; // --- legal-audit --- "default": the CLI without --family (no Fight League clips)
      // --- bot-templates --- (studio2 review round 2, 2) beside a chosen template, the length and the ending its selects show
      const own = request ? opts : panelLengthAndEnding(opts);
      const bucket = request?.bucket !== undefined ? (isLengthBucket(request.bucket) ? request.bucket : "auto") : custom ? own.bucket : "auto";
      const ending = request?.ending !== undefined ? (isEndingChoice(request.ending) ? request.ending : "auto") : custom ? own.ending : "auto";
      // --- bot-templates --- the panel's Template choice ("Plan clips", like its other filters; Auto: the rotation) and its Simple
      // switch (both buttons); the CLI's handle plans the rotation in the bot look, as before. The bot look is passed to the
      // rotation as before: not at all. --- bot-templates --- (studio2 review round 1, 21) A template plans in the look the switch
      // shows, by default its own Simple one (store.ts panelLook): in the bot look its plans failed the gates it was made ready on.
      const lookAndTemplate: Pick<PlanOptions, "look" | "template"> = request ? {} : panelPlanChoice(opts, custom);
      setPlanning({ current: 1, total: count, seeds: 0 });
      // The progress re-renders the page: at most a few times a second, and whenever the next clip starts.
      let shownAt = 0;
      let shownClip = 1;
      try {
        const day = await runSliced(
          planDaySteps(date, platform, count, { ...baseOptions(), family, bucket, ending, maxSeeds: request?.maxSeeds, salt, ...lookAndTemplate /* --- bot-templates --- */ }),
          (p) => {
            const now = performance.now();
            if (p.clip === shownClip && now - shownAt < PROGRESS_MS) return;
            shownAt = now;
            shownClip = p.clip;
            setPlanning({ current: p.clip, total: p.clips, seeds: p.seedsTested });
          },
          controller.signal,
        );
        commit({ ...stateRef.current, plan: { date: day.date, platform, kind, clips: day.clips } });
        return day.clips;
      } catch (err) {
        if (!(err instanceof PlanCancelled)) throw err;
        return [];
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setPlanning(null);
        }
      }
    },
    [baseOptions, commit],
  );

  // "Plan clips" plans a fresh set with the panel's filters each time; "Today's plan" (and the CLI) the day's own, the same every time.
  const onPlan = useCallback(() => void planWith("custom", undefined, Date.now().toString(36)), [planWith]);
  const onToday = useCallback(() => void planWith("today"), [planWith]);
  const onCancel = useCallback(() => abortRef.current?.abort(), []);

  const onReroll = useCallback(
    async (id: string) => {
      const plan = stateRef.current.plan;
      const clip = plan?.clips.find((c) => c.id === id);
      if (!plan || !clip || abortRef.current) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setRerolling(id);
      try {
        const next = await runSliced(rerollClipSteps(clip, baseOptions()), () => {}, controller.signal);
        const current = stateRef.current.plan;
        if (current) commit({ ...stateRef.current, plan: { ...current, clips: current.clips.map((c) => (c.id === id ? next : c)) } });
      } catch (err) {
        if (!(err instanceof PlanCancelled)) throw err;
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setRerolling(null);
      }
    },
    [baseOptions, commit],
  );

  const onClear = useCallback(() => {
    abortRef.current?.abort();
    commit({ ...stateRef.current, plan: null });
  }, [commit]);

  /* ---------------------------------------------------------- open in the simulator */
  const onOpen = useCallback(
    async (id: string) => {
      const clip = stateRef.current.plan?.clips.find((c) => c.id === id);
      if (!clip) return;
      const l = latest.current;
      l.applySettings(clipAtDoor(clip, doorPage())); // --- plate-redesign ---
      l.onClipOnPage?.(clip); // --- find-target-follows ---
      await nextCommit();
      await l.selectMelody(clip.melodyId);
      await nextCommit();
      latest.current.pinSeed(clip.seed);
      document.getElementById("simulator")?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    },
    [nextCommit, doorPage],
  );

  /* ---------------------------------------------------------- --- make-clip --- one clip, planned and opened */
  // Not part of the stored plan: the Bot section's list stays the visitor's own. Each press is the next turn of the visit.
  const [making, setMaking] = useState(false);
  const [lastMade, setLastMade] = useState<MadeClip | null>(null);
  const makeTurn = useRef(0);
  const makeSalt = useRef("");
  // --- make-clip-start --- (round two A7) a start clip: the mode's start look on the page (no melody: the look's own sound), then
  // the page's own Find at the look's target, or the look as it is (a fixed loop) on the pick's seed
  const makeStartClip = useCallback(
    async (pick: Extract<MakeClipPick, { kind: "start" }>, signal: AbortSignal): Promise<MadeClip | null> => {
      // (A-g4 review) what the page holds before the press: a press that finds nothing or is stopped puts it back, so the page
      // stays as it was, as a template's press does (it changes the page only once its plan is made)
      const before = { settings: latest.current.currentSettings, melody: latest.current.currentMelody, seed: latest.current.currentSeed?.() ?? null };
      latest.current.applySettings(startAtDoor(pick.settings, doorPage())); // --- plate-redesign ---
      await nextCommit();
      await latest.current.selectMelody(null);
      const putBackExtras = latest.current.clearExtras?.(pick.mode) ?? (() => {}); // (A-g4 review) Paint's picture: the look has none
      await nextCommit();
      const applied = latest.current.currentSettings; // (the look on the page, as the search starts)
      const putBack = async (): Promise<null> => {
        await nextCommit();
        // (a visitor who changed the page meanwhile, a mode picked or a look loaded, keeps theirs)
        if (!before.settings || latest.current.currentSettings !== applied) return null;
        latest.current.applySettings(before.settings);
        await nextCommit();
        await latest.current.selectMelody(before.melody);
        putBackExtras();
        await nextCommit(); // (Paint's picture back first: putting it back lets a pinned seed go)
        if (before.seed !== null) latest.current.pinSeed(before.seed);
        return null;
      };
      if (signal.aborted) return putBack();
      if (!pick.find) {
        latest.current.pinSeed(pick.seed);
        return { kind: "start", mode: pick.mode, seed: pick.seed };
      }
      const seed = (await latest.current.findRun?.(pick.find, signal)) ?? null;
      if (seed === null || signal.aborted) return putBack();
      await nextCommit(); // (the found run's clip length on the page, as Find sets it, before the press plays it)
      return { kind: "start", mode: pick.mode, seed };
    },
    [nextCommit, doorPage],
  );
  // --- end make-clip-start ---
  const makeClip = useCallback(
    async (mode: ModeId): Promise<MadeClip | null> => {
      const l = latest.current;
      if (l.disabled || abortRef.current) return null;
      if (!makeSalt.current) makeSalt.current = Date.now().toString(36);
      const platform = stateRef.current.options.platform;
      // --- make-clip-lab --- (round four M3.3) the Mode Lab game on the page stays: its own clip, never Glass Hatchery's
      const game = l.currentSettings?.mode === mode ? labGameOf(l.currentSettings) : null;
      const pick = makeClipPick(mode, platform, makeTurn.current, makeSalt.current, game);
      if (!pick) return null;
      makeTurn.current += 1;
      const controller = new AbortController();
      abortRef.current = controller;
      setMaking(true);
      try {
        if (pick.kind === "start") {
          const made = await makeStartClip(pick, controller.signal); // --- make-clip-start ---
          if (made) setLastMade(made);
          return made;
        }
        // (--- settled-world --- 1.21.1: a phone turned on its side while the clip is made gets a clip planned for the frame it shows)
        const clip = await forSettledWorld(() => latest.current.getWorld(), () => runSliced(planTemplateSteps(pick.template, pick.planSeed, platform, { ...baseOptions(), ending: MAKE_CLIP_ENDING }), () => {}, controller.signal));
        latest.current.applySettings(clipAtDoor(clip, doorPage())); // --- plate-redesign ---
        latest.current.onClipOnPage?.(clip); // --- find-target-follows ---
        await nextCommit();
        await latest.current.selectMelody(clip.melodyId);
        await nextCommit();
        latest.current.pinSeed(clip.seed);
        const made: MadeClip = { kind: "template", mode: clip.settings.mode, seed: clip.seed, words: { hook: clip.hook, post: clip.post } }; // --- words-from-clip ---
        setLastMade(made);
        return made;
      } catch {
        return null; // (stopped, or a template that no longer plans: the page stays as it was)
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setMaking(false);
      }
    },
    [baseOptions, nextCommit, makeStartClip, doorPage],
  );
  // --- end make-clip ---

  /* ---------------------------------------------------------- render all */
  const [render, setRender] = useState<BotRenderState>({ status: "idle", total: 0, done: 0, zip: true, watermarked: 0 });
  const lastRendered = useRef<RenderedClip[]>([]);
  const renderAll = useCallback(async (download: "each" | "zip"): Promise<RenderedClip[]> => {
    const plan = stateRef.current.plan;
    const l = latest.current;
    if (!plan || plan.clips.length === 0 || l.disabled || abortRef.current) return [];
    // --- free-watermark --- (was paywall-gate: the bot's record step is no longer refused – watermarked without Pro)
    // --- plate-redesign --- the panel's Render all makes the clips its Open shows (their links open them); the CLI's handle the plan's own
    const page = doorPage();
    const clips = download === "zip" ? plan.clips.map((c) => planAtDoor(c, page)) : plan.clips;
    const melodyBefore = l.currentMelody;
    setRender({ status: "running", total: clips.length, done: 0, zip: download === "zip", watermarked: 0 });
    let files: CustomBatchFile[] = [];
    try {
      files = await l.runJobs(clips.map((c) => ({ seed: c.seed, settings: c.settings, name: c.id, download: download === "each", prepare: async () => void (await latest.current.selectMelody(c.melodyId)) })));
    } finally {
      await latest.current.selectMelody(melodyBefore);
    }
    const results: RenderedClip[] = clips.map((c, i) => {
      const f = files.find((x) => x.index === i + 1);
      return f ? { id: c.id, status: "done", file: f.name, durationSec: f.durationSec, bytes: f.blob.size } : { id: c.id, status: "failed", file: null, durationSec: null, bytes: null };
    });
    lastRendered.current = results;
    if (download === "zip" && files.length > 0) {
      const texts = batchTextFiles(clips, latest.current.copy, { date: plan.date, platform: plan.platform, locale: latest.current.locale, modeNames: latest.current.modeNames /* --- bot-templates --- */ }, results);
      const zip = await zipBlobs([...files.map((f) => ({ name: f.name, blob: f.blob })), ...texts.map((t) => ({ name: t.name, blob: new Blob([t.text], { type: "text/plain;charset=utf-8" }) }))]);
      downloadExport(zip, "zip", `${SITE_SLUG}-bot-${plan.date}`);
    }
    setRender({ status: files.length > 0 ? "done" : "failed", total: clips.length, done: files.length, zip: download === "zip", watermarked: files.filter((f) => f.result?.watermarked === true).length /* --- bot-templates --- */ });
    return results;
  }, [doorPage]);
  const onRenderAll = useCallback(() => void renderAll("zip"), [renderAll]);
  const onStop = useCallback(() => latest.current.stopBatch(), []);

  // --- agent-cli --- one link through the batch (as render() does for a plan): its settings, its seed, its clip
  const renderLink = useCallback(async (link: string, request?: BotLinkRenderRequest): Promise<BotLinkRenderResult> => {
    const l = latest.current;
    if (l.disabled || abortRef.current) return { status: "failed", error: "busy" };
    const read = await resolveLinkSettings(link);
    if (!read.ok) return { status: "failed", error: `link: ${read.error}` };
    const seconds = request?.seconds;
    const settings = typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 ? presetToSettings({ ...read.settings, recordingDuration: Math.min(LINK_RENDER_MAX_SEC, seconds) }) : read.settings;
    const seed = linkSeed(link) ?? (typeof request?.seed === "number" && Number.isFinite(request.seed) ? Math.trunc(request.seed) : 1);
    // --- studio --- (version 3) the clip's own melody, as renderAll plays a plan's: loaded once its settings are on the page,
    // the page's own back afterwards
    const melody = typeof request?.melodyId === "string" || request?.melodyId === null ? request.melodyId : undefined;
    const melodyBefore = l.currentMelody;
    let files: CustomBatchFile[] = [];
    let played: string | null = null;
    try {
      files = await l.runJobs([{ seed, settings, name: `${SITE_SLUG}-${settings.mode}-${seed}`, download: false, ...(melody !== undefined ? { prepare: async () => void (await latest.current.selectMelody(melody)) } : {}) }]);
      played = latest.current.currentMelody;
    } finally {
      if (melody !== undefined) await latest.current.selectMelody(melodyBefore);
    }
    const f = files[0];
    if (!f) return { status: "failed", error: "render" };
    const result = f.result ? (Object.fromEntries(Object.entries(f.result).filter(([key]) => key !== "blob")) as Omit<FastRenderResult, "blob">) : null;
    return { status: "done", file: f.name, blob: f.blob, durationSec: f.durationSec, seed, mode: settings.mode, result, world: latest.current.getWorld(), melodyId: played };
  }, []);

  /* ---------------------------------------------------------- --- bot-templates --- the clarity lines of "Why this clip" */
  // Checked when a clip's lines are first opened (lib/bot/clarityLines.ts loads then, its run followed in slices) and kept in
  // memory by the clip itself: nothing is stored, and a clip planned again (a re-roll, a new plan, a reload) is checked again.
  const clarityRef = useRef(new WeakMap<ClipPlan, BotClarity>());
  const [, setClarityTick] = useState(0);
  const onClarity = useCallback(async (id: string) => {
    const clip = stateRef.current.plan?.clips.find((c) => c.id === id);
    // (studio round 1, 3: the rules judge the Simple look's clips only, templates.ts clarityJudges)
    if (!clip || !clarityJudges(clip) || clarityRef.current.has(clip)) return;
    clarityRef.current.set(clip, "checking");
    setClarityTick((n) => n + 1);
    let lines: BotClarity = "failed";
    try {
      const { planClarity } = await import("@/lib/bot/clarityLines");
      lines = (await planClarity(clip)) ?? "failed";
    } catch {
      lines = "failed";
    }
    clarityRef.current.set(clip, lines);
    setClarityTick((n) => n + 1);
  }, []);
  // --- end bot-templates ---

  /* ---------------------------------------------------------- the CLI's handle */
  useEffect(() => {
    window.__jumpingBallsBot = {
      version: 3, // --- agent-cli --- (renderLink; --- studio --- 3: its melody, the page's world)
      plan: (request) => planWith("today", { family: "all", bucket: "auto", ending: "auto", ...request }),
      render: (request) => renderAll(request?.download ?? "each"),
      textFiles: () => {
        const plan = stateRef.current.plan;
        if (!plan) return [];
        return batchTextFiles(plan.clips, latest.current.copy, { date: plan.date, platform: plan.platform, locale: latest.current.locale, modeNames: latest.current.modeNames /* --- bot-templates --- */ }, lastRendered.current);
      },
      world: () => latest.current.getWorld(),
      // --- paywall-gate ---
      licence: () => {
        const store = getEntitlementStore();
        store.start();
        const e = store.getSnapshot();
        return { status: e.status, plan: e.plan, expiresAt: e.expiresAt, testMode: e.testMode };
      },
      renderLink, // --- agent-cli ---
    };
    return () => {
      delete window.__jumpingBallsBot;
    };
  }, [planWith, renderAll, renderLink]);

  const world = o.getWorld();
  const planWorld = state.plan?.clips[0]?.world;
  const worldChanged = !!world && !!planWorld && (Math.round(world.width) !== Math.round(planWorld.width) || Math.round(world.height) !== Math.round(planWorld.height));
  const renderCurrent = render.status === "running" ? Math.max(1, Math.min(render.total, o.batchRun.jobs.findIndex((j) => j.status === "preparing" || j.status === "rendering") + 1 || o.batchRun.jobs.filter((j) => j.status === "done").length)) : 0;

  return {
    options: state.options,
    setOptions,
    plan: state.plan,
    planning,
    rerolling,
    render,
    renderCurrent,
    renderProgress: render.status === "running" ? o.jobProgress : null,
    worldChanged,
    supported: o.supported,
    disabled: o.disabled,
    splitRace: !!o.splitRace, // --- split-screen ---
    onPlan,
    onToday,
    onCancel,
    onOpen: (id) => void onOpen(id),
    onReroll: (id) => void onReroll(id),
    onRenderAll,
    onStop,
    onClear,
    clarity: (clip) => clarityRef.current.get(clip) ?? null, // --- bot-templates ---
    onClarity: (id) => void onClarity(id),
    // --- make-clip ---
    makeClip,
    making,
    lastMade,
  };
}
