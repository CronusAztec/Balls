import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import { clipHashtags, parseHashtags } from "@/lib/bot/copy";
import { planTemplate } from "@/lib/bot/planner";
import { BOT_PLATFORMS, HASHTAG_COUNT, RECIPES, recipesOfFamily } from "@/lib/bot/playbook";
import { readyTemplates } from "@/lib/bot/templates";
import { MODE_IDS } from "@/lib/physics/types";
import { composePost, copyPartsFor, editDraft, emptyDraft, parseHashtagInput, withoutPlatformTags, type PublishDraft } from "@/lib/publish/caption";
import { DRAFT_HASHTAGS, defaultDraft, madeClipWords, modeHashtags, recipeForMode, tidyDraft } from "@/lib/publish/copy";
import { PUBLISH_PLATFORMS } from "@/lib/publish/platforms";
import { offerPublishClip } from "@/lib/publish/clips";
import { copyText, shareText } from "@/lib/publish/share";

/*
 * --- copy-words --- The words to post (round five, group S1). What a Copy button of the Publish block's caption editor
 * puts on the clipboard: for TikTok and Instagram the very text Send posts there, for YouTube its title and its
 * description as two parts, on the All tab the shared caption over the shared hashtags. And that the block's Copy row
 * asks for no licence.
 *
 * --- quick-share-pro --- (S1.2) The quick share is part of Pro, and a free visitor's press has always met the Unlock
 * dialog there. Each of its three buttons shows the lock now, and the two lines that pointed at it as the way with
 * nothing to set up say what is Pro and what is free.
 *
 * --- words-from-clip --- (S1.3) The first draft is the clip's own: a clip made with Make me a clip opens with the hook it
 * drew as the title, its question and keywords as the caption and at most five hashtags, its own first, with no series line
 * and no day count. A clip made by hand opens with its mode's one-line description and ends on the credit. No draft ends a
 * line on an emoji, and a line under the editor says where the words came from.
 */

const draft = (patch: Partial<PublishDraft> = {}): PublishDraft => ({ ...emptyDraft(), title: "Can it escape?", caption: "Ring escape\n\nHow many walls?", hashtags: "#ringescape satisfying, #fyp", ...patch });

const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const read = (file: string) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

describe("the words a Copy button copies (copy-words)", () => {
  it("copies for TikTok and Instagram the one text Send posts there: the caption ending in that platform's hashtags", () => {
    for (const platform of ["tiktok", "instagram"] as const) {
      const parts = copyPartsFor(draft(), platform);
      expect(parts, platform).toEqual([{ part: "all", text: composePost(draft(), platform).text }]);
    }
    expect(copyPartsFor(draft(), "tiktok")[0].text).toBe("Ring escape\n\nHow many walls?\n\n#ringescape #satisfying #fyp");
    // #fyp is TikTok's own tag: Instagram's copy carries #reels in its place
    expect(copyPartsFor(draft(), "instagram")[0].text).toBe("Ring escape\n\nHow many walls?\n\n#ringescape #satisfying #reels");
  });

  it("copies YouTube's title and its description apart, and the hashtags are in the description once", () => {
    const parts = copyPartsFor(draft(), "youtube");
    const post = composePost(draft(), "youtube");
    expect(parts).toEqual([
      { part: "title", text: post.title },
      { part: "description", text: post.text },
    ]);
    expect(parts[0].text).toBe("Can it escape?");
    expect(parts[1].text).toBe("Ring escape\n\nHow many walls?\n\n#Shorts #ringescape #satisfying");
    const both = parts.map((p) => p.text).join("\n");
    for (const tag of post.hashtags) expect(both.split(tag).length - 1, tag).toBe(1);
    expect(parts[0].text).not.toContain("#");
    // what YouTube refuses is gone from both parts, and a draft with no title copies the caption's first line as one
    const angled = copyPartsFor(draft({ title: "Can it <escape>?", caption: "Line <1>" }), "youtube");
    expect(angled.map((p) => p.text)).toEqual(["Can it escape?", "Line 1\n\n#Shorts #ringescape #satisfying"]);
    expect(copyPartsFor(draft({ title: "" }), "youtube")[0].text).toBe("Ring escape");
  });

  it("copies a platform's own words where its tab changed them, and every other platform's stay the shared ones", () => {
    const own = editDraft(editDraft(draft(), "tiktok", "caption", "Only on TikTok"), "tiktok", "hashtags", "#one");
    expect(copyPartsFor(own, "tiktok")).toEqual([{ part: "all", text: "Only on TikTok\n\n#one #fyp" }]);
    expect(copyPartsFor(own, "instagram")[0].text).toBe(composePost(draft(), "instagram").text);
    for (const platform of PUBLISH_PLATFORMS) expect(copyPartsFor(own, platform).map((p) => p.text).join("\n"), platform).toContain(composePost(own, platform).text);
  });

  it("copies on the All tab the shared caption over the shared hashtags, with no platform's own tag added", () => {
    expect(copyPartsFor(draft({ hashtags: "#ringescape satisfying, #Ball" }), null)).toEqual([{ part: "all", text: "Ring escape\n\nHow many walls?\n\n#ringescape #satisfying #Ball" }]);
    // a platform's own words never reach the shared copy
    expect(copyPartsFor(editDraft(draft({ hashtags: "#a" }), "youtube", "caption", "Only on YouTube"), null)[0].text).toBe("Ring escape\n\nHow many walls?\n\n#a");
  });

  it("ends in no blank line when there are no hashtags, and is empty when there is nothing to copy", () => {
    const bare = draft({ hashtags: "" });
    expect(copyPartsFor(bare, null)).toEqual([{ part: "all", text: "Ring escape\n\nHow many walls?" }]);
    // a platform's text still ends in its own tag (Send posts it so), never in a line break
    for (const platform of PUBLISH_PLATFORMS) for (const p of copyPartsFor(bare, platform)) expect(p.text, `${platform} ${p.part}`).toBe(p.text.trim());
    expect(copyPartsFor(draft({ caption: "Ring escape\n\n\n", hashtags: " , " }), null)[0].text).toBe("Ring escape");
    expect(copyPartsFor(emptyDraft(), null)).toEqual([{ part: "all", text: "" }]);
    expect(copyPartsFor(emptyDraft(), "youtube").map((p) => p.part)).toEqual(["title", "description"]);
    expect(copyPartsFor(emptyDraft(), "youtube")[0].text).toBe("");
  });

  it("is what the quick share's clipboard holds too: one text for TikTok and Instagram, the title over the description for YouTube", () => {
    for (const platform of PUBLISH_PLATFORMS) {
      const post = composePost(draft(), platform);
      expect(copyPartsFor(draft(), platform).map((p) => p.text).join("\n\n"), platform).toBe(shareText(platform, post));
    }
  });

  it("writes through the browser's clipboard and says when the browser refuses", async () => {
    const written: string[] = [];
    const text = copyPartsFor(draft(), "tiktok")[0].text;
    expect(await copyText({ clipboard: { writeText: async (t) => void written.push(t) } }, text)).toBe(true);
    expect(written).toEqual([text]);
    expect(await copyText({ clipboard: { writeText: async () => Promise.reject(new Error("blocked")) } }, text)).toBe(false);
    expect(await copyText({ clipboard: null }, text)).toBe(false);
  });
});

