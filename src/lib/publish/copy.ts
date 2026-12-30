import { copyString, fillTemplate, parseHashtags, recipeText, tagFamilyOf, type BotCopy } from "@/lib/bot/copy";
import { HASHTAG_COUNT, RECIPES, type BotRecipe } from "@/lib/bot/playbook";
import type { ClipPlan } from "@/lib/bot/planner";
import { DRAFT_FIELDS, parseHashtagInput, withoutPlatformTags, type PublishDraft } from "./caption";
import { LIMITS, PUBLISH_PLATFORMS } from "./platforms";

/*
 * --- social-publish --- The first draft of a clip's copy, from the viral bot's copy generator (lib/bot/copy.ts): a clip the
 * bot planned gets its own hook, series line, question, keywords and hashtags; any other clip the copy of the bot recipe
 * that plays in its mode (keywords, question, the recipe's, family's and common hashtags) under a title built from the mode
 * name. The platform tags (#fyp, #reels, #Shorts) are left out – composePost() adds the right one per platform. Pure.
 *
 * --- words-from-clip --- (round five, S1.3) The first draft is the clip's own. A clip made with Make me a clip takes the
 * words of its plan (madeClipWords): the hook it drew as the title, its question and keywords, with no series line and no
 * day count, since a first clip is no "Day 79". A clip made by hand opens with its mode's one-line description and ends on
 * the credit. Every first draft is tidied (tidyDraft: no line ends on an emoji, five hashtags at most, the clip's own
 * first) and says where its words came from (PublishDraft.source). Suggest writes it again by the same rule.
 *
 * --- post-kit --- A clip made by hand that shows a question opens with that question, as its title and as the caption's first line,
 * where the title was the mode's name. The rest of the caption then asks nothing more: one question a post, the clip's. Where the line
 * is a statement (the second opening's "Every ring has only one gap"), the caption does not say it again.
 */

/** The page's own strings for clips the bot did not plan: the title ({mode}) and the credit ({site}). */
export interface DefaultCopyStrings {
  title: string;
  caption: string;
}

/** --- words-from-clip --- The words a plan gives its clip: a clip of the bot's plan has its series too, a made clip none. */
export type ClipWords = Pick<ClipPlan, "hook" | "post"> & Partial<Pick<ClipPlan, "series">>;

/** A bot clip's copy: what the planner wrote for it. */
export function draftFromBotClip(clip: ClipWords): PublishDraft {
  const caption = [clip.hook, clip.series?.label ?? "", clip.post.question, clip.post.keywords].map((s) => s.trim()).filter(Boolean).join("\n\n");
  return { title: clip.hook.trim(), caption, hashtags: withoutPlatformTags(clip.post.hashtags).join(" "), overrides: {} };
}

// --- words-from-clip ---
/** The hashtags of a first draft: the playbook's floor (lib/bot/playbook.ts HASHTAG_COUNT), which the planner's own posts go above. */
export const DRAFT_HASHTAGS = HASHTAG_COUNT.min;

/** A line's closing emoji, with the space before it: "Will it hold? 👇" (a sign below the arrows, ™ among them, is no emoji here). */
const CLOSING_EMOJI = /(?:\s*(?![\u00A9-\u218F])\p{Extended_Pictographic}[\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]*)+\s*$/u;

const tidyText = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(CLOSING_EMOJI, "").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const tidyTags = (list: string) => parseHashtagInput(list).slice(0, DRAFT_HASHTAGS).join(" ");

/**
 * A draft as a post takes it: no line of the title or the caption ends on an emoji (the planner closes a question on one,
 * which points at the comments of its own post), and at most DRAFT_HASHTAGS hashtags, in the order they come: the clip's
 * own, its series', the common ones. An emoji inside a line stays. For a first draft, never for words a visitor typed.
 */
export function tidyDraft(draft: PublishDraft): PublishDraft {
  const overrides: PublishDraft["overrides"] = {};
  for (const platform of PUBLISH_PLATFORMS) {
    const own = draft.overrides[platform];
    if (!own) continue;
    const fields = { ...own };
    for (const f of DRAFT_FIELDS) {
      const text = fields[f];
      if (text !== undefined) fields[f] = f === "hashtags" ? tidyTags(text) : tidyText(text);
    }
    overrides[platform] = fields;
  }
  return { ...draft, title: tidyText(draft.title), caption: tidyText(draft.caption), hashtags: tidyTags(draft.hashtags), overrides };
}

/**
 * The sentence of a hook that only counts the series' day ("Gerald always escapes. Day 1." in the Gerald series), as the
 * copy's own series label writes it ("{series} · Day {episode}": "Day", "Dzień", "Día"). A clip with no series has no day.
 */
function withoutDayCount(copy: BotCopy, hook: string): string {
  const label = copyString(copy, "post.seriesLabel");
  const at = label.indexOf("{episode}");
  const word = at < 0 ? "" : label.slice(0, at).replace(/^.*\{series\}/, "").replace(/^[^\p{L}]+/u, "").trim();
  if (!word) return hook;
  const sentence = new RegExp(`(^|\\s+)${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\d+[.!?…]*(?=\\s|$)`, "gu");
  const rest = hook.replace(sentence, "").replace(/\s+/g, " ").trim();
  return rest || hook;
}

/**
 * The words of the clip Make me a clip made (useViralBot.ts MadeClip), for the publish clip that is that very run: the same
 * mode on the same seed. Null for any other clip, and for a made clip with no plan (a mode's start look on a found run).
 */
export function madeClipWords(clip: { mode: string | null; seed: number | null }, made: { mode: string; seed: number; words?: ClipWords } | null | undefined): ClipWords | null {
  if (!made?.words || clip.mode === null || clip.seed === null) return null;
  return clip.mode === made.mode && clip.seed === made.seed ? made.words : null;
}
// --- end words-from-clip ---

