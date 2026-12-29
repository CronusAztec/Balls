import { describe, expect, it } from "vitest";
import { HOUSE_LOOK_FIELDS, clipAtDoor, doorLook, planAtDoor, startAtDoor } from "@/lib/bot/clipDoor";
import { drain, endHoldsSec, planTemplateSteps, type ClipPlan } from "@/lib/bot/planner";
import { readyTemplates, templatePlayOf } from "@/lib/bot/templates";
import { clipFindTarget, pageFindSec } from "@/lib/clipPacing";
import { HOUSE_THEME_ID } from "@/lib/clipLook";
import { runSync } from "@/lib/insights/score";
import { startSettings, spectrumStart } from "@/lib/studioLooks";
import { applyTheme, isThemeIntact, lookOf, THEME_LOOK_KEYS } from "@/lib/themes";
import { settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { editCaption, headPart, parseCaptions, serializeCaptions, type Caption } from "@/lib/captions";
import { beginHead, emptyHead, endHead, handCounter, handVerdict, type HeadFrame } from "@/lib/recording/headBlock";
import { handCaptions } from "@/components/simulator/captionsRenderer";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import type { BotCopy } from "@/lib/bot/copy";

/*
 * --- plate-redesign --- The studio's door for planned clips (lib/bot/clipDoor.ts): Make me a clip and the Clip planner open a clip in the
 * house look, with the plan's own run, length and words. The planner's output is not this file's to say: the bot's digests and
 * the crew's corpus pin it.
 */

const COPY = { en: en.ViralBot, pl: pl.ViralBot, es: es.ViralBot } as unknown as Record<"en" | "pl" | "es", BotCopy>;
const WORLD = { width: 800, height: 450 };
const TEMPLATES = readyTemplates("all").map((t) => t.id);

const plans = new Map<string, ClipPlan>();
function planOf(id: string, locale: "en" | "pl" | "es" = "en"): ClipPlan {
  const key = `${id}/${locale}`;
  const made = plans.get(key);
  if (made) return made;
  const platforms = templatePlayOf(id)!.platforms;
  const plan = drain(planTemplateSteps(id, 7, platforms.includes("tiktok") ? "tiktok" : platforms[0], { copy: COPY[locale], locale, world: WORLD, ending: "resolved" }));
  plans.set(key, plan);
  return plan;
}

/** A page in the look `themeId` names. */
const pageIn = (themeId: string, mode: SimulatorSettings["mode"] = "classic") => ({ settings: applyTheme(startSettings(mode), themeId) });

describe("the look a clip goes on the page in", () => {
  it("is the house look on a page in it and on one whose look nobody chose, else the look its visitor chose", () => {
    expect(doorLook()).toBe("house");
    expect(doorLook(pageIn(HOUSE_THEME_ID))).toBe("house");
    expect(doorLook({ settings: spectrumStart("classic") })).toBe("house"); // (an old link's page: nobody chose it)
    expect(doorLook({ settings: spectrumStart("classic"), plainChosen: true })).toBe("plain");
    expect(doorLook(pageIn("ocean"))).toBe("theme");
  });

  it("a start clip keeps the visitor's look too, and is the start look on any other page", () => {
    const start = startSettings("lines");
    expect(startAtDoor(start, pageIn(HOUSE_THEME_ID))).toBe(start);
    expect(startAtDoor(start)).toBe(start);
    const ocean = startAtDoor(start, pageIn("ocean"));
    expect(ocean.themeId).toBe("ocean");
    expect(isThemeIntact(ocean)).toBe(true);
    expect(lookOf(startAtDoor(start, { settings: spectrumStart("classic"), plainChosen: true }))).toEqual(lookOf(spectrumStart("lines")));
  });
});

describe("every template's clip in the house look", () => {
  it.each(TEMPLATES)("%s: flat, with the plan's words in the head block and the plan's own run", (id) => {
    const plan = planOf(id);
    const before = JSON.stringify(plan);
    const s = clipAtDoor(plan, pageIn(HOUSE_THEME_ID));
    // the look: the house's colours and effects, the question on, nothing written over the picture
    expect(isThemeIntact(s)).toBe(true);
    expect(s.themeId).toBe(HOUSE_THEME_ID);
    expect(s.clipHook).toBe(true);
    expect(s.loopHudTitle).toBe(plan.hook);
    expect([s.topText, s.bottomText]).toEqual(["", ""]);
    expect(s.captions).toHaveLength(plan.settings.captions.length);
    for (const c of s.captions) expect(headPart(c)).not.toBeNull();
    expect(s.captions.map(({ text, start, end }) => ({ text, start, end }))).toEqual(plan.settings.captions.map(({ text, start, end }) => ({ text, start, end })));
    // the rest is the plan's, field by field
    const mine = new Set<string>([...HOUSE_LOOK_FIELDS, ...THEME_LOOK_KEYS, "captions", "clipHook", "loopHudTitle", "loopHudSubtitle", "topText", "bottomText"]);
    for (const key of Object.keys(plan.settings) as (keyof SimulatorSettings)[]) if (!mine.has(key)) expect({ [key]: s[key] }).toEqual({ [key]: plan.settings[key] });
    // the run, its end hold and the Find target are the plan's
    // (the track's `banners` are what the mode writes over the picture itself, which the house look never draws: not the run)
    const run = (settings: SimulatorSettings) => {
      const facts = runSync(settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      return { ...facts, action: { ...facts.action, banners: null } };
    };
    expect(run(s)).toEqual(run(plan.settings));
    expect(endHoldsSec(s)).toBe(endHoldsSec(plan.settings));
    expect(pageFindSec(s, clipFindTarget(plan.settings, plan.timing.clipSec))).toBe(clipFindTarget(plan.settings, plan.timing.clipSec).sec);
    // and the plan is untouched
    expect(JSON.stringify(plan)).toBe(before);
  }, 60_000);

  it.each(["pl", "es"] as const)("the %s hooks fit the head block's line whole", (locale) => {
    for (const id of ["get-out-classic", "who-wins-ctf", "who-wins-battle", "who-wins-string-battle", "on-the-beat-collide", "fill-grow"]) {
      const plan = planOf(id, locale);
      expect(clipAtDoor(plan).loopHudTitle).toBe(plan.hook);
    }
  });

  it("the bot look's series label is the quiet line over the hook", () => {
    const plan = planOf("get-out-classic");
    const s = clipAtDoor({ ...plan, settings: { ...plan.settings, topText: "Escape or not #12" } });
    expect([s.topText, s.loopHudSubtitle]).toEqual(["", "Escape or not #12"]);
  });
});

describe("a clip on a page whose visitor chose a look", () => {
  it("keeps the theme, with the plan's captions as planned", () => {
    const plan = planOf("get-out-classic");
    for (const theme of ["neon", "pastel", "mono"]) {
      const s = clipAtDoor(plan, pageIn(theme));
      expect(s.themeId).toBe(theme);
      expect(isThemeIntact(s)).toBe(true);
      expect(s.captions).toEqual(plan.settings.captions);
      expect([s.clipHook, s.loopHudTitle]).toEqual([plan.settings.clipHook, plan.settings.loopHudTitle]);
    }
    const plain = clipAtDoor(plan, { settings: spectrumStart("classic"), plainChosen: true });
    expect(plain.themeId).toBe("");
    expect(plain.captions).toEqual(plan.settings.captions);
  });
});

describe("links", () => {
  it("the link of an opened clip opens it as it stands; the plan's own link opens the plan as planned", () => {
    const plan = planOf("get-out-classic");
    const s = clipAtDoor(plan);
    const read = settingsFromSearchParams(settingsToSearchParams(s));
    expect(read.captions).toEqual(s.captions);
    expect([read.themeId, read.clipHook, read.loopHudTitle]).toEqual([s.themeId, true, plan.hook]);
    const planned = settingsFromSearchParams(new URL(plan.shareUrl).searchParams);
    expect(planned.captions).toEqual(plan.settings.captions);
    expect(planned.captions.some((c) => "head" in c)).toBe(false);
    expect(planned.themeId).toBe(plan.settings.themeId);
    // (the file the panel renders names the link that opens it)
    const made = planAtDoor(plan);
    expect(settingsFromSearchParams(new URL(made.shareUrl).searchParams).themeId).toBe(HOUSE_THEME_ID);
    expect(new URL(made.shareUrl).searchParams.get("seed")).toBe(new URL(plan.shareUrl).searchParams.get("seed"));
  });

  it("an old link's captions read and write as they did", () => {
    const old = "q*t*0*0*p*1.3*ffffff*000000*Will it escape?*YES!,cd*b*0*0*p*1.2*ffffff*000000,tx*b*2.5*0*f*1*ffffff**Out!";
    const read = parseCaptions(old);
    expect(read.every((c) => !("head" in c))).toBe(true);
    expect(serializeCaptions(read)).toBe(old);
    const marked = read.map((c) => ({ ...c, head: true as const }));
    expect(serializeCaptions(marked).split(",").every((part) => part.split("*").length === 11 && part.endsWith("*h"))).toBe(true);
    expect(parseCaptions(serializeCaptions(marked))).toEqual(marked);
  });

  it("a caption moved or restyled by hand is drawn where it was put; new words or times stay the head block's", () => {
    const c = clipAtDoor(planOf("get-out-classic")).captions[0];
    expect(editCaption(c, { text: "Can it?" }).head).toBe(true);
    expect(editCaption(c, { end: 4 }).head).toBe(true);
    for (const patch of [{ position: "bottom" }, { animation: "fade" }, { type: "question" }, { style: { ...c.style, size: 2 } }] as Partial<Caption>[]) expect("head" in editCaption(c, patch)).toBe(false);
  });
});

describe("the words in the head block", () => {
  const frame = (fill: () => void): HeadFrame => {
    const f = beginHead(emptyHead(), undefined, "en");
    fill();
    endHead();
    return f;
  };
  const none = { count: "", end: "", endIn: 0, asks: false };

  it("the closing words are the verdict from their start, never before", () => {
    expect(frame(() => handCaptions({ ...none, end: "FREE!" })).verdict).toBeNull();
    expect(frame(() => handCaptions({ ...none, end: "FREE!", endIn: 0.5 })).verdict).toMatchObject({ text: "Free.", alpha: 0.5 });
  });

  it("a mode's verdict says them with its own result, before their start too, and keeps a side's name", () => {
    const own = frame(() => {
      handVerdict("ESCAPED!", { value: "27.5", unit: "s", label: "3 rings in" }, undefined, 0.2);
      handCaptions({ ...none, end: "Out!", endIn: 1 });
    });
    expect(own.verdict).toMatchObject({ text: "Out.", alpha: 1 });
    expect(own.counter).toMatchObject({ value: "27.5", unit: "s" });
    expect(frame(() => { handVerdict("ESCAPED!"); handCaptions({ ...none, end: "Out!" }); }).verdict?.text).toBe("Out.");
    expect(frame(() => { handVerdict("Amber wins!", "", "#ff5a36"); handCaptions({ ...none, end: "There it is.", endIn: 1 }); }).verdict?.text).toBe("Amber wins.");
  });

  it("a question left open stands until the mode answers it, beside the running count", () => {
    const asked = frame(() => { handCounter({ value: "2", unit: "/ 3" }); handCaptions({ ...none, end: "Did it make it?", endIn: 1, asks: true, count: "1/3" }); });
    expect(asked.verdict?.text).toBe("Did it make it?");
    expect(asked.counter).toMatchObject({ value: "2", unit: "/ 3" });
    expect(frame(() => { handVerdict("ESCAPED!"); handCaptions({ ...none, end: "Did it make it?", endIn: 1, asks: true }); }).verdict?.text).toBe("Escaped.");
  });

  it("outside the house look nothing is handed over", () => {
    expect(() => handCaptions({ ...none, end: "Out!", endIn: 1 })).not.toThrow();
  });
});
