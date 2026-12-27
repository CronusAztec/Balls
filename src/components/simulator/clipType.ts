/*
 * --- plate-redesign --- The canvas' type: the one door the renderers take to a clip's two faces, after the pattern of
 * fightLeague/text.ts. The pure part (the font strings, tabular figures, the fit rules, the words' case) is
 * lib/recording/clipText.ts, so the compositor and the loop HUD draw with the same strings; this file adds what needs a
 * document: the loader that says when the faces are in.
 *
 * Why a loader: a canvas does not wait for a face. `ctx.font = '600 96px "Archivo Clip"'` draws in the next family of the
 * stack until the file is in, and the Polish letters sit in a second file (latin-ext) that no page preloads. The canvas
 * asks for both at mount (`clipFontsReady()`), the fast export waits for `clipFontsLoaded()` before its first frame
 * (Canvas.tsx `ready()`), and a renderer that keeps sprites of words compares `clipFontEpoch()`.
 */

import { CLIP_FAMILY, TEXT_FAMILY, resetTabularCells } from "@/lib/recording/clipText";

export * from "@/lib/recording/clipText";

/** Letters of both files: the latin one, and the latin-ext one (Polish) a text without them would never fetch. */
const SAMPLE = "Aa09 ąęłńśźżćó ñáéíúü";
/** The weights the canvas draws in. */
const FACES: readonly string[] = [`600 40px "${CLIP_FAMILY}"`, `500 40px "${CLIP_FAMILY}"`, `500 40px "${TEXT_FAMILY}"`, `600 40px "${TEXT_FAMILY}"`];

let loading: Promise<void> | null = null;
let loaded = false;
let epoch = 0;

/**
 * Loads the clip's faces (document.fonts.load, with letters of both files): before the first frame that needs them and
 * before the fast export starts. Resolves when they are in, or at once where there is no document (Node, a worker) or a
 * file failed: the stack's next family draws then.
 */
export function clipFontsReady(): Promise<void> {
  if (loading) return loading;
  const fonts = typeof document !== "undefined" ? (document as Document & { fonts?: FontFaceSet }).fonts : undefined;
  if (!fonts || typeof fonts.load !== "function") {
    loaded = true;
    loading = Promise.resolve();
    return loading;
  }
  loading = Promise.all(FACES.map((face) => fonts.load(face, SAMPLE)))
    .then(
      () => undefined,
      () => undefined,
    )
    .then(() => {
      resetTabularCells();
      loaded = true;
      epoch++;
    });
  return loading;
}

/** Whether the faces are in (or cannot be asked for): the fast export's first frame waits for it. */
export function clipFontsLoaded(): boolean {
  return loaded;
}

/** Goes up when the faces come in: a sprite of words drawn before is drawn again. */
export function clipFontEpoch(): number {
  return epoch;
}
