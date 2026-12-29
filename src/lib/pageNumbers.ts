/**
 * --- plate-redesign --- The studio's ready-written numbers in the page's own way. The code writes a second as "28.4" (one
 * decimal, no grouping) and hands it to a message, a readout or a slider's words. Polish and Spanish write "28,4 s": a comma,
 * and a no-break space before the unit. English stays as written, "28.4s". The canvas and Clip check wrote it so already.
 */

const NBSP = "\u00a0";
const commaLocale = (locale: string | undefined) => locale === "pl" || locale === "es";

/** Seconds already written ("28.4", "30", "1:04.0") with their unit; a time with minutes has none. */
export function pageSeconds(written: string | number, locale: string | undefined): string {
  const text = String(written);
  const local = commaLocale(locale) ? text.replace(".", ",") : text;
  return text.includes(":") ? local : `${local}${commaLocale(locale) ? NBSP : ""}s`;
}

/** A slider's words ("1.5×", "0.75s", "2.0–3.5s") in the page's way. */
export function pageWritten(text: string, locale: string | undefined): string {
  return commaLocale(locale) ? text.replace(/(\d)\.(?=\d)/g, "$1,").replace(/(\d)s(?![\p{L}\d])/gu, `$1${NBSP}s`) : text;
}

/** One value of a line: a decimal, written ("28.4") or a number (27.5), with the page's comma; a whole number or a name as it is. */
export function pageDecimal(value: string | number, locale: string | undefined): string {
  const text = String(value);
  return commaLocale(locale) && /^[+−-]?\d+\.\d+$/.test(text) ? text.replace(".", ",") : text;
}

/** A translate function whose decimal values ("28.4", 27.5) take the page's comma; whole numbers (a plural reads them) and names go through as they are. */
export function withPageNumbers<T>(t: T, locale: string): T {
  if (!commaLocale(locale)) return t;
  const localValues = (values: unknown) =>
    values && typeof values === "object" ? Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "string" || (typeof v === "number" && !Number.isInteger(v)) ? pageDecimal(v, locale) : v])) : values;
  const call = t as unknown as (key: string, values?: unknown, ...rest: unknown[]) => string;
  return Object.assign((key: string, values?: unknown, ...rest: unknown[]) => call(key, localValues(values), ...rest), t) as T;
}