describe("the Copy row of the Publish block (copy-words)", () => {
  // the editor's own lines, then without their comments (cut first: the file's `accept="video/*"` would open a comment)
  const section = read("src/components/simulator/sections/PublishSection.tsx");
  const editor = strip(section.slice(section.indexOf("function CaptionEditor("), section.indexOf("function AccountRow(")));

  it("has a button per part with its test id, a polite status line, and asks for no licence", () => {
    expect(editor).toContain("const parts = copyPartsFor(draft, platform);");
    expect(editor).toContain("const ok = await copyText(navigator, part.text);");
    // publish-copy-all, publish-copy-tiktok, publish-copy-instagram, publish-copy-youtube-title, publish-copy-youtube-description
    expect(editor).toContain('const copyId = (part: CopyPart) => (platform === "youtube" ? `youtube-${part.part}` : (platform ?? "all"));');
    expect(editor).toMatch(/<button key=\{part\.part\} type="button" onClick=\{\(\) => void copy\(part\)\} disabled=\{!part\.text\}[^>]*data-testid=\{`publish-copy-\$\{copyId\(part\)\}`\}>/);
    expect(editor).toMatch(/<p [^>]*role="status" aria-live="polite" data-testid="publish-copy-status"/);
    // the line keeps its height while it is empty: a press moves nothing under it
    expect(editor).toMatch(/<p className=\{`min-h-\[1\.375em\] text-xs leading-snug /);
    // the line stands for the words as they were copied: an edit or another tab takes it away
    expect(editor).toContain("const copied = copiedAt && copiedAt.tab === tab && copiedAt.draft === stored ? copiedAt : null;");
    // copying is free: no gate and no lock in the editor
    expect(editor).not.toContain("gate(");
    expect(editor).not.toContain("LockBadge");
  });

  it("has its words in English, Polish and Spanish, with the platform's name where the line names one", () => {
    expect(en.Publish.copyFor).toBe("Copy for {platform}");
    expect(en.Publish.copyAll).toBe("Copy caption and hashtags");
    expect(en.Publish.copyTitle).toBe("Copy title");
    expect(en.Publish.copyDescription).toBe("Copy description");
    expect(en.Publish.copied).toBe("Copied the words for {platform}.");
    expect(en.Publish.copiedPart).toBe("Copied.");
    expect(en.Publish.copyFailed).toBe("Copying is blocked. Select the text and copy it.");
    for (const [locale, messages] of Object.entries({ en, pl, es })) {
      const words = messages.Publish as Record<string, unknown>;
      for (const key of ["copyFor", "copied"]) expect(String(words[key]).match(/\{\w+\}/g), `${locale} ${key}`).toEqual(["{platform}"]);
      for (const key of ["copyAll", "copyTitle", "copyDescription", "copiedPart", "copyFailed"]) {
        expect(typeof words[key], `${locale} ${key}`).toBe("string");
        expect(String(words[key]), `${locale} ${key}`).not.toMatch(/\{\w+\}/);
      }
      // a button's label is short enough for a phone's row, and no line is left in English
      for (const key of ["copyFor", "copyAll", "copyTitle", "copyDescription"]) expect(String(words[key]).length, `${locale} ${key}`).toBeLessThanOrEqual(32);
      // (S1 review) the line under the buttons keeps one line's height, so each of its lines fits one line of a laptop's panel
      // (307 px at 1280 × 720, measured by the smoke block publish-words)
      for (const key of ["copied", "copiedPart", "copyFailed"]) expect(String(words[key]).length, `${locale} ${key}`).toBeLessThanOrEqual(54);
      if (locale !== "en") for (const key of ["copyFor", "copyAll", "copyTitle", "copyDescription", "copied", "copiedPart", "copyFailed"]) expect(words[key], `${locale} ${key}`).not.toBe((en.Publish as Record<string, unknown>)[key]);
    }
  });
});

describe("the quick share row of the Publish block (quick-share-pro)", () => {
  const section = read("src/components/simulator/sections/PublishSection.tsx");
  const from = section.indexOf('data-testid="publish-quick"');
  const quick = strip(section.slice(from, section.indexOf("{/* Paths A and B", from)));
  const button = quick.slice(quick.indexOf("<button"), quick.indexOf("</button>"));

  it("shows the Pro lock in each of the three buttons, under the label, and a press still asks the gate", () => {
    expect(from).toBeGreaterThan(0);
    // one button drawn per platform: its label, then the lock (which draws nothing for a Pro licence)
    expect(quick).toContain("{PUBLISH_PLATFORMS.map((platform) => (");
    expect(quick.split("<button").length - 1).toBe(1);
    expect(button).toContain('onClick={() => gate("publish") && void c.quickShare(platform)}');
    expect(button).toContain("data-testid={`publish-share-${platform}`}");
    expect(button).toMatch(/\{p\("shareTo", \{ platform: PLATFORM_NAMES\[platform\] \}\)\}<\/span>\s*<LockBadge\s*\/>\s*$/);
    // the quiet buttons' accent tone is the badge's default: "inherit" is for a filled button
    expect(quick.split("<LockBadge").length - 1).toBe(1);
    expect(quick).not.toContain("tone=");
    // the label takes the room over the lock, so the three locks stand in one line when a label wraps
    expect(button).toMatch(/className=\{`flex flex-col items-center gap-1 px-2 py-2 /);
    expect(button).toContain('<span className="my-auto">');
  });

  it("says in the line under the buttons, and in the list of ways to post, that quick share is Pro and copying is free", () => {
    expect(en.Publish.quickHint).toBe("Quick share is part of Pro. On a phone it opens the share sheet. On a computer it downloads the clip, copies the caption and opens the upload page. Copying the words is free.");
    expect(en.Publish.pathShare).toBe("Or use quick share above. It needs Pro and nothing else to set up.");
    expect(quick).toContain('{p("quickHint")}');
    expect(section).toContain('<li>{p("pathShare")}</li>');
    for (const [locale, messages] of Object.entries({ en, pl, es })) {
      const words = messages.Publish;
      for (const key of ["quickHint", "pathShare"] as const) {
        expect(words[key], `${locale} ${key}`).toMatch(/\bPro\b/);
        // docs/COPY-STYLE.md: full sentences, no dash as punctuation, no semicolon, no brackets, no argument
        expect(words[key], `${locale} ${key}`).not.toMatch(/[–—;(){}]| - /);
        expect(words[key].endsWith("."), `${locale} ${key}`).toBe(true);
        if (locale !== "en") expect(words[key], `${locale} ${key}`).not.toBe(en.Publish[key]);
      }
      // the hint is four short sentences: Pro, the phone, the computer, what is free
      expect(words.quickHint.split(". ").length, `${locale} quickHint`).toBe(4);
      expect(words.quickHint.length, `${locale} quickHint`).toBeLessThanOrEqual(200);
    }
    expect(pl.Publish.quickHint).toMatch(/darmowe\.$/);
    expect(es.Publish.quickHint).toMatch(/gratis\.$/);
  });
});

// --- words-from-clip --- (S1.3)
const MESSAGES = { en, pl, es } as const;
const SITE = "JumpingBallsLive";
/** A line that ends on an emoji (the planner's closing 👇): the first draft holds none. */
const CLOSING_EMOJI = /\p{Extended_Pictographic}[\uFE0F\u200D]*[ \t]*$/mu;
/** The series' day count as each language writes it ("Day 12", "Dzień 12", "Día 12"). */
const DAY_COUNT = /(Day|Dzień|Día)\s*\d/u;
const strings = (messages: (typeof MESSAGES)[keyof typeof MESSAGES]) => ({ title: messages.Publish.defaultTitle, caption: messages.Publish.defaultCaption });

describe("the first draft's tidy-up (words-from-clip)", () => {
  it("takes a closing emoji off every line and keeps the first five hashtags in their order", () => {
    const untidy: PublishDraft = { title: "Will it hold? 👇", caption: "Will it hold? 👇\n\n4 × ❤️ each. Cut a thread.\n\nOne more 🔥🔥 \n\n👇", hashtags: "#a #b #c #d #e #f #g", overrides: { youtube: { title: "Out or not? 🔓" } } };
    const tidy = tidyDraft(untidy);
    expect(tidy).toEqual({ title: "Will it hold?", caption: "Will it hold?\n\n4 × ❤️ each. Cut a thread.\n\nOne more", hashtags: "#a #b #c #d #e", overrides: { youtube: { title: "Out or not?" } } });
    // tidy already: nothing moves, and the words a visitor typed are never passed through it (only a first draft and Suggest are)
    expect(tidyDraft(tidy)).toEqual(tidy);
    expect(DRAFT_HASHTAGS).toBe(HASHTAG_COUNT.min);
    expect(DRAFT_HASHTAGS).toBe(5);
    // the planner's own count is not this module's to move
    expect(HASHTAG_COUNT).toEqual({ min: 5, max: 10 });
    // a sign that is no emoji stays at a line's end, and fewer than five tags stay as they are
    expect(tidyDraft({ ...emptyDraft(), title: "Ring Escape™", caption: "Is it out?!\n\n100%", hashtags: "#one, two" })).toMatchObject({ title: "Ring Escape™", caption: "Is it out?!\n\n100%", hashtags: "#one #two" });
  });
});

describe("the first draft of a clip made with Make me a clip (words-from-clip)", () => {
  it("holds the hook it drew as the title, its question and keywords, at most five hashtags with its own first, and no series line or day count: every ready template, in en, pl and es", () => {
    const ids = readyTemplates("all").map((t) => t.id);
    expect(ids.length).toBeGreaterThanOrEqual(40);
    let drafts = 0;
    let dayHooks = 0;
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const copy = messages.ViralBot;
      for (const id of ids) {
        for (const ending of ["resolved", "cliffhanger"] as const) {
          const at = `${locale} ${id} ${ending}`;
          const clip = planTemplate(id, 7, "tiktok", { copy, locale: locale as "en", ending, search: false });
          // what Make me a clip keeps of its plan (useViralBot.ts makeClip): the hook and the post, never the series
          const d = defaultDraft({ copy, strings: strings(messages), modeName: "Classic", mode: clip.mode, modeDescription: "A description.", site: SITE, botClip: { hook: clip.hook, post: clip.post } });
          drafts += 1;
          expect(d.source, at).toBe("clip");
          // the hook as the frame draws it; a hook that counts the series' day ("Gerald always escapes. Day 1.") loses that sentence
          const counted = DAY_COUNT.test(clip.hook);
          if (counted) dayHooks += 1;
          const hook = counted ? clip.hook.replace(/\s*(Day|Dzień|Día)\s*\d+[.!?]?$/u, "") : clip.hook;
          expect(hook.length, at).toBeGreaterThan(3);
          expect(d.title, at).toBe(hook);
          const lines = d.caption.split("\n\n");
          expect(lines[0], at).toBe(hook);
          expect(clip.post.question.trim().length, at).toBeGreaterThan(0);
          // the hook, the question without its closing emoji, then the keywords where the template has some
          expect(lines, at).toEqual([hook, clip.post.question.replace(/\s*\p{Extended_Pictographic}[\uFE0F\u200D]*\s*$/u, ""), clip.post.keywords.trim()].filter(Boolean));
          expect(lines.length, at).toBeGreaterThanOrEqual(2);
          // no series line and no day count: a first clip is no "Day 79"
          expect(clip.series.label.length, at).toBeGreaterThan(0);
          expect(d.caption, at).not.toContain(clip.series.label);
          expect(`${d.title}\n${d.caption}`, at).not.toMatch(DAY_COUNT);
          if (locale === "en") expect(`${d.title}\n${d.caption}`, at).not.toMatch(/\bDay\b/);
          expect(`${d.title}\n${d.caption}`, at).not.toMatch(/\{\w+\}/);
          expect(`${d.title}\n${d.caption}`, at).not.toMatch(CLOSING_EMOJI);
          // at most five hashtags: the clip's own first, in the planner's order, and no platform's own tag
          const tags = parseHashtagInput(d.hashtags);
          expect(tags, at).toEqual(withoutPlatformTags(clip.post.hashtags).slice(0, 5));
          // (the planner's floor of five counts the platform's own tag, which the shared list leaves to each platform)
          expect(tags.length, at).toBeGreaterThanOrEqual(HASHTAG_COUNT.min - 1);
          expect(tags.length, at).toBeLessThanOrEqual(5);
          expect(tags[0], at).toBe(clip.post.hashtags[0]);
          for (const platform of PUBLISH_PLATFORMS) expect(composePost(d, platform).ok, `${at} ${platform}`).toBe(true);
          // the mode's own words are for a clip made by hand
          expect(d.caption, at).not.toContain("A description.");
          expect(d.caption, at).not.toContain(SITE);
        }
      }
    }
    expect(drafts).toBe(ids.length * 6);
    // Gerald's series hook is the one that counts a day, in each language
    expect(dayHooks).toBeGreaterThanOrEqual(3);
    const gerald = planTemplate("get-out-classic-gerald", 7, "tiktok", { copy: en.ViralBot, locale: "en", ending: "resolved", search: false });
    expect(gerald.hook).toBe("Gerald always escapes. Day 1.");
    expect(defaultDraft({ copy: en.ViralBot, strings: strings(en), modeName: "Classic", mode: "classic", site: SITE, botClip: { hook: gerald.hook, post: gerald.post } }).title).toBe("Gerald always escapes.");
  });

  it("is still the planner's whole copy for a clip of the bot's plan: its series line stays", () => {
    const clip = planTemplate("get-out-classic-gerald", 7, "tiktok", { copy: en.ViralBot, locale: "en", ending: "cliffhanger", search: false, episode: 79 });
    const d = defaultDraft({ copy: en.ViralBot, strings: strings(en), modeName: "Classic", mode: "classic", site: SITE, botClip: clip });
    expect(d.source).toBe("clip");
    expect(d.title).toBe(clip.hook);
    expect(d.caption.split("\n\n")).toEqual([clip.hook, clip.series.label, "Will Gerald make it?", clip.post.keywords]);
    expect(clip.series.label).toBe("Gerald Escapes · Day 79");
    expect(parseHashtagInput(d.hashtags)).toEqual(withoutPlatformTags(clip.post.hashtags).slice(0, 5));
  });

  it("goes to the publish clip of the made clip's own run, and to no other clip", () => {
    const words = { hook: "Can it escape in 24 seconds?", post: { caption: "", question: "How many walls?", hashtags: ["#ringescape"], keywords: "A bouncing ball escape.", note: "", time: "" } };
    const made = { mode: "classic", seed: 243934272, words };
    expect(madeClipWords({ mode: "classic", seed: 243934272 }, made)).toBe(words);
    expect(madeClipWords({ mode: "classic", seed: 5 }, made)).toBeNull();
    expect(madeClipWords({ mode: "lines", seed: 243934272 }, made)).toBeNull();
    expect(madeClipWords({ mode: "classic", seed: null }, made)).toBeNull();
    expect(madeClipWords({ mode: null, seed: 243934272 }, made)).toBeNull();
    // a start clip (a mode with no template: its start look on a found run) has no plan to take words from
    expect(madeClipWords({ mode: "lines", seed: 7 }, { mode: "lines", seed: 7 })).toBeNull();
    expect(madeClipWords({ mode: "classic", seed: 5 }, null)).toBeNull();
    // Make me a clip keeps the words of a template's plan only, and the Publish block asks for them by the clip's mode and seed
    const hook = strip(read("src/components/simulator/useViralBot.ts"));
    expect(hook).toMatch(/export interface MadeClip \{\s+kind: MakeClipKind;\s+mode: ModeId;\s+seed: number;\s+words\?: ClipWords;\s+\}/);
    expect(hook).toContain('const made: MadeClip = { kind: "template", mode: clip.settings.mode, seed: clip.seed, words: { hook: clip.hook, post: clip.post } };');
    expect(hook.match(/\bwords: /g)).toHaveLength(1);
    const section = strip(read("src/components/simulator/sections/PublishSection.tsx").replace(/accept="video\/\*"/, ""));
    // (closing fix: the words the clip carries from its offer come first)
    expect(section).toContain("const made = x.words ?? madeWords.current[x.id] ?? madeClipWords(x, bot?.lastMade ?? null);");
    // (kept per publish clip: Suggest finds them again after Another clip has made the next one)
    expect(section).toContain("if (made) madeWords.current[x.id] = made;");
    expect(section).toContain("botClip: botClip ?? made });");
    expect(section).toMatch(/modeName: clipLabel\(t, games, x\)\s*, mode: x\.mode, modeDescription: clipDescription\(/);
  });

  // --- words-from-clip --- (closing fix) a clip made, exported, then followed by Another clip before Publish first opens
  it("travels with the publish clip from its offer, so the next made clip does not take them away", () => {
    const words = { hook: "Can it escape in 24 seconds?", post: { caption: "", question: "How many walls?", hashtags: ["#ringescape"], keywords: "A bouncing ball escape.", note: "", time: "" } };
    const blob = new Blob(["x"], { type: "video/mp4" });
    expect(offerPublishClip({ blob, name: "a", source: "fast", mode: "classic", seed: 5, words }).words).toBe(words);
    expect(offerPublishClip({ blob, name: "b", source: "fast", mode: "classic", seed: 6, words: null })).not.toHaveProperty("words");
    expect(offerPublishClip({ blob, name: "c", source: "fast", mode: "classic", seed: 7 })).not.toHaveProperty("words");
    // the page offers a fast export and a recording with the words of the made clip that is that very run
    const sim = strip(read("src/components/simulator/Simulator.tsx"));
    expect(sim).toMatch(/source: "fast", durationSec: result\.durationSec, mode: s\.mode, seed, words: madeClipWords\(\{ mode: s\.mode, seed \}, lastMadeRef\.current\)/);
    expect(sim).toMatch(/source: "recording", mode: made\.mode, seed: made\.seed,[^\n]*words: madeClipWords\(made, lastMadeRef\.current\)/);
    expect(sim).toMatch(/\n\s*lastMadeRef\.current = viralBot\.lastMade;/);
  });
});

describe("the first draft of a clip made by hand (words-from-clip)", () => {
  it("opens with the mode's description and ends on the credit, with no placeholder, no closing emoji and at most five hashtags: all 50 modes, in en, pl and es", () => {
    expect(MODE_IDS).toHaveLength(50);
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const copy = messages.ViralBot;
      const credit = messages.Publish.defaultCaption.replace("{site}", SITE);
      for (const mode of MODE_IDS) {
        const at = `${locale} ${mode}`;
        const description = (messages.Modes as unknown as Record<string, { description: string }>)[mode].description;
        expect(description.length, at).toBeGreaterThan(20);
        const d = defaultDraft({ copy, strings: strings(messages), modeName: "Classic", mode, modeDescription: description, site: SITE });
        expect(d.source, at).toBe("mode");
        expect(d.title, at).toBe(messages.Publish.defaultTitle.replace("{mode}", "Classic"));
        const lines = d.caption.split("\n\n");
        expect(lines[0], at).toBe(description);
        expect(lines.at(-1), at).toBe(credit);
        // a mode a bot recipe plays in keeps that recipe's keywords and question between them; any other has the two lines
        expect(lines.length, at).toBeGreaterThanOrEqual(2);
        expect(lines.length, at).toBeLessThanOrEqual(4);
        if (!recipeForMode(mode)) expect(lines, at).toEqual([description, credit]);
        expect(lines.filter((l) => l === credit), at).toHaveLength(1);
        expect(`${d.title}\n${d.caption}\n${d.hashtags}`, at).not.toMatch(/\{\w+\}/);
        expect(`${d.title}\n${d.caption}`, at).not.toMatch(CLOSING_EMOJI);
        const tags = parseHashtagInput(d.hashtags);
        expect(tags.length, at).toBeGreaterThanOrEqual(1);
        expect(tags.length, at).toBeLessThanOrEqual(5);
        expect(tags, at).toEqual(modeHashtags(copy, mode).slice(0, 5));
        expect(withoutPlatformTags(tags), at).toEqual(tags);
        for (const platform of PUBLISH_PLATFORMS) expect(composePost(d, platform).ok, `${at} ${platform}`).toBe(true);
      }
    }
    // a mode with no recipe: its description, then the credit
    const paint = defaultDraft({ copy: en.ViralBot, strings: strings(en), modeName: "Paint", mode: "paint", modeDescription: en.Modes.paint.description, site: SITE });
    expect(recipeForMode("paint")).toBeNull();
    expect(paint.title).toBe("Paint · ball physics simulation");
    expect(paint.caption).toBe("The ball paints a rainbow trail and a counter climbs to 100%. Can it cover the whole circle?\n\nMade with JumpingBallsLive.");
    // a mode with one keeps today's keywords and question between the two
    const classic = defaultDraft({ copy: en.ViralBot, strings: strings(en), modeName: "Classic", mode: "classic", modeDescription: en.Modes.classic.description, site: SITE });
    expect(classic.caption.split("\n\n")).toEqual([en.Modes.classic.description, en.ViralBot.recipes.ringEscape.keywords, en.ViralBot.recipes.ringEscape.postQuestion, "Made with JumpingBallsLive."]);
    // its tags: the recipe's own first, then its series', then the common ones, five in all
    const classicTags = parseHashtagInput(classic.hashtags);
    expect(classicTags).toHaveLength(5);
    expect(classicTags.slice(0, 3)).toEqual(parseHashtags(en.ViralBot.recipes.ringEscape.hashtags).slice(0, 3));
    expect(classicTags[0]).toBe("#ringescape");
  });

  it("says where its words came from: the mode's, or nobody's for a file with no mode", () => {
    const named = defaultDraft({ copy: en.ViralBot, strings: strings(en), modeName: "Lines", mode: "lines", modeDescription: en.Modes.lines.description, site: SITE });
    expect(named.source).toBe("mode");
    // a picked file: no mode to name, the site's own name in the title and the credit as the caption
    const file = defaultDraft({ copy: en.ViralBot, strings: strings(en), modeName: null, mode: null, site: SITE });
    expect(file.source).toBe("default");
    expect(file.title).toBe("JumpingBallsLive · ball physics simulation");
    expect(file.caption).toBe("Made with JumpingBallsLive.");
    // the source goes with the draft through an edit, and a draft from elsewhere (Loop style, the Library's) has none
    expect(editDraft(named, null, "title", "My own title").source).toBe("mode");
    expect(editDraft(named, "tiktok", "caption", "Only on TikTok").source).toBe("mode");
    expect(emptyDraft().source).toBeUndefined();
  });

  it("works with a shorter common hashtag list too: the tags that are there, never padded", () => {
    const short = { ...en.ViralBot, hashtags: { ...en.ViralBot.hashtags, common: "#bouncingball #physicssimulation #simulation #satisfying" } };
    const paint = defaultDraft({ copy: short, strings: strings(en), modeName: "Paint", mode: "paint", modeDescription: en.Modes.paint.description, site: SITE });
    expect(parseHashtagInput(paint.hashtags)).toEqual(["#bouncingball", "#physicssimulation", "#simulation", "#satisfying"]);
    const classic = defaultDraft({ copy: short, strings: strings(en), modeName: "Classic", mode: "classic", modeDescription: en.Modes.classic.description, site: SITE });
    expect(parseHashtagInput(classic.hashtags)).toHaveLength(5);
  });
});

