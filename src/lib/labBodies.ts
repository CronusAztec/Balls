/*
 * --- lab-body-words --- (round four follow-ups, F) How Mode Lab's "How it plays" says a body of a catalog game. The summary
 * (lib/blueprint/summary.ts) says a body by the id its author chose, in four phrases, and the panel said the id as it stood:
 * "When a ball called sleeper touches a ball called red", "Gdy kulka sleeper trafi w kulkę red", "Cuando la bola sleeper toca
 * la bola red". A catalog game now keeps its own words for a body in the page's messages, one for each form a phrase needs
 * (`Blueprints.<game>.bodies.<body>.<form>`, in en, pl and es), and the panel (components/simulator/sections/BlueprintSection.tsx)
 * says them in the phrase's place: "When a sleeping ball touches a red ball". A Blueprint of a link has no game and keeps its
 * author's ids, and so does a body the game has no words for. Pure: no catalog import (only Mode Lab's own files import
 * lib/blueprint) and no messages; the caller asks whether a message is there. tests/blueprintPanel.test.ts holds every catalog
 * game to it: a phrase of this table that its summary says has its words in the three languages.
 */

/**
 * The form a body's words take in a phrase: `one` the ball a rule is about ("a sleeping ball", the sentence's subject),
 * `other` the ball it touches ("a red ball"; in Polish the accusative after "trafi w"), `every` all the balls of the body
 * ("every red ball"), `count` how many there are ("the count of sleeping balls").
 */
export type LabBodyForm = "one" | "other" | "every" | "count";

/** The summary's phrases that say a body by its id (`Blueprint.how.<key>`): the value that holds the id, and the form its words take there. */
export const LAB_BODY_PHRASES: Readonly<Record<string, { value: string; form: LabBodyForm }>> = {
  whoBody: { value: "body", form: "one" },
  "when.ballHitBody": { value: "other", form: "other" },
  "target.allOf": { value: "body", form: "every" },
  "count.ballsOf": { value: "body", form: "count" },
};

/**
 * The message of a body's own words for the phrase `key` said with `values`, under `Blueprints`:
 * `<game>.bodies.<body>.<form>` when `has` finds it (the page's next-intl `t.has`). Null for no game (a Blueprint of a link),
 * a phrase that names no body, a value that is no plain id, or a body the game has no words for in that form: the phrase is
 * then said as it was.
 */
export function labBodyWordsKey(game: string | null | undefined, key: string, values: Readonly<Record<string, unknown>>, has: (key: string) => boolean): string | null {
  const phrase = Object.hasOwn(LAB_BODY_PHRASES, key) ? LAB_BODY_PHRASES[key] : undefined;
  if (!game || !phrase) return null;
  const body = values[phrase.value];
  // (an id as the Blueprint language writes one, letters and digits: a dot would be read as a deeper message)
  if (typeof body !== "string" || !/^[A-Za-z0-9]+$/.test(body)) return null;
  const words = `${game}.bodies.${body}.${phrase.form}`;
  return has(words) ? words : null;
}
// --- end lab-body-words ---
