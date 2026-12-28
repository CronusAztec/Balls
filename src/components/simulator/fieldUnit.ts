/*
 * --- plate-redesign --- Where a slider's written value goes, now that its number field stands on the label's line: a value the
 * field already says, with a short unit after it ("8px", "30s", "×2.00", "45°"), gives that unit to the field, which draws it
 * after its number. What the field cannot say (a word: "Off", "1 match"; a share where the setting is an amount: "30%" for
 * 0.3; two numbers: "24 × 32") stands left of the field. A plain number the field shows anyway is said once.
 */

/** The longest unit the field draws ("px/s", "m/s²"): a longer word stands beside the field with its number. */
const UNIT_MAX = 4;
/** The room (px) the field's text and its unit may take in an 80 px field, at about 7.6 px a character. */
const ROOM = 64;
const CHAR = 7.6;

export interface WrittenValue {
  /** Drawn inside the field, after its number. */
  unit?: string;
  /** Drawn left of the field. */
  words?: string;
}

/** The number a written value starts with, in either decimal style ("1.00", "1,00", "1,024"), as every reading it allows. */
function readings(text: string): { value: number; digits: number }[] {
  const plain = text.replace(/−/g, "-").replace(/\s/g, "");
  const digits = (s: string) => /[.](\d+)$/.exec(s)?.[1].length ?? 0;
  return [plain.replace(/,/g, ""), plain.replace(/,(?=\d+$)/, ".")].map((s) => ({ value: Number(s), digits: digits(s) }));
}

/** Splits `display`, the slider's written value, against the number the field shows. `max`: the track's end. `width`: the field's own (px). */
export function writtenValue(display: string | undefined, value: number, fieldText: string, max = Infinity, width = 80): WrittenValue {
  const text = (display ?? "").trim();
  if (!text) return {};
  const timesFirst = /^[×x]\s*([\d.,]+)$/.exec(text);
  const parts = timesFirst ? [text, timesFirst[1], "×"] : /^([+−-]?\d[\d.,]*)\s*(.*)$/.exec(text);
  if (!parts) return { words: text };
  const [, number, rest] = parts;
  // (rounded as written: the field holds the exact number)
  const same = readings(number).some((r) => Number.isFinite(r.value) && Math.abs(r.value - value) <= 0.5 * 10 ** -r.digits + 1e-9);
  if (!same) return { words: text };
  if (!rest) return {};
  if (rest === "%" && value === 0 && max <= 10) return { words: text }; // (a share: its next step writes 5% beside 0.05)
  const unit = rest === "x" ? "×" : rest;
  const fits = unit.length <= UNIT_MAX && !/\d|\s/.test(unit) && (fieldText.length + unit.length) * CHAR <= ROOM + (width - 80);
  return fits ? { unit } : { words: text };
}
