import fs from "node:fs";
import path from "node:path";
import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import { captionFileText, captionToPaste } from "@/lib/bot/output";
import { planTemplate } from "@/lib/bot/planner";
import { DEFAULT_CLIP_EDIT, clipTimeline } from "@/lib/clipEdit/spec";
import { drawEditFrame } from "@/lib/clipEdit/draw";
import { cutOnQuestion, rememberedEdit } from "@/lib/clipEdit/propose";
import { clipQuestionOf } from "@/lib/clipQuestion";
import { defaultCaption } from "@/lib/captions";
import { MODE_IDS } from "@/lib/physics/types";
import { composePost, emptyDraft, platformHashtags, type PublishDraft } from "@/lib/publish/caption";
import { offerPublishClip, publishClips, resetPublishClips, setPublishClipKit, setPublishClipMarks } from "@/lib/publish/clips";
import { PublishController, sendPlan } from "@/lib/publish/controller";
import { defaultDraft } from "@/lib/publish/copy";
import { coverFileName, coverPicture, coverSecOf, cutMarks, type CoverDeps } from "@/lib/publish/cover";
import { postNotes, tiktokMarkNote, POST_NOTES } from "@/lib/publish/notes";
import { HASHTAG_ASK, LIMITS, POST_RULES, PUBLISH_PLATFORMS, hashtagsToPost, hashtagsUnder } from "@/lib/publish/platforms";
import type { FetchLike } from "@/lib/publish/youtube";
import { startSettings } from "@/lib/studioLooks";
import { ROLE_SPECS, normaliseProducer } from "@/lib/crew/roles";
import { normaliseCopyResult, normaliseMakeVideosResult } from "@/lib/desktop/ai/normalise";
import { normalisePlanResult, planTask, platformGuidance, type PlanResult } from "@/lib/desktop/ai/plan";
import { planSource } from "@/lib/desktop/queueSources";
import { postText } from "@/lib/desktop/publish";
import { defaultTextFor, hashtagCount } from "@/lib/desktop/socialCard";
import { toQueueProposals } from "@/lib/desktop/autopilot";
import type { PostizChannel } from "@/lib/desktop/contract";
import { PlanStore, copyTask, makeVideosTask, type StudioPorts } from "@/lib/desktop/ai/studio";
import { defaultSettings } from "@/lib/settings";

/*
 * --- post-kit --- What the Publish block prepares for a post: the words open with the question the clip shows, TikTok and
 * Instagram get five hashtags in all, a note shows only where a platform's rule applies and stops nothing, and Save cover
 * picture takes a frame inside the finished file.
 */

const MESSAGES = { en, pl, es } as const;
const read = (file: string) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const draftOf = (messages: (typeof MESSAGES)[keyof typeof MESSAGES], mode: string, more: Partial<Parameters<typeof defaultDraft>[0]> = {}) =>
  defaultDraft({
    copy: messages.ViralBot,
    strings: { title: messages.Publish.defaultTitle, caption: messages.Publish.defaultCaption },
    modeName: "Name",
    mode,
    modeDescription: (messages.Modes as unknown as Record<string, { description: string }>)[mode].description,
    site: "JumpingBallsLive",
    ...more,
  });

