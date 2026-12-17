import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import type { BotCopy, BotLocale } from "@/lib/bot/copy";
import { planTemplate, type ClipPlan } from "@/lib/bot/planner";
import { readyTemplates } from "@/lib/bot/templates";

/*
 * --- plain-planned-words --- What this file is for: the words the planner draws on a clip and writes into its post are plain
 * text (round five, M2.1). A verdict reads "ESCAPED!", a counter "[n]/[total]", a closing question "Did it make it?". An emoji
 * is drawn in the system's own font, so the same seed drew another picture on another machine, and a pointing hand under a
 * question asks nothing the question does not. Held here, in en, pl and es:
 *  - no leaf under ViralBot (messages/*.json) holds an emoji, however it is spelt (EMOJI below, tried on both sides first);
 *  - none starts or ends with a space or holds two in a row, which is what an emoji taken out of a line leaves behind;
 *  - the lines the round's plan names read as it says, and the counters keep their placeholders;
 *  - a clip planned from every ready template, in both endings and both looks, carries none in its captions, its hook, its
 *    payoff or its post: the planner adds none of its own to the copy.
 * Team emblems (lib/teams.ts), the Loop style's words (lib/publish/loopCaption.ts) and the renderers' own labels belong to
 * other features and are not read here.
 */

// --- plain-planned-words ---
type Locale = "en" | "pl" | "es";
const LOCALES: readonly Locale[] = ["en", "pl", "es"];
const COPY: Record<BotLocale, BotCopy> = { en: en.ViralBot as BotCopy, pl: pl.ViralBot as BotCopy, es: es.ViralBot as BotCopy };

/**
 * An emoji, however it is spelt: a pictograph (\p{Extended_Pictographic}: 🔓, a bare ⏱ or ❤, and the few marks that property
 * counts in, © and ↗ among them, none of which belongs in the planner's words either), the selector that asks for the picture
 * form (U+FE0F), the joiner that builds one picture of several (U+200D), a keycap's ring (U+20E3), a flag's two letters
 * (U+1F1E6 to U+1F1FF), a skin tone (U+1F3FB to U+1F3FF) and a flag's tag letters (U+E0020 to U+E007F).
 */
const EMOJI = /\p{Extended_Pictographic}|\uFE0F|\u200D|\u20E3|[\u{1F1E6}-\u{1F1FF}]|[\u{1F3FB}-\u{1F3FF}]|[\u{E0020}-\u{E007F}]/u;

/** Every string under a node with its dotted key (a list's items as `key.0`, `key.1`). */
function leaves(node: unknown, prefix: string, out: [string, string][] = []): [string, string][] {
  if (typeof node === "string") out.push([prefix, node]);
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) leaves(v, `${prefix}.${k}`, out);
  return out;
}
const VIRAL_BOT: Record<Locale, [string, string][]> = { en: leaves(en.ViralBot, "ViralBot"), pl: leaves(pl.ViralBot, "ViralBot"), es: leaves(es.ViralBot, "ViralBot") };
const at = (locale: Locale, key: string) => VIRAL_BOT[locale].find(([k]) => k === `ViralBot.${key}`)?.[1];

