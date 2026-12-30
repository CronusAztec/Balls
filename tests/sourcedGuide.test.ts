import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GUIDE_READ, GUIDE_SOURCES } from "@/content/guideSources";
import { OPEN_SETTINGS, OPEN_PARAM, studioToolHref, wantedSetting } from "@/lib/studioOpen";
import { settingsFromSearchParams, settingsToSearchParams } from "@/lib/settings";
import { startQuery } from "@/lib/studioLooks";

/*
 * --- sourced-guide --- The guide at /tiktok-ball-videos: every source is an https page with its date (or says it has none) and is
 * cited, the three languages cite the same sources in the same places, each step opens a tool that exists, and the studio's
 * `?open=` word takes only those settings and leaves the run alone.
 */

const ROOT = path.join(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
const LOCALES = ["en", "pl", "es"] as const;
type Tree = { [key: string]: string | Tree };
const messages = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`messages/${l}.json`)) as Record<string, Tree>])) as Record<(typeof LOCALES)[number], Record<string, Tree>>;
const flat = (tree: Tree, pre = ""): [string, string][] => Object.entries(tree).flatMap(([k, x]) => (typeof x === "string" ? [[pre + k, x] as [string, string]] : flat(x, `${pre}${k}.`)));
/** The sources a text cites: the empty tags it holds, in order. */
const cited = (text: string) => [...text.matchAll(/<(\w+)><\/\1>/g)].map((m) => m[1]);
const guide = (l: (typeof LOCALES)[number]) => flat(messages[l].TikTokBallVideos);
const PAGE = read("src/app/[locale]/tiktok-ball-videos/page.tsx");
const CONTROLS = read("src/components/simulator/Controls.tsx");
const SIMULATOR = read("src/components/simulator/Simulator.tsx");

describe("--- sourced-guide --- the sources", () => {
  it("are https pages, each with its own id and address, a date that is a day before the reading, or none", () => {
    expect(new Set(GUIDE_SOURCES.map((s) => s.id)).size).toBe(GUIDE_SOURCES.length);
    expect(new Set(GUIDE_SOURCES.map((s) => s.url)).size).toBe(GUIDE_SOURCES.length);
    expect(GUIDE_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const s of GUIDE_SOURCES) {
      expect(new URL(s.url).protocol, s.id).toBe("https:");
      expect(s.publisher.length * s.title.length, s.id).toBeGreaterThan(0);
      if (s.date === null) expect(s.updated, s.id).toBeUndefined();
      else {
        expect(new Date(`${s.date}T00:00:00Z`).toISOString().slice(0, 10), s.id).toBe(s.date);
        expect(s.date <= GUIDE_READ, s.id).toBe(true);
      }
    }
  });

  it("are all cited, in the list's own order, and nothing is cited that is not in the list", () => {
    const order = guide("en").filter(([k]) => /(^|\.)p\d$/.test(k)).flatMap(([, text]) => cited(text));
    expect([...new Set(order)]).toEqual(GUIDE_SOURCES.map((s) => s.id));
  });

  it("are cited in the same places in the three languages, always after the sentence they stand for", () => {
    const places = (l: (typeof LOCALES)[number]) => guide(l).map(([k, text]) => [k, cited(text)]);
    expect(places("pl")).toEqual(places("en"));
    expect(places("es")).toEqual(places("en"));
    for (const l of LOCALES) for (const [k, text] of guide(l)) expect(text.replace(/(<(\w+)><\/\2>)+/g, "@"), `${l} ${k}`).not.toMatch(/(^|[^.])@/);
  });

  it("back the same figures in the three languages: every number of a text is in its translations, however it is grouped", () => {
    // 916,086 is 916 086 in Polish and Spanish (a no-break space) and 8,977 is 8977; 2.7 is 2,7
    const figures = (text: string) => (text.replace(/<[^>]+>|\{\w+\}/g, "").match(/\d+(?:[\u00a0.,]\d+)*/g) ?? []).map((n) => n.replace(/[\u00a0.,](?=\d{3}(?!\d))/g, "").replace(",", ".")).sort();
    expect(figures("In 916,086 of 2.7 million, 1% from 2013 to 2015.")).toEqual(figures("1% z 2,7 mln, 916\u00a0086, z lat 2013–2015."));
    const table = (l: (typeof LOCALES)[number]) => guide(l).map(([k, text]) => [k, figures(text)]);
    expect(table("en").flatMap(([, list]) => list).length).toBeGreaterThanOrEqual(30);
    expect(table("pl")).toEqual(table("en"));
    expect(table("es")).toEqual(table("en"));
  });

  it("stand with their dates in the page's list, opened in a new tab, and are never loaded by the page", () => {
    expect(PAGE).toContain('<a href={source.url} target="_blank" rel="noopener noreferrer" lang="en">');
    expect(PAGE).toContain('t("sources.undated", { read: day(GUIDE_READ) })');
    for (const l of LOCALES) {
      const words = messages[l].TikTokBallVideos.sources as Record<string, string>;
      for (const key of ["published", "updated"]) expect(words[key], `${l} ${key}`).toContain("{date}");
      for (const key of ["undated", "note"]) expect(words[key], `${l} ${key}`).toContain("{read}");
    }
    expect(PAGE).not.toMatch(/<(img|iframe|script|video)\b/);
  });
});

