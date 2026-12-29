/**
 * --- polish-spacing --- Polish typesetting leaves no one-letter word (w, z, i, a, o, u) at the end of a line: a browser breaks
 * a line at any space, so the space after such a word becomes a no-break one. The catalogue (messages/pl.json) keeps plain
 * spaces, which is what everyone edits, searches and compares; i18n/request.ts passes the messages through here for the pages.
 *
 * Only the prose of the pages is touched, by the list below. Left alone: the studio's panel and its canvas words (the canvas
 * breaks and measures its own lines), the clips' captions and hashtags, the modes' lines (Modes.*: the studio puts them in a
 * post's caption, the search reads them; a page binds one as it draws it, with pageLine of i18n/oneLetterWords.ts), names and descriptions no one sees as lines (aria, alt, meta, placeholders) and the
 * Privacy and Terms texts, which stay letter for letter as written.
 */

import { bindOneLetterWords } from "./oneLetterWords";

type Messages = { [key: string]: unknown };

/** The namespaces of the pages' prose. */
export const POLISH_PROSE_NAMESPACES = ["SiteRedesign", "Headings", "Footer", "HowItWorks", "Editorial", "FAQ", "About", "Press", "TikTokBallVideos", "Gallery", "ModePage", "Billing", "Account", "Feedback", "Desktop", "Changelog", "Daily", "NotFound", "Disclaimer", "Licences"] as const;

/** Keys whose text is a name, a search description or a field's sample, then the studio's own words and the legal texts. */
const NOT_PROSE = /aria|alt$|^meta|placeholder|canvas/i;
const NOT_PROSE_PATHS = ["SiteRedesign.studio", "Billing.terms", "Billing.privacy"];

function bindTree(value: unknown, path: string): unknown {
  if (typeof value === "string") return bindOneLetterWords(value);
  if (Array.isArray(value)) return value.map((item, i) => bindTree(item, `${path}.${i}`));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, NOT_PROSE.test(key) || NOT_PROSE_PATHS.includes(`${path}.${key}`) ? item : bindTree(item, `${path}.${key}`)]));
}

/** The Polish catalogue as the pages read it: the prose namespaces with their one-letter words bound, the rest as it is. */
export function polishMessages<M extends Messages>(messages: M): M {
  return Object.fromEntries(Object.entries(messages).map(([ns, value]) => [ns, (POLISH_PROSE_NAMESPACES as readonly string[]).includes(ns) ? bindTree(value, ns) : value])) as M;
}