// --- second-opening ---
/** A made clip's words for the same run exported with another opening line: that line is its hook, the rest is the plan's. */
export const openedWith = (words: ClipWords | null, line: string | undefined): ClipWords | null => (words && line ? { ...words, hook: line } : words);
// --- end second-opening ---

const hasPlaceholder = (text: string) => /\{\w+\}/.test(text);

/** The bot recipe that plays in a mode (the first one), if any. */
export function recipeForMode(mode: string | null | undefined): BotRecipe | null {
  if (!mode) return null;
  return RECIPES.find((r) => (r.modes as readonly string[]).includes(mode)) ?? null;
}

/** The hashtags of a mode: its recipe's own (those that need no clip numbers), its family's, then the common ones. */
export function modeHashtags(copy: BotCopy, mode: string | null | undefined): string[] {
  const recipe = recipeForMode(mode);
  const family = recipe ? tagFamilyOf(recipe) : null; // --- words-from-clip --- (Glass Smash posts no rhythm tags)
  const lists = [recipe ? copyString(copy, `recipes.${recipe.copyKey}.hashtags`) : "", family ? copyString(copy, `hashtags.${family}`) : "", copyString(copy, "hashtags.common")];
  const out: string[] = [];
  for (const list of lists) {
    for (const tag of parseHashtags(list.split(/\s+/).filter((w) => !hasPlaceholder(w)).join(" "))) {
      if (out.length < HASHTAG_COUNT.max && !out.some((t) => t.toLowerCase() === tag.toLowerCase())) out.push(tag);
    }
  }
  return withoutPlatformTags(out);
}

// --- post-kit ---
/** A text without the sentences that ask something. */
const withoutQuestions = (text: string) =>
  text
    .split(/(?<=[.!?…])\s+/)
    .filter((sentence) => !sentence.endsWith("?"))
    .join(" ");

/** The words of a text that carry it, cut to the stem that survives a plural or a case ("rings" and "ring", "pierścień" and "pierścieni"). */
const stemsOf = (text: string) => new Set((text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/\p{L}{3,}/gu) ?? []).map((word) => word.slice(0, 4)));

/** How much of the opening line's words a text has, and how much of the text they are: 0 to 1 each. */
function sharedWords(line: string, text: string): { ofLine: number; ofText: number } {
  const said = stemsOf(line);
  const own = stemsOf(text);
  const both = [...said].filter((word) => own.has(word)).length;
  return { ofLine: said.size ? both / said.size : 0, ofText: own.size ? both / own.size : 0 };
}

/**
 * A description without the sentences that only say the opening line again (the shared words are most of either, or half of both); one
 * that shares a word or two and goes on to say more stays, and so does a description with nothing else to say.
 */
const withoutRepeats = (line: string, text: string) =>
  text
    .split(/(?<=[.!?…])\s+/)
    .filter((sentence) => {
      const { ofLine, ofText } = sharedWords(line, sentence);
      return ofLine + ofText < 1;
    })
    .join(" ") || text;

/** The question as a title YouTube takes: a longer one is cut at a space. */
function titleOfQuestion(question: string): string {
  const max = LIMITS.youtube.title;
  const chars = [...question];
  if (chars.length <= max) return question;
  const cut = chars.slice(0, max).join("");
  return cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : undefined).trim();
}
// --- end post-kit ---

/**
 * A clip's first draft, tidied (tidyDraft), with where its words came from. --- words-from-clip --- A clip with a plan (the
 * bot's, or Make me a clip's: `botClip`) gets the plan's words, and one with no series loses its hook's day count. Any other
 * clip gets its mode's: the mode's own description first (`modeDescription`), the keywords and question of the bot recipe
 * that plays in the mode, then the credit. --- post-kit --- `question`: the question that clip shows, which then opens the words.
 */
export function defaultDraft(input: { copy: BotCopy; strings: DefaultCopyStrings; modeName: string | null; mode: string | null; modeDescription?: string | null; site: string; botClip?: ClipWords | null; question?: string | null /* --- post-kit --- */ }): PublishDraft {
  if (input.botClip) {
    const clip = input.botClip.series ? input.botClip : { ...input.botClip, hook: withoutDayCount(input.copy, input.botClip.hook) };
    return { ...tidyDraft(draftFromBotClip(clip)), source: "clip" };
  }
  const vars = { mode: input.modeName ?? input.site, site: input.site };
  const question = input.question?.trim() ?? ""; // --- post-kit ---
  const title = question ? titleOfQuestion(question) : fillTemplate(input.strings.title, vars).trim();
  const recipe = recipeForMode(input.mode);
  const description = (input.modeDescription ?? "").trim();
  // --- post-kit ---
  const states = question !== "" && !question.endsWith("?");
  const rest = question ? withoutQuestions(description) : description;
  const lines = question ? [question, states ? withoutRepeats(question, rest) : rest] : [rest];
  // --- end post-kit ---
  if (recipe) {
    for (const field of question ? ["keywords"] : ["keywords", "postQuestion"]) {
      const text = recipeText(input.copy, recipe, field);
      if (text && !hasPlaceholder(text) && !(states && sharedWords(question, text).ofLine >= 0.5)) lines.push(text);
    }
  }
  lines.push(fillTemplate(input.strings.caption, vars).trim());
  return { ...tidyDraft({ title, caption: lines.filter(Boolean).join("\n\n"), hashtags: modeHashtags(input.copy, input.mode).join(" "), overrides: {} }), source: input.modeName ? "mode" : "default" };
}
