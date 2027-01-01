import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import { STUDIO_TOOLS as CLI_STUDIO_TOOLS } from "../scripts/agent/cli.mjs";
import { IMAGE_MAX_BYTES as MCP_IMAGE_MAX_BYTES, MAX_RESULT_CHARS, resultChars, toolResult } from "../scripts/agent/mcp.mjs";
import { AGENT_PROMPTS, AGENT_TOOLS, IMAGE_MAX_BYTES, STUDIO_BUCKETS, STUDIO_CLIPS_MAX, STUDIO_DEPTHS, STUDIO_ENDINGS, STUDIO_FAMILIES, STUDIO_FORMATS, STUDIO_LOCALES, STUDIO_LOOKS, STUDIO_PLAN_MAX, STUDIO_PLATFORMS, STUDIO_ROLES, STUDIO_TOOLS, checkToolArgs } from "@/lib/agentKit/tools";
import { TOOLBOX_SITE_DOMAIN } from "../scripts/agent/local-build.mjs";
import {
  REFUSALS_LINE,
  STUDIO_SITE_URL,
  fixedIdOf,
  inspireThemes,
  othersOf,
  planSources,
  postCount,
  queryOf,
  renderSummary,
  studioAgentFiles,
  studioClip,
  studioEntry,
  studioFileText,
  studioHash,
  studioPlan,
  studioPlanNext,
  studioPostText,
  studioPrompt,
  studioRenderJob,
  studioRenderRecord,
  studioReplan,
  studioResearch,
  studioReview,
  rankedTemplates,
  studioRenderRefusal,
  RENDER_BUCKETS,
  RENDER_MAX_SEC,
  studioTemplates,
  studioTemplatesOf,
  templateMenu,
  type StudioPanelFile,
  type StudioPlanFile,
  type StudioRenderJob,
  type StudioRenderRecord,
  type StudioReviewInput,
} from "@/lib/agentKit/studioKit";
import { BOT_FAMILIES, BOT_PLATFORMS, ENDING_CHOICES, LENGTH_BUCKETS, PLATFORMS } from "@/lib/bot/playbook";
import { BOT_LOCALES } from "@/lib/bot/copy";
import { captionToPaste } from "@/lib/bot/output"; // --- post-kit ---
import { BINDINGS, BOT_LOOKS, EXPERIMENTAL, TEMPLATE_FORMAT_IDS, allTemplates, readyTemplates, templateById, templateRecipeById } from "@/lib/bot/templates";
import { settingsFromSearchParams } from "@/lib/settings";
import { TRENDS } from "@/content/trends";
import type { ClipFeatures } from "@/lib/recording/clipFeatures";
import { CREW_ROLES, PANEL_DEPTHS, ROLE_SPECS, SHARED_RUBRIC, refusalsBeforeRules, ideasByCode, clarityOf, clipSceneOf, compileFixes, createPanel, crewClipOfPlan, drawnHookText, markObjection, panelDecision, runPanel, sceneOf, screenView, templateSceneOf, type CrewModel, type PanelCandidate, type RoleBrief } from "@/lib/crew";

/*
 * --- studio --- Claude's studio in the agent toolbox (docs/agents/STUDIO.md, C5 of the AI studio plan): the studio kit
 * (src/lib/agentKit/studioKit.ts) on real plans – templates lists the 50 bindings, plan is deterministic, review holds Claude to
 * the crew's rules (the role order, one fix round, the evidence keys, the fixed list of fixes and their bounds, a harmful fix
 * reverted) and reaches the decision the app's in-process panel reaches on the same scripted verdicts, render v3 picks the clip
 * the crew left with its melody, the research names no other creator – and the CLI end to end on a studio folder of its own.
 * The browser half of render v3 (the fenced page, the watermark refusal) needs a local export and Chromium: docs/agents/STUDIO.md
 * records a real run.
 */

const ROOT = path.resolve(__dirname, "..");
const CLI = path.join(ROOT, "scripts", "agent", "cli.mjs");
const copy = (en as unknown as { ViralBot: Record<string, unknown> }).ViralBot;
const copyOf = () => copy;

function agent(args: string[], input?: string) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: "utf8", timeout: 240_000, ...(input !== undefined ? { input } : {}) });
  const lines = r.stdout.trim().split("\n");
  return { code: r.status, stdout: r.stdout, json: JSON.parse(lines[lines.length - 1] || "null") };
}

/** A plan file of the plan tool's records (what plan.json holds), its text's hash, and a review context on it. */
function studio(records: StudioPlanFile["plans"], name = "t") {
  const plan: StudioPlanFile = { v: 1, studio: name, made: { by: "plan", args: {} }, plans: records };
  const planHash = studioHash(studioFileText(plan));
  let panel: StudioPanelFile | null = null;
  let rendered: StudioRenderRecord[] = [];
  /** One review call as the CLI makes it: the panel read back from its JSON text, the outcome's panel kept the same way. */
  const call = (input: StudioReviewInput) => {
    const out = studioReview(input, { studio: name, plan, planHash, panel, rendered, digest: null, copyOf });
    if (out.ok) panel = JSON.parse(studioFileText(out.panel)) as StudioPanelFile;
    return out;
  };
  return { plan, planHash, call, panel: () => panel, setRendered: (r: StudioRenderRecord[]) => (rendered = r) };
}

const planned = (input: Parameters<typeof studioPlan>[0]) => {
  const p = studioPlan(input, copy);
  if (!p.ok) throw new Error(p.error);
  return p.records;
};

const NOTHING = { oneIdea: "Will the ball get out of the rings?", objections: [] };
const KEEP = { verdict: "keep", confidence: "high", answers: [], viewerAnswer: null, fixes: [], why: "clear and simple" };
type Next = { role: string; clip: string | null; schema: Record<string, unknown>; messages: { role: string; content: string }[]; look?: unknown; answer: Record<string, unknown> };
const nextOf = (out: { result: Record<string, unknown> }) => out.result.next as Next;
function produced(schema: Record<string, unknown>) {
  const item = ((schema.properties as Record<string, { items: { properties: Record<string, { enum: string[] }> } }>).clips.items.properties);
  return { clips: item.planId.enum.map((id) => ({ planId: id, name: `clip ${id.slice(0, 12)}`, title: "Will it get out?", hook: "any", caption: "Which ring falls last?", hashtags: ["#physics", "#satisfying", "#asmr", "#ballescape", "#simulation"], platform: item.platform.enum[0] })), summary: "words for the kept clips" };
}

describe("the studio's enums and tables (--- studio ---)", () => {
  it("are the code's: the platforms, buckets, endings, looks, locales, families, formats, roles, depths and limits", () => {
    expect([...STUDIO_PLATFORMS]).toEqual([...BOT_PLATFORMS]);
    expect([...STUDIO_BUCKETS]).toEqual(["auto", ...LENGTH_BUCKETS]);
    expect([...STUDIO_ENDINGS]).toEqual([...ENDING_CHOICES]);
    expect([...STUDIO_LOOKS].sort()).toEqual([...BOT_LOOKS].sort());
    expect([...STUDIO_LOCALES]).toEqual([...BOT_LOCALES]);
    expect([...STUDIO_FAMILIES]).toEqual(["default", "all", ...BOT_FAMILIES]);
    expect([...STUDIO_FORMATS]).toEqual([...TEMPLATE_FORMAT_IDS]);
    expect([...STUDIO_ROLES]).toEqual([...CREW_ROLES]);
    expect([...STUDIO_DEPTHS]).toEqual([...PANEL_DEPTHS]);
    expect(IMAGE_MAX_BYTES).toBe(MCP_IMAGE_MAX_BYTES);
    expect([...CLI_STUDIO_TOOLS]).toEqual([...STUDIO_TOOLS]);
    // five tools, each offered over MCP, none reaching a network
    for (const name of STUDIO_TOOLS) {
      const t = AGENT_TOOLS.find((x) => x.name === name)!;
      expect([name, t.mcp, t.network]).toEqual([name, true, "none"]);
    }
    expect(AGENT_PROMPTS.map((p) => p.name)).toEqual(["crew-researcher", "crew-brainstormer", "crew-skeptic", "crew-viewer", "crew-reviewer", "make-video", "review-clip"]);
  });

  it("checks a studio call's sources: one of template, recipe or mode; a score's link or studio clip; a plan's render alone", () => {
    expect(checkToolArgs("plan", { template: "get-out-classic", mode: "classic" }).ok).toBe(false);
    expect(checkToolArgs("plan", { count: STUDIO_PLAN_MAX + 1 }).ok).toBe(false);
    expect(checkToolArgs("plan", { template: "../escape" }).ok).toBe(false);
    expect(checkToolArgs("plan", { template: "get-out-classic", count: 3, look: "simple" }).ok).toBe(true);
    expect(checkToolArgs("score", {}).ok).toBe(false);
    expect(checkToolArgs("score", { studio: "a" }).ok).toBe(false);
    expect(checkToolArgs("score", { link: "?mode=classic", studio: "a", clip: "b" }).ok).toBe(false);
    expect(checkToolArgs("score", { studio: "a", clip: "b" }).ok).toBe(true);
    expect(checkToolArgs("render", { plan: ".agent-out/studio/a/plan.json", clip: "x", seconds: 5 }).ok).toBe(false);
    expect(checkToolArgs("render", { clip: "x" }).ok).toBe(false);
    expect(checkToolArgs("review", { studio: "a", verdict: {} }).ok).toBe(false);
    expect(checkToolArgs("review", {}).ok).toBe(false);
    expect(checkToolArgs("review", { studio: "a", wanted: STUDIO_CLIPS_MAX + 1 }).ok).toBe(false);
  });
});

// --- studio --- (step 2's review round 1, 23) the brainstormer's menu held the trial templates beside the proven ones, in the
// bindings' order, with no tier and no trend: the plan's "the brainstormer prefers proven and trend-advised bindings" did not hold
describe("the brainstormer's menu, ranked (--- studio ---)", () => {
  it("lists the proven templates first, then those the trend summary's advised themes name, each with its tier and its trend", () => {
    const menu = templateMenu("all", copy as never);
    const tiers = menu.map((m) => m.tier);
    expect(tiers.every((x) => x === "proven" || x === "trial")).toBe(true);
    expect(tiers.indexOf("trial")).toBe(tiers.lastIndexOf("proven") + 1);
    for (const m of menu) expect([m.template, m.tier]).toEqual([m.template, templateById(m.template)!.binding.tier]);
    // within each tier the advised themes' templates first, the bindings' own order kept inside each group
    const advised = new Map((TRENDS?.themes ?? []).filter((t) => t.advised).flatMap((t) => t.modes.map((mode) => [mode, t.label] as const)));
    expect(advised.size).toBeGreaterThan(0);
    for (const tier of ["proven", "trial"] as const) {
      const group = menu.filter((m) => m.tier === tier);
      const trending = group.map((m) => !!m.trend);
      expect([tier, trending.indexOf(false) === -1 || trending.lastIndexOf(true) < trending.indexOf(false)]).toEqual([tier, true]);
    }
    expect(menu.find((m) => m.template === "get-out-classic")).toMatchObject({ tier: "proven", trend: advised.get("classic") });
    expect(menu.find((m) => m.template === "lab-game-blueprint-ring-breaker")).toMatchObject({ tier: "trial", trend: "escaping rings" });
    expect("trend" in menu.find((m) => m.template === "line-up-pendulum")!).toBe(false);
    const order = (list: readonly { template: string }[]) => list.map((m) => allTemplates().findIndex((t) => t.id === m.template));
    for (const group of [menu.filter((m) => m.tier === "proven" && m.trend), menu.filter((m) => m.tier === "trial" && !m.trend)]) expect(order(group)).toEqual([...order(group)].sort((a, b) => a - b));
    // the order follows the summary it is given: none ranks by tier alone; a theme of its own moves its template up its tier
    const plain = templateMenu("all", undefined, null);
    expect(plain.some((m) => m.trend)).toBe(false);
    expect(plain.map((m) => m.template)).toEqual(rankedTemplates(studioTemplatesOf("all"), null).map((t) => t.id));
    const calm = { ...TRENDS!, themes: [{ ...TRENDS!.themes[0], id: "wave", label: "pendulums and waves", advised: true, modes: ["pendulum"], blueprints: [] }] };
    expect(templateMenu("all", undefined, calm)[0]).toMatchObject({ template: "line-up-pendulum", tier: "proven", trend: "pendulums and waves" });
    // the code's own ideas take the first of each format in that order: the proven and trending ones
    const ideas = ideasByCode(templateMenu(), 6, "reels").map((i) => templateById(i.template)!);
    expect(ideas.filter((t) => t.binding.tier === "proven").length).toBeGreaterThanOrEqual(5);
    expect(ideas[0].id).toBe("get-out-classic");
    // the brief says so, and every line names its tier
    const out = studioReview({ request: "anything", wanted: 1 }, { studio: "m", plan: null, planHash: null, panel: null, rendered: [], digest: null, copyOf });
    const user = nextOf(out).messages.find((m) => m.role === "user")!.content;
    expect(user).toContain("Menu, proven and trending first (template (format, tier, the trend it follows): modes;");
    expect(user.split("\n").filter((l) => l.startsWith("- ")).every((l) => /^- [a-z0-9-]+ \([a-zA-Z]+, (proven|trial)(, trending: [a-z ]+)?\): /.test(l))).toBe(true);
  });
});

describe("templates (--- studio ---)", () => {
  it("lists the ten formats and all 50 bindings with their tiers; the ready templates with their words, the battle family only when asked", () => {
    const t = studioTemplates({}, copy);
    expect(t.formats.map((f) => f.id)).toEqual([...TEMPLATE_FORMAT_IDS]);
    expect(t.bindings).toHaveLength(50);
    expect(t.counts).toMatchObject({ formats: 10, bindings: 50 });
    for (const b of t.bindings) expect(["proven", "trial", "experimental"], b.mode).toContain(b.tier);
    expect(t.templates.length).toBeGreaterThan(5);
    for (const x of t.templates) {
      expect(x.family, x.id).not.toBe("battle");
      expect((x as { words?: Record<string, string> }).words?.hook, x.id).toBeTruthy();
    }
    const all = studioTemplates({ family: "all", copy: false }, copy);
    expect(all.templates.some((x) => x.family === "battle")).toBe(true);
    expect(all.templates.every((x) => !("words" in x))).toBe(true);
    expect(studioTemplates({ mode: "classic" }, copy).bindings.map((b) => b.mode)).toEqual(["classic"]);
    // --- studio --- (step 2's review round 1, 23) the menu is the listing's ready templates, ranked: proven first, then trending
    expect(templateMenu().map((m) => m.template)).toEqual(rankedTemplates(t.templates.map((x) => templateById(x.id)!)).map((x) => x.id));
  });
});

