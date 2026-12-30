/*
 * --- post-kit --- The notes under a clip's words in the Publish block: what a platform does with a post like this one
 * (platforms.ts POST_RULES, with each rule's source and date). A note shows only where it applies and never stops a send; what a
 * platform refuses is a counter over its limit (caption.ts). Pure.
 */
import type { ComposedPost } from "./caption";
import type { PublishClip } from "./clips";
import { POST_RULES, type PublishPlatform } from "./platforms";

/** The notes, each a message `Publish.notes.<id>`. "tiktokMark" stands by the Send button, the others under the words. */
export const POST_NOTES = ["hashtags", "reelLength", "shortMusic", "tiktokMark"] as const;
export type PostNote = (typeof POST_NOTES)[number];

/** A file is a frame or two longer than its Clip Length: a 60 s clip is not over a minute. */
const FILE_SLACK_SEC = 0.1;

/** The notes of a clip and its posts under the editor's tab (`platform` null: all platforms). */
export function postNotes(clip: Pick<PublishClip, "durationSec" | "ownMusic" | "wide">, posts: readonly Pick<ComposedPost, "platform" | "manyHashtags">[], platform: PublishPlatform | null): PostNote[] {
  const about = (p: PublishPlatform) => platform === null || platform === p;
  const sec = clip.durationSec ?? 0;
  const over = (limit: number) => sec > limit + FILE_SLACK_SEC;
  const notes: PostNote[] = [];
  if (posts.some((p) => about(p.platform) && p.manyHashtags)) notes.push("hashtags");
  if (about("instagram") && over(POST_RULES.reelSec)) notes.push("reelLength");
  // (a video wider than tall, or over 3 minutes, is no Short)
  if (about("youtube") && clip.ownMusic === true && !clip.wide && over(POST_RULES.shortClaimSec) && !over(POST_RULES.shortSec)) notes.push("shortMusic");
  return notes;
}

/** Whether a clip known to carry the watermark is about to go to a ticked TikTok account: TikTok's rules for apps that post do not allow the mark. */
export function tiktokMarkNote(clip: Pick<PublishClip, "watermarked"> | null, targets: readonly { platform: PublishPlatform }[]): boolean {
  return clip?.watermarked === true && targets.some((t) => t.platform === "tiktok");
}
