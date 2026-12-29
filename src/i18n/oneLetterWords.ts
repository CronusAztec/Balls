/**
 * --- polish-spacing --- The no-break space after a Polish one-letter word, for one text (i18n/polishSpacing.ts does the pages'
 * catalogue, and says why). On its own because components of the browser draw such a line too: the list of the pages'
 * namespaces stays out of what they load (tests/clientMessages.test.ts).
 */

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