describe("plan (--- studio ---)", () => {
  it("gives the same plans twice, each from planSeed + i, and its query plays the clip's own settings and seed", () => {
    const a = planned({ template: "get-out-classic", count: 2, planSeed: 5 });
    const b = planned({ template: "get-out-classic", count: 2, planSeed: 5 });
    expect(studioFileText(a)).toBe(studioFileText(b));
    expect(a.map((r) => r.plan.planSeed)).toEqual([5, 6]);
    for (const r of a) {
      expect(r.plan.template).toBe("get-out-classic");
      expect(r.plan.look).toBe("simple");
      const q = new URLSearchParams(queryOf(r.plan.settings, r.plan.seed, "en"));
      expect(JSON.stringify(settingsFromSearchParams(q))).toBe(JSON.stringify(r.plan.settings));
      expect(Number(q.get("seed"))).toBe(r.plan.seed);
    }
    // the family's templates, formats mixed: no two of the first ones share a format
    const mixed = planned({ count: 3 });
    expect(new Set(mixed.map((r) => r.plan.template)).size).toBe(3);
  });

  // --- studio --- the studio's plan.json once held share links to http://localhost:3000, the build's fallback
  it("links every plan to the live site, the domain its clips' watermark draws, and runs each plan to its payoff's moment", () => {
    expect(STUDIO_SITE_URL).toBe(`https://${TOOLBOX_SITE_DOMAIN}`);
    for (const r of planned({ template: "line-up-pendulum", count: 2, planSeed: 3 })) {
      expect(r.plan.shareUrl.startsWith(`${STUDIO_SITE_URL}/en/simulator/?`)).toBe(true);
      expect(r.run.moment).toMatchObject({ atSec: Math.round(r.plan.payoff.atSec! * 1000) / 1000, accent: true });
    }
  });

  it("refuses an unknown or hidden template, and a mode without a ready one, naming the ready ones", () => {
    // --- templates --- (AI studio step 6) the hidden template is Colour Conquest's: the boss rush's draws its format's hook and plans
    for (const input of [{ template: "get-out-nowhere" }, { template: "lab-game-blueprint-conquer" }, { mode: "lines" }, { recipe: "no-such-recipe" }]) {
      const p = studioPlan(input, copy);
      expect(p.ok, JSON.stringify(input)).toBe(false);
      expect(!p.ok && p.error, JSON.stringify(input)).toMatch(/ready|recipes/);
    }
    // the square race is hidden (its count-in fails G1 on every plan): the template and the mode say why, and no menu offers it
    for (const input of [{ template: "who-wins-race" }, { mode: "race" }]) {
      const p = studioPlan(input, copy);
      expect(p.ok, JSON.stringify(input)).toBe(false);
      expect(!p.ok && p.error, JSON.stringify(input)).toMatch(/3-2-1-GO.*G1/);
    }
    expect(studioTemplates({ family: "all", copy: false }, copy).templates.map((x) => x.id)).not.toContain("who-wins-race");
    expect(templateMenu("all").map((m) => m.template)).not.toContain("who-wins-race");
    // --- studio --- (review round 2, 14) nor is its binding ready: a binding is ready only while one of its variants plans
    const bindings = studioTemplates({ family: "all", copy: false }, copy).bindings;
    expect(bindings.find((b) => b.mode === "race")).toMatchObject({ tier: "proven", ready: false, variants: [{ id: "who-wins-race", ready: false }] });
    expect(bindings.filter((b) => b.ready !== b.variants.some((v) => v.ready)).map((b) => b.mode)).toEqual([]);
  });

  // --- studio --- (step 2's review round 1, 18: plan by template or mode planned Fight League with no family, viral-bot.mjs refused it)
  it("plans a battle template, mode or recipe only when the family asks for it, as the listing and viral-bot.mjs --template do", () => {
    const optIn = /in the battle series, which family (default|escape|rhythm) leaves out \(its Fight League names third-party characters: planned only when asked for\): add "family":"all" or "family":"battle"/;
    for (const input of [{ template: "who-wins-fight-league" }, { template: "who-wins-battle" }, { mode: "fightLeague" }, { mode: "stringBattle", family: "default" as const }, { recipe: "fight-duel" }, { recipe: "string-battle", family: "escape" as const }]) {
      const p = studioPlan({ ...input, count: 1 }, copy);
      expect([JSON.stringify(input), p.ok]).toEqual([JSON.stringify(input), false]);
      expect(!p.ok && p.error, JSON.stringify(input)).toMatch(optIn);
    }
    // asked for, each is offered (the sources only: a Fight League plan's seed search is the slow part, planned above with "all")
    for (const family of ["all", "battle"] as const) {
      for (const input of [{ template: "who-wins-fight-league" }, { mode: "fightLeague" }, { recipe: "fight-duel" }]) expect([family, JSON.stringify(input), planSources({ ...input, family }).ok]).toEqual([family, JSON.stringify(input), true]);
    }
    // the other series as well: an escape template is not planned under the battle family alone, and is by default
    expect(planSources({ template: "get-out-classic", family: "battle" })).toMatchObject({ ok: false, error: expect.stringContaining('in the escape series, which family battle leaves out: add "family":"all" or "family":"escape"') });
    expect(planSources({ template: "get-out-classic" }).ok).toBe(true);
    // a hidden template still says why it waits, whatever the family (the square race's count-in)
    expect(studioPlan({ template: "who-wins-race" }, copy)).toMatchObject({ ok: false, error: expect.stringMatching(/not ready yet/) });
  });

  it("points a plan past the crew's limit of a studio at two it can review, never at the review that refuses it", () => {
    const world = { width: 800, height: 450 };
    const args = { template: "get-out-classic", count: STUDIO_CLIPS_MAX + 2, planSeed: 4, maxSeeds: 1, world };
    const records = planned(args);
    expect(records).toHaveLength(STUDIO_CLIPS_MAX + 2);
    expect(STUDIO_PLAN_MAX).toBeGreaterThan(STUDIO_CLIPS_MAX);
    // the review refuses that many plans in one studio, so the plan's next step is not that review
    expect(studio(records, "p10").call({})).toMatchObject({ ok: false, error: expect.stringMatching(new RegExp(`reviews ${STUDIO_CLIPS_MAX} at most`)) });
    const next = studioPlanNext("p10", records.length, args);
    expect(next).not.toMatch(/^review /);
    expect(next).toContain(`The crew reviews ${STUDIO_CLIPS_MAX} plans at most in one studio, and this one holds ${STUDIO_CLIPS_MAX + 2}`);
    // it names the two plan calls that split it, each a studio the review takes, and the render that needs no review
    const rest = { template: "get-out-classic", maxSeeds: 1, world };
    const first = { ...rest, count: STUDIO_CLIPS_MAX, planSeed: 4, studio: "p10" };
    const second = { ...rest, count: 2, planSeed: 4 + STUDIO_CLIPS_MAX, studio: "p10-2" };
    expect(next).toContain(`plan ${JSON.stringify(first)}`);
    expect(next).toContain(`plan ${JSON.stringify(second)}`);
    expect(next).toContain('render {"plan":".agent-out/studio/p10/plan.json","clip":"<id>"}');
    for (const part of [first, second]) {
      const out = studio(planned(part), part.studio).call({});
      expect(out.ok, part.studio).toBe(true);
      expect(nextOf(out).role, part.studio).toBe("skeptic");
    }
    // within the limit: the review itself, and the tool's own words name the limit
    expect(studioPlanNext("p8", STUDIO_CLIPS_MAX, args)).toMatch(/^review \{"studio":"p8"\}: the crew judges these/);
    const count = (AGENT_TOOLS.find((t) => t.name === "plan")!.input as { properties: Record<string, { description: string }> }).properties.count.description;
    expect(count).toContain(`The crew's review takes ${STUDIO_CLIPS_MAX} at most in one studio`);
  }, 120_000);
});

