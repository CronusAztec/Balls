/*
 * --- social-publish --- The three platforms the Publish block sends to, their limits and upload pages. Pure data.
 *
 * Limits (what the platforms' APIs and apps accept, 2026):
 * - TikTok: the caption (the Content Posting API's `post_info.title`) up to 2,200 UTF-16 code units, hashtags inline;
 * - Instagram Reels: the caption up to 2,200 characters with at most 30 hashtags;
 * - YouTube: the title up to 100 characters, the description up to 5,000 bytes (UTF-8), neither may contain "<" or ">";
 *   the tags up to 500 characters in all (the commas between them count); more than 60 hashtags and YouTube ignores all of
 *   them.
 */

export const PUBLISH_PLATFORMS = ["tiktok", "instagram", "youtube"] as const;
export type PublishPlatform = (typeof PUBLISH_PLATFORMS)[number];

export function isPublishPlatform(value: unknown): value is PublishPlatform {
  return typeof value === "string" && (PUBLISH_PLATFORMS as readonly string[]).includes(value);
}

/**
 * Who can see a sent clip. Instagram Reels are always public (the page refuses to send them anything else, and so does the
 * relay); TikTok maps these onto its privacy levels – it has no "unlisted", so unlisted posts to mutual friends (Friends).
 */
export const VISIBILITIES = ["public", "unlisted", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** The platforms that only post publicly: a send there with another visibility is refused, not quietly made public. */
export const PUBLIC_ONLY_PLATFORMS: readonly PublishPlatform[] = ["instagram"];

export function isVisibility(value: unknown): value is Visibility {
  return typeof value === "string" && (VISIBILITIES as readonly string[]).includes(value);
}

export const LIMITS = {
  tiktok: { caption: 2200 },
  instagram: { caption: 2200, hashtags: 30 },
  youtube: { title: 100, descriptionBytes: 5000, tagsChars: 500, hashtags: 60 },
} as const;

// --- post-kit ---
/**
 * What the platforms advise or do with a post, beyond what their APIs accept (LIMITS, which stays what blocks a send): each one
 * gives a note in the Publish block and stops nothing. Rules change, so each has its source and the day it was read.
 */
export const POST_RULES = {
  /**
   * Hashtags in a post, the platform's own tag counted. Instagram announced a limit of five (Social Media Today, 18 December 2025;
   * its API reference still lists 30). For TikTok it is what Buffer reports the app takes and where it measured the best reach
   * (1 December 2026). YouTube has no such rule. Read in December 2026.
   */
  hashtags: 5,
  /** Instagram recommends only reels of up to 3 minutes to people who do not follow the account (creators.instagram.com/faq, read in December 2026). */
  reelSec: 180,
  /** YouTube blocks a Short of over a minute while a copyright claim is on it (support.google.com/youtube/answer/15424877, read in December 2026). A Short is up to 3 minutes long. */
  shortClaimSec: 60,
  shortSec: 180,
  // TikTok's rules for apps that post through its API: no name, logo or watermark of the app on the video
  // (developers.tiktok.com/doc/content-sharing-guidelines, updated 30 November 2026): notes.ts "tiktokMark".
} as const;

/** The platforms POST_RULES.hashtags is for. */
export const FEW_HASHTAG_PLATFORMS: readonly PublishPlatform[] = ["tiktok", "instagram"];

/**
 * What every AI that writes a post's words is told: the crew's producer, Make videos, Captions & hashtags and the posting plan.
 * At least three, which their answers' schemas ask for.
 */
export const HASHTAG_ASK = `3-${POST_RULES.hashtags} hashtags`;

/** The first hashtags of a list, as many as the clip's platform takes (the bot's "reels" is Instagram). YouTube's stay as they are. */
export function hashtagsToPost(platform: string, tags: readonly string[]): string[] {
  return FEW_HASHTAG_PLATFORMS.includes((platform === "reels" ? "instagram" : platform) as PublishPlatform) ? tags.slice(0, POST_RULES.hashtags) : [...tags];
}

/** The hashtags that go under a text: the ones it does not hold yet, as many as the platform still takes with those it does. */
export function hashtagsUnder(platform: string, text: string, tags: readonly string[]): string[] {
  const held = (text.match(/(?<!\S)#[^\s#]+/g) ?? []).map((tag) => tag.toLowerCase());
  const open = tags.filter((tag) => !held.includes(tag.toLowerCase()));
  return hashtagsToPost(platform, [...held, ...open]).slice(held.length);
}
// --- end post-kit ---

/** The pages the quick share opens on a desktop, where the clip is uploaded by hand. */
export const UPLOAD_PAGES: Record<PublishPlatform, string> = {
  tiktok: "https://www.tiktok.com/upload",
  instagram: "https://www.instagram.com/",
  youtube: "https://www.youtube.com/upload",
};

/**
 * The platform's own tag, added to the shared hashtags when it is missing (#Shorts marks a YouTube Short). --- post-kit --- On TikTok
 * and Instagram only while there is room for it in POST_RULES.hashtags: the clip's own hashtags come first.
 */
export const PLATFORM_TAGS: Record<PublishPlatform, string> = { tiktok: "#fyp", instagram: "#reels", youtube: "#Shorts" };

/** Every platform tag the bot's copy may carry (the bot's own platforms: reels, tiktok, shorts) – dropped from shared hashtags. */
export const KNOWN_PLATFORM_TAGS = ["#fyp", "#foryou", "#reels", "#shorts", "#youtubeshorts"];

/** The other platforms' own tags, which a platform's post leaves out (#fyp means nothing on YouTube). */
export const FOREIGN_TAGS: Record<PublishPlatform, string[]> = {
  tiktok: ["#reels", "#shorts", "#youtubeshorts"],
  instagram: ["#fyp", "#foryou", "#shorts", "#youtubeshorts"],
  youtube: ["#fyp", "#foryou", "#reels"],
};