describe("--- sourced-guide --- the page", () => {
  const steps = [...PAGE.matchAll(/\{ id: "(\w+)", href: ([^}]+) \}/g)].map((m) => [m[1], m[2]]);
  it("has a link to a tool in every step, and words for each step and no other in every language", () => {
    expect(steps).toEqual([
      ["question", 'studioToolHref("clipHookTitle")'],
      ["finish", 'studioToolHref("clipCheck")'],
      ["length", 'studioToolHref("videoDuration")'],
      ["vary", "MODE_PAGES_PATH"],
      ["clean", 'studioToolHref("publish")'],
      ["openings", 'studioToolHref("fastExportFps")'],
    ]);
    for (const l of LOCALES) {
      const words = messages[l].TikTokBallVideos.steps as Record<string, Record<string, string>>;
      expect(Object.keys(words), l).toEqual(steps.map(([id]) => id));
      for (const [id, step] of Object.entries(words)) expect(Object.keys(step), `${l} ${id}`).toEqual(["title", "p1", "p2", "tool"]);
    }
  });

  it("says what nobody knows and promises no views", () => {
    const at = (text: string) => PAGE.indexOf(text);
    expect(at('t("unknown")')).toBeGreaterThan(at("STEPS.map("));
    expect(at('t("sources.title")')).toBeGreaterThan(at('t("unknown")'));
    expect(messages.en.TikTokBallVideos.p1).toMatch(/^No tool can promise views\./);
    expect(messages.pl.TikTokBallVideos.p1).toMatch(/^Żadne narzędzie nie obieca wyświetleń\./);
    expect(messages.es.TikTokBallVideos.p1).toMatch(/^Ninguna herramienta puede prometer visualizaciones\./);
  });

  it("is a three-minute read: at most 660 words before the sources, and no paragraph over 300 characters", () => {
    for (const l of LOCALES) {
      const body = guide(l).filter(([k]) => !/^(meta|badge|link|sources)/.test(k)).map(([k, text]) => [k, text.replace(/<[^>]+>/g, "")]);
      expect(body.map(([, text]) => text).join(" ").split(/\s+/).length, l).toBeLessThanOrEqual(660);
      for (const [k, text] of body) expect(text.length, `${l} ${k}`).toBeLessThanOrEqual(300);
    }
  });

  it("is found from the footer and from the tips under the studio, named in every language", () => {
    expect(read("src/components/site/Footer.tsx")).toContain('{ href: "/tiktok-ball-videos", label: t("tiktok") }');
    const tips = read("src/components/site/EditorialSections.tsx");
    expect(tips).toMatch(/<Link href="\/tiktok-ball-videos"[^>]*>\s*\{guide\("link"\)\}/);
    for (const l of LOCALES) expect(String(messages[l].TikTokBallVideos.link).length, l).toBeGreaterThan(10);
  });
});

describe("--- sourced-guide --- ?open=", () => {
  it("names one of the listed settings, and any other word is ignored", () => {
    for (const key of OPEN_SETTINGS) {
      expect(wantedSetting(`?mode=classic&${OPEN_PARAM}=${key}`)).toBe(key);
      expect(wantedSetting(studioToolHref(key).split("?")[1])).toBe(key);
    }
    for (const search of ["", "?open", "?open=", "?open=1", "?open=ballColor", "?open=toString", "?mode=classic"]) expect(wantedSetting(search)).toBeNull();
  });

  it("names settings the panel has, under a label in every language", () => {
    for (const key of OPEN_SETTINGS) {
      for (const l of LOCALES) expect(typeof messages[l].Controls[key], `${l} ${key}`).toBe("string");
      const listed = ["Controls.tsx", "studio/ClipCheck.tsx", "sections/LoopSection.tsx", "sections/FastExportSection.tsx", "sections/PublishSection.tsx"].some((f) => new RegExp(`KEYS[^\\n]*=[\\s\\S]{0,4000}"${key}"`).test(read(`src/components/simulator/${f}`)));
      expect(listed, key).toBe(true);
    }
  });

  it("is no setting: the run and the shared link are the start look's own, and it opens once the engine is ready", () => {
    for (const key of OPEN_SETTINGS) {
      const query = studioToolHref(key).split("?")[1];
      expect(settingsFromSearchParams(new URLSearchParams(query))).toEqual(settingsFromSearchParams(new URLSearchParams(startQuery("classic"))));
      expect(settingsToSearchParams(settingsFromSearchParams(new URLSearchParams(query))).has(OPEN_PARAM)).toBe(false);
    }
    expect(SIMULATOR).toContain("const [openAtLoad] = useState(() => wantedSetting(searchParams.toString()));");
    expect(SIMULATOR).toMatch(/if \(!openAtLoad \|\| !engineReady \|\| openedAtLoad\.current\) return;\s+openedAtLoad\.current = true;\s+window\.dispatchEvent\(new CustomEvent\(OPEN_SETTING_EVENT, \{ detail: openAtLoad \}\)\);/);
    expect(CONTROLS).toContain("window.addEventListener(OPEN_SETTING_EVENT, onOpen);");
  });
});
// --- end sourced-guide ---
