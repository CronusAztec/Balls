import { hashtagsUnder } from "@/lib/publish/platforms"; // --- post-kit ---
import type { LibraryItem } from "./contract";

/*
 * --- desktop-exe --- EXTENSION POINT for one-click publishing from the desktop Library.
 *
 * A publishing path registers one target with `registerPublishTarget()`, and the Library shows a "Publish to …" button per
 * target for every clip it is `available` for (the button hands the target the clip's file, read through the app, and its
 * post copy). The Publish feature registers its paths through lib/publish/desktopTargets.ts – the accounts ticked in the
 * Publish block (the relay) and the quick share – while the Desktop group is shown. Without a target, the Library offers
 * "Copy post text" and "Show in folder" only.
 */

export interface PublishClip {
  item: LibraryItem;
  file: File;
  title: string;
  caption: string;
  hashtags: string[];
}

export interface PublishTarget {
  id: string;
  /** The button's label (already localised by the feature). */
  label: string;
  /** --- social-postiz --- The whole button text, when "Publish to {label}" is not it ("Post with Postiz"). */
  button?: string;
  /**
   * --- social-postiz --- False when the target only opens something (the Postiz card) and does not need the clip's bytes:
   * the Library then hands it an empty `File` instead of reading the clip through the app.
   */
  needsFile?: boolean;
  /** Whether the target offers this clip (every clip when absent). */
  available?(item: LibraryItem): boolean;
  /** Publishes the clip: the post's link and/or a line for the Library to show (localised), or nothing. */
  publish(clip: PublishClip): Promise<{ url?: string; message?: string } | void>;
}

const targets = new Map<string, PublishTarget>();
const listeners = new Set<() => void>();
/** The current list, replaced (never mutated) on every change – a stable snapshot for `useSyncExternalStore`. */
let snapshot: PublishTarget[] = [];

function changed() {
  snapshot = [...targets.values()];
  for (const l of listeners) l();
}

export function registerPublishTarget(target: PublishTarget): () => void {
  targets.set(target.id, target);
  changed();
  return () => {
    targets.delete(target.id);
    changed();
  };
}

export function publishTargets(): PublishTarget[] {
  return snapshot;
}

export function onPublishTargetsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The post text of a clip: its caption and hashtags (what "Copy post text" copies). --- post-kit --- As many hashtags as
 * `platform` takes (the one the clip was made for, when none is named), and none twice: a bot clip saved before 1.24.1 has its
 * whole list and its question in its caption too.
 */
export function postText(meta: Pick<LibraryItem["meta"], "caption" | "hashtags" | "title"> & { platform?: string | null }, platform: string | null = meta.platform ?? null): string {
  const list = meta.hashtags.filter(Boolean);
  const caption = wordsBeside(meta.caption?.trim() || meta.title, list.join(" "));
  const tags = hashtagsUnder(platform ?? "", caption, list).join(" ");
  return tags ? `${caption}\n\n${tags}` : caption;
}

/** A caption without the hashtag list in it, and without the words after the list when they stand before it too. */
function wordsBeside(caption: string, list: string): string {
  const at = list ? caption.indexOf(`\n\n${list}`) : -1;
  if (at < 0) return caption;
  const head = caption.slice(0, at).trim();
  const rest = caption.slice(at + 2 + list.length).trim();
  return !rest || head.includes(rest) ? head : `${head}\n\n${rest}`;
}