describe("Glass Smash's hashtags (words-from-clip)", () => {
  it("are its own and the common ones, never the rhythm series', while the planner still plans it as a rhythm clip", () => {
    const glass = RECIPES.find((r) => r.id === "glass-smash")!;
    expect(recipesOfFamily("rhythm").map((r) => r.id)).toContain("glass-smash");
    expect(glass.family).toBe("rhythm");
    expect(glass.tagFamily).toBeNull();
    // the one recipe with tags of another series than its own
    expect(RECIPES.filter((r) => r.tagFamily !== undefined).map((r) => r.id)).toEqual(["glass-smash"]);
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const copy = messages.ViralBot;
      const rhythm = parseHashtags(copy.hashtags.rhythm).map((t) => t.toLowerCase());
      expect(rhythm.length, locale).toBeGreaterThanOrEqual(2);
      const holdsRhythm = (tags: readonly string[]) => tags.some((t) => rhythm.includes(t.toLowerCase()));
      const own = parseHashtags(copy.recipes.glassSmash.hashtags);
      // a clip made by hand in the mode
      const byHand = modeHashtags(copy, "glass");
      expect(holdsRhythm(byHand), locale).toBe(false);
      expect(byHand.slice(0, own.length), locale).toEqual(own);
      // the planner's post, on every platform: still five to ten tags
      for (const platform of BOT_PLATFORMS) {
        const tags = clipHashtags(copy, glass, platform);
        expect(holdsRhythm(tags), `${locale} ${platform}`).toBe(false);
        expect(tags.slice(0, own.length), `${locale} ${platform}`).toEqual(own);
        expect(tags.length, `${locale} ${platform}`).toBeGreaterThanOrEqual(HASHTAG_COUNT.min);
        expect(tags.length, `${locale} ${platform}`).toBeLessThanOrEqual(HASHTAG_COUNT.max);
      }
      // and the template that wraps the recipe
      const planned = planTemplate("get-out-glass", 7, "tiktok", { copy, locale: locale as "en", ending: "resolved", search: false });
      expect(planned.mode, locale).toBe("glass");
      expect(holdsRhythm(planned.post.hashtags), locale).toBe(false);
      expect(planned.post.caption.toLowerCase(), locale).not.toContain(rhythm[0]);
      // every other rhythm recipe keeps the series' tags
      for (const recipe of recipesOfFamily("rhythm").filter((r) => r.id !== "glass-smash")) expect(holdsRhythm(clipHashtags(copy, recipe, "tiktok", { ruleTag: "x" })), `${locale} ${recipe.id}`).toBe(true);
    }
    expect(modeHashtags(en.ViralBot, "glass")).not.toContain("#polyrhythm");
    expect(modeHashtags(en.ViralBot, "glass")).not.toContain("#mathart");
    expect(clipHashtags(en.ViralBot, glass, "tiktok")).toEqual([...parseHashtags(en.ViralBot.recipes.glassSmash.hashtags), "#fyp", ...parseHashtags(en.ViralBot.hashtags.common)].slice(0, 10));
    expect(clipHashtags(en.ViralBot, glass, "tiktok")[0]).toBe("#glasssmash");
  });
});