describe("the planner's words are plain text (--- plain-planned-words ---)", () => {
  it("knows an emoji when it sees one, and leaves letters, marks and placeholders alone", () => {
    // the forms the planner's lines held: a pictograph after the words, a bare clock, a heart and a picture with their selector
    for (const text of ["ESCAPED! 🔓", "Did it make it? 👇", "🧱 [n]/[total]", "⏱ [time]", "{lives} × ❤️ na każdego.", "The full picture. 🖼️", "{winner} wins! 🏆"]) expect([text, EMOJI.test(text)]).toEqual([text, true]);
    // and the forms it never held: a keycap, a bare keycap ring, a flag, a skin tone, a joined picture, a bare selector or joiner, tag letters
    for (const text of ["1\uFE0F\u20E3", "3\u20E3", "\u{1F1F5}\u{1F1F1}", "\u{1F44D}\u{1F3FD}", "\u{1F469}\u200D\u{1F680}", "a\uFE0F", "a\u200Db", "\u{1F3F4}\u{E0067}\u{E0062}\u{E007F}"]) expect([text, EMOJI.test(text)]).toEqual([text, true]);
    // plain words in three languages, with their marks, numbers, placeholders and hashtags
    for (const text of ["ESCAPED!", "[n]/[total]", "[time]", "[pct]", "{winner} wins!", "¿{a} o {b}? Elige bando.", "¡{count}!", "Życia każdej: {lives}. Przetnij nić, zabierz życie.", "x2 x4 x8… until it breaks.", "Double KO – the last two fell together!", "{series} · Day {episode}", "#ringescape #1 *", "1. Open Instagram and tap + → Reel."])
      expect([text, EMOJI.test(text)]).toEqual([text, false]);
  });

  it("has leaves to read in every language, the same ones", () => {
    for (const locale of LOCALES) expect([locale, VIRAL_BOT[locale].length > 500, VIRAL_BOT[locale].map(([k]) => k)]).toEqual([locale, true, VIRAL_BOT.en.map(([k]) => k)]);
  });

  it("holds no emoji in any leaf under ViralBot, in en, pl and es", () => {
    const held = LOCALES.flatMap((locale) => VIRAL_BOT[locale].filter(([, text]) => EMOJI.test(text)).map(([key, text]) => `${locale} ${key}: ${text}`));
    expect(held).toEqual([]);
  });

  it("leaves no space behind: no leaf starts or ends with one or holds two in a row", () => {
    const loose = LOCALES.flatMap((locale) => VIRAL_BOT[locale].filter(([, text]) => text !== text.trim() || /\s{2}/u.test(text)).map(([key, text]) => `${locale} ${key}: ${JSON.stringify(text)}`));
    expect(loose).toEqual([]);
  });

  it("reads as the plan says: a verdict, the counters, a closing question and the post's question", () => {
    expect([at("en", "recipes.ringEscape.payoff"), at("en", "recipes.ringEscape.cliffQuestion"), at("en", "recipes.ringEscape.cliffPostQuestion")]).toEqual(["ESCAPED!", "Did it make it?", "Escape or not?"]);
    // the post's question asks and stops: it promised an answer "before the answer drops", which the tool cannot pin
    expect([at("pl", "recipes.ringEscape.cliffPostQuestion"), at("es", "recipes.ringEscape.cliffPostQuestion")]).toEqual(["Ucieknie czy nie?", "¿Escapa o no?"]);
    // a counter is its numbers alone, the same in every language (lib/captions.ts fills them in)
    for (const locale of LOCALES) expect([locale, at(locale, "countdown.walls"), at(locale, "countdown.timer"), at(locale, "countdown.percent")]).toEqual([locale, "[n]/[total]", "[time]", "[pct]"]);
    // Polish counted the lives with a heart: it names them in words now, each ball's ("każdej", as en "each" and es "cada una"), in a
    // form every number takes and in at most seven words, the hook's ceiling (crew G5)
    expect(at("pl", "recipes.stringBattle.hook")).toBe("Życia każdej: {lives}. Przetnij nić, zabierz życie.");
    // a verdict closes with its mark where the emoji stood for it: Power Layers' as its own banner reads (Simulator.canvasPlFreedom)
    const banner = { en: en.Simulator.canvasPlFreedom, pl: pl.Simulator.canvasPlFreedom, es: es.Simulator.canvasPlFreedom };
    for (const locale of LOCALES) expect([locale, at(locale, "recipes.powerLayers.payoff"), banner[locale]]).toEqual([locale, { en: "FREEDOM!", pl: "WOLNOŚĆ!", es: "¡LIBERTAD!" }[locale], { en: "FREEDOM!", pl: "WOLNOŚĆ!", es: "¡LIBERTAD!" }[locale]]);
  });

  it("plans clips whose captions, hook, payoff and post hold none: every ready template, both endings, both looks, three languages", () => {
    const templates = readyTemplates("all");
    expect(templates.length).toBeGreaterThanOrEqual(40);
    const wordsOf = (plan: ClipPlan) => [plan.hook, plan.payoff.text, plan.post.caption, plan.post.question, plan.post.keywords, plan.post.note, ...plan.post.hashtags, plan.settings.topText, plan.settings.bottomText, ...plan.settings.captions.flatMap((c) => [c.text, c.answer])];
    const held: string[] = [];
    let plans = 0;
    let payoffs = 0;
    let questions = 0;
    let counters = 0;
    for (const locale of LOCALES) {
      for (const template of templates) {
        for (const ending of ["resolved", "cliffhanger"] as const) {
          for (const look of ["simple", "bot"] as const) {
            // (no seed search: the words are the copy's whatever the seed, and the search is tests/botTemplates.test.ts's)
            const plan = planTemplate(template.id, 1, "reels", { copy: COPY[locale], locale, ending, look, search: false, episode: 3, index: 1 });
            plans++;
            payoffs += plan.captionRoles.includes("payoff") ? 1 : 0;
            questions += plan.captionRoles.includes("question") ? 1 : 0;
            counters += plan.captionRoles.includes("countdown") ? 1 : 0;
            for (const text of wordsOf(plan)) if (typeof text === "string" && EMOJI.test(text)) held.push(`${locale} ${template.id} ${ending} ${look}: ${text}`);
          }
        }
      }
    }
    expect(held).toEqual([]);
    // (the clips read did draw a payoff, a closing question and a counter caption: the three kinds of line the emoji stood in)
    expect([plans, payoffs > 0, questions > 0, counters > 0]).toEqual([LOCALES.length * templates.length * 4, true, true, true]);
  });
});
// --- end plain-planned-words ---