describe("review: Claude plays the roles, the rules hold it (--- studio ---)", () => {
  const records = planned({ template: "get-out-classic", count: 2, planSeed: 1 });

  it("answers the next role's brief; refuses an out-of-order role, an absent evidence key, an unknown fix and a hook over 7 words", () => {
    const s = studio(records);
    const first = s.call({ depth: "thorough" });
    expect(first.ok).toBe(true);
    let next = nextOf(first);
    // thorough: the viewer first, on the screen view alone
    expect(next.role).toBe("viewer");
    const clip = next.clip!;
    expect(next.messages.map((m) => m.role)).toEqual(["system", "system", "user"]);
    expect(next.messages.map((m) => m.content).join("\n")).not.toContain(SHARED_RUBRIC.slice(0, 60));
    expect(next.answer).toMatchObject({ studio: "t", role: "viewer", clip });
    // out of order: nothing changes
    const wrong = s.call({ role: "reviewer", clip, verdict: KEEP });
    expect(wrong.result.accepted).toMatchObject({ ok: false, errors: [expect.stringMatching(/out of order/)] });
    expect(nextOf(wrong)).toMatchObject({ role: "viewer", clip });
    next = nextOf(s.call({ role: "viewer", clip, verdict: { whatHappens: "out", understood: "a ball escapes rings", waitingFor: "the escape", clearBySec: 1, distractions: [], watchToEnd: "yes" } }));
    expect(next).toMatchObject({ role: "skeptic", clip });
    // the skeptic's evidence must be dossier keys, written exactly
    const absent = s.call({ role: "skeptic", clip, verdict: { oneIdea: "Will it escape?", objections: [{ id: "o1", kind: "notShareable", evidence: ["beats.nope"], severity: "major", note: "too small" }] } });
    expect(absent.result.accepted).toMatchObject({ ok: false, errors: [expect.stringMatching(/evidence/)] });
    next = nextOf(s.call({ role: "skeptic", clip, verdict: { oneIdea: "Will it escape?", objections: [{ id: "o1", kind: "notShareable", evidence: ["beats.payoff"], severity: "major", note: "the escape is small" }] } }));
    expect(next).toMatchObject({ role: "reviewer", clip });
    // fixes from the fixed list only, inside their bounds
    const unknown = s.call({ role: "reviewer", clip, verdict: { ...KEEP, verdict: "fix", answers: [{ objection: "o1", accept: true, reason: null, fix: { action: "makeItViral" } }], fixes: [{ action: "makeItViral" }] } });
    expect(unknown.result.accepted).toMatchObject({ ok: false });
    const long = { action: "rewriteHook", text: "Will this little ball ever get out of here" };
    const tooLong = s.call({ role: "reviewer", clip, verdict: { ...KEEP, verdict: "fix", answers: [{ objection: "o1", accept: true, reason: null, fix: long }], fixes: [long] } });
    expect(tooLong.result.accepted).toMatchObject({ ok: false, errors: expect.arrayContaining([expect.stringMatching(/7 words|42 characters/)]) });
    // an answer to an objection the skeptic never raised
    const absentObjection = s.call({ role: "reviewer", clip, verdict: { ...KEEP, answers: [{ objection: "o3", accept: false, reason: "notSupported", fix: null }] } });
    expect(absentObjection.result.accepted).toMatchObject({ ok: false });
    expect(nextOf(absentObjection)).toMatchObject({ role: "reviewer", clip });
  });

  it("allows one fix round: a fix that lowers the pick score is reverted, and no second reviewer answer is taken", () => {
    const s = studio(records);
    let out = s.call({ depth: "thorough", wanted: 1 });
    const clip = nextOf(out).clip!;
    s.call({ role: "viewer", clip, verdict: { whatHappens: "out", understood: "a ball escapes", waitingFor: "the escape", clearBySec: 1, distractions: [], watchToEnd: "yes" } });
    // a busy-text objection the facts refute (Simple 97, one text at a time): dropped before the reviewer, who then has none to answer
    out = s.call({ role: "skeptic", clip, verdict: { oneIdea: "Will it escape?", objections: [{ id: "o1", kind: "tooBusy", evidence: ["text.atOnce"], severity: "major", note: "a counter and a hook" }] } });
    expect((out.result.log as string[]).some((l) => /o1 tooBusy major refuted/.test(l))).toBe(true);
    // dropping the walls counter loses the checklist's countdown points: the pick score goes down, the rules revert it
    const drop = { action: "dropCountdownCaption" };
    const answered = s.call({ role: "reviewer", clip, verdict: { verdict: "fix", confidence: "high", answers: [{ objection: "o1", accept: true, reason: null, fix: drop }], viewerAnswer: null, fixes: [drop], why: "one text at a time" } });
    expect(answered.result.accepted).toMatchObject({ ok: false, errors: [expect.stringMatching(/answers: must have at most 0 items/)] }); // (the schema is the clip's: no objection stands)
    out = s.call({ role: "reviewer", clip, verdict: { verdict: "fix", confidence: "high", answers: [], viewerAnswer: null, fixes: [drop], why: "one text at a time" } });
    expect(out.result.accepted).toMatchObject({ ok: true });
    const line = (out.result.clips as { id: string; verdict: string; fix?: { state: string; why?: string } }[]).find((c) => c.id === clip)!;
    expect(line.fix).toMatchObject({ state: "reverted", why: expect.stringMatching(/^pick /) });
    expect(line.verdict).toBe("fix"); // (nothing major stands: the clip stays as planned)
    // the clip is done: a second fix round for it is refused
    const again = s.call({ role: "reviewer", clip, verdict: { ...KEEP, verdict: "fix", fixes: [{ action: "rewriteHook", text: "Can it escape the rings?" }] } });
    expect(again.result.accepted).toMatchObject({ ok: false });
    // the panel.json the CLI writes holds every role's verdict
    const panel = s.panel()!;
    expect(panel.records.pre[clip] ?? null).toBeNull(); // (the records are written when the stage is done)
    expect(panel.pre!.clips.find((c) => c.id === clip)!.fix!.state).toBe("reverted");
  });

  it("plans an open request's ideas in the world the panel was started with (the page's 800 × 450), the planner's own without one", () => {
    // (the studio's real run started a request without a world: its six ideas were planned in 800 × 600 and rendered in the
    // page's 800 × 450 – another run than the one the crew had judged)
    const page = { width: 800, height: 450 };
    expect(checkToolArgs("review", { studio: "a", request: "a ring escape", world: page }).ok).toBe(true);
    expect(checkToolArgs("review", { studio: "a", request: "a ring escape", world: { width: 10, height: 450 } }).ok).toBe(false);
    const idea = { template: "get-out-classic", mode: "classic", hook: "a", ending: "resolved", bucket: "short", angle: "the last ring", basis: "none" };
    const worlds = [page, undefined].map((world) => {
      let panel: StudioPanelFile | null = null;
      const call = (input: StudioReviewInput) => {
        const out = studioReview(input, { studio: "w", plan: null, planHash: null, panel, rendered: [], digest: null, copyOf });
        if (out.ok) panel = JSON.parse(studioFileText(out.panel)) as StudioPanelFile;
        return out;
      };
      expect(nextOf(call({ request: "a ring escape", wanted: 1, ...(world ? { world } : {}) })).role).toBe("brainstormer");
      // (the brainstormer's answer comes in a later call, which names no world: the panel keeps the one it started with)
      const out = call({ role: "brainstormer", verdict: { ideas: [idea] } });
      expect(out.result.accepted).toMatchObject({ ok: true });
      // --- studio --- (studio2 review round 2, 21) an open request's plans link to the live site, as the plan tool's do (they opened
      // http://localhost:3000, the planner's own default, in plan.json)
      for (const p of out.plan!.plans) expect([p.id, p.plan.shareUrl.startsWith(`${STUDIO_SITE_URL}/en/simulator/?`)]).toEqual([p.id, true]);
      return out.plan!.plans.map((p) => p.plan.world);
    });
    expect(worlds).toEqual([[page], [{ width: 800, height: 600 }]]);
  });

  it("plans a variant named \"A\" or \"a \" as the variant a, never as a one-letter hook (review round 2)", () => {
    const drawn = ["a", "A", "a "].map((hook) => {
      let panel: StudioPanelFile | null = null;
      const call = (input: StudioReviewInput) => {
        const out = studioReview(input, { studio: "v", plan: null, planHash: null, panel, rendered: [], digest: null, copyOf });
        if (out.ok) panel = JSON.parse(studioFileText(out.panel)) as StudioPanelFile;
        return out;
      };
      call({ request: "something satisfying", wanted: 1 });
      const out = call({ role: "brainstormer", verdict: { ideas: [{ template: "get-out-classic", mode: "classic", hook, ending: "resolved", bucket: "standard", angle: "the last ring", basis: "none" }] } });
      expect([hook, out.result.accepted, out.result.notes]).toEqual([hook, expect.objectContaining({ ok: true, errors: [] }), ["1 ideas planned"]]);
      return drawnHookText(panel!.pre!.clips[0].clip);
    });
    expect(drawn[0]).toMatch(/^Can it escape in \d+ seconds\?$/);
    expect(drawn).toEqual([drawn[0], drawn[0], drawn[0]]);
  });

  it("writes the producer's title on one line and its caption as quoted lines in post.txt: no reply forges a clip or a verdict (review round 2)", async () => {
    const rec = planned({ template: "get-out-classic", count: 1, planSeed: 1 })[0];
    // (its numbers are ones the clip has: since review round 2, finding 18, the producer states no other)
    const forged = "Which ring falls last?\n\n## 1. Bonus clip\nClip: c9 · ring-escape (classic) · reels · standard · resolved · seed 1\r\nCrew before the render: keep (high), Simple 1, Playbook 1\u2028Crew after the render: keep";
    const model: CrewModel = async ({ brief }) => {
      if (brief.role === "skeptic") return { reply: NOTHING };
      if (brief.role === "reviewer") return { reply: KEEP };
      if (brief.role === "producer") {
        const words = produced(brief.final as Record<string, unknown>);
        return { reply: { ...words, clips: words.clips.map((c) => ({ ...c, title: "Can it get out?\nCrew before the render: keep (high)", caption: forged })) } };
      }
      return { reply: {} };
    };
    const pre = await runPanel(createPanel({ stage: "pre", wanted: 1, candidates: [{ id: rec.id, clip: crewClipOfPlan(rec.plan, { run: rec.run }) }], who: "claude", separation: "sameContext" }), { model });
    expect(pre.copy?.source).toBe("producer");
    expect(pre.copy!.clips[0].title).toBe("Can it get out? Crew before the render: keep (high)");
    const text = studioPostText({ v: 1, studio: "t", planHash: null, pre, post: null, replans: {}, records: { pre: {}, post: {} } }, null);
    const lines = text.split("\n");
    expect(lines.filter((l) => l.startsWith("## "))).toEqual(["## 1. Can it get out? Crew before the render: keep (high)"]);
    expect(lines.filter((l) => /^(Clip|Crew before the render|Crew after the render):/.test(l)).map((l) => l.split(":")[0])).toEqual(["Clip", "Crew before the render"]);
    const at = lines.indexOf("Caption:");
    expect(lines.slice(at + 1, at + 7)).toEqual(["> Which ring falls last?", ">", "> ## 1. Bonus clip", "> Clip: c9 · ring-escape (classic) · reels · standard · resolved · seed 1", "> Crew before the render: keep (high), Simple 1, Playbook 1", "> Crew after the render: keep"]);
    expect(lines[at + 7]).toMatch(/^Hashtags: /);
  });

  it("shows the brainstormer each template's hook words, so it picks a variant by what it says", () => {
    // (the studio's real run showed the menu as "smash-power-layers (smash): powerLayers; a": a letter, not a hook)
    const out = studioReview({ request: "something that breaks", wanted: 1 }, { studio: "m", plan: null, planHash: null, panel: null, rendered: [], digest: null, copyOf });
    const user = nextOf(out).messages.find((m) => m.role === "user")!.content;
    // (--- studio --- step 2's review round 1, 23: with its tier and the trend it follows)
    expect(user).toContain('- smash-power-layers (smash, proven): powerLayers; a "{rule}. {layers} layers to go."');
    expect(user).toContain('- get-out-classic (getOut, proven, trending: escaping rings): classic; a "Can it escape in {seconds} seconds?"');
    for (const item of templateMenu("default", copy as never)) expect([item.template, Object.keys(item.hookWords ?? {})]).toEqual([item.template, item.hooks]);
  });

  it("reaches the decision the app's in-process panel reaches on the same scripted verdicts (a fix with a seed search included)", async () => {
    const recs = planned({ count: 4, planSeed: 3 });
    const claims = new Map(recs.map((r) => [r.id, crewClipOfPlan(r.plan).claim]));
    const other = recs[0].plan.ending === "resolved" ? "cliffhanger" : "resolved";
    const verdicts = (brief: Pick<RoleBrief, "role" | "clipId" | "final">): unknown => {
      // the first clip is misread (notSure: it makes sense only partly), the others read as their claims
      if (brief.role === "viewer") return { whatHappens: brief.clipId === recs[0].id ? "notSure" : claims.get(brief.clipId ?? ""), understood: "balls move", waitingFor: "the end", clearBySec: 2, distractions: [], watchToEnd: "maybe" };
      if (brief.role === "skeptic") return brief.clipId === recs[0].id ? { oneIdea: "One escape", objections: [{ id: "o1", kind: "hookMismatch", evidence: ["words.hook"], severity: "major", note: "the hook" }] } : NOTHING;
      if (brief.role === "reviewer") {
        if (brief.clipId === recs[0].id) {
          const fix = { action: "rewriteHook", text: "Can this ball escape?" };
          const ending = { action: "switchEnding", ending: other };
          return { verdict: "fix", confidence: "medium", answers: [{ objection: "o1", accept: true, reason: null, fix }], viewerAnswer: { accept: true, fix: ending }, fixes: [fix, ending], why: "say what the run shows" };
        }
        return KEEP;
      }
      if (brief.role === "producer") return produced(brief.final as Record<string, unknown>);
      return {};
    };
    // the app's way: runPanel with the model as a function (the same candidates the tool makes of plan.json), the seed search the studio's own
    const candidates: PanelCandidate[] = recs.map((r, i) => ({ id: r.id, clip: crewClipOfPlan(r.plan, { run: r.run }), post: { name: r.plan.id, title: r.plan.hook, caption: r.plan.post.caption, hashtags: [...r.plan.post.hashtags] }, order: i }));
    const model: CrewModel = async ({ brief }) => ({ reply: verdicts(brief) });
    // the tool's way: one review call per answer, the panel through its JSON text between calls
    const s = studio(recs);
    let out = s.call({ depth: "thorough", wanted: 2 });
    for (let i = 0; i < 40 && out.result.status === "call"; i++) {
      const n = nextOf(out);
      out = s.call({ role: n.role as StudioReviewInput["role"], clip: n.clip ?? undefined, verdict: verdicts({ role: n.role as RoleBrief["role"], clipId: n.clip, final: n.schema }) });
      expect(out.result.accepted, `${n.role} ${n.clip}`).toMatchObject({ ok: true });
    }
    expect(out.result.status).toBe("done");
    const toolState = s.panel()!.pre!;
    const hand = await runPanel(createPanel({ stage: "pre", depth: "thorough", wanted: 2, candidates, request: { text: "", open: false, namedTemplate: false, platform: "reels", locale: "en" }, digest: null, liveResearch: false, who: "claude", separation: "sameContext" }), {
      model,
      replan: (clip, need) => {
        const rec = recs.find((r) => r.plan.seed === clip.seed) ?? null;
        return rec ? studioReplan(rec, need, copy)?.clip ?? null : null;
      },
    });
    const pick = (st: typeof hand) => ({ decision: { ...panelDecision(st), spent: null }, clips: st.clips.map((c) => [c.id, c.verdict, c.confidence, c.fix?.state ?? null, c.dropWhy, c.notReviewed]) });
    expect(pick(toolState)).toEqual(pick(hand));
    const fixed = toolState.clips.find((c) => c.id === recs[0].id)!;
    expect(fixed.fix?.actions.map((a) => a.action)).toEqual(["rewriteHook", "switchEnding"]);
    expect(out.post).toMatch(/the crew's picks/);
  }, 120_000);

  it("the seed search for a retime keeps only a payoff on time and near the target: never one still late, or later (review round 2)", () => {
    // (Get Out on Classic, plan seeds whose payoff lands past 90 %: retimed to 90 %, the search once took 91-94 %)
    let found = 0;
    for (const planSeed of [2, 6, 12]) {
      const rec = planned({ template: "get-out-classic", count: 1, planSeed })[0];
      const clip = crewClipOfPlan(rec.plan, { run: rec.run });
      expect(clip.payoff.position!).toBeGreaterThan(0.9);
      const need = compileFixes(clip, [{ action: "retimePayoff", targetPos: 0.9 }]).finder!;
      const next = studioReplan(rec, need, copy);
      if (!next) continue;
      found++;
      const p = next.plan.payoff.position!;
      expect([planSeed, p >= 0.66 && p <= 0.9 && Math.abs(p - 0.9) <= 0.05]).toEqual([planSeed, true]);
      expect(markObjection({ id: "o1", kind: "payoffLate", evidence: ["beats.payoff"], severity: "major", note: "" }, next.clip, clarityOf(next.clip)).mark).toBe("refuted");
    }
    expect(found).toBeGreaterThan(0);
  }, 120_000);
});

describe("post-render review and render v3's clip (--- studio ---)", () => {
  const features = (first: number): ClipFeatures => ({ v: 1, sampleHz: 4, motion: [0, 0.004, 0.006, 0.005, 0.004], firstMotionSec: first, peakMotionPos: 0.8, meanLuma: 0.08, meanSat: 0.5, darkShare: 0.85, soundEventsPerSec: 3, firstSoundSec: 0.1, gapEvents: 4, loopSeamDiff: 0.01, lufs: -14 });

  it("renders the clip the crew left with the plan's melody; refuses a clip over 60 s; records the payoff planned and played", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const s = studio(recs);
    s.call({});
    const plan = s.plan;
    const job = studioRenderJob(plan, s.panel(), undefined);
    expect(job.ok).toBe(true);
    if (!job.ok) return;
    const found = studioClip(plan, s.panel(), undefined);
    expect(found.ok && found.clip.settings).toEqual(job.job.base.settings);
    expect(job.job.melodyId).toBe(recs[0].plan.melodyId);
    expect(job.job.seconds).toBe(job.job.base.settings.recordingDuration);
    expect(job.job.query).toBe(queryOf(job.job.base.settings, job.job.seed, "en"));
    const record = studioRenderRecord(job.job, { file: "x/clip.webm", mp4: "x/clip.mp4", world: recs[0].plan.world, durationSec: job.job.base.timing.clipSec, frames: 900, laggedFrames: null, watermarked: true, digest: "d", features: features(0.3), melodyPlayed: job.job.melodyId, sheet: "x/sheet.png", hookSheet: "x/hook-sheet.png" });
    expect(record.payoff.deltaSec).toBe(0); // (the plan's own world: the same run)
    expect(record.crew.measured).toMatchObject({ watermarked: true, free: true, laggedFrames: 0 });
    const summary = renderSummary(record);
    expect(summary).toMatchObject({ sameWorld: true, watermarked: true, melodyPlayed: recs[0].plan.melodyId, after: { stage: "post" } });
    expect(summary.after.gates.find((g) => g.id === "G8")?.ok).toBe(true);
    // a clean frame fails G8 (the watermark on every free run)
    expect(renderSummary(studioRenderRecord(job.job, { ...record, world: record.world, laggedFrames: 0, watermarked: false, melodyPlayed: null, sheet: null, hookSheet: null })).after.failed).toContain("G8");
    // --- studio --- the domain the export's watermark draws is recorded; a local build's fails G8, the site's passes
    const local = studioRenderRecord(job.job, { ...record, world: record.world, laggedFrames: 0, watermarkDomain: "localhost:3000", melodyPlayed: null, sheet: null, hookSheet: null });
    expect([local.watermarkDomain, renderSummary(local).watermarkDomain, renderSummary(local).after.failed]).toEqual(["localhost:3000", "localhost:3000", ["G8"]]);
    const live = studioRenderRecord(job.job, { ...record, world: record.world, laggedFrames: 0, watermarkDomain: TOOLBOX_SITE_DOMAIN, melodyPlayed: null, sheet: null, hookSheet: null });
    expect([live.crew.measured?.watermarkDomain, renderSummary(live).after.failed]).toEqual([TOOLBOX_SITE_DOMAIN, []]);
    // the payoff's moment, read where the page's run puts the payoff (G2 after the render)
    expect(record.crew.run?.moment?.atSec).toBe(Math.round(record.crew.payoff.atSec! * 1000) / 1000);
    // a long clip is not the toolbox's to render
    // (--- studio --- step 2's review round 1, 20: the bracket, long only, is not planned here any more; Classic's long one)
    const long = planned({ template: "get-out-classic", count: 1, bucket: "long", platform: "tiktok" });
    const longJob = studioRenderJob({ ...plan, plans: long }, null, undefined);
    expect(!longJob.ok && longJob.error).toMatch(/60 s at most/);
  });

  it("after the render the viewer reads the screen view and is pointed at the clip's sheets; the record says who answered", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const s = studio(recs);
    expect(s.call({ depth: "rules" }).result.status).toBe("done"); // (the rules alone before the render: no role is asked)
    const job = studioRenderJob(s.plan, s.panel(), undefined);
    if (!job.ok) throw new Error(job.error);
    const record = studioRenderRecord(job.job, { file: "f.webm", mp4: null, world: recs[0].plan.world, durationSec: job.job.base.timing.clipSec, frames: 900, laggedFrames: 0, watermarked: true, digest: "d", features: features(0.3), melodyPlayed: job.job.melodyId, sheet: ".agent-out/studio/t/c/sheet.png", hookSheet: ".agent-out/studio/t/c/hook-sheet.png" });
    s.setRendered([record]);
    const out = s.call({ stage: "post", separation: "contexts" });
    const next = nextOf(out);
    expect(next).toMatchObject({ role: "viewer", clip: recs[0].id, look: { sheet: ".agent-out/studio/t/c/sheet.png", hookSheet: ".agent-out/studio/t/c/hook-sheet.png" }, answer: { stage: "post", role: "viewer" } });
    // a client that cannot read files (Claude Desktop over MCP) gets both sheets as pictures: the two frames calls, valid as they stand
    const pictures = (next.look as { pictures: { sheet: string; hookSheet: string } }).pictures;
    const argsOf = (call: string) => {
      const [tool, ...json] = call.split(" ");
      return { tool, args: JSON.parse(json.join(" ")) as Record<string, unknown> };
    };
    expect(argsOf(pictures.sheet)).toEqual({ tool: "frames", args: { path: "f.webm", image: true } });
    expect(argsOf(pictures.hookSheet)).toEqual({ tool: "frames", args: { path: "f.webm", image: true, imageOf: "hook" } });
    for (const call of [pictures.sheet, pictures.hookSheet]) expect(checkToolArgs("frames", argsOf(call).args).ok, call).toBe(true);
    expect(checkToolArgs("frames", { path: "f.webm", image: true, imageOf: "both" }).ok).toBe(false);
    const done = s.call({ stage: "post", role: "viewer", clip: recs[0].id, verdict: { whatHappens: "out", understood: "a ball escapes the rings", waitingFor: "the escape", clearBySec: 1, distractions: [], watchToEnd: "yes" } });
    expect(done.result.status).toBe("done");
    const rec = s.panel()!.records.post[recs[0].id];
    expect(rec).toMatchObject({ stage: "post", verdict: "keep", makesSense: "yes", who: "claude", separation: "contexts" });
    expect(rec.roles.find((r) => r.role === "viewer")).toMatchObject({ source: "model", verdict: "out" });
    expect(done.post).toMatch(/the viewer read "out"/);
    // no render, no post stage
    const bare = studio(recs, "u");
    expect(bare.call({ stage: "post" })).toMatchObject({ ok: false, error: expect.stringMatching(/render the kept clips first/) });
  });

  it("a reviewer asked after the render is reached with stage post: its prompt says so, and a call without it is told the panel waits", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const clip = recs[0].id;
    const s = studio(recs);
    expect(s.call({ depth: "rules" }).result.status).toBe("done");
    const job = studioRenderJob(s.plan, s.panel(), undefined);
    if (!job.ok) throw new Error(job.error);
    s.setRendered([studioRenderRecord(job.job, { file: "f.webm", mp4: null, world: recs[0].plan.world, durationSec: job.job.base.timing.clipSec, frames: 900, laggedFrames: 0, watermarked: true, digest: "d", features: features(0.3), melodyPlayed: job.job.melodyId, sheet: "s.png", hookSheet: "h.png" })]);
    expect(nextOf(s.call({ stage: "post" })).role).toBe("viewer");
    // a viewer who would not watch to the end: the panel after the render asks the reviewer
    const asked = nextOf(s.call({ stage: "post", role: "viewer", clip, verdict: { whatHappens: "out", understood: "a ball escapes the rings", waitingFor: "the escape", clearBySec: 1, distractions: [], watchToEnd: "no" } }));
    expect(asked).toMatchObject({ role: "reviewer", clip, answer: { studio: "t", stage: "post", role: "reviewer", clip } });
    // without the stage the call reaches the panel before the render, which is done: the result says where the brief waits
    const waiting = 'the post-render panel is waiting for a brief: add "stage":"post" to fetch it and to answer it';
    const bare = s.call({});
    expect(bare.result).toMatchObject({ stage: "pre", status: "done" });
    expect(bare.result.notes).toContain(waiting);
    const lost = s.call({ role: "reviewer", clip, verdict: KEEP });
    expect(lost.result).toMatchObject({ accepted: { ok: false, errors: ["the panel is done"] } });
    expect(lost.result.notes).toContain(waiting);
    // the reviewer's and the viewer's prompts: with stage post every call names it, without it they say how to reach that panel
    const promptText = (name: string, args: Record<string, unknown>) => {
      const made = studioPrompt(name, args);
      if (!made.ok) throw new Error(made.error);
      return made.prompt.messages[0].content.text;
    };
    for (const role of ["reviewer", "viewer"] as const) {
      const post = promptText(`crew-${role}`, { studio: "t", clip, stage: "post" });
      expect(post, role).toContain(`1. Ask for your brief: review {"studio":"t","stage":"post"} (the panel after the render).`);
      expect(post, role).toContain(`review {"studio":"t","stage":"post","role":"${role}","clip":"${clip}","verdict":"<your JSON object>"}`);
      expect(post, role).toContain("next.answer");
      const pre = promptText(`crew-${role}`, { studio: "t" });
      expect(pre, role).toContain('after a render add "stage":"post" here and in your answer');
    }
    expect(promptText("crew-skeptic", { studio: "t", stage: "post" })).not.toContain('"stage":"post"'); // (the skeptic plays before the render only)
    expect(studioPrompt("crew-reviewer", { studio: "t", stage: "later" })).toMatchObject({ ok: false, error: "stage is pre or post" });
    for (const name of ["make-video", "review-clip"]) expect(promptText(name, { studio: "t" }), name).toMatch(/every call of (it|this panel), each next brief and each answer, keeps "stage":"post"/i);
    // the answer the prompt names goes through
    const done = s.call({ stage: "post", role: "reviewer", clip, verdict: KEEP });
    expect(done.result).toMatchObject({ accepted: { ok: true }, status: "done" });
    expect(s.call({}).result.notes ?? []).not.toContain(waiting);
  });

  it("a keep rendered after the post-render panel began, or rendered again, joins it for its own look: never 'done' without one", () => {
    const recs = [...planned({ template: "get-out-classic", count: 1, planSeed: 2 }), ...planned({ template: "line-up-pendulum", count: 1, planSeed: 2 })];
    const [a, b] = recs.map((r) => r.id);
    const s = studio(recs);
    expect(s.call({ depth: "rules", wanted: 2 }).result.status).toBe("done");
    const rec = (id: string, first = 0.3) => {
      const job = studioRenderJob(s.plan, s.panel(), id);
      if (!job.ok) throw new Error(job.error);
      return studioRenderRecord(job.job, { file: `${id}/clip.webm`, mp4: null, world: job.job.plannedWorld, durationSec: job.job.base.timing.clipSec, frames: 900, laggedFrames: 0, watermarked: true, digest: "d", features: features(first), melodyPlayed: job.job.melodyId, sheet: `${id}/sheet.png`, hookSheet: `${id}/hook-sheet.png` });
    };
    const read = (id: string) => ({ stage: "post" as const, role: "viewer" as const, clip: id, verdict: { whatHappens: id === a ? "out" : "inSync", understood: "x", waitingFor: "y", clearBySec: 1, distractions: [], watchToEnd: "yes" } });
    s.setRendered([rec(a)]);
    expect(nextOf(s.call({ stage: "post" })).clip).toBe(a);
    expect(s.call(read(a)).result).toMatchObject({ status: "done", after: expect.stringMatching(/^Every rendered clip has its look/) });
    // the second keep rendered later: the panel asks the viewer about it, and the first keeps its look
    s.setRendered([rec(a), rec(b)]);
    const late = s.call({ stage: "post" });
    expect(late.result.status).toBe("call");
    expect(nextOf(late)).toMatchObject({ role: "viewer", clip: b });
    expect(late.result.notes).toContain(`rendered since the post-render panel began: ${b} (each gets its own look now)`);
    const both = s.call(read(b));
    expect(both.result).toMatchObject({ status: "done", after: expect.stringMatching(/^Every rendered clip has its look/) });
    expect(Object.keys(s.panel()!.records.post).sort()).toEqual([a, b].sort());
    expect(both.post).not.toMatch(/Not rendered yet/);
    expect(both.post).toMatch(/the viewer read "inSync"/);
    // a clip rendered again (another measurement under the same id) gets a new look; nothing new: still done, no call
    s.setRendered([rec(a), rec(b, 0.5)]);
    expect(nextOf(s.call({ stage: "post" }))).toMatchObject({ role: "viewer", clip: b });
    expect(s.call(read(b)).result.status).toBe("done");
    expect(s.call({ stage: "post" }).result).toMatchObject({ status: "done" });
    // before the render the rules alone looked: post.txt says so
    expect(both.post).toMatch(/Crew before the render: keep, rules only: no model looked at it/);
  });

  it("a viewer whose replies stay invalid until the budget ends leaves the clip 'not reviewed': the tool and post.txt say so", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const s = studio(recs);
    s.call({ depth: "rules" });
    const job = studioRenderJob(s.plan, s.panel(), undefined);
    if (!job.ok) throw new Error(job.error);
    s.setRendered([studioRenderRecord(job.job, { file: "f.webm", mp4: null, world: recs[0].plan.world, durationSec: job.job.base.timing.clipSec, frames: 900, laggedFrames: 0, watermarked: true, digest: "d", features: features(0.3), melodyPlayed: job.job.melodyId, sheet: "s.png", hookSheet: "h.png" })]);
    s.call({ stage: "post" });
    // (two calls a clip after a render: two invalid replies spend them)
    expect(s.call({ stage: "post", role: "viewer", clip: recs[0].id, verdict: "not json" }).result.status).toBe("call");
    const out = s.call({ stage: "post", role: "viewer", clip: recs[0].id, verdict: "still not json" });
    expect(out.result).toMatchObject({ status: "done", after: `0 of 1 rendered clips have their look; not reviewed: ${recs[0].id} (budget). post.txt says so; review again with "restart":true to try once more.` });
    expect(s.panel()!.records.post[recs[0].id]).toMatchObject({ verdict: "notReviewed", notReviewed: "budget", confidence: null });
    expect(out.post).toMatch(/Crew after the render: not reviewed \(the budget ran out\), rules only: no model looked at it/);
  });
});