describe("the words of the Publish block's first draft and the line under its editor (words-from-clip)", () => {
  const section = read("src/components/simulator/sections/PublishSection.tsx");
  const editor = strip(section.slice(section.indexOf("function CaptionEditor("), section.indexOf("function AccountRow(")));

  it("has the default title, the credit, the placeholder, the two source lines and Suggest's tip in English as planned", () => {
    expect(en.Publish.defaultTitle).toBe("{mode} · ball physics simulation");
    expect(en.Publish.defaultCaption).toBe("Made with {site}.");
    expect(en.Publish.hashtagsPlaceholder).toBe("#bouncingball #simulation");
    expect(en.Publish.wordsFromClip).toBe("Words from this clip's plan.");
    expect(en.Publish.wordsFromMode).toBe("Words for {mode}. Edit them to fit your clip.");
    expect(en.Publish.regenerateTip).toBe("Write the title, caption and hashtags again from this clip's plan, or from its mode when it has none. Your edits are replaced.");
  });

  it("has them in Polish and Spanish with the same arguments, and no title calls a clip satisfying", () => {
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const words = messages.Publish;
      expect(words.defaultTitle.match(/\{\w+\}/g), locale).toEqual(["{mode}"]);
      expect(words.defaultCaption.match(/\{\w+\}/g), locale).toEqual(["{site}"]);
      expect(words.wordsFromMode.match(/\{\w+\}/g), locale).toEqual(["{mode}"]);
      for (const key of ["hashtagsPlaceholder", "wordsFromClip", "regenerateTip"] as const) expect(words[key], `${locale} ${key}`).not.toMatch(/\{\w+\}/);
      // docs/COPY-STYLE.md: "satisfying" is for a page title or a meta description, never for a post's title
      expect(words.defaultTitle, locale).not.toMatch(/satisf|satysf/i);
      expect(words.defaultCaption, locale).not.toMatch(/satisf|satysf/i);
      // the credit is one short sentence, and the title names the mode first
      expect(words.defaultTitle.startsWith("{mode} · "), locale).toBe(true);
      expect(words.defaultCaption.endsWith("."), locale).toBe(true);
      expect(words.defaultCaption.split(". ").length, locale).toBe(1);
      // the placeholder is two hashtags as the field takes them, the genre's own first
      const placeholder = parseHashtagInput(words.hashtagsPlaceholder);
      expect(placeholder, locale).toHaveLength(2);
      expect(words.hashtagsPlaceholder, locale).toBe(placeholder.join(" "));
      expect(placeholder[0], locale).toBe("#bouncingball");
      // full sentences, no dash as punctuation, no semicolon, no brackets
      for (const key of ["wordsFromClip", "wordsFromMode", "regenerateTip"] as const) {
        expect(words[key], `${locale} ${key}`).not.toMatch(/[–—;()]| - /);
        expect(words[key].endsWith("."), `${locale} ${key}`).toBe(true);
        if (locale !== "en") expect(words[key], `${locale} ${key}`).not.toBe(en.Publish[key]);
      }
      if (locale !== "en") for (const key of ["defaultTitle", "defaultCaption"] as const) expect(words[key], `${locale} ${key}`).not.toBe(en.Publish[key]);
      // the source lines fit a phone's row of the panel
      expect(words.wordsFromClip.length, locale).toBeLessThanOrEqual(48);
      expect(words.wordsFromMode.length, locale).toBeLessThanOrEqual(72);
    }
  });

  it("draws the source line under the three fields from the draft's own source, and the hashtags placeholder from the messages", () => {
    expect(editor).toContain('placeholder={p("hashtagsPlaceholder")}');
    expect(section).not.toContain("#bouncingball #satisfying");
    expect(editor).toContain('const sourceLine = draft.source === "clip" ? p("wordsFromClip") : draft.source === "mode" && modeName ? p("wordsFromMode", { mode: modeName }) : "";');
    expect(editor).toMatch(/<p className="min-h-\[1\.375em\] text-xs leading-snug text-ink-3" data-testid="publish-words-source" data-words-source=\{sourceLine \? draft\.source : ""\}>\s*\{sourceLine\}\s*<\/p>/);
    // under the hashtags field, over the Copy row
    expect(editor.indexOf('data-testid="publish-words-source"')).toBeGreaterThan(editor.indexOf('data-publish-field="hashtags"'));
    expect(editor.indexOf('data-testid="publish-words-source"')).toBeLessThan(editor.indexOf('data-testid="publish-copy-row"'));
    // Suggest writes the first draft again, by the same rule
    expect(section).toContain("regenerate={() => c.setDraft(clip.id, makeDraft(clip))}");
    expect(section).toContain("if (clip) c.ensureDraft(clip.id, () => makeDraft(clip));");
  });
});
