import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { GALLERY } from "@/content/gallery";
import { CHANGELOG } from "@/content/changelog"; // --- changelog ---
import { FAQ_KEYS } from "@/lib/faq";
import { MODE_CARD_ORDER } from "@/lib/modes";
import { MODE_FIRST_SETTINGS, MODE_INTROS, modePageModes, modeSettingLineKey, starterSettings } from "@/lib/modePages"; // --- mode-page-words ---
import { LOOK_NAMES } from "@/content/looks"; // --- mode-page-words --- (C4) the looks' names a mode page shows
import type { ModeId } from "@/lib/physics/types";
import { IntlMessageFormat } from "intl-messageformat"; // --- seo --- (plural forms in a meta string)
import { DEFAULT_VORTEX_LABELS } from "@/components/simulator/vortexRenderer"; // --- tone-sweep --- the renderers' English fallback labels
import { DEFAULT_MAZE_LABELS } from "@/components/simulator/mazeRenderer"; // --- tone-sweep ---
import { DEFAULT_POWER_LAYERS_LABELS } from "@/components/simulator/powerLayersRenderer"; // --- tone-sweep ---
import { DEFAULT_STRING_BATTLE_LABELS } from "@/components/simulator/stringBattleRenderer"; // --- tone-sweep ---
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/**
 * --- copy-pass --- The house style of docs/COPY-STYLE.md, enforced on every string a visitor reads: the site namespaces of
 * messages/*.json, the /download page's keys, the simulator's section intros (Controls.*Desc) and its longest tooltips, and
 * the preset gallery (src/content/gallery.ts). No sentence dashes, semicolons, parentheses in running copy, other creators'
 * account names or engine lectures; the budgets of the style guide; the shape of the studio guide and the FAQ. (--- mode-page-words
 * --- Round two, C4: and every studio string a mode page shows, with the looks' names, read from what the page renders.)
 */

type Locale = "en" | "pl" | "es";
const LOCALES: Record<Locale, unknown> = { en, pl, es };