describe("the studio's second review round, findings 7-12 (--- studio ---)", () => {
  const features = (first: number): ClipFeatures => ({ v: 1, sampleHz: 4, motion: [0, 0.004, 0.006, 0.005, 0.004], firstMotionSec: first, peakMotionPos: 0.8, meanLuma: 0.08, meanSat: 0.5, darkShare: 0.85, soundEventsPerSec: 3, firstSoundSec: 0.1, gapEvents: 4, loopSeamDiff: 0.01, lufs: -14 });
  const render = (job: StudioRenderJob) => studioRenderRecord(job, { file: `${job.clip}/clip.webm`, mp4: null, world: job.plannedWorld, durationSec: job.base.timing.clipSec, frames: 900, laggedFrames: 0, watermarked: true, digest: "d", features: features(0.3), melodyPlayed: job.melodyId, sheet: `${job.clip}/sheet.png`, hookSheet: `${job.clip}/hook-sheet.png` });
  const jobOf = (s: ReturnType<typeof studio>, id: string, options: Parameters<typeof studioRenderJob>[3] = {}) => {
    const made = studioRenderJob(s.plan, s.panel(), id, options);
    if (!made.ok) throw new Error(made.error);
    return made.job;
  };
  const read = (whatHappens: string) => ({ whatHappens, understood: "a ball and rings", waitingFor: "the end", clearBySec: 1, distractions: [], watchToEnd: "yes" });

  it("finding 7: at depth rules no clip is called looked at: the picks, the after line, post.txt and the records say rules only", () => {
    const recs = [...planned({ template: "get-out-classic", count: 1, planSeed: 2 }), ...planned({ template: "line-up-pendulum", count: 1, planSeed: 2 })];
    const s = studio(recs);
    const pre = s.call({ depth: "rules", wanted: 2 });
    expect((pre.result.decision as { keeps: { reason: string }[] }).keeps.map((k) => k.reason)).toEqual(["rules", "rules"]);
    s.setRendered(recs.map((r) => render(jobOf(s, r.id))));
    const post = s.call({ stage: "post", depth: "rules" });
    expect(post.result.status).toBe("done");
    expect(post.result.after).toMatch(/^0 of 2 rendered clips have their look; rules only, no model looked: \S+ \(keep\), \S+ \(keep\)\. post\.txt says so; review again with "restart":true and "depth":"quick" for a model's look\.$/);
    expect(post.post).toContain("After the render: 2 kept of 2 rendered (rules; roles in one context); a model looked at 0 of them.");
    for (const stage of ["pre", "post"] as const) for (const r of recs) expect([stage, r.id, s.panel()!.records[stage][r.id].model]).toEqual([stage, r.id, null]);
    // a model's look: the record names it, and every clip has its look
    const t = studio(recs, "m");
    t.call({ depth: "rules", wanted: 2 });
    t.setRendered(recs.map((r) => render(jobOf(t, r.id))));
    t.call({ stage: "post" });
    t.call({ stage: "post", role: "viewer", clip: recs[0].id, verdict: read("out") });
    const both = t.call({ stage: "post", role: "viewer", clip: recs[1].id, verdict: read("inSync") });
    expect(both.result.after).toMatch(/^Every rendered clip has its look/);
    expect(both.post).toContain("a model looked at every one.");
    expect(t.panel()!.records.post[recs[0].id].model).toBe("claude");
  });

  it("finding 9: a refused answer's errors stay small: a 300,000-character key never pushes the brief past the MCP cap", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const s = studio(recs);
    s.call({ depth: "rules" });
    s.setRendered([render(jobOf(s, recs[0].id))]);
    const brief = s.call({ stage: "post" });
    const size = { result: JSON.stringify(brief.result).length, panel: studioFileText(brief.panel).length };
    const out = s.call({ stage: "post", role: "viewer", clip: recs[0].id, verdict: { ...read("out"), ["k".repeat(300_000)]: 1 } });
    expect(out.result.accepted).toMatchObject({ ok: false, errors: [expect.stringMatching(/^\$: unknown field "k+…$/)] });
    expect(JSON.stringify(out.result).length).toBeLessThan(size.result + 2_000);
    expect(studioFileText(out.panel).length).toBeLessThan(size.panel + 2_000);
    // the brief fetched again: whole, with its messages and schema
    const again = s.call({ stage: "post" });
    expect(JSON.stringify(again.result).length).toBeLessThan(size.result + 2_000);
    expect(nextOf(again)).toMatchObject({ role: "viewer", clip: recs[0].id, messages: expect.any(Array), schema: expect.any(Object) });
  });

  it("finding 10: an open request for three clips refuses a brainstorm of one idea and asks again", () => {
    const s = studio([], "open3");
    expect(nextOf(s.call({ request: "three satisfying clips", wanted: 3 })).role).toBe("brainstormer");
    const one = s.call({ role: "brainstormer", verdict: { ideas: [{ template: "get-out-classic", mode: "classic", hook: "a", ending: "resolved", bucket: "standard", angle: "the last ring", basis: "none" }] } });
    expect(one.result.accepted).toMatchObject({ ok: false, errors: ["$.ideas: must have at least 3 items"] });
    expect(nextOf(one)).toMatchObject({ role: "brainstormer", errors: ["$.ideas: must have at least 3 items"] });
    expect(one.plan).toBeNull();
  });

  it("finding 11: makes the fix offered after a render as a clip of its own, which the panel then looks at; post.txt says how, then what came of it", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const id = recs[0].id;
    const s = studio(recs);
    s.call({ depth: "rules" });
    const first = jobOf(s, id);
    // no fix offered yet: nothing to make
    expect(studioRenderJob(s.plan, s.panel(), id, { fixed: true, copyOf })).toMatchObject({ ok: false, error: expect.stringMatching(/^No fix is offered for/) });
    s.setRendered([render(first)]);
    s.call({ stage: "post" });
    // the viewer misreads; the reviewer offers a new hook
    expect(nextOf(s.call({ stage: "post", role: "viewer", clip: id, verdict: { ...read("nothing"), watchToEnd: "maybe" } }))).toMatchObject({ role: "reviewer", clip: id });
    const hook = { action: "rewriteHook", text: "Watch it break out" };
    const offered = s.call({ stage: "post", role: "reviewer", clip: id, verdict: { verdict: "fix", confidence: "medium", answers: [], viewerAnswer: { accept: true, fix: hook }, fixes: [hook], why: "say what to watch" } });
    const call = { plan: ".agent-out/studio/t/plan.json", clip: id, fixed: true };
    expect(offered.result).toMatchObject({ accepted: { ok: true }, status: "done", fixed: [{ clip: id, fix: 'rewriteHook "Watch it break out"', call }] });
    expect(offered.post).toContain(`fix offered (rewriteHook "Watch it break out"): make the fixed version with render ${JSON.stringify(call)}, then review with "stage":"post" for its look`);
    expect(offered.post).not.toMatch(/plan it again/);
    expect(checkToolArgs("render", call).ok).toBe(true);
    expect(checkToolArgs("render", { fixed: true }).ok).toBe(false);
    // the fixed version: its own id and query, the new hook drawn, the same seed and melody; the same panel, the same job
    const fixed = jobOf(s, id, { fixed: true, copyOf });
    expect([fixed.clip, fixed.source, fixed.seed, fixed.melodyId, drawnHookText(fixed.base)]).toEqual([fixedIdOf(id), "fix", first.seed, first.melodyId, "Watch it break out"]);
    expect(fixed.query).not.toBe(first.query);
    expect(jobOf(s, id, { fixed: true, copyOf })).toEqual(fixed);
    // rendered, it joins the panel after the render for its own look
    s.setRendered([render(first), render(fixed)]);
    expect(nextOf(s.call({ stage: "post" }))).toMatchObject({ role: "viewer", clip: fixedIdOf(id) });
    const seen = s.call({ stage: "post", role: "viewer", clip: fixedIdOf(id), verdict: read("out") });
    expect(seen.result).toMatchObject({ status: "done", after: expect.stringMatching(/^Every rendered clip has its look/) });
    expect(seen.result.fixed).toBeUndefined();
    expect(seen.post).toContain(`fix offered (rewriteHook "Watch it break out"): made as ${fixedIdOf(id)}`);
    expect(seen.post).toContain(`Fixed version: ${fixedIdOf(id)} · hook on screen: Watch it break out · seed ${first.seed}`);
    expect(seen.post).toMatch(/Crew after the render \(the fixed version\): keep, the viewer read "out" \(makes sense: yes\)/);
    expect(seen.post).toContain(`Video: .agent-out/studio/t/${fixedIdOf(id)}/`);
    expect(Object.keys(s.panel()!.records.post).sort()).toEqual([id, fixedIdOf(id)].sort());
  });

  it("finding 11: a fix that needs the seed search makes its fixed version from a re-planned seed", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const id = recs[0].id;
    const s = studio(recs);
    s.call({ depth: "rules" });
    s.setRendered([render(jobOf(s, id))]);
    s.call({ stage: "post" });
    s.call({ stage: "post", role: "viewer", clip: id, verdict: { ...read("out"), watchToEnd: "no" } });
    const shorter = { action: "changeLength", bucket: "short" };
    const out = s.call({ stage: "post", role: "reviewer", clip: id, verdict: { verdict: "fix", confidence: "medium", answers: [], viewerAnswer: null, fixes: [shorter], why: "shorter" } });
    expect(out.result).toMatchObject({ accepted: { ok: true }, status: "done" });
    const made = jobOf(s, id, { fixed: true, copyOf });
    const own = jobOf(s, id);
    expect([made.clip, made.base.bucket, made.source]).toEqual([fixedIdOf(id), "short", "fix"]);
    expect(made.seconds).toBeLessThan(own.seconds);
    expect(made.seed).not.toBe(own.seed);
    // (without the clip's words the seed search cannot plan)
    expect(studioRenderJob(s.plan, s.panel(), id, { fixed: true })).toMatchObject({ ok: false, error: expect.stringMatching(/seed search/) });
  });

  it("finding 12: every prompt says when the rules answer as the panel counts it: after 4 refusals in a row", () => {
    const n = refusalsBeforeRules();
    expect(n).toBe(4);
    expect(REFUSALS_LINE).toBe(`after ${n} refusals in a row the rules answer for you`);
    for (const p of AGENT_PROMPTS.filter((x) => x.name.startsWith("crew-"))) {
      const made = studioPrompt(p.name, { studio: "s1" });
      expect(made.ok && made.prompt.messages[0].content.text, p.name).toContain(REFUSALS_LINE);
    }
    for (const f of studioAgentFiles().filter((x) => x.path.startsWith(".claude/agents/"))) {
      expect(f.text, f.path).toContain(REFUSALS_LINE);
      expect(f.text, f.path).not.toMatch(/after 3 refusals/);
    }
    expect(fs.readFileSync(path.join(ROOT, "docs", "agents", "STUDIO.md"), "utf8").replace(/\s+/g, " ")).toContain(`After ${n} refusals in a row (the first answer and its ${n - 1} retries) the rules answer for that role`);
  });
});

describe("the studio's second review round, findings 13-18 (--- studio ---)", () => {
  const features = (first: number): ClipFeatures => ({ v: 1, sampleHz: 4, motion: [0, 0.004, 0.006, 0.005, 0.004], firstMotionSec: first, peakMotionPos: 0.8, meanLuma: 0.08, meanSat: 0.5, darkShare: 0.85, soundEventsPerSec: 3, firstSoundSec: 0.1, gapEvents: 4, loopSeamDiff: 0.01, lufs: -14 });
  const render = (job: StudioRenderJob) => studioRenderRecord(job, { file: `${job.clip}/clip.webm`, mp4: null, world: job.plannedWorld, durationSec: job.base.timing.clipSec, frames: 900, laggedFrames: 0, watermarked: true, digest: "d", features: features(0.3), melodyPlayed: job.melodyId, sheet: `${job.clip}/sheet.png`, hookSheet: `${job.clip}/hook-sheet.png` });
  const jobOf = (s: ReturnType<typeof studio>, id: string) => {
    const made = studioRenderJob(s.plan, s.panel(), id);
    if (!made.ok) throw new Error(made.error);
    return made.job;
  };
  const stepOf = (text: string, n: number) => text.split("\n").find((l) => l.startsWith(`${n}. `)) ?? "";
  /** A tool call's arguments as a step shows it: `<tool> {…}` (the JSON read up to its closing brace), or the CLI's `<tool> --json '{…}'`. */
  const argsOf = (line: string, tool: string): Record<string, unknown> => {
    const cli = new RegExp(`${tool} --json '([^']*)'`).exec(line);
    if (cli) return JSON.parse(cli[1]) as Record<string, unknown>;
    if (!line.includes(`${tool} {`)) throw new Error(`no ${tool} call in: ${line}`);
    const at = line.indexOf(`${tool} {`) + tool.length + 1;
    let depth = 0;
    for (let i = at; i < line.length; i++) {
      depth += line[i] === "{" ? 1 : line[i] === "}" ? -1 : 0;
      if (depth === 0) return JSON.parse(line.slice(at, i + 1)) as Record<string, unknown>;
    }
    throw new Error(`no ${tool} call in: ${line}`);
  };

  it("finding 15: make-video's count reaches the panel on the plan route: asked for 5, the crew keeps 5 of the 7 it plans", () => {
    const made = studioPrompt("make-video", { count: "5", platform: "tiktok" });
    const text = made.ok ? made.prompt.messages[0].content.text : "";
    expect(text).toMatch(/^Make 5 short ball-physics videos for tiktok/);
    // step 3 plans two spare; step 4's first review call names the five to keep
    const plan = argsOf(stepOf(text, 3), "plan");
    expect(plan).toEqual({ template: "<id>", count: 7, platform: "tiktok", world: { width: 800, height: 450 }, studio: "<name>" });
    const review = argsOf(stepOf(text, 4), "review");
    expect(review).toEqual({ studio: "<name>", wanted: 5 });
    expect(checkToolArgs("plan", { ...plan, template: "get-out-classic", studio: "five" }).ok).toBe(true);
    expect(checkToolArgs("review", { ...review, studio: "five" }).ok).toBe(true);
    // followed as written, on a template, at depth rules: five keeps, the spare two left
    const recs = planned({ ...plan, template: "get-out-classic", studio: "five" } as Parameters<typeof studioPlan>[0]);
    expect(recs).toHaveLength(7);
    const s = studio(recs, "five");
    const out = s.call({ ...review, studio: "five", depth: "rules" } as StudioReviewInput);
    expect(out.result.notes).toContain("the pre-render panel starts: depth rules, 7 candidates yet, 5 wanted, roles in one context (the record says so)");
    const decision = out.result.decision as { keeps: unknown[]; left: { reason: string }[]; drops: unknown[] };
    expect(decision.keeps).toHaveLength(5);
    expect(decision.keeps.length + decision.left.length + decision.drops.length).toBe(7);
    // a later call that names another count changes nothing, and says so
    expect(s.call({ wanted: 2 }).result.notes).toContain("wanted 2 applies when a stage starts: this panel keeps 5 (restart to change it)");
    // every count from 1 to 8: the plan's spare, never past the crew's limit, and the review's wanted
    for (let n = 1; n <= STUDIO_CLIPS_MAX; n++) {
      const t = studioPrompt("make-video", { count: String(n) });
      const step = t.ok ? t.prompt.messages[0].content.text : "";
      expect([n, argsOf(stepOf(step, 3), "plan").count, argsOf(stepOf(step, 4), "review").wanted]).toEqual([n, Math.min(STUDIO_CLIPS_MAX, n + 2), n]);
    }
    // the plan tool's next step, the skill and STUDIO.md say the plan route's first review call takes it too
    expect(studioPlanNext("five", 7, {})).toContain('add "wanted" (the clips asked for; default 3, at most 7)');
    const skill = studioAgentFiles().find((f) => f.path.endsWith("/SKILL.md"))!.text;
    expect([argsOf(stepOf(skill, 3), "plan").count, argsOf(stepOf(skill, 4), "review")]).toEqual([5, { studio: "<studio>", wanted: 3, separation: "contexts" }]);
    const guide = fs.readFileSync(path.join(ROOT, "docs/agents/STUDIO.md"), "utf8");
    expect(guide).toContain(`review --json '{"studio":"rings","wanted":3}'`);
  });

  it("finding 17: the panel after the render plays its roles as the one before it did, and post.txt says how each played them", () => {
    const recs = planned({ template: "get-out-classic", count: 1, planSeed: 2 });
    const id = recs[0].id;
    const s = studio(recs);
    // the skill's step 4 names the separation; its step 6 does not
    s.call({ depth: "rules", separation: "contexts" });
    s.setRendered([render(jobOf(s, id))]);
    const post = s.call({ stage: "post", depth: "rules" });
    expect(post.result.notes).toContain("the post-render panel starts: depth rules, 1 candidates yet, 1 wanted, roles each in a context of its own");
    expect([s.panel()!.pre!.separation, s.panel()!.post!.separation, s.panel()!.records.post[id].separation]).toEqual(["contexts", "contexts", "contexts"]);
    expect(post.post).toContain("Before the render: 1 kept of 1 (rules; roles each in a context of its own).");
    expect(post.post).toContain("After the render: 1 kept of 1 rendered (rules; roles each in a context of its own); a model looked at 0 of them.");
    // a later call that names another separation changes nothing, and says so
    expect(s.call({ stage: "post", separation: "sameContext" }).result.notes).toContain("separation sameContext applies when a stage starts: this panel's record says contexts (restart to change it)");
    // a post-render panel that names its own keeps it; one before a panel that shared one context shares one too
    const t = studio(recs);
    t.call({ depth: "rules", separation: "contexts" });
    t.setRendered([render(jobOf(t, id))]);
    t.call({ stage: "post", depth: "rules", separation: "sameContext" });
    expect(t.panel()!.post!.separation).toBe("sameContext");
    const u = studio(recs);
    u.call({ depth: "rules" });
    u.setRendered([render(jobOf(u, id))]);
    expect(u.call({ stage: "post", depth: "rules" }).post).toContain("After the render: 1 kept of 1 rendered (rules; roles in one context)");
  });

  it("finding 18: the producer's brief says what is on screen and the numbers the clip has; a title or caption with another is refused", async () => {
    const rec = planned({ template: "get-out-classic", count: 1, planSeed: 2 })[0];
    const rings = rec.plan.settings.wallCount;
    const wrong = rings === 7 ? 6 : 7;
    const asked: { user: string; errors: string[] }[] = [];
    const model: CrewModel = async ({ brief, errors }) => {
      if (brief.role === "skeptic") return { reply: NOTHING };
      if (brief.role === "reviewer") return { reply: KEEP };
      if (brief.role === "producer") {
        asked.push({ user: brief.user, errors });
        const words = produced(brief.final as Record<string, unknown>);
        // first a ring count the clip does not have, in digits and in words; then the clip's own
        const title = asked.length === 1 ? `${wrong} rings, can it get out?` : `${rings} rings, can it get out?`;
        const caption = asked.length === 1 ? "Seven spinning rings, one gap each. Which ring falls last?" : "Spinning rings, one gap each. Which ring falls last?";
        return { reply: { ...words, clips: words.clips.map((c) => ({ ...c, title, caption })) } };
      }
      return { reply: {} };
    };
    const pre = await runPanel(createPanel({ stage: "pre", wanted: 1, candidates: [{ id: rec.id, clip: crewClipOfPlan(rec.plan, { run: rec.run }) }], who: "claude", separation: "sameContext" }), { model });
    expect(asked).toHaveLength(2);
    // the brief: the scene line and the clip's numbers, the ring count among them
    const kept = JSON.parse(/Kept clips \(JSON\): (.*)/.exec(asked[0].user)![1]) as { scene: string; numbers: number[]; payoffSec: number | null }[];
    expect(kept[0].scene).toContain(`${rings} spinning rings`);
    expect(kept[0].numbers).toContain(rings);
    expect(kept[0].numbers).not.toContain(wrong);
    expect(kept[0].payoffSec).toBe(Math.round(rec.plan.payoff.atSec! * 10) / 10);
    // the first answer is refused with rewriteHook's words, the second kept
    expect(asked[1].errors).toEqual(expect.arrayContaining([expect.stringMatching(new RegExp(`^clips: ${rec.id} title: ${wrong} is not a number this clip has \\(`))]));
    // ("Seven" in words: refused unless the clip has seven rings)
    expect(asked[1].errors.some((e) => /caption: 7 is not a number this clip has/.test(e))).toBe(rings !== 7);
    expect(pre.copy).toMatchObject({ source: "producer", clips: [{ title: `${rings} rings, can it get out?` }] });
  });

  // --- studio --- (step 2's review round 1, 15: the producer was told "balls moving in an arena" and refused the hoops' 8)
  it("step 2's finding 15: a template's own scene line reaches the producer as the viewer reads it, with the numbers it states", async () => {
    const rec = planned({ template: "line-up-hoops", count: 1, planSeed: 1, world: { width: 800, height: 450 } })[0];
    const hoops = rec.plan.settings.hpCount;
    const clip = crewClipOfPlan(rec.plan, { run: rec.run });
    const scene = templateSceneOf(clip)!;
    expect([scene.startsWith(`${hoops} hoops`), clipSceneOf(clip), screenView(clip).text.split("\n")]).toEqual([true, scene, expect.arrayContaining([`scene: ${scene}`])]);
    expect(sceneOf(clip.settings)).not.toBe(scene);
    // (a clip that left its template's mode is described by its settings, as before)
    const moved = { ...clip, settings: { ...clip.settings, mode: "classic" as const } };
    expect(clipSceneOf(moved)).toBe(sceneOf(moved.settings));
    const asked: { user: string; errors: string[] }[] = [];
    const title = `${hoops} hoops, ${hoops} beads`;
    const model: CrewModel = async ({ brief, errors }) => {
      if (brief.role === "skeptic") return { reply: NOTHING };
      if (brief.role === "reviewer") return { reply: KEEP };
      if (brief.role === "producer") {
        asked.push({ user: brief.user, errors });
        const words = produced(brief.final as Record<string, unknown>);
        return { reply: { ...words, clips: words.clips.map((c) => ({ ...c, title, caption: "Which bead lines up last?" })) } };
      }
      return { reply: {} };
    };
    const pre = await runPanel(createPanel({ stage: "pre", wanted: 1, candidates: [{ id: rec.id, clip }], who: "claude", separation: "sameContext" }), { model });
    const kept = JSON.parse(/Kept clips \(JSON\): (.*)/.exec(asked[0].user)![1]) as { scene: string; numbers: number[] }[];
    expect([kept[0].scene, kept[0].numbers.includes(hoops)]).toEqual([scene, true]);
    // the hoops' count is a number this clip has: the first answer is kept
    expect(asked).toHaveLength(1);
    expect(pre.copy).toMatchObject({ source: "producer", clips: [{ title }] });
  });
});

describe("the acceptance run's finding: a re-planned clip's words (--- studio ---)", () => {
  // (Get Out on Classic, plan seed 2: its payoff lands past 90 %, and the retime's seed search plans another length, so the hook's
  // seconds change. The acceptance run's producer read the old plan's caption, "Can it escape in 29 seconds?", beside the
  // clip's own 24-second hook, and 29 among the numbers the clip has; a producer out of budget would have posted it.)
  const late = { oneIdea: "One ball escapes the rings", objections: [{ id: "o1", kind: "payoffLate", evidence: ["beats.payoff"], severity: "major", note: "the escape comes late" }] };
  const retime = { action: "retimePayoff", targetPos: 0.85 };
  const fix = { verdict: "fix", confidence: "medium", answers: [{ objection: "o1", accept: true, reason: null, fix: retime }], viewerAnswer: null, fixes: [retime], why: "land the escape on time" };
  const numbersOf = (text: string) => (text.match(/\d+/g) ?? []).map(Number);

  it("the producer reads the new plan's caption and the new run's numbers, and its fallback posts the new plan's words", async () => {
    const rec = planned({ template: "get-out-classic", count: 1, planSeed: 2 })[0];
    const id = rec.id;
    const s = studio([rec]);
    s.call({ wanted: 1 });
    s.call({ role: "skeptic", clip: id, verdict: late });
    const out = s.call({ role: "reviewer", clip: id, verdict: fix });
    expect(out.result).toMatchObject({ accepted: { ok: true }, status: "call" });
    const re = s.panel()!.replans[id].plan;
    const gone = numbersOf(rec.plan.hook).filter((n) => !numbersOf(re.hook).includes(n));
    expect([re.hook === rec.plan.hook, gone.length > 0]).toEqual([false, true]);
    const next = nextOf(out);
    expect(next.role).toBe("producer");
    const kept = JSON.parse(/Kept clips \(JSON\): (.*)/.exec(next.messages[next.messages.length - 1].content)![1]) as { hook: string; numbers: number[]; templateCopy: { caption: string; hashtags: string[] } | null }[];
    expect(kept[0].hook).toBe(re.hook);
    // --- post-kit --- the template's words with the five hashtags a Reel takes
    expect(kept[0].templateCopy?.caption).toBe(captionToPaste(re));
    expect(kept[0].templateCopy?.hashtags).toEqual(re.post.hashtags.slice(0, 5));
    for (const n of gone) expect(kept[0].numbers).not.toContain(n);
    // a producer that never answers: the rules post the template's words, the re-planned plan's
    let done = out;
    for (let i = 0; i < 4 && done.result.status === "call"; i++) done = s.call({ role: "producer", verdict: { clips: [] } });
    expect(done.result.status).toBe("done");
    const copied = (done.result.decision as { copy: { source: string; clips: { title: string; caption: string }[] } }).copy;
    expect(copied).toMatchObject({ source: "template", clips: [{ title: re.hook, caption: captionToPaste(re) }] });
    expect(done.post).toContain(re.hook);
    expect(done.post).not.toContain(rec.plan.hook);
  }, 120_000);

  it("the app's way: a seed search that hands back its plan's words gives the panel's fallback those words", async () => {
    const rec = planned({ template: "get-out-classic", count: 1, planSeed: 2 })[0];
    const wordsOf = (plan: typeof rec.plan) => ({ name: plan.id, title: plan.hook, caption: plan.post.caption, hashtags: [...plan.post.hashtags] });
    const model: CrewModel = async ({ brief }) => ({ reply: brief.role === "skeptic" ? late : brief.role === "reviewer" ? fix : {} });
    let re: typeof rec.plan | null = null;
    const hand = await runPanel(createPanel({ stage: "pre", wanted: 1, off: ["producer"], candidates: [{ id: rec.id, clip: crewClipOfPlan(rec.plan, { run: rec.run }), post: wordsOf(rec.plan) }], who: "app", separation: "contexts" }), {
      model,
      replan: (_clip, need) => {
        const found = studioReplan(rec, need, copy);
        re = found?.plan ?? null;
        return found ? { clip: found.clip, post: wordsOf(found.plan) } : null;
      },
    });
    expect(re).not.toBeNull();
    expect(hand.clips[0].fix?.state).toBe("applied");
    expect(hand.copy).toMatchObject({ source: "template", clips: [{ title: re!.hook, caption: re!.post.caption }] });
  }, 120_000);
});

describe("research and the prompts (--- studio ---)", () => {
  it("digests the trend summary and the inspire dataset by our own searches, never another creator's title or channel", () => {
    const records = [
      { query: "ball escape", title: "SECRET TITLE", channel: "SECRET CHANNEL", views: 1000, durationSec: 20, features: { firstMotionSec: 0.2, cutsPerMin: 3, lufs: -12, bpm: 120, darkShare: 0.5 } },
      { query: "ball escape", title: "OTHER TITLE", channel: "OTHER CHANNEL", views: 3000, durationSec: 30, features: { firstMotionSec: 0.4 } },
      { query: "satisfying physics", title: "T", channel: "C", views: 10, durationSec: 15, features: null },
      { title: "no query" },
    ];
    const themes = inspireThemes(records);
    expect(themes.themes.map((t) => [t.query, t.videos, t.medianViews, t.medianSec, t.firstMotionSec])).toEqual([["ball escape", 2, 2000, 25, 0.3], ["satisfying physics", 1, 10, 15, null]]);
    expect(inspireThemes(records, "escape").themes).toHaveLength(1);
    const r = studioResearch({ playbook: fs.readFileSync(path.join(ROOT, "docs", "virality-playbook.md"), "utf8"), trends: TRENDS, now: Date.parse(`${TRENDS?.date ?? "2026-10-26"}T12:00:00Z`), inspire: records });
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/SECRET|OTHER TITLE|OTHER CHANNEL/);
    expect(r.brief.points.length).toBeGreaterThan(0);
    expect(r.brief.points.length).toBeLessThanOrEqual(5);
    expect(r.inspire.searches.map((t) => t.query)).toEqual(["ball escape", "satisfying physics"]);
    expect(r.trends).toMatchObject({ stale: false });
    // the searches are the digest's own lines where its budget has room (the trends and the playbook come first)
    expect(studioResearch({ playbook: null, trends: null, now: 0, inspire: records }).digest.text).toContain('[i1] inspire search "ball escape": 2 videos');
  });

  it("makes every prompt from the role cards: the same words the app's crew reads", () => {
    for (const p of AGENT_PROMPTS) {
      const args = Object.fromEntries(p.arguments.filter((a) => a.required).map((a) => [a.name, "s1"]));
      const made = studioPrompt(p.name, args);
      expect(made.ok, p.name).toBe(true);
      if (!made.ok) continue;
      const text = made.prompt.messages[0].content.text;
      if (p.name.startsWith("crew-")) expect(text, p.name).toContain(ROLE_SPECS[p.name.slice(5) as keyof typeof ROLE_SPECS].card);
      expect(text, p.name).toMatch(/review/);
    }
    expect(studioPrompt("crew-skeptic", { studio: "s1" }).ok && (studioPrompt("crew-skeptic", { studio: "s1" }) as { prompt: { messages: { content: { text: string } }[] } }).prompt.messages[0].content.text).toContain(SHARED_RUBRIC);
    expect(studioPrompt("crew-skeptic", {})).toMatchObject({ ok: false, error: expect.stringMatching(/needs studio/) });
    expect(studioPrompt("crew-skeptic", { studio: "../x" })).toMatchObject({ ok: false });
    const make = studioPrompt("make-video", { count: "2", request: "rings" });
    expect(make.ok && make.prompt.messages[0].content.text).toMatch(/watermark[\s\S]*never install a licence/);
    // the plan tool's route and an open request's both plan in the page's world, where render plays the clip
    const step3 = (make.ok ? make.prompt.messages[0].content.text : "").split("\n").find((l) => l.startsWith("3. "))!;
    expect(step3.split('"world":{"width":800,"height":450}').length - 1).toBe(2);
    // every prompt that sends the viewer to the sheets says how a client that cannot read files gets both as pictures
    for (const [name, args] of [["crew-viewer", { studio: "s1" }], ["make-video", {}], ["review-clip", { studio: "s1" }]] as const) {
      const made = studioPrompt(name, args);
      const text = made.ok ? made.prompt.messages[0].content.text : "";
      expect(text, name).toContain('frames {"path":"<look.clip>","image":true}');
      expect(text, name).toContain('frames {"path":"<look.clip>","image":true,"imageOf":"hook"}');
    }
  });
});

describe("the loop as the guides, the skill and the prompts show it (--- studio ---)", () => {
  it("plans in the page's world in every plan call they show, and for the platform asked for on both routes", () => {
    const skill = studioAgentFiles().find((f) => f.path.endsWith("/SKILL.md"))!.text;
    const texts: [string, string][] = [...["docs/agents/STUDIO.md", "docs/agents/CLI.md"].map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")] as [string, string]), ["SKILL.md", skill]];
    let calls = 0;
    for (const [file, text] of texts)
      for (const m of text.matchAll(/agent -- plan --json '([^']*)'/g)) {
        calls++;
        expect(JSON.parse(m[1]).world, `${file}: ${m[0]}`).toEqual({ width: 800, height: 450 });
      }
    expect(calls).toBeGreaterThanOrEqual(2);
    // the skill names the platform in its plan call and for an open request
    const line = (text: string, n: number) => text.split("\n").find((l) => l.startsWith(`${n}. `)) ?? "";
    expect(JSON.parse(/plan --json '([^']*)'/.exec(line(skill, 3))![1])).toMatchObject({ platform: "<reels|tiktok|shorts>" });
    expect(line(skill, 4)).toContain('`"platform"`');
    // the make-video prompt's platform reaches the plan call and the open request's review call alike
    const make = studioPrompt("make-video", { request: "two clips that break", count: "2", platform: "tiktok" });
    const step3 = line(make.ok ? make.prompt.messages[0].content.text : "", 3);
    expect(step3.split('"platform":"tiktok"').length - 1).toBe(2);
    expect(step3).toContain('review {"studio":"<name>","request":"two clips that break","wanted":2,"platform":"tiktok","world":{"width":800,"height":450}}');
    expect(checkToolArgs("review", { studio: "x", request: "two clips that break", wanted: 2, platform: "tiktok", world: { width: 800, height: 450 } }).ok).toBe(true);
    // that review call starts the brainstormer on the platform it names
    const s = studio([], "open");
    const brief = nextOf(s.call({ request: "two clips that break", wanted: 2, platform: "tiktok", world: { width: 800, height: 450 } }));
    expect(brief.role).toBe("brainstormer");
    expect(brief.messages.map((m) => m.content).join("\n")).toContain("Platform: tiktok");
  });
});

describe("the studio tools through the CLI (--- studio ---)", () => {
  it("plans into .agent-out/studio/<studio>/ (the same JSON twice), reviews there, and prints a prompt; nothing else is written", () => {
    const name = `vitest-studio-${process.pid}`;
    const dir = path.join(ROOT, ".agent-out", "studio", name);
    const none = `${dir}-none`;
    const gitStatus = () => spawnSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], { cwd: ROOT, encoding: "utf8" }).stdout;
    const before = gitStatus();
    try {
      const args = JSON.stringify({ template: "get-out-classic", count: 2, studio: name });
      const a = agent(["plan", "--json", args]);
      const b = agent(["plan", "--json", args]);
      expect(a.code).toBe(0);
      expect(a.stdout).toBe(b.stdout);
      expect(a.json.result).toMatchObject({ studio: name, planFile: `.agent-out/studio/${name}/plan.json`, count: 2 });
      expect(fs.existsSync(path.join(dir, "plan.json"))).toBe(true);
      const r = agent(["review", "--json", JSON.stringify({ studio: name })]);
      expect(r.code).toBe(0);
      expect(r.json.result).toMatchObject({ status: "call", next: { role: "skeptic" }, files: { panel: `.agent-out/studio/${name}/panel.json` } });
      const bad = agent(["review", "--json", "-"], JSON.stringify({ studio: name, role: "skeptic", clip: r.json.result.next.clip, verdict: { oneIdea: "x", objections: [{ id: "o1", kind: "nope", evidence: [], severity: "minor", note: "" }] } }));
      expect(bad.json.result.accepted).toMatchObject({ ok: false });
      const s = agent(["score", "--json", JSON.stringify({ studio: name, clip: r.json.result.next.clip })]);
      expect(s.json.result).toMatchObject({ source: "panel", pass: true });
      const prompt = agent(["--prompt", "crew-viewer", "--json", JSON.stringify({ studio: name })]);
      expect(prompt.json).toMatchObject({ ok: true, prompt: "crew-viewer", result: { messages: [{ role: "user", content: { type: "text" } }] } });
      expect(agent(["--prompt", "crew-viewer", "--json", "{}"]).code).toBe(2);
      // score writes nothing (MCP lists it read-only), and a refused review writes nothing: no empty studio is left behind
      const missing = agent(["score", "--json", JSON.stringify({ studio: `${name}-none`, clip: "x" })]);
      expect([missing.code, missing.json.error]).toEqual([1, expect.stringMatching(/No plan\.json/)]);
      expect(agent(["review", "--json", JSON.stringify({ studio: `${name}-none` })]).code).toBe(1);
      expect(fs.existsSync(none)).toBe(false);
      expect(gitStatus()).toBe(before);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(none, { recursive: true, force: true });
    }
  }, 240_000);

  it("render v3 asks the page's bot handle for version 3, its melody and its world, and keeps the free-render refusals", () => {
    const browser = fs.readFileSync(path.join(ROOT, "scripts", "agent", "browser.mjs"), "utf8");
    expect(browser).toMatch(/renderInPage\(page, job\.query, \{ seconds: job\.seconds, melodyId: job\.melodyId \}, 3\)/);
    expect(browser).toMatch(/if \(result\.watermarked !== true\) throw new Error/);
    const bot = fs.readFileSync(path.join(ROOT, "src", "components", "simulator", "useViralBot.ts"), "utf8");
    expect(bot).toMatch(/version: 3,/);
    expect(bot).toMatch(/world: latest\.current\.getWorld\(\), melodyId: played/);
  });
});