describe("the words of a clip that shows a question", () => {
  it("open with it, title and first caption line, and ask nothing else: all 50 modes, in en, pl and es", () => {
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      for (const mode of MODE_IDS) {
        const at = `${locale} ${mode}`;
        const question = (messages.ClipHooks as Record<string, string>)[mode];
        const d = draftOf(messages, mode, { question });
        expect(d.title, at).toBe(question);
        const lines = d.caption.split("\n\n");
        expect(lines[0], at).toBe(question);
        expect(lines.slice(1).join(" "), at).not.toContain("?");
        expect(lines.at(-1), at).toBe(messages.Publish.defaultCaption.replace("{site}", "JumpingBallsLive"));
        expect(d.source, at).toBe("mode");
        for (const platform of ["tiktok", "instagram"] as const) {
          const post = composePost(d, platform);
          expect(post.hashtags.length, `${at} ${platform}`).toBeLessThanOrEqual(5);
          expect(post.manyHashtags, `${at} ${platform}`).toBe(false);
        }
        expect(composePost(d, "youtube").hashtags[0], at).toBe("#Shorts");
      }
    }
  });

  it("say a statement once: no sentence of the caption repeats the second opening's line, and the caption is never the line alone", () => {
    const say = (messages: (typeof MESSAGES)[keyof typeof MESSAGES], mode: string) => draftOf(messages, mode, { question: (messages.ClipHooksAlt as Record<string, string>)[mode] }).caption.split("\n\n");
    expect(say(en, "classic").slice(0, 2)).toEqual(["Every ring has only one gap", "Every ring it slips through breaks."]);
    for (const [locale, word] of [["en", /\bgap/g], ["pl", /szczelin/g], ["es", /hueco/g]] as const) expect(say(MESSAGES[locale], "classic").join(" ").match(word), locale).toHaveLength(1);
    expect(say(en, "territory").join(" ").match(/One bounce can flip the board/g)).toHaveLength(1);
    for (const [locale, messages] of Object.entries(MESSAGES)) for (const mode of MODE_IDS) expect(say(messages, mode).length, `${locale} ${mode}`).toBeGreaterThanOrEqual(3);
  });

  it("stay the mode's without one, and a planned clip keeps its plan's words", () => {
    for (const question of [undefined, null, "  "]) expect(draftOf(en, "paint", { question })).toEqual(draftOf(en, "paint"));
    expect(draftOf(en, "paint").title).toBe("Name · ball physics simulation");
    const plan = planTemplate("get-out-classic-gerald", 7, "tiktok", { copy: en.ViralBot, locale: "en", ending: "resolved", search: false });
    const botClip = { hook: plan.hook, post: plan.post };
    expect(draftOf(en, "classic", { botClip, question: "Will it get out?" })).toEqual(draftOf(en, "classic", { botClip }));
  });

  it("cut a long title at a space to what YouTube takes, the caption keeps it whole", () => {
    const long = `${"Will the ball get out ".repeat(7)}now?`;
    const d = draftOf(en, "classic", { question: long });
    expect([...d.title].length).toBeLessThanOrEqual(LIMITS.youtube.title);
    expect(long.startsWith(`${d.title} `)).toBe(true);
    expect(d.caption.startsWith(`${long}\n\n`)).toBe(true);
    expect(composePost(d, "youtube").ok).toBe(true);
  });

  it("are the words on the canvas: a typed title, then a planned hook, then the mode's own title field, then the mode's question", () => {
    const start = { ...startSettings("landClaim"), loopHud: false, loopHudTitle: "", clipHook: true, captions: [] };
    expect(clipQuestionOf(start, "Who gets more?")).toBe("Who gets more?");
    expect(clipQuestionOf({ ...start, lcTitle: "red or blue" }, "Who gets more?")).toBe("Red or blue");
    const hook = { ...defaultCaption("text"), start: 0, head: true as const };
    const planned = { ...start, lcTitle: "red or blue", captions: [{ ...hook, text: "Who wins", position: "top" as const }, { ...hook, text: "this time?", position: "top" as const }] };
    expect(clipQuestionOf(planned, "Who gets more?")).toBe("Who wins this time?");
    expect(clipQuestionOf({ ...planned, loopHudTitle: "My own" }, "Who gets more?")).toBe("My own");
    // (another mode's field is not this one's)
    expect(clipQuestionOf({ ...startSettings("classic"), lcTitle: "red or blue", sbTitle: "x" }, "Will it get out?")).toBe("Will it get out?");
  });
});