/** Every string of a catalog with its dotted key (array items as `.0`, `.1`, … like the spec's `Layout.features.3`). */
function flatten(node: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (typeof node === "string") out[prefix] = node;
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

const SITE_NAMESPACES = ["Headings", "Navbar", "SimulatorPage", "Layout", "HowItWorks", "Modes", "FAQ", "Editorial", "Footer", "NotFound", "Feedback", "TikTokBallVideos", "About", "Gallery", "Pwa", "Daily", "Billing", "Watermark", "DesktopLink", "SiteRedesign", "Changelog", "ChangelogLive", "WhatsNew" /* --- changelog --- */, "Seo" /* --- seo --- the social cards' copy */, "Press" /* --- press --- the press page */, "ModePage" /* --- mode-pages --- the page of every mode */];
const DOWNLOAD_PREFIXES = ["Desktop.metaTitle", "Desktop.metaDescription", "Desktop.badge", "Desktop.title", "Desktop.intro", "Desktop.setup", "Desktop.portable", "Desktop.requirements", "Desktop.smartScreen", "Desktop.features", "Desktop.privacy", "DesktopAiFix.download", "Desktop.update" /* --- low-findings-2 --- (the Windows app's update banner) */];
const SECTION_INTRO = /^Controls\.[A-Za-z]+Desc$/;
const TIPS = ["boxSpeedRatioTip", "pwLayoutTip", "prLayoutTip", "glassGatesTip", "captionsTip", "captionTypeTip", "sbRuleTip", "batchRenderTip", "mzBrainTip", "exitBehaviorTip", "splatBarrierTip", "ogRhythmTip", "scStarPresetsTip", "flMakeClipTip"].map((k) => `Controls.${k}`).concat(["BatchRender.listHint", "ViralBot.manual.steps"]);
const COLOUR_SORT_INTRO = "ColourSort.csDesc";
/** --- templates --- The viral templates' words a clip and the Bot section show: the formats' copy, the modes' nouns and the looks. */
const VIRAL_TEMPLATE_PREFIXES = ["ViralBot.formats.", "ViralBot.things.", "ViralBot.looks.", "ViralBot.variants." /* --- templates --- (AI studio step 3) a variant's own name */, "ViralBot.ownHooks." /* --- templates --- (AI studio step 4) a binding's own hook */, "ViralBot.ownPayoffs." /* --- templates --- (AI studio step 4b) a binding's own payoff */, "ViralBot.crew." /* --- bot-templates --- the clarity lines of "Why this clip" */, "ViralBot.template" /* --- bot-templates --- the Template choice */, "ViralBot.simpleLook" /* --- bot-templates --- the Simple switch */];

/** Is this key one a visitor reads (docs/COPY-STYLE.md's scope)? */
function covered(key: string): boolean {
  if (SITE_NAMESPACES.includes(key.split(".")[0])) return true;
  if (/^(Privacy|Terms|Disclaimer|Account|Press)\.meta(Title|Description)$/.test(key)) return true; // --- seo --- the search snippets of the pages whose body text is legal copy
  if (DOWNLOAD_PREFIXES.some((p) => key === p || key.startsWith(p))) return true;
  if (VIRAL_TEMPLATE_PREFIXES.some((p) => key.startsWith(p))) return true; // --- templates ---
  if (MODE_PAGE_KEYS.has(key)) return true; // --- mode-page-words --- (C4) the studio's strings a mode page shows
  return SECTION_INTRO.test(key) || TIPS.includes(key) || RANGE_TIPS.has(key) || key === COLOUR_SORT_INTRO;
}

const FLAT: Record<Locale, Record<string, string>> = { en: flatten(en), pl: flatten(pl), es: flatten(es) };
/**
 * --- mode-page-words --- (Round two, C4) The studio's messages a mode page shows (src/app/[locale]/modes/[mode]/page.tsx), read
 * from the tables the page renders: its "How it plays" (MODE_INTROS), its first settings' names (MODE_FIRST_SETTINGS), with the
 * studio's tooltip wherever the page's own line (ModePage.setting.<mode>.<n>) is missing, as the page then shows the tip, and the
 * basics every page lists (starterSettings). So a studio string never reaches a site page unchecked. The looks' names live in
 * src/content/looks.ts (coveredStrings).
 */
const MODE_PAGE_KEYS: ReadonlySet<string> = new Set([
  ...Object.values(MODE_INTROS),
  ...Object.entries(MODE_FIRST_SETTINGS).flatMap(([mode, keys]) => keys.flatMap((key, i) => (typeof FLAT.en[modeSettingLineKey(mode as ModeId, i)] === "string" ? [key] : [key, `${key}Tip`]))),
  ...modePageModes().flatMap((mode) => starterSettings(mode).map((key) => `Controls.${key}`)),
]);
/**
 * --- unlimited-sizes --- (review fix) The tips that say a typed number goes past the slider's usual range (the usual-range
 * sentence of tests/wideSliders.test.ts), and the Wide sliders switch's and a value past the slider's notes on that range.
 */
const RANGE_TIPS: ReadonlySet<string> = new Set([...Object.keys(FLAT.en).filter((key) => FLAT.en[key].includes("a typed number goes past it")), "Unlimited.tip", "Uncap.beyondTip"]);

/** The covered strings of a locale, the gallery's names and descriptions included (as `Gallery:<id>.name` / `.description`). */
function coveredStrings(locale: Locale): [string, string][] {
  const out = Object.entries(FLAT[locale]).filter(([key]) => covered(key));
  for (const preset of GALLERY) {
    out.push([`Gallery:${preset.id}.name`, preset.name[locale]]);
    out.push([`Gallery:${preset.id}.description`, preset.description[locale]]);
  }
  // --- changelog --- the releases of src/content/changelog.json: `Changelog:<release id>.headline` and `Changelog:<release id>.<item>`
  for (const release of CHANGELOG) {
    out.push([`Changelog:${release.id}.headline`, release.headline[locale]]);
    release.items.forEach((item, i) => out.push([`Changelog:${release.id}.${i}`, item.text[locale]]));
  }
  // --- mode-page-words --- (C4) the names of the looks every mode page offers (Plain, the card's, the challenge's): `Looks:<kind>`
  for (const [kind, name] of Object.entries(LOOK_NAMES)) out.push([`Looks:${kind}`, name[locale]]);
  return out;
}

// The other creators' account names, built from parts so this file does not spell them (tests/landClaim.test.ts does the same).
const ACCOUNTS = [["gerald", "bounces"], ["odd", "playground"], ["project", ".jdm"], ["particles", "flow"], ["weapon", "ball", "arena"], ["ball", "thing", "sim"], ["loop", "mechanics"]].map((p) => p.join(""));

const BANNED_EN = ["Behind the simulation", "How the physics engine works", "What each mode does", "No rings", "Seeded and deterministic", "Find Simulation can", "endlessly", "hypnotic", "mesmerising", "mesmerizing", "seamless", "effortless", "dependable", "deterministic", "determinism", "integrator", "Runge", "sub-step"];
const BANNED_STEMS: Record<Locale, string[]> = {
  en: [],
  pl: ["hipnotyz", "nieskończenie", "deterministyczn", "integrator"],
  es: ["hipnótic", "hipnotiz", "interminable", "determinista", "determinístic", "integrador"],
};
const wholeWord = (phrase: string) => new RegExp(`(?<![\\p{L}\\d])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "iu");
// tests/siteStatic.test.ts's literal mode count
const HARD_CODED = /\b\d+\s+(unique |simulation |unikalnymi |únicos )?(modes|modos|trybów|trybami|tryby)\b/i;

/** Every offender of a rule over the covered strings of every locale, as "locale key: text". */
function offenders(rule: (text: string, key: string, locale: Locale) => boolean): string[] {
  const out: string[] = [];
  for (const locale of Object.keys(LOCALES) as Locale[]) for (const [key, text] of coveredStrings(locale)) if (rule(text, key, locale)) out.push(`${locale} ${key}: ${text.slice(0, 100)}`);
  return out;
}

/** The strings of a locale whose keys match. */
function matching(locale: Locale, re: RegExp): [string, string][] {
  return Object.entries(FLAT[locale]).filter(([key]) => re.test(key));
}

/** --- seo --- The namespaces whose metaTitle and metaDescription are a page's search snippet. */
const META_NAMESPACES = ["Layout", "SimulatorPage", "About", "TikTokBallVideos", "Billing", "Gallery", "Desktop", "Changelog" /* --- changelog --- */, "Privacy", "Terms", "Disclaimer", "Feedback", "Account", "Press", "Licences" /* --- legal-audit --- */];
/** A meta string as a search result shows it, the placeholders at their longest: 100 modes, the site name and domain, the two prices as Polish and Spanish write a dollar amount. */
const renderMeta = (text: string, locale: Locale) => String(new IntlMessageFormat(text, locale).format({ siteName: "JumpingBallsLive", siteDomain: "jumpingballslive.com", count: 100, monthly: "6,99 USD", yearly: "49 USD" }));

const sentences = (text: string) => (text.match(/[.!?](\s|$)/g) ?? []).length;
const length = (text: string) => [...text].length;

describe("copy style (docs/COPY-STYLE.md)", () => {
  it("covers the site namespaces, the download page, the section intros, the long tips and the gallery in every locale", () => {
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      const keys = coveredStrings(locale).map(([key]) => key);
      expect(keys.length, locale).toBeGreaterThan(600);
      for (const key of [...TIPS, COLOUR_SORT_INTRO, "SiteRedesign.hero.sub", "Desktop.intro", "DesktopAiFix.downloadModelNote", "Controls.sbDesc", "Desktop.update.available", "Desktop.update.ready" /* --- low-findings-2 --- */, "Changelog.title", "WhatsNew.body", `Changelog:${CHANGELOG[0].id}.headline`, `Changelog:${CHANGELOG[0].id}.0` /* --- changelog --- */]) expect(keys, `${locale} ${key}`).toContain(key);
      for (const key of RANGE_TIPS) expect(keys, `${locale} ${key}`).toContain(key); // --- unlimited-sizes --- (review fix)
      for (const key of ["ViralBot.formats.getOut.hook", "ViralBot.things.classic", "ViralBot.looks.simple.line"]) expect(keys, `${locale} ${key}`).toContain(key); // --- templates ---
      // --- mode-page-words --- (C4) every studio string a mode page shows, among them the intros outside Controls.*Desc, and the looks' names
      expect(MODE_PAGE_KEYS.size, locale).toBeGreaterThan(150);
      for (const key of MODE_PAGE_KEYS) expect(keys, `${locale} ${key}`).toContain(key);
      for (const key of ["WaveTank.desc", "PerfectFit.desc", "Controls.pwLayout", "WaveTank.wtPreset", "Controls.theme", "Controls.ballColor", "Looks:plain", "Looks:card", "Looks:daily"]) expect(keys, `${locale} ${key}`).toContain(key);
    }
  });

  it("uses no dash as punctuation: no em-dash, and a spaced en-dash only as the title separator", () => {
    expect(offenders((text) => text.includes("—"))).toEqual([]);
    expect(offenders((text, key) => text.includes(" – ") && !/metaTitle$|PageTitle$/.test(key))).toEqual([]);
  });

  it("uses no semicolons", () => {
    expect(offenders((text) => text.includes(";"))).toEqual([]);
  });

  it("uses no parentheses in running copy (strings of 80 characters or more)", () => {
    expect(offenders((text) => length(text) >= 80 && /[()]/.test(text))).toEqual([]);
  });

  it("never names another creator's account", () => {
    expect(offenders((text) => ACCOUNTS.some((name) => text.toLowerCase().includes(name)))).toEqual([]);
  });

  it("does not lecture: no engine talk, no filler adjectives, in any language", () => {
    expect(offenders((text) => BANNED_EN.some((phrase) => wholeWord(phrase).test(text)))).toEqual([]);
    expect(offenders((text, _key, locale) => BANNED_STEMS[locale].some((stem) => text.toLowerCase().includes(stem)))).toEqual([]);
  });

  it("writes {siteName} rather than the site name, and {count} rather than a number of modes", () => {
    expect(offenders((text) => text.includes("JumpingBallsLive"))).toEqual([]);
    expect(offenders((text) => HARD_CODED.test(text))).toEqual([]);
  });

  it("keeps every mode card's one-liner within 60 to 110 characters in English and 140 in Polish and Spanish", () => {
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      const modes = (LOCALES[locale] as { Modes: Record<string, { description?: string }> }).Modes;
      for (const id of MODE_CARD_ORDER) {
        const description = modes[id]?.description ?? "";
        expect(length(description), `${locale} ${id}`).toBeLessThanOrEqual(locale === "en" ? 110 : 140);
        expect(length(description), `${locale} ${id}`).toBeGreaterThanOrEqual(locale === "en" ? 60 : 40);
      }
    }
  });

  // The bound above is what keeps the rows tidy: a row itself never clamps the one-liner, so a phone still shows it whole
  // (the smoke test measures every row at 390 and 640 px).
  // (--- plate-redesign --- The wall and the picker are ruled rows now, not poster cards: both rows' one-liners, and the classes they wear.)
  it("never clamps a mode card's one-liner on the poster card", () => {
    const wall = fs.readFileSync(path.join(__dirname, "..", "src", "components", "site", "ModesOverview.tsx"), "utf8");
    const css = fs.readFileSync(path.join(__dirname, "..", "src", "app", "globals.css"), "utf8");
    const rows = [...wall.matchAll(/<p className="([\w-]+)" data-poster-description="">/g)].map((m) => m[1]);
    expect(rows).toEqual(["picker-row-text", "wall-row-text"]);
    for (const row of rows) {
      const description = new RegExp(`\\.${row} \\{[^}]*\\}`).exec(css)?.[0] ?? "";
      expect(description).not.toBe("");
      expect(description).not.toMatch(/line-clamp|truncate|overflow-hidden|max-h-/);
    }
  });

  // --- mode-page-words --- (Round two, C3) What a mode page says each first setting does is its own line (ModePage.setting.<mode>.<n>,
  // n from 1 in MODE_FIRST_SETTINGS order), never the studio's tooltip with its slider range and seed: one line per setting, one
  // sentence within 110 characters in English and 140 in Polish and Spanish. Every page of the wall has its lines (C3 the first 25,
  // C4 the rest), so no page falls back to the studio's tooltip. (C-g1 review) Nor a memory ceiling, in the tips' own phrasings
  // ("A run builds at most 5,000"), and each line reads on the page exactly as written: the page formats it as an ICU message.
  it("gives every first setting a mode page lists one line: one sentence of what the viewer sees, within 110 characters in English and 140 in Polish and Spanish", () => {
    const STUDIO_TALK = /slider|typed number|\bseed|Find Simulation|suwak|wpisan|ziarn|Znajdź symulację|deslizador|semilla|Buscar simulación|builds at most|holds at most|\bmemory\b|buduje najwyżej|mieści najwyżej|pamię|crea como mucho|admite como mucho|tiene como mucho|memoria/i;
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      const lines = (LOCALES[locale] as { ModePage: { setting: Record<string, Record<string, string>> } }).ModePage.setting;
      for (const [mode, byNumber] of Object.entries(lines)) {
        const settings = MODE_FIRST_SETTINGS[mode as ModeId] ?? [];
        expect([locale, mode, Object.keys(byNumber)]).toEqual([locale, mode, settings.map((_, i) => String(i + 1))]);
        for (const [n, text] of Object.entries(byNumber)) {
          expect(length(text), `${locale} ${mode}.${n}: ${text}`).toBeLessThanOrEqual(locale === "en" ? 110 : 140);
          expect(sentences(text), `${locale} ${mode}.${n}: ${text}`).toBe(1);
          expect(text, `${locale} ${mode}.${n}`).toMatch(/\.$/);
          expect(text, `${locale} ${mode}.${n}`).not.toMatch(STUDIO_TALK);
          expect(String(new IntlMessageFormat(text, locale).format()), `${locale} ${mode}.${n}`).toBe(text); // --- mode-page-words --- (C-g1 review)
        }
      }
      const first = modePageModes().slice(0, 25);
      expect(first.length).toBe(25);
      for (const mode of first) expect([locale, mode, Object.keys(lines[mode] ?? {}).length]).toEqual([locale, mode, (MODE_FIRST_SETTINGS[mode] ?? []).length]);
      // --- mode-page-words --- (C4) and the rest of the wall: every mode with first settings has a line for each
      for (const mode of modePageModes()) expect([locale, mode, Object.keys(lines[mode] ?? {}).length]).toEqual([locale, mode, (MODE_FIRST_SETTINGS[mode] ?? []).length]);
      expect(Object.keys(lines).sort()).toEqual(Object.keys(MODE_FIRST_SETTINGS).sort());
    }
  });

  it("keeps the simulator's section intros and long tips within their budgets", () => {
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      const max = (en: number, other: number) => (locale === "en" ? en : other);
      const intros = [...matching(locale, SECTION_INTRO), [COLOUR_SORT_INTRO, FLAT[locale][COLOUR_SORT_INTRO]] as [string, string]];
      expect(intros.length, locale).toBeGreaterThan(50);
      for (const [key, text] of intros) expect(length(text), `${locale} ${key}`).toBeLessThanOrEqual(max(220, 280));
      for (const key of TIPS) expect(length(FLAT[locale][key] ?? ""), `${locale} ${key}`).toBeLessThanOrEqual(max(300, 380));
      for (const key of TIPS) expect(length(FLAT[locale][key] ?? ""), `${locale} ${key}`).toBeGreaterThan(40);
      for (const key of RANGE_TIPS) expect(length(FLAT[locale][key] ?? ""), `${locale} ${key}`).toBeLessThanOrEqual(max(300, 380)); // --- unlimited-sizes --- (review fix)
    }
  });

  it("keeps tips, help answers, FAQ answers, How it works steps and meta descriptions short", () => {
    for (const [key, text] of matching("en", /^Editorial\.tip[A-Za-z]+Body$/)) expect(length(text), key).toBeLessThanOrEqual(160);
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      for (const [key, text] of [...matching(locale, /^Editorial\.trouble[A-Za-z]+A$/), ...matching(locale, /^FAQ\.q\d+\.answer$/)]) {
        if (locale === "en") expect(length(text), key).toBeLessThanOrEqual(200);
        expect(sentences(text), `${locale} ${key}: ${text}`).toBeLessThanOrEqual(3);
      }
    }
    for (const [key, text] of matching("en", /^HowItWorks\.step\d+\.description$/)) expect(length(text), key).toBeLessThanOrEqual(110);
    // --- seo --- every page's search snippet, as rendered: 70 to 160 characters (a search result shows about 160). Press has one once its page exists.
    const metas = META_NAMESPACES.filter((ns) => typeof FLAT.en[`${ns}.metaDescription`] === "string").map((ns) => `${ns}.metaDescription`);
    expect(metas.length).toBeGreaterThanOrEqual(META_NAMESPACES.length - 1);
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      for (const key of metas) {
        expect(typeof FLAT[locale][key], `${locale} ${key}`).toBe("string");
        expect(length(renderMeta(FLAT[locale][key], locale)), `${locale} ${key}: ${renderMeta(FLAT[locale][key], locale)}`).toBeLessThanOrEqual(160);
        expect(length(renderMeta(FLAT[locale][key], locale)), `${locale} ${key}: ${renderMeta(FLAT[locale][key], locale)}`).toBeGreaterThanOrEqual(70);
      }
    }
  });

  it("keeps every page title within 60 characters as rendered, the site name and its separator included", () => {
    // --- seo --- Google cuts a title at about 60 characters. " – JumpingBallsLive" is 19 of them (the separator is 3 and the name 16), which leaves a headline of 41.
    const titles = META_NAMESPACES.filter((ns) => typeof FLAT.en[`${ns}.metaTitle`] === "string").map((ns) => `${ns}.metaTitle`);
    expect(titles.length).toBeGreaterThanOrEqual(META_NAMESPACES.length - 1);
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      for (const key of titles) {
        const rendered = renderMeta(FLAT[locale][key], locale);
        expect(length(rendered), `${locale} ${key}: ${rendered}`).toBeLessThanOrEqual(60);
        expect(length(rendered), `${locale} ${key}: ${rendered}`).toBeGreaterThanOrEqual(10);
        expect(rendered, `${locale} ${key}`).not.toMatch(/[{}]/);
      }
    }
  });

  it("leaves the studio guide four tips and the troubleshooting rows: no physics block, no mode list", () => {
    const EDITORIAL = ["tipsBadge", "tipsTitle", "tipFindSimulationTitle", "tipFindSimulationBody", "tipTextHooksTitle", "tipTextHooksBody", "tipClipLengthTitle", "tipClipLengthBody", "tipSpeedTitle", "tipSpeedBody", "troubleBadge", "troubleTitle", "troubleExportQ", "troubleExportA", "troubleAudioQ", "troubleAudioA", "troubleSpeedQ", "troubleSpeedA", "troubleSettingsQ", "troubleSettingsA", "troubleMidiQ", "troubleMidiA", "troubleStuckQ", "troubleStuckA"];
    for (const [locale, catalog] of Object.entries(LOCALES)) expect([locale, Object.keys((catalog as { Editorial: object }).Editorial)]).toEqual([locale, EDITORIAL]);
  });

  it("asks nine FAQ questions, the same in every language and in the FAQPage data", () => {
    const nine = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9"];
    expect([...FAQ_KEYS]).toEqual(nine);
    for (const [locale, catalog] of Object.entries(LOCALES)) {
      const faq = (catalog as { FAQ: Record<string, Record<string, string>> }).FAQ;
      expect([locale, Object.keys(faq)]).toEqual([locale, nine]);
      for (const q of nine) expect([locale, q, Object.keys(faq[q]).sort()]).toEqual([locale, q, ["answer", "question"]]);
    }
  });

  it("gives every mode one name and one description, and nothing else under Modes", () => {
    const expected = ["previewAlt", ...MODE_CARD_ORDER.flatMap((id) => [`${id}.name`, `${id}.description`])].sort();
    for (const [locale, catalog] of Object.entries(LOCALES)) expect([locale, Object.keys(flatten((catalog as { Modes: object }).Modes)).sort()]).toEqual([locale, expected]);
  });

  it("covers the same keys in English, Polish and Spanish", () => {
    const keys = (locale: Locale) => coveredStrings(locale).map(([key]) => key).sort();
    expect(keys("pl")).toEqual(keys("en"));
    expect(keys("es")).toEqual(keys("en"));
  });

  // --- tone-sweep --- (round five, M1.1) Words a mode draws on a clip are plain text: no emoji (an emoji is drawn in the
  // system's font, so the same seed gives another picture on another machine) and none of the titles the tone sweep took out
  // (another creator's clip title, a sound shouted as a word), in every mode's canvas keys and in the four renderers' English
  // fallback labels, which draw wherever a renderer has no page labels. Uncap.canvasSpeed is not a mode's word: it is the
  // uncapped speed readout every mode shares, and its icon waits with the renderers' trophy (round five, Later 16).
  it("draws plain words on a clip: no emoji and none of the removed titles in the modes' canvas keys", () => {
    const EMOJI = /\p{Extended_Pictographic}/u;
    const REMOVED: Record<Locale, string[]> = { en: ["PEW", "WEB DOMINION"], pl: ["PEW", "WŁADZA SIECI"], es: ["PEW", "DOMINIO DE LA RED"] };
    const canvasKeys = (locale: Locale) => Object.entries(FLAT[locale]).filter(([key]) => /\.canvas[A-Z]/.test(key) && key !== "Uncap.canvasSpeed"); // (M1 review: that one key, not its namespace)
    for (const locale of Object.keys(LOCALES) as Locale[]) {
      const keys = canvasKeys(locale);
      expect(keys.length, locale).toBeGreaterThan(300);
      expect(keys.filter(([, text]) => EMOJI.test(text)).map(([key, text]) => `${locale} ${key}: ${text}`)).toEqual([]);
      expect(keys.filter(([, text]) => REMOVED[locale].some((title) => wholeWord(title).test(text))).map(([key, text]) => `${locale} ${key}: ${text}`)).toEqual([]);
    }
    // (a label that is a function is drawn with numbers filled in: 3 of 12)
    const drawn = (label: unknown) => (typeof label === "function" ? String((label as (...args: unknown[]) => unknown)(3, 12)) : String(label));
    const fallbacks = [...Object.values(DEFAULT_VORTEX_LABELS), ...Object.values(DEFAULT_MAZE_LABELS), ...Object.values(DEFAULT_POWER_LAYERS_LABELS.rules), ...Object.values(DEFAULT_STRING_BATTLE_LABELS)].map(drawn);
    expect(fallbacks.length).toBeGreaterThan(30);
    expect(fallbacks.filter((text) => EMOJI.test(text) || REMOVED.en.some((title) => wholeWord(title).test(text)))).toEqual([]);
  });

  it("keeps the hero's mode-count phrases the smoke suite reads", () => {
    expect(en.SiteRedesign.hero.sub).toContain("one of {count} modes");
    expect(pl.SiteRedesign.hero.sub).toContain("z {count} trybów");
    expect(es.SiteRedesign.hero.sub).toContain("uno de los {count} modos");
  });
});