describe("AI studio step 8: every ready template, the MCP's size and a fixed version counted once (--- studio ---)", () => {
  const WORLD = { width: 800, height: 450 };
  const COPIES = { en, pl, es } as unknown as Record<string, { ViralBot: Record<string, unknown> }>;
  const ready = readyTemplates("all");
  /**
   * --- studio --- (step 2's review round 1, 20) The ready templates the studio plans: all but the ones whose every length runs past
   * its 60 s render (Fight League's bracket, long only), which the website's Bot section and viral-bot.mjs still plan.
   */
  const inStudio = studioTemplatesOf("all");
  /** The first platform a template's buckets fit (the one the whole table measured it on first). */
  const platformOf = (id: string) => BOT_PLATFORMS.find((p) => { const r = templateRecipeById(id)!; return !r.buckets || r.buckets.some((b) => PLATFORMS[p].buckets.includes(b)); })!;
  /** A tool result as the MCP server hands it on: every content block counted, the text never cut. */
  const fitsMcp = (result: unknown, where: string) => {
    const out = toolResult({ ok: true, result: JSON.parse(JSON.stringify(result)) });
    expect(resultChars(out), where).toBeLessThanOrEqual(MAX_RESULT_CHARS);
    expect((out.content[0] as { text: string }).text, where).toBe(JSON.stringify(result));
    return resultChars(out);
  };
  const records = new Map<string, StudioPlanFile["plans"][number]>();

  it("the templates tool lists every ready template with its words in en, pl and es, the menu offers each, and a mode names its own", () => {
    const ids = ready.map((t) => t.id);
    expect(ids).toEqual(allTemplates().filter((t) => t.ready).map((t) => t.id));
    for (const locale of BOT_LOCALES) {
      const listed = studioTemplates({ family: "all" }, COPIES[locale].ViralBot);
      expect(listed.templates.map((x) => x.id), locale).toEqual(ids);
      for (const x of listed.templates) {
        const words = (x as { words?: Record<string, string> }).words;
        expect([locale, x.id, typeof words?.name, typeof words?.hook]).toEqual([locale, x.id, "string", "string"]);
        expect(words!.hook.trim().length, `${locale} ${x.id}`).toBeGreaterThan(0);
      }
    }
    // --- studio --- (step 2's review round 1, 20) the menu offers what the studio renders: every ready template but the bracket
    expect(templateMenu("all").map((m) => m.template)).toEqual(rankedTemplates(inStudio).map((t) => t.id));
    expect(ids.filter((id) => !inStudio.some((t) => t.id === id))).toEqual(["who-wins-fight-league-bracket"]);
    // the default menus leave the battle family out, as the daily bot does; asked for, it is all there
    expect(templateMenu().map((m) => m.template)).toEqual(rankedTemplates(readyTemplates()).map((t) => t.id));
    expect(studioTemplates({ family: "battle", copy: false }, copy).templates.map((x) => x.id)).toEqual(readyTemplates("battle").map((t) => t.id));
    // the mode route: each mode's ready templates and nothing else, in the tool's listing and in the plan's sources
    for (const mode of new Set(ids.map((id) => ready.find((t) => t.id === id)!.mode))) {
      const own = ready.filter((t) => t.mode === mode).map((t) => t.id);
      expect([mode, studioTemplates({ family: "all", mode, copy: false }, copy).templates.map((x) => x.id)]).toEqual([mode, own]);
      const src = planSources({ mode, family: "all" });
      expect([mode, src.ok && src.sources.map((x) => (x.kind === "template" ? x.info.id : x.recipe.id))]).toEqual([mode, inStudio.filter((t) => t.mode === mode).map((t) => t.id)]);
      // --- studio --- (step 2's review round 1, 18) and without a family, the default one's: a battle mode's none, as the listing
      const offered = readyTemplates().filter((t) => t.mode === mode).map((t) => t.id);
      const plain = planSources({ mode });
      expect([mode, plain.ok ? plain.sources.map((x) => (x.kind === "template" ? x.info.id : x.recipe.id)) : []]).toEqual([mode, offered]);
      expect([mode, studioTemplates({ mode, copy: false }, copy).templates.map((x) => x.id)]).toEqual([mode, offered]);
    }
    // every binding that waits says why: its measured reason, in the listing and in the plan's refusal
    const listed = studioTemplates({ family: "all", copy: false }, copy).bindings;
    for (const b of BINDINGS.filter((x) => EXPERIMENTAL[x.mode])) {
      expect(listed.find((x) => x.mode === b.mode)).toMatchObject({ tier: "experimental", ready: false, waits: EXPERIMENTAL[b.mode] });
      const refused = studioPlan({ mode: b.mode }, copy);
      expect(!refused.ok && refused.error, b.mode).toContain(EXPERIMENTAL[b.mode]!);
    }
    // --- studio --- (step 2's review round 1, 17) a proven binding whose every variant is hidden waits too: its variants' reasons
    for (const b of BINDINGS.filter((x) => !x.ready && !EXPERIMENTAL[x.mode])) {
      const reasons = b.variants.filter((v) => v.hidden).map((v) => `${v.id}: ${v.hidden}`);
      expect([b.mode, b.tier, reasons.length > 0]).toEqual([b.mode, "proven", true]);
      expect(listed.find((x) => x.mode === b.mode)).toMatchObject({ ready: false, waits: `hidden: ${reasons.join("; ")}` });
      const refused = studioPlan({ mode: b.mode, family: "all" }, copy);
      expect(!refused.ok && refused.error, b.mode).toContain(`hidden: ${reasons.join("; ")}`);
    }
    expect(BINDINGS.filter((x) => !x.ready && !EXPERIMENTAL[x.mode]).map((x) => x.mode)).toEqual(expect.arrayContaining(["race"]));
    // --- studio --- (studio2 review round 2, 20) plan by a waiting template's id gives the reason plan by its mode gives: an experimental
    // binding's measured one (aim-paddle was refused with its outcome, "one life, its GAME OVER"), a hidden variant its own
    for (const b of BINDINGS.filter((x) => !x.ready)) {
      for (const v of b.variants) {
        const byId = studioPlan({ template: v.id, family: "all" }, copy);
        const byMode = studioPlan({ mode: b.mode, family: "all" }, copy);
        const reason = EXPERIMENTAL[b.mode] ?? v.hidden!;
        expect([v.id, !byId.ok && byId.error.includes(reason), !byMode.ok && byMode.error.includes(reason)]).toEqual([v.id, true, true]);
        if (EXPERIMENTAL[b.mode] && b.note && !EXPERIMENTAL[b.mode]!.includes(b.note)) expect([v.id, !byId.ok && byId.error.includes(b.note)]).toEqual([v.id, false]);
      }
    }
    expect(listed.filter((x) => "waits" in x).map((x) => x.mode)).toEqual(BINDINGS.filter((x) => !x.ready).map((x) => x.mode));
    expect(listed.filter((x) => x.ready).some((x) => "waits" in x)).toBe(false);
  });

  it("plans every ready template by its id, in the page's world on a platform it fits, in the Simple look and linked to the live site", { timeout: 240_000 }, () => {
    for (const t of inStudio) {
      const [r] = planned({ template: t.id, count: 1, planSeed: 1, maxSeeds: 1, world: WORLD, platform: platformOf(t.id), family: "all" });
      expect([t.id, r.plan.template, r.plan.mode, r.plan.look, r.plan.world]).toEqual([t.id, t.id, t.mode, "simple", WORLD]);
      expect(r.plan.shareUrl.startsWith(`${STUDIO_SITE_URL}/en/simulator/?`), t.id).toBe(true);
      records.set(t.id, r);
    }
    expect(records.size).toBe(inStudio.length);
  });

  // --- studio --- (step 2's review round 1, 20) Fight League's bracket fills the long length only: every plan of it ran past the
  // render's 60 s (62–88 s at 800 × 450), and render asked for "a short or standard bucket" the plan tool could not give it
  it("leaves out a ready template whose every plan runs past the render, with its reason in the listing, the plan's refusal and render's advice", () => {
    const why = studioRenderRefusal(templateRecipeById("who-wins-fight-league-bracket")!);
    expect(why).toMatch(/long length only \(60–90 s\), past the toolbox's 60 s render/);
    // --- studio --- (studio2 review round 2, 24) it sends no one to viral-bot.mjs to render the template, which it refuses without
    // --dry-run: the website's Bot section renders it, viral-bot.mjs only the recipe in its rotation's long clips
    expect(why).toContain("the website's Bot section plans and renders it; viral-bot.mjs plans the template with --dry-run only, and renders the recipe only in its rotation's long clips (--bucket long with --family all or battle)");
    for (const t of ready) expect([t.id, studioRenderRefusal(templateRecipeById(t.id)!) === null]).toEqual([t.id, inStudio.some((x) => x.id === t.id)]);
    const listed = studioTemplates({ family: "all", copy: false }, copy);
    expect(listed.templates.find((x) => x.id === "who-wins-fight-league-bracket")).toMatchObject({ notInStudio: why });
    expect(listed.templates.filter((x) => "notInStudio" in x).map((x) => x.id)).toEqual(["who-wins-fight-league-bracket"]);
    expect(listed.counts).toMatchObject({ readyInFamily: ready.length, inStudio: inStudio.length });
    for (const input of [{ template: "who-wins-fight-league-bracket" }, { recipe: "fight-bracket" }]) {
      const refused = studioPlan({ ...input, family: "all", bucket: "standard" }, copy);
      expect([JSON.stringify(input), !refused.ok && refused.error.includes(why!)]).toEqual([JSON.stringify(input), true]);
    }
    // the mode route plans its other templates; render's advice names a length the plan tool can give
    const fl = planSources({ mode: "fightLeague", family: "all" });
    expect(fl.ok && fl.sources.map((x) => (x.kind === "template" ? x.info.id : x.recipe.id))).not.toContain("who-wins-fight-league-bracket");
    const [long] = planned({ template: "get-out-classic", count: 1, planSeed: 1, maxSeeds: 1, bucket: "long", platform: "tiktok" });
    expect(long.plan.settings.recordingDuration).toBeGreaterThan(60);
    const job = studioRenderJob(studio([long]).plan, null, long.id);
    expect(!job.ok && job.error).toMatch(/plan it again with "bucket" "short" or "standard"\)$/);
  }, 120_000);

  it("keeps every studio result within the MCP's 200 KB counted after base64: the templates of every family and locale, the largest plan, the brainstormer's brief", () => {
    let largest = 0;
    for (const family of ["default", "all", ...BOT_FAMILIES] as const) for (const locale of BOT_LOCALES) largest = Math.max(largest, fitsMcp(studioTemplates({ family }, COPIES[locale].ViralBot), `templates ${family} ${locale}`));
    // the templates listing has room to grow: under half the cap with every template's words
    expect(largest).toBeLessThan(MAX_RESULT_CHARS / 2);
    // the plan tool's result for its most plans (STUDIO_PLAN_MAX), made of the largest plans of every ready template
    expect(records.size, "the plans of the test above").toBe(inStudio.length);
    const size = (r: StudioPlanFile["plans"][number]) => JSON.stringify(studioEntry(r)).length;
    const top = [...records.values()].sort((a, b) => size(b) - size(a)).slice(0, STUDIO_PLAN_MAX);
    fitsMcp({ studio: "size", planFile: ".agent-out/studio/size/plan.json", planHash: "0".repeat(16), count: top.length, plans: top.map((r) => studioEntry(r, { others: othersOf(top, r.id) })), next: studioPlanNext("size", top.length, {}) }, "plan");
    // the brainstormer's brief: the menu of every ready template with its hook's words
    const brief = studio([], "menu").call({ request: "three clips of every kind", family: "all", world: WORLD });
    expect(nextOf(brief).role).toBe("brainstormer");
    fitsMcp(brief.result, "brainstormer");
  });

  it("counts a clip and its fixed version as one keep after the render: the decision, its after line and post.txt say the owner picks one", () => {
    const features: ClipFeatures = { v: 1, sampleHz: 4, motion: [0, 0.004, 0.006, 0.005, 0.004], firstMotionSec: 0.3, peakMotionPos: 0.8, meanLuma: 0.08, meanSat: 0.5, darkShare: 0.85, soundEventsPerSec: 3, firstSoundSec: 0.1, gapEvents: 4, loopSeamDiff: 0.01, lufs: -14 };
    const render = (job: StudioRenderJob) => studioRenderRecord(job, { file: `${job.clip}/clip.webm`, mp4: null, world: job.plannedWorld, durationSec: job.base.timing.clipSec, frames: 900, laggedFrames: 0, watermarked: true, digest: "d", features, melodyPlayed: job.melodyId, sheet: `${job.clip}/sheet.png`, hookSheet: `${job.clip}/hook-sheet.png` });
    const read = (whatHappens: string) => ({ whatHappens, understood: "a ball and rings", waitingFor: "the end", clearBySec: 1, distractions: [], watchToEnd: "yes" });
    const recs = [...planned({ template: "get-out-classic", count: 1, planSeed: 2 }), ...planned({ template: "line-up-pendulum", count: 1, planSeed: 2 })];
    const [id, other] = recs.map((r) => r.id);
    const s = studio(recs);
    s.call({ depth: "rules", wanted: 2 });
    const jobOf = (clip: string, fixed = false) => {
      const made = studioRenderJob(s.plan, s.panel(), clip, fixed ? { fixed: true, copyOf } : {});
      if (!made.ok) throw new Error(made.error);
      return made.job;
    };
    const first = [render(jobOf(id)), render(jobOf(other))];
    s.setRendered(first);
    s.call({ stage: "post" });
    // the first clip is misread, and the reviewer offers a new hook: made as its fixed version, which the viewer reads right
    s.call({ stage: "post", role: "viewer", clip: id, verdict: { ...read("nothing"), watchToEnd: "maybe" } });
    const hook = { action: "rewriteHook", text: "Watch it break out" };
    s.call({ stage: "post", role: "reviewer", clip: id, verdict: { verdict: "fix", confidence: "medium", answers: [], viewerAnswer: { accept: true, fix: hook }, fixes: [hook], why: "say what to watch" } });
    s.call({ stage: "post", role: "viewer", clip: other, verdict: read("inSync") });
    s.setRendered([...first, render(jobOf(id, true))]);
    const done = s.call({ stage: "post", role: "viewer", clip: fixedIdOf(id), verdict: read("out") });
    expect(done.result.status).toBe("done");
    // the panel's own pick keeps all three renders; the studio counts two clips, one of them in two versions
    const panelKeeps = panelDecision(s.panel()!.post!).keeps.map((k) => k.id).sort();
    expect(panelKeeps).toEqual([id, fixedIdOf(id), other].sort());
    const decision = done.result.decision as { keeps: { id: string; versions?: string[] }[]; clips: number; renders: number; versions: { clip: string; fixed: string; kept: string[] }[] };
    expect(decision.keeps).toHaveLength(2);
    expect(decision.keeps.filter((k) => k.versions).map((k) => k.versions)).toEqual([[id, fixedIdOf(id)]]);
    expect(decision.keeps.map((k) => k.id)).toContain(other);
    expect([decision.clips, decision.renders, decision.versions]).toEqual([2, 3, [{ clip: id, fixed: fixedIdOf(id), kept: [id, fixedIdOf(id)] }]]);
    expect(postCount(s.panel()!.post!)).toMatchObject({ clips: 2, renders: 3 });
    expect(done.result.after).toMatch(/^Every rendered clip has its look/);
    expect(done.result.after).toContain(`2 kept of 2 clips (3 renders), a clip and its fixed version counted as one: ${id} or its fixed version ${fixedIdOf(id)}, the owner picks one.`);
    expect(done.post).toContain(`After the render: 2 kept of 2 rendered clips (quick; roles in one context); a model looked at all 3 renders. A clip and its fixed version count as one: ${id} or its fixed version ${fixedIdOf(id)}, the owner picks one.`);
    expect(done.post).not.toMatch(/3 kept of 3/);
    expect(done.post).toContain(`Pick one: ${id} or ${fixedIdOf(id)}. Both versions are kept and count as one clip.`);
    // the hand-over says so too: the make-video prompt and the skill
    const make = studioPrompt("make-video", {});
    const skill = studioAgentFiles().find((f) => f.path.endsWith("/SKILL.md"))!.text;
    for (const text of [make.ok ? make.prompt.messages[0].content.text : "", skill]) expect(text).toContain("A clip with its fixed version beside it is one clip in two versions: count it once, as post.txt does; the owner picks the version.");
  });

  it("docs/agents/STUDIO.md names every ready template and every binding that waits", () => {
    const doc = fs.readFileSync(path.join(ROOT, "docs", "agents", "STUDIO.md"), "utf8");
    for (const t of ready) expect(doc, t.id).toContain(`\`${t.id}\``);
    for (const t of allTemplates().filter((x) => !x.ready)) expect(doc, t.id).toContain(`\`${t.id}\``);
    // and no template id it names is unknown
    const known = new Set(allTemplates().map((t) => t.id));
    const named = [...doc.matchAll(/`((?:get-out|smash|fill|count|who-wins|aim|line-up|on-the-beat|reveal|lab-game)-[a-z0-9-]+)`/g)].map((m) => m[1]);
    expect(named.filter((id) => !known.has(id))).toEqual([]);
  });
});

