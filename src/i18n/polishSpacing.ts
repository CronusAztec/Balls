/**
 * --- polish-spacing --- Polish typesetting leaves no one-letter word (w, z, i, a, o, u) at the end of a line: a browser breaks
 * a line at any space, so the space after such a word becomes a no-break one. The catalogue (messages/pl.json) keeps plain
 * spaces, which is what everyone edits, searches and compares; i18n/request.ts passes the messages through here for the pages.
 *
 * Only the prose of the pages is touched, by the list below. Left alone: the studio's panel and its canvas words (the canvas
 * breaks and measures its own lines), the clips' captions and hashtags, the modes' lines (Modes.*: the studio puts them in a
 * post's caption, the search reads them; a page binds one as it draws it, with pageLine), names and descriptions no one sees as lines (aria, alt, meta, placeholders) and the
 * Privacy and Terms texts, which stay letter for letter as written.
 */

type Messages = { [key: string]: unknown };

/** The namespaces of the pages' prose. */
export const POLISH_PROSE_NAMESPACES = ["SiteRedesign", "Headings", "Footer", "HowItWorks", "Editorial", "FAQ", "About", "Press", "TikTokBallVideos", "Gallery", "ModePage", "Billing", "Account", "Feedback", "Desktop", "Changelog", "Daily", "NotFound", "Disclaimer", "Licences"] as const;

/** Keys whose text is a name, a search description or a field's sample, then the studio's own words and the legal texts. */
const NOT_PROSE = /aria|alt$|^meta|placeholder|canvas/i;
const NOT_PROSE_PATHS = ["SiteRedesign.studio", "Billing.terms", "Billing.privacy"];

const NBSP = "\u00a0";
// a one-letter word stands at the text's start or after a space, a bracket or an opening quote, and one space follows it
const ONE_LETTER = /(^|[\s\u00a0(„«"])([aiouwz]) (?=\S)/giu;

/** The text with a no-break space after each one-letter word. What stands inside {…} and <…> (ICU syntax, tags) stays as it is. */
export function bindOneLetterWords(text: string): string {
  let out = "";
  let plain = "";
  let depth = 0;
  // (twice: "i w domu" has two such words in a row, and the second one's space before it is the first one's space after it)
  const flush = () => {
    out += plain.replace(ONE_LETTER, `$1$2${NBSP}`).replace(ONE_LETTER, `$1$2${NBSP}`);
    plain = "";
  };
  for (const ch of text) {
    if (ch === "{" || ch === "<") {
      if (depth === 0) {
        // (a word right before an argument or a tag is bound to it: the letter put here and taken out again stands for what follows)
        plain += "x";
        flush();
        out = out.slice(0, -1);
      }
      depth++;
    }
    if (depth > 0) out += ch;
    else plain += ch;
    if ((ch === "}" || ch === ">") && depth > 0) depth--;
  }
  flush();
  return out;
}

/** A line a page draws from elsewhere (a mode's own line, a gallery preset's), in the page's language: bound when that is Polish. */
export function pageLine(locale: string, text: string): string {
  return locale === "pl" ? bindOneLetterWords(text) : text;
}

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