describe("hashtags within five", () => {
  it("adds TikTok's and Instagram's own tag only while there is room, and never drops a typed one", () => {
    const five = "#a #b #c #d #e";
    expect(platformHashtags("#a #b #c #d", "tiktok")).toEqual(["#a", "#b", "#c", "#d", "#fyp"]);
    expect(platformHashtags(five, "tiktok")).toEqual(["#a", "#b", "#c", "#d", "#e"]);
    expect(platformHashtags(five, "instagram")).toEqual(["#a", "#b", "#c", "#d", "#e"]);
    expect(platformHashtags(five, "youtube")).toEqual(["#Shorts", "#a", "#b", "#c", "#d", "#e"]);
    expect(platformHashtags(`${five} #fyp`, "tiktok")).toEqual(["#a", "#b", "#c", "#d", "#e", "#fyp"]);
    expect(platformHashtags(`${five} #f #g`, "instagram")).toHaveLength(7);
  });

  it("writes five into a planned TikTok or Reels clip's caption file, and the plan keeps its list", () => {
    for (const platform of ["tiktok", "reels", "shorts"] as const) {
      const plan = planTemplate("get-out-classic-gerald", 7, platform, { copy: en.ViralBot, locale: "en", ending: "resolved", search: false });
      const all = plan.post.hashtags;
      expect(all.length, platform).toBeGreaterThan(5);
      expect(plan.post.caption.endsWith(all.join(" ")), platform).toBe(true);
      const kept = platform === "shorts" ? all : all.slice(0, 5);
      expect(captionToPaste(plan), platform).toBe(plan.post.caption.replace(all.join(" "), kept.join(" ")));
      expect(captionFileText(plan, en.ViralBot), platform).toContain(captionToPaste(plan));
    }
    // the planner's Copy caption puts those very words on the clipboard
    const section = read("src/components/simulator/sections/BotSection.tsx");
    expect(section.match(/clipboard\.writeText\(/g)).toHaveLength(1);
    expect(section).toContain("navigator.clipboard.writeText(captionToPaste(clip));");
  });

  it("asks every AI that writes a post for the same number, and keeps a model that writes more to it", () => {
    expect(HASHTAG_ASK).toBe("3-5 hashtags");
    expect(HASHTAG_ASK.endsWith(`-${POST_RULES.hashtags} hashtags`)).toBe(true);
    const prompts = {
      producer: ROLE_SPECS.producer.card,
      makeVideos: makeVideosTask("x", { copy: en.ViralBot, locale: "en", platform: "reels", store: new PlanStore(), ports: {} as StudioPorts }).system,
      copy: copyTask("", { locale: "en", platforms: ["reels"], settings: defaultSettings("classic"), existing: "" }).system,
      plan: planTask({ clips: [], outcomes: [], channels: [], perDay: 1, now: 0, quietFrom: "22:00", quietTo: "07:00", language: "en" } as unknown as Parameters<typeof planTask>[0]).system,
      tiktok: platformGuidance("tiktok"),
      instagram: platformGuidance("instagram"),
      facebook: platformGuidance("facebook"),
      planOfAll: planTask({ clips: [], outcomes: [], channels: [{ id: "a", platform: "facebook", name: "F", disabled: false }], perDay: 1, now: 0, quietFrom: "22:00", quietTo: "07:00", language: "en" } as unknown as Parameters<typeof planTask>[0]).system.replace(HASHTAG_ASK, ""),
    };
    for (const [name, text] of Object.entries(prompts)) {
      // every count of hashtags a prompt states, in either dash: one, and the same one
      expect(text.match(/\d+(?:\s*[-–]\s*\d+)?(?: \w+)? hashtags/g), name).toEqual([HASHTAG_ASK]);
    }
    const ten = Array.from({ length: 10 }, (_, i) => `#tag${i}`);
    expect(hashtagsToPost("reels", ten)).toEqual(ten.slice(0, 5));
    expect(hashtagsToPost("shorts", ten)).toEqual(ten);
    const item = (platform: string) => ({ platform, title: "t", hook: "h", caption: "c?", hashtags: ten });
    const copied = normaliseCopyResult({ items: [item("tiktok"), item("reels"), item("shorts")] }, ["tiktok", "reels", "shorts"]) as { items: { hashtags: string[] }[] };
    expect(copied.items.map((i) => i.hashtags.length)).toEqual([5, 5, 10]);
    const made = normaliseMakeVideosResult({ clips: [{ planId: "p", name: "n", ...item("reels") }], summary: "" }, []) as { clips: { hashtags: string[] }[] };
    expect(made.clips[0].hashtags).toEqual(ten.slice(0, 5));
    // the crew's producer
    const words = normaliseProducer({ clips: [{ planId: "r", ...item("reels") }, { planId: "s", ...item("shorts") }], summary: "" }, { r: "h", s: "h" }, { r: "reels", s: "shorts" }) as { clips: { hashtags: string[] }[] };
    expect(words.clips.map((c) => c.hashtags.length)).toEqual([5, 10]);
    expect(read("src/lib/crew/panel.ts")).toContain("normaliseProducer(value, drawn, platforms)");
  });

  it("keeps an auto-posting plan to it, with the hashtags its text holds already", () => {
    const ten = Array.from({ length: 10 }, (_, i) => `#tag${i}`);
    const channels = [["tt", "tiktok"], ["ig", "instagram-standalone"], ["yt", "youtube"]].map(([id, platform]) => ({ id, platform, name: id, picture: null, disabled: false, customer: null })) satisfies PostizChannel[];
    const task = planTask({ clips: [], outcomes: [], channels, perDay: 1, now: 0, quietFrom: "22:00", quietTo: "07:00", language: "en" } as unknown as Parameters<typeof planTask>[0]);
    const answer = (text: string) => ({ proposals: [{ clipId: "c", when: "now", reason: "r", channels: channels.map((c) => ({ integrationId: c.id, text, hashtags: ten })) }] });
    const counts = (text: string) => toQueueProposals((task.normaliseFinal!(answer(text)) as PlanResult).proposals, channels)[0].channels.map((c) => hashtagCount(c.text));
    expect(counts("Which one?")).toEqual([5, 5, 10]);
    expect(counts("Which one? #Tag1 #other")).toEqual([5, 5, 11]);
    // (a channel it does not know keeps the list)
    expect((normalisePlanResult(answer("x")) as PlanResult).proposals[0].channels[0].hashtags).toHaveLength(10);
    expect(hashtagsUnder("tiktok", "#a #b #c #d #e #f", ["#g"])).toEqual([]);
    expect(hashtagsUnder("reels", "see #ballescape", ["#ball", "#ballescape", "#x"])).toEqual(["#ball", "#x"]);
  });

  it("writes a bot clip's post once into the app's Library and the posting card: one question, one list of hashtags", () => {
    for (const platform of ["tiktok", "reels", "shorts"] as const)
      for (const ending of ["resolved", "cliffhanger"] as const) {
        const plan = planTemplate("get-out-classic-gerald", 7, platform, { copy: en.ViralBot, locale: "en", ending, search: false });
        const meta = planSource(plan).meta!;
        expect(meta.caption).not.toContain("#");
        expect(meta.genes!.hashtagCount).toBe(meta.hashtags!.length);
        expect(postText(meta as never), platform).toBe(captionToPaste(plan)); // (what the caption file holds)
        // the same clip saved by an older app: the list and the question stood twice
        const old = { ...meta, caption: `${plan.post.caption}\n\n${plan.post.question}`, hashtags: plan.post.hashtags };
        for (const m of [meta, old] as unknown as Parameters<typeof defaultTextFor>[0][]) {
          for (const channel of ["tiktok", "instagram", "instagram-standalone", "youtube"]) {
            const text = defaultTextFor(m, channel);
            expect(text.split(plan.post.question), channel).toHaveLength(2);
            expect(hashtagCount(text), channel).toBe(channel === "youtube" ? m.hashtags.length : 5);
          }
          expect(postText(m)).toBe(captionToPaste(plan));
        }
      }
    // a caption with words of its own after the list keeps them
    expect(postText({ title: "T", caption: "A\n\n#a #b\n\nB", hashtags: ["#a", "#b"] })).toBe("A\n\nB\n\n#a #b");
  });
});

describe("the notes", () => {
  const post = (hashtags: string) => PUBLISH_PLATFORMS.map((p) => composePost({ ...emptyDraft(), title: "T", caption: "C", hashtags } as PublishDraft, p));
  const few = post("#a #b");

  it("show only where they apply", () => {
    expect(postNotes({ durationSec: 30 }, few, null)).toEqual([]);
    expect(postNotes({ durationSec: null, ownMusic: true }, few, null)).toEqual([]);
    // more than five hashtags: TikTok and Instagram, not YouTube
    const six = post("#a #b #c #d #e #f");
    expect(postNotes({ durationSec: 30 }, six, null)).toEqual(["hashtags"]);
    expect(postNotes({ durationSec: 30 }, six, "tiktok")).toEqual(["hashtags"]);
    expect(postNotes({ durationSec: 30 }, six, "youtube")).toEqual([]);
    // a reel over 3 minutes, a frame over not counted
    expect(postNotes({ durationSec: 180.05 }, few, null)).toEqual([]);
    expect(postNotes({ durationSec: 181 }, few, null)).toEqual(["reelLength"]);
    expect(postNotes({ durationSec: 181 }, few, "instagram")).toEqual(["reelLength"]);
    expect(postNotes({ durationSec: 181 }, few, "tiktok")).toEqual([]);
    // a Short over 1 minute with a loaded song; not a wide video, not one past a Short's length
    expect(postNotes({ durationSec: 61, ownMusic: true }, few, null)).toEqual(["shortMusic"]);
    expect(postNotes({ durationSec: 61, ownMusic: true }, few, "instagram")).toEqual([]);
    expect(postNotes({ durationSec: 60.05, ownMusic: true }, few, null)).toEqual([]);
    expect(postNotes({ durationSec: 61 }, few, null)).toEqual([]);
    expect(postNotes({ durationSec: 61, ownMusic: true, wide: true }, few, null)).toEqual([]);
    expect(postNotes({ durationSec: 200, ownMusic: true }, few, "youtube")).toEqual([]);
    // TikTok and the mark: only a clip known to carry it, only with a TikTok account ticked
    expect(tiktokMarkNote({ watermarked: true }, [{ platform: "youtube" }, { platform: "tiktok" }])).toBe(true);
    expect(tiktokMarkNote({ watermarked: true }, [{ platform: "instagram" }])).toBe(false);
    expect(tiktokMarkNote({}, [{ platform: "tiktok" }])).toBe(false);
    expect(tiktokMarkNote(null, [{ platform: "tiktok" }])).toBe(false);
  });

  it("stop nothing: six hashtags and a marked clip still send, and the limits a platform enforces stay", () => {
    const c = new PublishController({ fetch: () => vi.fn() as unknown as FetchLike, window: () => null, storage: () => null, now: () => 0, envClientId: "", envRelayUrl: "" });
    const clip = offerPublishClip({ blob: new Blob(["x"], { type: "video/mp4" }), name: "c", source: "fast", watermarked: true });
    c.start();
    c.ensureDraft(clip.id, () => ({ ...emptyDraft(), title: "T", caption: "C", hashtags: "#a #b #c #d #e #f" }));
    const snap = { ...c.getSnapshot(), stored: { ...c.getSnapshot().stored, youtubeAccounts: [{ id: "UC1", title: "C", handle: null, avatar: null, accessToken: "t", expiresAt: 1e15, addedAt: 0 }], checked: ["yt:UC1"] } };
    const plan = sendPlan(snap, 0);
    expect(plan.blocked).toEqual([]);
    expect(plan.targets).toHaveLength(1);
    const six = composePost(snap.drafts[clip.id], "instagram");
    expect([six.ok, six.manyHashtags]).toEqual([true, true]);
    expect(LIMITS.instagram.hashtags).toBe(30);
    expect(POST_RULES.hashtags).toBe(5);
    resetPublishClips();
  });

  it("give TikTok's reason for five hashtags on TikTok's tab, and Instagram's on the others", () => {
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const t = createTranslator({ locale, messages: messages as typeof en, namespace: "Publish" });
      const said = (tab: string) => t("notes.hashtags", { tab });
      expect(said("tiktok"), locale).toContain("TikTok");
      expect(said("tiktok"), locale).not.toContain("Instagram");
      for (const tab of ["all", "instagram"]) {
        expect(said(tab), locale).toContain("Instagram");
        expect(said(tab), locale).not.toContain("TikTok");
      }
    }
    expect(read("src/components/simulator/sections/PublishSection.tsx")).toContain('p(`notes.${note}`, { tab: platform ?? "all" })');
  });

  it("have their words in every language, and the block shows them", () => {
    for (const messages of Object.values(MESSAGES)) expect(Object.keys(messages.Publish.notes)).toEqual([...POST_NOTES]);
    const section = read("src/components/simulator/sections/PublishSection.tsx");
    expect(section).toContain("postNotes(clip, posts, platform)");
    expect(section).toContain("tiktokMarkNote(clip, plan.targets) && (");
  });
});