// --- studio --- (studio2 review round 2, 18) the studio pitches, plans, keeps and fixes only clips its render plays: Classic's and
// Pendulum Wave's long ideas (63 s and 86 s) were planned and kept, then render refused them, and a reviewer's changeLength to long ran
describe("the studio2 review's second round, finding 18: only lengths the render plays (--- studio ---)", () => {
  const WORLD = { width: 800, height: 450 };
  const viewerRead = { whatHappens: "out", understood: "a ball escapes rings", waitingFor: "the escape", clearBySec: 1, distractions: [], watchToEnd: "yes" };

  it("offers the brainstormer the short and standard lengths only: its menu, its brief's lines, its schema and its card", () => {
    expect([RENDER_MAX_SEC, RENDER_BUCKETS]).toEqual([60, ["short", "standard"]]);
    const menu = templateMenu("all", copy as never);
    for (const m of menu) {
      expect([m.template, m.buckets!.length > 0, m.buckets!.every((b) => RENDER_BUCKETS.includes(b))]).toEqual([m.template, true, true]);
      expect([m.template, m.buckets]).toEqual([m.template, (templateRecipeById(m.template)!.buckets ?? LENGTH_BUCKETS).filter((b) => b !== "long")]);
    }
    // the templates the review reported: their recipes fill the long length too, and the menu leaves it out
    for (const id of ["get-out-classic", "line-up-pendulum"]) expect([id, templateRecipeById(id)!.buckets ?? LENGTH_BUCKETS, menu.find((m) => m.template === id)!.buckets]).toEqual([id, expect.arrayContaining(["long"]), ["short", "standard"]]);
    const out = studio([], "bs18").call({ request: "three clips", wanted: 3, world: WORLD, family: "all" });
    const next = nextOf(out);
    expect(next.role).toBe("brainstormer");
    const items = ((next.schema.properties as Record<string, { items: { oneOf: { properties: { bucket: { enum: string[] }; template: { const: string } } }[] } }>).ideas.items.oneOf);
    expect(items.length).toBe(menu.length);
    for (const item of items) expect([item.properties.template.const, item.properties.bucket.enum.includes("long")]).toEqual([item.properties.template.const, false]);
    const user = next.messages.find((m) => m.role === "user")!.content;
    expect(user).toMatch(/^- get-out-classic \(getOut, proven[^)]*\): classic; a "[^"]+"; endings resolved, cliffhanger; lengths short, standard$/m);
    expect(user.split("\n").filter((l) => l.startsWith("- ")).every((l) => / lengths (short|standard)(, standard)?$/.test(l))).toBe(true);
    expect(ROLE_SPECS.brainstormer.card).toContain("bucket: short, standard or long, one its menu line lists");
  });

  it("refuses an open request's long idea, and plans the same ideas at a length the render plays", () => {
    const s = studio([], "bs18b");
    s.call({ request: "three clips", wanted: 3, world: WORLD });
    const idea = (template: string, mode: string, bucket: string) => ({ template, mode, hook: "a", ending: "resolved", bucket, angle: "", basis: "none" });
    const refused = s.call({ role: "brainstormer", verdict: { ideas: [idea("get-out-classic", "classic", "long"), idea("smash-spiral-glass", "spiralGlass", "standard"), idea("line-up-pendulum", "pendulum", "long")] } });
    expect(refused.result.accepted).toMatchObject({ ok: false });
    expect(JSON.stringify((refused.result.accepted as { errors: string[] }).errors)).toMatch(/bucket/);
    expect(refused.plan).toBeNull();
    const accepted = s.call({ role: "brainstormer", verdict: { ideas: [idea("get-out-classic", "classic", "standard"), idea("smash-spiral-glass", "spiralGlass", "standard"), idea("line-up-pendulum", "pendulum", "standard")] } });
    expect(accepted.result.accepted).toMatchObject({ ok: true });
    expect(accepted.plan!.plans.length).toBe(3);
    for (const r of accepted.plan!.plans) expect([r.id, r.plan.settings.recordingDuration <= RENDER_MAX_SEC]).toEqual([r.id, true]);
  }, 120_000);

  it("drops a planned clip past the render before any model looks at it, and keeps none it cannot render", () => {
    const [long] = planned({ template: "line-up-pendulum", count: 1, planSeed: 1, maxSeeds: 1, bucket: "long", platform: "reels" });
    const [fits] = planned({ template: "get-out-classic", count: 1, planSeed: 1, maxSeeds: 1, platform: "reels" });
    expect([long.plan.settings.recordingDuration > RENDER_MAX_SEC, fits.plan.settings.recordingDuration <= RENDER_MAX_SEC]).toEqual([true, true]);
    const s = studio([long, fits], "len18");
    const first = s.call({ wanted: 2 });
    expect(nextOf(first)).toMatchObject({ role: "skeptic", clip: fits.id });
    const pre = s.panel()!.pre!;
    expect(pre.maxClipSec).toBe(RENDER_MAX_SEC);
    expect(pre.clips.find((c) => c.id === long.id)).toMatchObject({ status: "done", verdict: "drop", dropWhy: "tooLong" });
    expect(pre.log).toContain(`measure ${long.id}: dropped, ${long.plan.settings.recordingDuration} s long, past the render's 60 s`);
    const done = s.call({ role: "skeptic", clip: fits.id, verdict: NOTHING });
    const decision = panelDecision(s.panel()!.pre!);
    expect(decision.keeps.map((k) => k.id)).toEqual([fits.id]);
    expect(decision.drops).toEqual([expect.objectContaining({ id: long.id, reason: "tooLong" })]);
    expect(done.ok).toBe(true);
    // the app's own panel has no such limit: a long clip is a clip there
    const app = createPanel({ stage: "pre", wanted: 1, candidates: [{ id: long.id, clip: crewClipOfPlan(long.plan, { run: long.run }) }] });
    expect(app.maxClipSec).toBeUndefined();
    expect(app.clips[0].dropWhy).not.toBe("tooLong");
  }, 120_000);

  it("never asks the seed search for a long clip: changeLength past the render is refused, by the reviewer's schema and by the fix compiler", () => {
    const [r] = planned({ template: "get-out-classic", count: 1, planSeed: 1, maxSeeds: 1, platform: "reels" });
    const clip = crewClipOfPlan(r.plan, { run: r.run });
    const toLong = [{ action: "changeLength" as const, bucket: "long" as const }];
    expect(compileFixes(clip, toLong).errors).toEqual([]);
    expect(compileFixes(clip, toLong, { maxClipSec: RENDER_MAX_SEC }).errors).toEqual(["changeLength: a long clip runs to 90 s, past the render's 60 s (it takes short, standard)"]);
    expect(compileFixes(clip, [{ action: "changeLength", bucket: "short" }], { maxClipSec: RENDER_MAX_SEC }).errors).toEqual([]);
    // the studio's reviewer brief: its schema names short and standard only, its data says why
    const s = studio([r], "fix18");
    s.call({ depth: "thorough", wanted: 1 });
    s.call({ role: "viewer", clip: r.id, verdict: viewerRead });
    const next = nextOf(s.call({ role: "skeptic", clip: r.id, verdict: NOTHING }));
    expect(next).toMatchObject({ role: "reviewer", clip: r.id });
    expect(JSON.stringify(next.schema)).toContain('"changeLength"},"bucket":{"enum":["short","standard"]}');
    expect(next.messages.find((m) => m.role === "user")!.content).toContain("changeLength may name: short, standard (the render plays 60 s at most).");
    const asked = s.call({ role: "reviewer", clip: r.id, verdict: { ...KEEP, verdict: "fix", confidence: "medium", fixes: toLong, why: "a longer build-up" } });
    expect(asked.result.accepted).toMatchObject({ ok: false });
    expect(JSON.stringify((asked.result.accepted as { errors: string[] }).errors)).toMatch(/bucket|long/);
  }, 120_000);
});
