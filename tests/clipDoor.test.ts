import { describe, expect, it } from "vitest";
import { HOUSE_LOOK_FIELDS, clipAtDoor, doorLook, isPlannerLook, planAtDoor, startAtDoor } from "@/lib/bot/clipDoor";
import { drain, endHoldsSec, planTemplateSteps, type ClipPlan } from "@/lib/bot/planner";
import { readyTemplates, templatePlayOf } from "@/lib/bot/templates";
import { clipFindTarget, pageFindSec } from "@/lib/clipPacing";
import { HOUSE_THEME_ID } from "@/lib/clipLook";
import { runSync } from "@/lib/insights/score";
import { startSettings, spectrumStart } from "@/lib/studioLooks";
import { applyTheme, isThemeIntact, lookOf, THEME_LOOK_KEYS } from "@/lib/themes";
import { settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { captionCarryOver, defaultCaption, editCaption, headPart, parseCaptions, serializeCaptions, type Caption, type CaptionEngineView } from "@/lib/captions";
import { beginHead, emptyHead, endHead, handCounter, handHook, handVerdict, type HeadFrame } from "@/lib/recording/headBlock";
import { CaptionLayer, handCaptions, type CaptionView } from "@/components/simulator/captionsRenderer";
import { CLIP } from "@/lib/clipLook";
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

/** What the head block says of a clip's captions `sec` seconds into its run, in or out of the house look. */
function saidAt(s: SimulatorSettings, sec: number, house = true) {
  const layer = new CaptionLayer();
  const drawn: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (own, key) => own[key] ?? (key === "measureText" ? (text: string) => ({ width: 10 * text.length }) : (...args: unknown[]) => void (key === "fillText" && drawn.push(String(args[0])))),
    set: (own, key, value) => ((own[key] = value), true),
  }) as unknown as CanvasRenderingContext2D;
  const engine: CaptionEngineView = {
    getElapsedMs: () => sec * 1000, isSimulationFinished: () => false, getCircularWalls: () => [], getBrokenWalls: () => new Set(), getBalls: () => [],
    hasBallEscaped: () => false, getStatsGeneration: () => 1, isShatterMode: () => false, getShatterSegments: () => [],
  };
  const view: CaptionView = { width: 1080, height: 1080, insetTop: 0, insetBottom: 0, topMin: 0, bottomMax: 1080, dtMs: 16, clipTimeSec: -1, house };
  layer.draw(ctx, engine, { captions: s.captions, clipSec: s.recordingDuration, labels: { wall: "[n]/[total]", question: "?" } }, view);
  return { ...layer.head, drawn };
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
    expect(s.loopHudTitle).toBe(""); // (the hook is its captions', whole)
    expect(saidAt(s, 0.2)).toMatchObject({ hook: plan.hook, drawn: [] });
    expect(s.teams.map((t) => t.name)).toEqual(plan.settings.teams.map((t) => t.name));
    for (const team of s.teams) expect(Object.values(CLIP)).toContain(team.color);
    expect(new Set(s.teams.map((t) => t.color)).size).toBe(s.teams.length);
    expect([s.topText, s.bottomText]).toEqual(["", ""]);
    expect(s.captions).toHaveLength(plan.settings.captions.length);
    for (const c of s.captions) expect(headPart(c)).not.toBeNull();
    expect(s.captions.map(({ text, start, end }) => ({ text, start, end }))).toEqual(plan.settings.captions.map(({ text, start, end }) => ({ text, start, end })));
    // the rest is the plan's, field by field
    const mine = new Set<string>([...HOUSE_LOOK_FIELDS, ...THEME_LOOK_KEYS, "teams", "captions", "clipHook", "loopHudTitle", "loopHudSubtitle", "topText", "bottomText"]);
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

  it.each(["pl", "es"] as const)("the %s hooks are said whole", (locale) => {
    for (const id of ["get-out-classic", "who-wins-ctf", "who-wins-battle", "who-wins-string-battle", "on-the-beat-collide", "fill-grow"]) {
      const plan = planOf(id, locale);
      expect(saidAt(clipAtDoor(plan), 10).hook).toBe(plan.hook);
    }
  });

  it("a message planned on two captions is said whole: the hook and the closing words, from the top or the bottom", () => {
    const pl = planOf("smash-target", "pl");
    expect(pl.settings.captions.filter((c) => c.start > 0)).toHaveLength(2);
    const asked = saidAt(clipAtDoor(pl), pl.timing.clipSec - 0.1);
    expect([asked.end, asked.asks, asked.endIn > 0, asked.drawn]).toEqual(["Jeszcze jedno uderzenie?", true, true, []]);
    const line = (text: string, start: number, position: Caption["position"]): Caption => ({ ...defaultCaption("text", { text }), start, position, head: true });
    const s = { ...clipAtDoor(planOf("get-out-classic")), captions: [line("in 31 seconds?", 0, "bottom"), line("Can it escape", 0, "bottom"), line("UPSET! Wonder", 5, "top"), line("Woman wins!", 5, "top")] };
    expect(saidAt(s, 1)).toMatchObject({ hook: "Can it escape in 31 seconds?", end: "UPSET! Wonder Woman wins!", endIn: 0 });
    expect(saidAt(s, 1, false).drawn.length).toBeGreaterThan(0); // (another look draws them)
  });

  it("the cast's colours are the house's, a side recoloured by hand keeps its own", () => {
    const plan = planOf("who-wins-ctf");
    expect(clipAtDoor(plan).teams.map((t) => [t.name, t.color])).toEqual([["Blaze", CLIP.vermilion], ["Wave", CLIP.cobalt]]);
    const own = { ...plan, settings: { ...plan.settings, teams: plan.settings.teams.map((t, i) => (i ? t : { ...t, color: "#123456" })) } };
    expect(clipAtDoor(own).teams[0].color).toBe("#123456");
    expect(clipAtDoor(plan, pageIn("neon")).teams).toEqual(plan.settings.teams);
  });

  it("another mode does not say the clip's words; a caption of the visitor's own goes along", () => {
    const s = clipAtDoor(planOf("fill-grow"));
    const mine = defaultCaption("text", { text: "Mine" });
    expect(captionCarryOver({ captions: [...s.captions, mine] }).captions).toEqual([mine]);
    expect(captionCarryOver({ captions: planOf("fill-grow").settings.captions }).captions).toHaveLength(planOf("fill-grow").settings.captions.length);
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

// --- planned-link-look ---
describe("a clip made after an old planned link was opened", () => {
  const opened = (plan: ClipPlan) => settingsFromSearchParams(new URL(plan.shareUrl).searchParams);

  it("is in the house look, as on a fresh visit, whichever of the planner's looks the link has", () => {
    const next = planOf("who-wins-ctf");
    const fresh = clipAtDoor(next);
    for (const id of ["get-out-classic", "fill-grow", "smash-target"]) {
      const plan = planOf(id);
      const page = { settings: opened(plan) };
      expect([page.settings.themeId, isPlannerLook(page.settings)], id).toEqual(["neon", true]);
      expect(doorLook(page), id).toBe("house");
      expect(clipAtDoor(next, page), id).toEqual(fresh);
      const start = startSettings("pendulum");
      expect(startAtDoor(start, page), id).toBe(start);
      // the same over the Simple look's background
      const simple = { settings: { ...page.settings, backgroundColors: ["#05070a", "#141a24"] } };
      expect(doorLook(simple), id).toBe("house");
      // the opened link itself stays as it is
      expect(settingsFromSearchParams(settingsToSearchParams(page.settings)).themeId, id).toBe("neon");
    }
  });

  it("a theme the visitor picks on that page is theirs again, Neon too", () => {
    const old = opened(planOf("get-out-classic"));
    for (const theme of ["neon", "pastel"]) {
      const picked = applyTheme(old, theme);
      expect(isPlannerLook(picked), theme).toBe(false);
      expect(doorLook({ settings: picked }), theme).toBe("theme");
      expect(clipAtDoor(planOf("who-wins-ctf"), { settings: picked }).themeId, theme).toBe(theme);
    }
    expect(doorLook({ settings: { ...old, backgroundColors: ["#102030", "#0b0014"] } })).toBe("theme");
  });
});
// --- end planned-link-look ---

describe("links", () => {
  it("the link of an opened clip opens it as it stands; the plan's own link opens the plan as planned", () => {
    const plan = planOf("get-out-classic");
    const s = clipAtDoor(plan);
    const read = settingsFromSearchParams(settingsToSearchParams(s));
    expect(read.captions).toEqual(s.captions);
    expect([read.themeId, read.clipHook, read.loopHudTitle]).toEqual([s.themeId, true, ""]);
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
  const none = { hook: "", count: "", end: "", endIn: 0, asks: false };

  it("the clip's hook takes the mode's question's place, but not a typed title's", () => {
    const say = (hook: boolean) => frame(() => { handHook("Will it get out?"); handCaptions({ ...none, hook: "can it escape in 31 seconds?" }, hook); }).hook;
    expect([say(true), say(false)]).toEqual(["Can it escape in 31 seconds?", "Will it get out?"]);
  });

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
