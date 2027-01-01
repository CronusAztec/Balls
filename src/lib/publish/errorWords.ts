/*
 * --- own-words-first --- Which of our own sentences (`Publish.errors`) an error of the Publish block gets, and what stays of the
 * service's own text. A code the page knows has its own sentence; any other error says that the platform did not publish the
 * clip, or that the relay or YouTube did not answer as it should. Pure.
 */

/** Where the error stands, for one the page has no sentence for: a send to a platform, the relay's or YouTube's own block. */
export type ErrorPlace = "send" | "relay" | "youtube";

const FALLBACK: Record<ErrorPlace, string> = { send: "errors.send", relay: "errors.relay.unknown", youtube: "errors.yt.unknown" };

/** The message key of an error ("errors.relay.server") and the text behind it: null for the page's own errors, whose sentence says it all. */
export function errorWords(has: (key: string) => boolean, code: string | null | undefined, raw: string | null | undefined, place: ErrorPlace): { key: string; detail: string | null } {
  const known = code ? `errors.${code}` : null;
  return { key: known && has(known) ? known : FALLBACK[place], detail: code?.startsWith("page.") ? null : raw?.trim() || null };
}