describe("what a clip is offered with", () => {
  afterEach(() => resetPublishClips());

  it("keeps the question, the loaded song, the wide frame and the watermark where they are known, and nothing where not", () => {
    const blob = new Blob(["a"], { type: "video/mp4" });
    expect(offerPublishClip({ blob, name: "a", source: "fast", question: " Will it? ", ownMusic: true, wide: true, watermarked: true })).toMatchObject({ question: "Will it?", ownMusic: true, wide: true, watermarked: true });
    const bare = offerPublishClip({ blob, name: "b", source: "file", question: null, ownMusic: false, wide: false, watermarked: false });
    for (const key of ["question", "ownMusic", "wide", "watermarked"]) expect(bare).not.toHaveProperty(key);
    // a cut takes what its clip had, and nothing is written where the clip had nothing
    setPublishClipKit(bare.id, { question: undefined, ownMusic: undefined, watermarked: false });
    expect(publishClips()[0]).toBe(bare);
    setPublishClipKit(bare.id, { question: "Will it?", watermarked: true });
    expect(publishClips()[0]).toEqual({ ...bare, question: "Will it?", watermarked: true });
  });

  it("comes from the page for a recording, a fast export, a batch clip and a cut", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain("...made.kit, watermarked: recorder.isWatermarked()");
    expect(sim).toContain("...clipKitRef.current(s, exported.engine), watermarked: result.watermarked");
    expect(read("src/components/simulator/useBatchRender.ts")).toContain("...outcome.kit, watermarked: result.watermarked");
    expect(read("src/components/simulator/clipEditor/ClipEditorDialog.tsx")).toContain("setPublishClipKit(cutClip.id, { ...kit, watermarked: result.watermarked || kit?.watermarked });");
    expect(read("src/components/simulator/sections/PublishSection.tsx")).toContain("question: x.question");
    expect(read("src/components/simulator/sections/PublishSection.tsx")).toContain("kit={editing");
  });
});

