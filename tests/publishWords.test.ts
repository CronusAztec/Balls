import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import { composePost, copyPartsFor, editDraft, emptyDraft, type PublishDraft } from "@/lib/publish/caption";
import { PUBLISH_PLATFORMS } from "@/lib/publish/platforms";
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
    expect(en.Publish.copyFailed).toBe("Copying is blocked here. Select the text and copy it yourself.");
    for (const [locale, messages] of Object.entries({ en, pl, es })) {
      const words = messages.Publish as Record<string, unknown>;
      for (const key of ["copyFor", "copied"]) expect(String(words[key]).match(/\{\w+\}/g), `${locale} ${key}`).toEqual(["{platform}"]);
      for (const key of ["copyAll", "copyTitle", "copyDescription", "copiedPart", "copyFailed"]) {
        expect(typeof words[key], `${locale} ${key}`).toBe("string");
        expect(String(words[key]), `${locale} ${key}`).not.toMatch(/\{\w+\}/);
      }
      // a button's label is short enough for a phone's row, and no line is left in English
      for (const key of ["copyFor", "copyAll", "copyTitle", "copyDescription"]) expect(String(words[key]).length, `${locale} ${key}`).toBeLessThanOrEqual(32);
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
