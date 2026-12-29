import vm from "vm";
import fs from "fs";
import path from "path";
import StudioLoadGuard from "@/components/simulator/studio/StudioLoadGuard";
import * as React from "react";
import { describe, expect, it } from "vitest";
import { STUDIO_LOAD_TIMEOUT_MS, STUDIO_RELOAD_KEY, skeletonLicenceScript, skeletonModeOf, skeletonScript, storedLicence } from "@/components/simulator/studio/StudioSkeleton";
import { LICENSE_STORAGE_KEY } from "@/lib/billing/config"; // --- transport-words --- (round two Z1d)
import { MODE_IDS } from "@/lib/physics/types";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- studio-first-open --- The studio skeleton's inline script (StudioSkeleton.tsx), run in a small fake page: it puts in
 * the poster and the name of the mode the address names, reloads the page once when a script of the studio fails to load,
 * says "The studio did not load" after a second failure or when nothing has taken over 15 s after the scripts arrived, and
 * keeps nothing once the studio has taken over.
 */

const NAMES: Record<string, string> = { classic: "Classic", maze: "Maze Escape", fightLeague: "Fight League" };

// (--- load-watcher --- round four S1.2: a script's timing entry has a body, `size` bytes, 1000 unless given; status null is a
// browser without responseStatus; a nomodule script, which a modern browser never fetches, has no entry)
function page(search: string, opts: { stored?: string | null; scripts?: { src: string; loaded: boolean; status?: number | null; size?: number; nomodule?: boolean }[]; storage?: "throws"; head?: (src: string) => Promise<{ status: number }> } = {}) {
  const attrs = new Map<string, string>();
  const img = { src: "", attrs: new Map<string, string>(), setAttribute(k: string, v: string) { this.attrs.set(k, v); } };
  const name = { textContent: "" };
  // the Reload button's click is taken on the window in the capture phase: a click whose target is the button (or inside it)
  class FakeNode {}
  const button = Object.assign(new FakeNode(), { contains: (n: unknown) => n === button || n === label });
  const label = new FakeNode();
  const elsewhere = new FakeNode();
  const root = {
    isConnected: true,
    hasAttribute: (k: string) => k === "data-studio-skeleton" || attrs.has(k),
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    querySelector: (sel: string) => (sel === "[data-skeleton-poster]" ? img : sel === "[data-skeleton-name]" ? name : sel === "[data-skeleton-reload]" ? button : null),
  };
  const store = new Map<string, string>();
  if (opts.stored) store.set(STUDIO_RELOAD_KEY, opts.stored);
  const scripts = opts.scripts ?? [{ src: "http://x/_next/static/chunks/page.js", loaded: true }];
  const listeners: Record<string, (e: unknown) => void> = {};
  const captured: Record<string, boolean> = {};
  const heads: string[] = [];
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; every: number; f: () => void }>();
  let reloads = 0;
  let stopped = 0;
  const throwing = () => {
    throw new Error("no storage");
  };
  const sandbox = {
    document: { currentScript: { parentNode: root }, querySelectorAll: () => scripts.map((s) => ({ src: s.src, noModule: s.nomodule === true })) },
    location: { search, origin: "http://x", reload: () => reloads++ },
    URLSearchParams,
    Object,
    Node: FakeNode,
    ...(opts.head ? { fetch: (src: string, init: { method?: string }) => (heads.push(`${init.method} ${src}`), opts.head!(src)) } : {}),
    addEventListener: (type: string, f: (e: unknown) => void, capture?: boolean) => (listeners[type] = f, (captured[type] = capture === true)),
    sessionStorage: opts.storage === "throws" ? { getItem: throwing, setItem: throwing, removeItem: throwing } : { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
    performance: { now: () => now, getEntriesByName: (src: string) => scripts.filter((s) => s.src === src && s.loaded).map((s) => ({ responseStatus: s.status === null ? undefined : (s.status ?? 200), decodedBodySize: s.size ?? 1000 })) },
    setTimeout: (f: () => void, ms: number) => (timers.set(nextId, { at: now + ms, every: 0, f }), nextId++),
    setInterval: (f: () => void, ms: number) => (timers.set(nextId, { at: now + ms, every: ms, f }), nextId++),
    clearTimeout: (id: number) => timers.delete(id),
    clearInterval: (id: number) => timers.delete(id),
  };
  vm.runInNewContext(skeletonScript(NAMES, "/base"), sandbox);
  return {
    img,
    name,
    root,
    store,
    scripts,
    failed: () => attrs.has("data-failed"),
    reloads: () => reloads,
    heads,
    click: (on: "button" | "label" | "elsewhere") => listeners.click?.({ target: on === "button" ? button : on === "label" ? label : elsewhere }),
    captured,
    // (--- load-watcher --- the event a browser hands over can be stopped: `stopped` counts the calls)
    fire: (type: string, event: unknown) => listeners[type]?.(Object.assign({ stopImmediatePropagation: () => void stopped++ }, event)),
    stopped: () => stopped,
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, t] = due;
        now = t.at;
        if (t.every) t.at += t.every;
        else timers.delete(id);
        t.f();
      }
      now = end;
    },
  };
}

