import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { DottedFacts } from "@/components/simulator/ControlPrimitives";
import { DailyBar } from "@/components/simulator/DailyChallengeUi";
import { FreeClipsLine } from "@/components/billing/WatermarkBadge";
import LockBadge from "@/components/billing/LockBadge";
import { dailyChallenge } from "@/lib/daily";

/*
 * --- plate-redesign --- The desktop studio's notes column and panel: the daily challenge's line, the one current tab, the notes
 * back at the clock, a line of facts that never begins with a dot, and what is free and what is Pro said in words, without a lock.
 */

// The components are compiled with the classic JSX transform here (tsconfig keeps JSX for Next): React must be global.
(globalThis as { React?: unknown }).React = React;

// (a free visitor, as the page finds one once the licence is read)
vi.mock("@/lib/billing/entitlement", async (original) => ({ ...(await original<Record<string, unknown>>()), useEntitlement: () => ({ status: "free" }) }));

const CATALOGS = { en, pl, es } as const;
const render = (child: React.ReactElement, locale: keyof typeof CATALOGS = "en") =>
  renderToStaticMarkup(createElement(NextIntlClientProvider, { locale, messages: CATALOGS[locale], timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>, child));
const source = (file: string) => fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");
const words = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("the daily challenge in the notes column", () => {
  afterEach(() => vi.useRealTimers());
  const bar = (date: string | null, locale: keyof typeof CATALOGS = "en") => render(createElement(DailyBar, { active: date ? dailyChallenge(date) : null, busy: false, disabled: false, onPlay: () => {} }), locale);
  it("calls it what the home page calls it", () => {
    for (const catalog of Object.values(CATALOGS)) expect(catalog.Daily.play).toBe(catalog.Daily.homePlay);
  });

  it("offers today's seed until it is on the page, and still over a past day's", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T12:00:00Z"));
    for (const [locale, catalog] of Object.entries(CATALOGS) as [keyof typeof CATALOGS, typeof en][]) {
      const button = /<button.*<\/button>/;
      expect(words(button.exec(bar(null, locale))?.[0] ?? "")).toBe(catalog.Daily.play);
      const today = bar("2026-12-29", locale);
      expect(today).not.toContain("<button");
      expect(today).toContain('data-daily-active="2026-12-29"');
      expect(today).toContain('tabindex="-1"');
      expect(words(button.exec(bar("2026-12-28", locale))?.[0] ?? "")).toBe(catalog.Daily.play);
      // (the seed is the notes' own row)
      expect(words(today)).toContain(`${dailyChallenge("2026-12-29").number} · `);
      expect(words(today)).not.toContain(String(dailyChallenge("2026-12-29").seed));
    }
  });

  it("says under Make me a clip why it is off, before what it does", () => {
    expect(source("components/simulator/Controls.tsx")).toMatch(/\{props\.makeClip\.daily \? site\("studio\.makeClipDailyNote"\)[^:]*: props\.makeClip\.kind === "start" \?/);
    expect(source("components/simulator/Simulator.tsx")).toMatch(/const makeClipProps: MakeClipProps = \{[^}]*daily: dailyOn \};/);
  });
});

describe("the notes column and the rail", () => {
  it("shows the clock again when a found run comes and when a run starts, again after its end too", () => {
    const page = source("components/simulator/Simulator.tsx");
    expect(page).toMatch(/if \(wide && !finished && notesRef\.current\) notesRef\.current\.scrollTop = 0;\s*\}, \[wide, foundCount, isStarted, finished\]\);/);
    expect(page).toContain('<div ref={notesRef} className="stage-notes">');
  });

  it("marks one tab as the current one at every width", () => {
    const panel = source("components/simulator/Controls.tsx");
    expect(panel).toContain('const current: StudioSection = phone || isOpen(sheetItem) ? sheetItem : (section ?? (modeOpen ? "mode" : "presets"));');
    expect(panel).toContain('items={railItems.map((item) => (item.id === current ? item : { ...item, className: cx(item.className, "studio-rail-under") }))');
    expect(source("app/globals.css")).toMatch(/\.studio-rail-item\.studio-rail-under\[aria-pressed="true"\]::after \{\s*content: none;\s*\}/);
  });

  it("covers the last run while it searches", () => {
    expect(source("components/simulator/Simulator.tsx")).toMatch(/\{isSearching && \(\s*<div className=\{`\$\{scrim\} z-20 bg-bg!`\}/);
  });
});

describe("a line of facts", () => {
  it("keeps each dot with the fact before it, and leaves out a fact there is none of", () => {
    const html = render(createElement(DottedFacts, { facts: ["Seed 7", null, "12.0s", false, "Winner"] }));
    expect(html).toBe('<span class="inline-block">Seed 7 ·</span> <span class="inline-block">12.0s ·</span> <span class="inline-block">Winner</span> ');
  });
});

describe("what is free and what is Pro", () => {
  it("is said in words: Pro in the small type without a picture of a lock, and a line for free clips", () => {
    const lock = render(createElement(LockBadge));
    expect(lock).toContain("data-pro-lock");
    expect(words(lock)).toContain("Pro");
    expect(lock).not.toContain("<svg");
    for (const locale of Object.keys(CATALOGS) as (keyof typeof CATALOGS)[]) expect(words(render(createElement(FreeClipsLine), locale))).toBe(CATALOGS[locale].Watermark.footNote);
  });

  it("stands under every button of the panel that makes a video", () => {
    for (const file of ["sections/BatchSection.tsx", "sections/BotSection.tsx", "desktop/QueuePanel.tsx"]) expect(source(`components/simulator/${file}`), file).toMatch(/<WatermarkBadge quiet [^>]*\/>\s*<\/button>\s*<FreeClipsLine \/>/);
  });
});