describe("a cut of a clip that shows a question", () => {
  const hook = "Will it escape?";
  const spec = { ...DEFAULT_CLIP_EDIT, hook };

  it("opens with no default hook over it and the whole frame, and keeps what the visitor set", () => {
    const opened = cutOnQuestion(spec, "Will it get out?", hook);
    expect(opened).toEqual({ spec: { ...spec, hook: "", zoom: 1 }, parts: { hook: true, zoom: true } });
    expect(cutOnQuestion({ ...spec, zoom: 1.6 }, "Will it get out?", hook)).toEqual({ spec: { ...spec, hook: "", zoom: 1.6 }, parts: { hook: true } });
    for (const kept of [cutOnQuestion(spec, undefined, hook), cutOnQuestion({ ...spec, hook: "Mine" }, "Will it get out?", hook)]) expect(kept.parts).toEqual({});
    expect(cutOnQuestion(spec, undefined, hook).spec).toBe(spec);
    // neither is remembered as the visitor's until they set it
    const none = { startSec: false, lengthSec: false };
    expect(rememberedEdit(spec, { ...opened.spec, cardSec: 3 }, { ...none, ...opened.parts })).toEqual({ ...spec, cardSec: 3 });
    expect(rememberedEdit(spec, opened.spec, { ...none, hook: false, zoom: false })).toEqual(opened.spec);
  });

  it("has the address on its end card and not over the question; a hook brings it back under it", () => {
    const words = (hookText: string, ownQuestion: boolean, tSec: number) => {
      const said: string[] = [];
      const ctx = new Proxy({ measureText: (text: string) => ({ width: 10 * text.length }), fillText: (text: string) => said.push(text) } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? (() => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
      const cut = { ...spec, startSec: 0, lengthSec: 4, zoom: 1, hook: hookText, url: "mine.example" };
      try {
        drawEditFrame(ctx, { image: {} as CanvasImageSource, width: 1080, height: 1920, ownQuestion }, 1080, 1920, cut, clipTimeline(cut), tSec, { title: "Make your own", note: "free" }, { seal: null, clipMs: tSec * 1000, fanMade: null });
      } catch {
        // (the watermark's canvas is not there in Node: the words are drawn before it)
      }
      return said;
    };
    expect(words("", true, 0)).not.toContain("mine.example");
    expect(words("", false, 0)).toContain("mine.example");
    expect(words("Mine", true, 0)).toContain("mine.example");
    expect(words("", true, 5)).toContain("mine.example");
    expect(read("src/lib/clipEdit/render.ts")).toContain("ownQuestion: options.ownQuestion === true");
  });
});

describe("the cover picture", () => {
  it("is taken inside the file: at the payoff where it is known, else at the card's second or near the end, for every mode", () => {
    for (const mode of [...MODE_IDS, null, "no-such-mode"]) {
      for (const durationSec of [0.4, 3, 12, 61.5]) {
        for (const payoffSec of [null, 0, 2.5, 60, 500]) {
          const sec = coverSecOf({ mode, beats: payoffSec === null ? undefined : ({ payoffSec, cutGapSec: null } as never) }, durationSec);
          expect(sec, `${mode} ${durationSec} ${payoffSec}`).toBeGreaterThanOrEqual(0);
          expect(sec, `${mode} ${durationSec} ${payoffSec}`).toBeLessThan(durationSec);
        }
      }
    }
    const near = coverSecOf({ mode: "classic", beats: { payoffSec: 8, cutGapSec: null } as never }, 20);
    expect(near).toBeGreaterThanOrEqual(8);
    expect(near).toBeLessThan(9);
  });

  it("keeps a question open: it comes before the verdict on the picture, and before the run's end where no verdict is known, for every mode", () => {
    for (const mode of MODE_IDS) {
      for (const durationSec of [6, 12.5, 40]) {
        for (const answer of [0.6, 1.8, 5, 11.9, 39]) {
          if (answer >= durationSec) continue;
          const at = `${mode} ${durationSec} ${answer}`;
          const beats = { payoffSec: Math.min(durationSec, answer + 3), cutGapSec: null } as never;
          expect(coverSecOf({ mode, question: "Will it?", beats, verdictSec: answer }, durationSec), at).toBeLessThan(answer);
          expect(coverSecOf({ mode, question: "Will it?", beats: { payoffSec: answer, cutGapSec: null } as never }, durationSec), at).toBeLessThan(answer);
        }
      }
    }
    // the mode's card shows it mid-action where that second comes in time; a clip with no question still shows its payoff
    const late = { mode: "classic", beats: { payoffSec: 12, cutGapSec: null } as never };
    expect(coverSecOf({ ...late, question: "Will it get out?" }, 20)).toBe(2.8);
    expect(coverSecOf(late, 20)).toBeGreaterThanOrEqual(12);
  });

  it("comes before the end card of a cut, for every mode, length and card, and before the cut's verdict", () => {
    for (const mode of MODE_IDS) {
      for (const lengthSec of [3, 4, 8, 11, 30]) {
        for (const cardSec of [0.5, 1.5, 4]) {
          for (const clip of [{}, { question: "Will it?" }, { question: "Will it?", verdictSec: lengthSec }, { beats: { payoffSec: lengthSec, cutGapSec: null } as never }]) {
            const at = `${mode} ${lengthSec} + ${cardSec} ${JSON.stringify(clip)}`;
            const marks = cutMarks(clip, { startSec: 2, lengthSec, cardSec });
            const sec = coverSecOf({ mode, question: (clip as { question?: string }).question, ...marks }, lengthSec + cardSec);
            expect(sec, at).toBeLessThan(clipTimeline({ ...DEFAULT_CLIP_EDIT, lengthSec, cardSec }).fadeStartSec); // (not under the card's fade either)
            if ("verdictSec" in clip) expect(sec, at).toBeLessThan(lengthSec - 2);
          }
        }
      }
    }
  });

  it("knows what a cut keeps: its own card, the card in a file it trims, the verdict moved with its start", () => {
    const cut = { startSec: 3, lengthSec: 11, cardSec: 1.5 };
    expect(cutMarks({ verdictSec: 9, beats: { payoffSec: 12, cutGapSec: null } as never }, cut)).toEqual({ actionSec: 11, verdictSec: 6 });
    expect(cutMarks(undefined, { ...cut, cardSec: 0 })).toEqual({});
    expect(cutMarks({ verdictSec: 2 }, cut)).toEqual({ actionSec: 11 }); // (it came before the cut)
    expect(cutMarks({ verdictSec: 14 }, cut)).toEqual({ actionSec: 11 }); // (the cut ends first)
    // a trim of that 12.5 s cut file adds no card, but the file's own is still in it, or cut off
    expect(cutMarks({ actionSec: 11, verdictSec: 6 }, { startSec: 2, lengthSec: 10.5, cardSec: 0 })).toEqual({ actionSec: 9, verdictSec: 4 });
    expect(cutMarks({ actionSec: 11 }, { startSec: 2, lengthSec: 5, cardSec: 0 })).toEqual({});
    // a cut out of the Library says it by the spec it was saved with; a master's proposal is no cut yet
    const library = { cut: { ...DEFAULT_CLIP_EDIT, lengthSec: 6 } };
    expect(coverSecOf({ mode: "box", cutFile: true, library }, 7.5)).toBeLessThan(5.6);
    expect(coverSecOf({ mode: "box", cutFile: false, library }, 7.5)).toBe(coverSecOf({ mode: "box" }, 7.5));
  });

  it("gets its marks from the export, the recording, the batch and both cuts", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain("verdictSec: result.verdictSec");
    expect(sim).toContain("verdictSec: recorder.verdictAt()");
    expect(read("src/components/simulator/useBatchRender.ts")).toContain("verdictSec: result.verdictSec");
    expect(read("src/components/simulator/clipEditor/ClipEditorDialog.tsx")).toContain("setPublishClipMarks(cutClip.id, cutMarks(kit, result.spec));");
    expect(read("src/components/simulator/desktop/useRenderQueue.ts")).toContain("...cutMarks({ verdictSec: file.result?.verdictSec }, result.spec)");
    // both read it off the head block the canvas publishes, and write nothing
    for (const file of ["src/lib/recording/fastRender.ts", "src/lib/recording/recorder.ts"]) expect(read(file), file).toMatch(/publishedHead\([\w.]+\)\?\.verdict\)/);
    const blob = new Blob(["a"], { type: "video/mp4" });
    expect(offerPublishClip({ blob, name: "a", source: "edit", actionSec: 11, verdictSec: 6 })).toMatchObject({ actionSec: 11, verdictSec: 6 });
    const bare = offerPublishClip({ blob, name: "b", source: "recording", verdictSec: null });
    for (const key of ["actionSec", "verdictSec"]) expect(bare).not.toHaveProperty(key);
    // the Clip editor puts them on its cut the way it does the kit: no marks change nothing
    setPublishClipMarks(bare.id, {});
    expect(publishClips().find((c) => c.id === bare.id)).toBe(bare);
    setPublishClipMarks(bare.id, { actionSec: 11, verdictSec: 6 });
    expect(publishClips().find((c) => c.id === bare.id)).toMatchObject({ name: bare.name, actionSec: 11, verdictSec: 6 });
    resetPublishClips();
  });

  it("is drawn from the finished file at its own size, so a free clip's has its watermark, and the file is let go", async () => {
    const blob = new Blob(["clip"], { type: "video/mp4" });
    const picture = new Blob(["jpeg"], { type: "image/jpeg" });
    const video = { videoWidth: 1080, videoHeight: 1920 } as HTMLVideoElement;
    const release = vi.fn();
    const drawImage = vi.fn();
    const seek = vi.fn(async () => {});
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toBlob: (cb: (b: Blob | null) => void, type: string) => cb(type === "image/jpeg" ? picture : null) } as unknown as HTMLCanvasElement;
    const open = vi.fn(async () => ({ video, durationSec: 12, release }));
    const deps: CoverDeps = { open, seek, canvas: () => canvas };
    await expect(coverPicture({ blob, mode: "classic", beats: { payoffSec: 8, cutGapSec: null } as never }, deps)).resolves.toBe(picture);
    expect(open).toHaveBeenCalledWith(blob);
    expect(seek).toHaveBeenCalledWith(video, coverSecOf({ mode: "classic", beats: { payoffSec: 8, cutGapSec: null } as never }, 12));
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 1080, 1920);
    expect(release).toHaveBeenCalledTimes(1);
    // a file the browser cannot read is let go too, and the block says so
    await expect(coverPicture({ blob, mode: null }, { ...deps, seek: async () => Promise.reject(new Error("no")) })).rejects.toThrow();
    expect(release).toHaveBeenCalledTimes(2);
    expect(coverFileName("jumpingballslive-export.mp4")).toBe("jumpingballslive-export-cover.jpg");
    expect(read("src/components/simulator/sections/PublishSection.tsx")).toContain("coverPicture(x)");
  });
});