const scriptError = (src: string) => ({ target: { tagName: "SCRIPT", src } });

(globalThis as { React?: typeof React }).React = React; // (vitest compiles JSX to React.createElement: the load guard draws its card with it)

describe("the studio skeleton's script", () => {
  it("shows the poster and the name of the mode the address names, Classic otherwise, and none for a share code or the daily challenge", () => {
    const maze = page("?mode=maze&seed=7");
    expect(maze.img.src).toBe("/base/modes/maze.webp");
    expect(maze.img.attrs.get("fetchpriority")).toBe("high");
    expect(maze.name.textContent).toBe("Maze Escape");
    for (const search of ["", "?mode=nope", "?mode=constructor", "?seed=12"]) {
      const p = page(search);
      expect([p.img.src, p.name.textContent], search).toEqual(["/base/modes/classic.webp", "Classic"]);
    }
    for (const search of ["?c=abc", "?daily=2026-11-21"]) {
      const p = page(search);
      expect([p.img.src, p.name.textContent], search).toEqual(["", ""]);
    }
  });

  it("reloads the page once when a studio script fails to load, then says the studio did not load", () => {
    const first = page("");
    first.fire("error", scriptError("http://x/favicon.ico"));
    first.fire("error", { target: {} });
    expect(first.reloads()).toBe(0);
    first.fire("error", scriptError("http://x/_next/static/chunks/app/page.js"));
    expect(first.reloads()).toBe(1);
    expect(first.store.get(STUDIO_RELOAD_KEY)).toBe("1");
    expect(first.failed()).toBe(false);
    // the reloaded page fails again: no second reload, the message and its Reload button
    const second = page("", { stored: "1" });
    second.fire("unhandledrejection", { reason: { name: "ChunkLoadError" } });
    expect(second.reloads()).toBe(0);
    expect(second.failed()).toBe(true);
    second.click("elsewhere");
    expect(second.reloads()).toBe(0);
    second.click("label");
    expect(second.reloads()).toBe(1);
    expect(second.captured.click).toBe(true);
    // without sessionStorage there is no automatic reload: the message straight away
    const blocked = page("", { storage: "throws" });
    blocked.fire("error", { target: { tagName: "LINK", rel: "stylesheet", href: "http://x/_next/static/css/app.css" } });
    expect([blocked.reloads(), blocked.failed()]).toEqual([0, true]);
    // a script that failed before the skeleton's script ran (its resource timing has the error status): the same, at once
    const early = page("", { scripts: [{ src: "http://x/_next/static/chunks/page.js", loaded: true, status: 404 }] });
    expect(early.reloads()).toBe(1);
    const earlyAgain = page("", { stored: "1", scripts: [{ src: "http://x/_next/static/chunks/page.js", loaded: true, status: 404 }] });
    expect([earlyAgain.reloads(), earlyAgain.failed()]).toEqual([0, true]);
  });

  it("says the studio did not load when nothing has taken over 15 s after the scripts arrived, and waits while they still load", async () => {
    const stuck = page("");
    stuck.advance(STUDIO_LOAD_TIMEOUT_MS - 1);
    expect(stuck.failed()).toBe(false);
    stuck.advance(1);
    expect(stuck.failed()).toBe(true);
    // a slow connection: the page chunk still loading at 15 s
    const slow = page("", { scripts: [{ src: "http://x/_next/static/chunks/page.js", loaded: false }] });
    slow.advance(30000);
    expect(slow.failed()).toBe(false);
    slow.scripts[0].loaded = true;
    slow.advance(3000);
    expect(slow.failed()).toBe(true);
    // a script that has no timing yet at 15 s is asked for with a HEAD request: unreachable, it failed before the script ran
    // (one reload); reachable, the wait goes on
    const flush = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    const gone = page("", { scripts: [{ src: "http://x/_next/static/chunks/page.js", loaded: false }], head: () => Promise.reject(new Error("offline")) });
    gone.advance(STUDIO_LOAD_TIMEOUT_MS);
    await flush();
    expect([gone.heads, gone.reloads()]).toEqual([["HEAD http://x/_next/static/chunks/page.js"], 1]);
    const missing = page("", { stored: "1", scripts: [{ src: "http://x/_next/static/chunks/page.js", loaded: false }], head: () => Promise.resolve({ status: 404 }) });
    missing.advance(STUDIO_LOAD_TIMEOUT_MS);
    await flush();
    expect([missing.reloads(), missing.failed()]).toEqual([0, true]);
    const reachable = page("", { scripts: [{ src: "http://x/_next/static/chunks/page.js", loaded: false }], head: () => Promise.resolve({ status: 200 }) });
    reachable.advance(STUDIO_LOAD_TIMEOUT_MS);
    await flush();
    reachable.advance(3000);
    await flush();
    expect([reachable.heads.length, reachable.reloads(), reachable.failed()]).toEqual([2, 0, false]);
    // ... but not for ever: a minute after the start the message shows anyway
    const never = page("", { scripts: [{ src: "http://x/_next/static/chunks/page.js", loaded: false }] });
    never.advance(62000);
    expect(never.failed()).toBe(true);
  });

  it("does nothing once the studio has taken over, and forgets the reload", () => {
    const ok = page("", { stored: "1" });
    ok.root.isConnected = false;
    ok.advance(600);
    expect(ok.store.has(STUDIO_RELOAD_KEY)).toBe(false);
    ok.fire("error", scriptError("http://x/_next/static/chunks/late.js"));
    ok.advance(60000);
    expect([ok.reloads(), ok.failed()]).toEqual([0, false]);
  });

  // --- load-watcher --- (the redesign's pages review) webpack's loader puts its own onerror on the very tag in the head: had it
  // heard the error too, React got a ChunkLoadError and the locale's error page took the skeleton and its card away
  it("stops the error event of a studio script or stylesheet while the skeleton stands, so the loader never hands React the failure", () => {
    const first = page("");
    first.fire("error", scriptError("http://x/favicon.ico"));
    first.fire("error", { target: {} });
    first.fire("error", { target: { tagName: "LINK", rel: "preload", href: "http://x/_next/static/chunks/page.js" } });
    first.fire("error", { target: { tagName: "IMG", src: "http://x/_next/static/media/logo.png" } });
    expect(first.stopped()).toBe(0);
    expect(first.captured.error).toBe(true);
    // the first failure: stopped, and the one reload
    first.fire("error", scriptError("http://x/_next/static/chunks/app/page.js"));
    expect([first.stopped(), first.reloads()]).toEqual([1, 1]);
    // the reloaded page: stopped, and the studio's card; a later script and a stylesheet are stopped too, the card stands
    const second = page("", { stored: "1" });
    second.fire("error", scriptError("http://x/_next/static/chunks/app/page.js"));
    expect([second.stopped(), second.reloads(), second.failed()]).toEqual([1, 0, true]);
    second.fire("error", scriptError("http://x/_next/static/chunks/1028.js"));
    second.fire("error", { target: { tagName: "LINK", rel: "stylesheet", href: "http://x/_next/static/css/app.css" } });
    expect([second.stopped(), second.reloads(), second.failed()]).toEqual([3, 0, true]);
    // once the studio has taken over nothing is stopped: a chunk it asks for later fails in its own hands
    const over = page("");
    over.root.isConnected = false;
    over.fire("error", scriptError("http://x/_next/static/chunks/late.js"));
    expect([over.stopped(), over.reloads(), over.failed()]).toEqual([0, 0, false]);
  });

  // --- review fix (studio-first-open) ---
  it("takes no font, preload or image under /_next/static for the studio failing to load", () => {
    const fonts = page("");
    fonts.fire("error", { target: { tagName: "LINK", rel: "preload", href: "http://x/_next/static/media/5a0c43ffa288c21a-s.p.woff2" } });
    fonts.fire("error", { target: { tagName: "LINK", rel: "preload", href: "http://x/_next/static/chunks/page.js" } });
    fonts.fire("error", { target: { tagName: "IMG", src: "http://x/_next/static/media/logo.png" } });
    expect([fonts.reloads(), fonts.failed(), fonts.store.has(STUDIO_RELOAD_KEY)]).toEqual([0, false, false]);
    // ... while a stylesheet or a script does
    fonts.fire("error", { target: { tagName: "LINK", rel: "stylesheet", href: "http://x/_next/static/css/app.css" } });
    expect(fonts.reloads()).toBe(1);
  });

  it("keeps watching after it said the studio did not load: a studio that takes over then forgets the reload", () => {
    const late = page("", { stored: "1" });
    late.fire("error", scriptError("http://x/_next/static/chunks/app/page.js"));
    expect([late.reloads(), late.failed()]).toEqual([0, true]);
    late.advance(5000);
    expect(late.store.get(STUDIO_RELOAD_KEY)).toBe("1");
    late.root.isConnected = false;
    late.advance(600);
    expect(late.store.has(STUDIO_RELOAD_KEY)).toBe(false);
    // ... as after the 15 s wait
    const slow = page("", { stored: "1" });
    slow.advance(STUDIO_LOAD_TIMEOUT_MS);
    expect(slow.failed()).toBe(true);
    slow.root.isConnected = false;
    slow.advance(600);
    expect(slow.store.has(STUDIO_RELOAD_KEY)).toBe(false);
  });

  // --- load-watcher --- (round four S1.2)
  it("takes a studio script that failed on the network (status 0, no body) for a failed one, at once or at the window's load, and never waits for a nomodule script", async () => {
    const PAGE = "http://x/_next/static/chunks/app/page.js";
    const flush = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    // failed before the skeleton's script ran: its timing entry has status 0 and no body; one reload, then the card
    const early = page("", { scripts: [{ src: PAGE, loaded: true, status: 0, size: 0 }] });
    expect([early.reloads(), early.store.get(STUDIO_RELOAD_KEY)]).toEqual([1, "1"]);
    const again = page("", { stored: "1", scripts: [{ src: PAGE, loaded: true, status: 0, size: 0 }] });
    expect([again.reloads(), again.failed()]).toEqual([0, true]);
    // failed after it ran, with no error event seen: the window's load event finds it
    const late = page("", { scripts: [{ src: PAGE, loaded: false }] });
    expect(late.reloads()).toBe(0);
    Object.assign(late.scripts[0], { loaded: true, status: 0, size: 0 });
    late.fire("load", {});
    expect(late.reloads()).toBe(1);
    // a 200 with a body, an empty 200, a status 0 with a body (a cached copy), a cross-origin status 0 (no timing allowed) and
    // an entry without responseStatus never count, at once or at the load event, and the page waits on as before
    for (const entry of [
      { src: PAGE, status: 200, size: 5000 },
      { src: PAGE, status: 200, size: 0 },
      { src: PAGE, status: 0, size: 5000 },
      { src: "http://cdn.example/_next/static/chunks/app/page.js", status: 0, size: 0 },
      { src: PAGE, status: null, size: 0 },
    ]) {
      const p = page("", { scripts: [{ ...entry, loaded: true }] });
      p.fire("load", {});
      p.advance(STUDIO_LOAD_TIMEOUT_MS - 1);
      expect([p.reloads(), p.failed()], JSON.stringify(entry)).toEqual([0, false]);
    }
    // a nomodule script is never pending: no HEAD request for it at the load event or at 15 s, and the 15 s wait ends as for a
    // page whose scripts have all arrived
    const nomodule = page("", { scripts: [{ src: "http://x/_next/static/chunks/polyfills.js", loaded: false, nomodule: true }, { src: PAGE, loaded: true }], head: () => Promise.resolve({ status: 200 }) });
    nomodule.fire("load", {});
    await flush();
    nomodule.advance(STUDIO_LOAD_TIMEOUT_MS);
    await flush();
    expect([nomodule.heads, nomodule.reloads(), nomodule.failed()]).toEqual([[], 0, true]);
    // ... while a script with no timing entry at the load event is asked for at once: unreachable, one reload
    const gone = page("", { scripts: [{ src: PAGE, loaded: false }], head: () => Promise.reject(new Error("offline")) });
    gone.fire("load", {});
    await flush();
    expect([gone.heads, gone.reloads()]).toEqual([[`HEAD ${PAGE}`], 1]);
    // ... and once the studio has taken over, the load event does nothing
    const over = page("", { scripts: [{ src: PAGE, loaded: false }] });
    over.root.isConnected = false;
    Object.assign(over.scripts[0], { loaded: true, status: 0, size: 0 });
    over.fire("load", {});
    expect([over.reloads(), over.failed()]).toEqual([0, false]);
  });

  it("names the same mode as the skeleton React draws on a client-side navigation", () => {
    for (const search of ["", "?mode=maze&seed=7", "?mode=fightLeague", "?mode=nope", "?mode=constructor", "?seed=12", "?c=abc", "?daily=2026-11-21", "?mode=maze&c=abc"]) {
      const p = page(search);
      const id = skeletonModeOf(search, NAMES);
      expect([p.img.src, p.name.textContent], search).toEqual(id ? [`/base/modes/${id}.webp`, NAMES[id]] : ["", ""]);
    }
  });

  it("is the simulator layout's fallback too, drawn by React with the mode filled in by a client part only the layout imports", () => {
    const src = (...parts: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...parts), "utf8");
    const layout = src("app", "[locale]", "simulator", "layout.tsx");
    expect(layout).toMatch(/<Suspense\s+fallback=\{/);
    expect(layout).toMatch(/<StudioSkeleton [^>]*fill=\{<SkeletonModeFill names=\{names\} base=\{BASE_PATH\} \/>\} \/>/);
    expect(layout).toContain("<StudioLoadingHeader />");
    expect(src("components", "simulator", "studio", "StudioSkeleton.tsx")).toContain("{fill ?? <script dangerouslySetInnerHTML");
    expect(src("components", "simulator", "studio", "StudioLoading.tsx")).toMatch(/^"use client";/);
    // a client module the page imports as well is listed with the page's scripts (the whole studio), so the fallback would
    // wait for them: the page and the skeleton never import the loading screen's client parts
    for (const file of [src("app", "[locale]", "simulator", "page.tsx"), src("components", "simulator", "studio", "StudioSkeleton.tsx")]) expect(file).not.toMatch(/from "[^"]*StudioLoading"/);
    expect(layout).not.toMatch(/from "@\/components\/site\/Navbar"/);
    // ... and the locale layout's message provider, drawn again on every client-side navigation, is not the one the pages use
    const locale = src("app", "[locale]", "layout.tsx");
    expect(locale).toMatch(/<SiteMessages locale=\{locale\} timeZone=\{timeZone\} messages=\{pickMessages\(messages, SHARED_CLIENT_NAMESPACES\)\}>/);
    expect(locale).not.toContain("NextIntlClientProvider");
    expect(src("components", "site", "SiteMessages.tsx")).toMatch(/^"use client";/);
  });

  // --- plate-redesign --- the loader gives up on a missing script after 120 s: while the studio's card stands the layout's
  // boundary keeps it, and hands every other error on to the locale's error page
  it("keeps its card when the loader gives up later, and hands every other error on", () => {
    const chunk = Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" });
    const failedCard = (on: boolean) => ({ querySelector: (sel: string) => (on && sel === "[data-studio-skeleton][data-failed]" ? {} : null) });
    const g = globalThis as { document?: unknown };
    const had = Object.getOwnPropertyDescriptor(globalThis, "document");
    try {
      const cases = [[chunk, true, true], [chunk, false, false], [new Error("boom"), true, false]] as const;
      for (const [error, card, kept] of cases) {
        g.document = failedCard(card);
        const state = StudioLoadGuard.getDerivedStateFromError(error);
        expect(state, `${error.message} ${card}`).toEqual({ error, kept });
        const guard = new StudioLoadGuard({ card: "card", children: "studio" });
        expect(guard.render()).toBe("studio");
        guard.state = state;
        if (kept) expect((guard.render() as { props: { children: unknown } }).props.children).toBe("card");
        else expect(() => guard.render()).toThrow(error);
      }
    } finally {
      if (had) Object.defineProperty(globalThis, "document", had);
      else delete g.document;
    }
    const src = (...parts: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...parts), "utf8");
    expect(src("app", "[locale]", "simulator", "layout.tsx")).toMatch(/<StudioLoadGuard card=\{card\}>\s+<Suspense fallback=\{card\}>\{children\}<\/Suspense>/);
    for (const file of [src("app", "[locale]", "simulator", "page.tsx"), src("components", "simulator", "studio", "StudioSkeleton.tsx")]) expect(file).not.toMatch(/from "[^"]*StudioLoadGuard"/);
  });

  // --- transport-words --- (round two Z1d)
  it("marks the skeleton licensed where the browser holds a licence (its transport bar then holds no watermark tags), from its first child, before the bar", () => {
    const run = (local?: Record<string, string> | "throws") => {
      const attrs = new Map<string, string>();
      const root = { setAttribute: (k: string, v: string) => void attrs.set(k, v) };
      const localStorage = local === "throws" ? { getItem: () => { throw new Error("blocked"); } } : local ? { getItem: (k: string) => local[k] ?? null } : undefined;
      vm.runInNewContext(skeletonLicenceScript(), { document: { currentScript: { parentNode: root } }, ...(localStorage ? { localStorage } : {}) });
      return attrs.has("data-licensed");
    };
    expect(run({ [LICENSE_STORAGE_KEY]: "a.b.c" })).toBe(true);
    for (const local of [{}, { other: "x" }, { [LICENSE_STORAGE_KEY]: "" }, "throws", undefined] as const) expect(run(local as Record<string, string> | "throws" | undefined), JSON.stringify(local)).toBe(false);
    const skeleton = fs.readFileSync(path.join(__dirname, "..", "src", "components", "simulator", "studio", "StudioSkeleton.tsx"), "utf8");
    const root = skeleton.indexOf('data-studio-skeleton="" aria-busy="true">');
    // (the skeleton's first child, in the layout's skeleton too: a visit by address draws that one first)
    const at = skeleton.indexOf("<script dangerouslySetInnerHTML={{ __html: skeletonLicenceScript() }} />");
    expect(at).toBeGreaterThan(root);
    expect(skeleton.slice(root, at)).not.toMatch(/<(div|span|img|button)\b/);
    expect(at).toBeLessThan(skeleton.indexOf('<div className="studio-transport">'));
    expect(skeleton.slice(root, at + 80)).not.toMatch(/\{\s*fill\s*(\?|&&|\?\?)/);
    // the React-drawn skeleton asks the same question (StudioLoading.tsx)
    expect(storedLicence(() => ({ getItem: (k) => (k === LICENSE_STORAGE_KEY ? "a.b.c" : null) }))).toBe(true);
    expect(storedLicence(() => ({ getItem: () => null }))).toBe(false);
    expect(storedLicence(() => ({ getItem: () => { throw new Error("blocked"); } }))).toBe(false);
    expect(storedLicence(() => null)).toBe(false);
    const fill = fs.readFileSync(path.join(__dirname, "..", "src", "components", "simulator", "studio", "StudioLoading.tsx"), "utf8");
    expect(fill).toContain('if (root && storedLicence(() => window.localStorage)) root.setAttribute("data-licensed", "");');
  });

  // --- transport-words --- (Z-g3 review) where a browser blocks site data (all cookies blocked, a per-site block, a sandboxed
  // frame), reading the localStorage property itself throws a SecurityError: read outside a try, it crashed a card click
  // into the studio ("Application error"), so both licence reads take the property inside their try
  it("reads the licence where the browser blocks site storage without throwing, in the inline script and in the React-drawn skeleton", () => {
    let reads = 0;
    const win = {} as { localStorage: Storage };
    Object.defineProperty(win, "localStorage", {
      get: (): never => {
        reads++;
        throw new DOMException("Failed to read the 'localStorage' property from 'Window': Access is denied for this document.", "SecurityError");
      },
    });
    expect(() => storedLicence(() => win.localStorage)).not.toThrow();
    expect(storedLicence(() => win.localStorage)).toBe(false);
    expect(reads).toBe(2);
    // the inline script, in a page whose localStorage getter throws (defined inside the page, where the script reads it)
    const attrs = new Map<string, string>();
    const page = vm.createContext({ document: { currentScript: { parentNode: { setAttribute: (k: string, v: string) => void attrs.set(k, v) } } }, reads: 0 });
    vm.runInContext('Object.defineProperty(globalThis, "localStorage", { get() { reads++; throw new Error("SecurityError"); } });', page);
    expect(() => vm.runInContext(skeletonLicenceScript(), page)).not.toThrow();
    expect(page.reads).toBeGreaterThan(0); // (the script did read the property, and caught its throw)
    expect(attrs.has("data-licensed")).toBe(false);
    // the fill touches the storage only through storedLicence's getter
    const fill = fs.readFileSync(path.join(__dirname, "..", "src", "components", "simulator", "studio", "StudioLoading.tsx"), "utf8");
    const code = fill.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(code.split(/\b(?:localStorage|sessionStorage)\b/).length - 1).toBe(1);
    expect(code).toContain("storedLicence(() => window.localStorage)");
  });

  it("names every mode, has a poster for each, and its strings exist in every language", () => {
    for (const id of MODE_IDS) expect(fs.existsSync(path.join(__dirname, "..", "public", "modes", `${id}.webp`)), id).toBe(true);
    for (const catalog of [en, pl, es]) {
      for (const key of ["notLoaded", "reload", "noScript"] as const) expect(catalog.SimulatorPage[key].length, key).toBeGreaterThan(3);
      for (const id of MODE_IDS) expect((catalog.Modes as Record<string, { name?: string }>)[id]?.name, id).toBeTruthy();
    }
    // a name with a "<" cannot end the inline script early
    expect(skeletonScript({ classic: "</script><b>" }, "")).not.toContain("</script>");
  });
});
