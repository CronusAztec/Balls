import type { ModeId } from "@/lib/physics/types";
import { fold, shelfOf, type ShelfId } from "@/lib/siteDesign";
import { cardQuery } from "@/lib/thumbnails/heroMoments"; // --- lab-game-search --- (round four S3.1) Mode Lab's card look, for a game with no gallery look

/*
 * --- mode-search --- What the search of the modes wall and of the studio's mode picker matches. A visitor types what they
 * want to see ("fight", "race", "merge", "loop", "music") or a name they saw on a clip, in their own language or in
 * English. Neither is always on the card: Fight League's one-liner says "duel", a Polish page calls it "Liga walk". So
 * every mode and every shelf carries a few search words in English, Polish and Spanish. They are never shown.
 *
 * A mode is found by its name, its words (with the English ones and its id on every page: "fightLeague" answers to
 * "fight league" in Polish too), its shelf and its one-liner, in that order of worth. A plural or an inflected form finds
 * the word it comes from ("fights", "walki", "canciones"), half a step under the word itself. Pure, no React: the wall
 * (components/site/ModesOverview.tsx) and the command palette (components/simulator/Controls.tsx) call it.
 *
 * Keep a list to what the mode shows. No word that names a setting of the panel ("gravity", "speed", "size"): the
 * palette lists modes next to settings, and a mode that answers to a setting's name would crowd them.
 * --- mode-search --- (round three S2.3) A list also holds the game or the genre a visitor names when they look for what
 * the mode shows ("plinko", "tetris", "pong", "2048", "who wins", "asmr"). A card's `words` add what a list cannot hold:
 * Mode Lab answers to the names of its games in the page's language, which the wall's caller reads with labGameNames from
 * the page's Blueprints messages, and to their English names on every page (LAB_GAME_NAMES_EN). A new game of the catalog
 * is found by its name in the page's language with no edit here; its English name needs one line in LAB_GAME_NAMES_EN,
 * and tests/siteRedesign.test.ts fails until it is there.
 */

/**
 * --- mode-search --- (round three, after the merge) Mode Lab's search words: the name of every game in a locale's Blueprints
 * messages, which hold one entry per game of the catalog, keyed by its id (tests/siteRedesign.test.ts pins the two lists
 * together). The wall and the picker read the messages, not the catalog, so the Blueprint language stays imported by Mode
 * Lab's own files alone (tests/blueprintSchema.test.ts).
 * --- mode-search --- (round three, fix) Given the page's `locale`, a page in another language than English adds the games'
 * English names, as every mode's English words answer there: "thin ice" finds Mode Lab on a Polish page too.
 */
export function labGameNames(blueprints: unknown, locale = "en"): string {
  if (!blueprints || typeof blueprints !== "object") return "";
  const own = Object.values(blueprints as Record<string, unknown>)
    .map((game) => (game && typeof game === "object" ? (game as { name?: unknown }).name : undefined))
    .filter((name): name is string => typeof name === "string" && name.length > 0)
    .join(" ");
  return localeOf(locale) === "en" ? own : [own, LAB_GAME_NAMES_EN].filter(Boolean).join(" ");
}

/**
 * --- mode-search --- (round three, fix) The English names of Mode Lab's games, in the catalog's order: a constant, as the
 * catalog stays out of Mode Lab's importers and a Polish or Spanish page holds its own language's Blueprints messages
 * alone. tests/siteRedesign.test.ts pins it to labGameNames(en.Blueprints), so a new game fails that test until it is here.
 */
export const LAB_GAME_NAMES_EN = "Glass Hatchery Ring Breaker Colour Conquest Tier Climb Peg Race Grow or Go Thin Ice Hot Potato Last One In Wake the Sleepers Bar Jump";

export const SEARCH_LOCALES = ["en", "pl", "es"] as const;
export type SearchLocale = (typeof SEARCH_LOCALES)[number];
type Words = Record<SearchLocale, string>;

/** The words every mode of a shelf answers to. */
export const SHELF_SEARCH_WORDS: Record<ShelfId, Words> = {
  escape: { en: "escape rings break out", pl: "ucieczka pierścienie wyjście", es: "escape anillos salir" },
  battle: { en: "battle fight versus war winner who wins vs", pl: "bitwa walka wojna zwycięzca kto wygra", es: "batalla pelea lucha guerra ganador quién gana" },
  music: { en: "music rhythm beat song notes melody", pl: "muzyka muzyczne rytm bit piosenka nuty melodia", es: "música ritmo canción notas melodía" },
  loops: { en: "loop loops pattern satisfying sync asmr relaxing", pl: "pętla pętle wzór synchronizacja relaks", es: "bucle bucles patrón sincronía relajante" },
  smash: { en: "smash merge break destroy score", pl: "rozbijanie łączenie niszczenie punkty", es: "romper fusionar destruir puntos" },
  journey: { en: "journey story stages", pl: "podróż historia etapy", es: "viaje historia etapas" },
  lab: { en: "lab new rules games", pl: "laboratorium nowe zasady gry", es: "laboratorio nuevos reglas juegos" },
};

/** A few words per mode: what it shows, and the parts of its English name its id does not spell. */
export const MODE_SEARCH_WORDS: Record<ModeId, Words> = {
  classic: { en: "ring gap original first", pl: "pierścień szczelina klasyk", es: "anillo hueco clásico" },
  accumulation: { en: "freeze frozen pile fill timer", pl: "zamarzanie stos czas wypełnianie", es: "congelar pila tiempo llenar" },
  multiply: { en: "clone swarm double spawn", pl: "klony rój podwajanie", es: "clones enjambre doblar" },
  lines: { en: "string art draw web", pl: "nitki rysunek sieć", es: "hilos dibujo red" },
  paint: { en: "rainbow picture cover percent", pl: "tęcza obraz procent", es: "arcoíris imagen porcentaje" },
  target: { en: "numbers order aim countdown", pl: "liczby kolejność odliczanie", es: "números orden cuenta atrás" },
  grow: { en: "bigger fill huge", pl: "większa rośnie ogromna", es: "grande crece enorme" },
  shatter: { en: "crack chip smash segments", pl: "pęknięcia kruszenie segmenty", es: "grietas trozos segmentos" },
  colorMatch: { en: "colour colours matching", pl: "kolor kolory pasujące", es: "colores coincidencia" },
  portal: { en: "teleport warp twin", pl: "teleport przeskok", es: "teletransporte salto" },
  drop: { en: "ball pegs pegboard rain plinko galton", pl: "kołki deszcz", es: "clavijas lluvia" },
  box: { en: "bouncing shapes dvd logo corner squares countdown", pl: "dvd logo róg kwadraty odliczanie", es: "dvd logo esquina cuadrados cuenta atrás" },
  pendulum: { en: "wave pendulums", pl: "wahadło fale", es: "péndulo ondas" },
  polyrhythm: { en: "metronomes tempo ticks flash", pl: "metronom tempo błysk", es: "metrónomo tempo destello" },
  collide: { en: "collision playground orbs bump", pl: "zderzenia kule", es: "choques esferas" },
  glass: { en: "smash floors panes crack shatter gerald", pl: "szyby piętra pęknięcia gerald", es: "pisos vidrio grietas gerald" },
  multipliers: { en: "gates clone hundreds counter", pl: "bramki klony setki licznik", es: "puertas clones cientos contador" },
  doublePendulum: { en: "harp strings chaos", pl: "harfa struny chaos", es: "arpa cuerdas caos" },
  illusion: { en: "circle optical trick", pl: "złudzenie optyczne trik", es: "óptica truco" },
  stringBattle: { en: "threads web lives duel country nation", pl: "nici sieć życia pojedynek kraj państwo", es: "hilos red vidas duelo país nación" }, // --- mode-search --- (round three, fix) its presets are country battles: the singular, so "countries" lists Land Claim, the countries mode, first
  powerLayers: { en: "rainbow stack double fibonacci", pl: "tęcza stos podwajanie", es: "arcoíris pila doblar" },
  race: { en: "racing grand prix track podium squares marble", pl: "wyścigi tor podium kwadraty", es: "carreras pista podio cuadrados" },
  battle: { en: "royale squares health last standing", pl: "kwadraty życie ostatni", es: "cuadrados vida último" },
  ctf: { en: "capture flag teams squares", pl: "flaga drużyny kwadraty", es: "bandera equipos cuadrados" },
  runner: { en: "run jump square geometry dash", pl: "bieg skok kwadrat", es: "correr salto cuadrado" },
  paddle: { en: "keep up platform catch pong", pl: "platforma łapanie paletka", es: "plataforma atrapar pala" },
  vortex: { en: "sound whirlpool funnel spiral", pl: "wir lejek spirala", es: "remolino embudo espiral" },
  journey: { en: "gerald commute home", pl: "gerald droga dom", es: "gerald camino casa" },
  bullseye: { en: "darts dartboard pegs confetti", pl: "rzutki tarcza kołki konfetti", es: "dardos diana clavijas confeti" },
  beatDrop: { en: "platforms landing edit", pl: "platformy lądowanie", es: "plataformas aterrizaje" },
  territory: { en: "teams tiles map conquer", pl: "drużyny pola mapa podbój", es: "equipos casillas mapa conquistar" },
  maze: { en: "labyrinth race exit escape", pl: "labirynt wyścig wyjście", es: "laberinto carrera salida" },
  conveyor: { en: "belt pile counter", pl: "taśma stos licznik", es: "cinta pila contador" },
  orbGrid: { en: "bouncing orbs waves field thousands", pl: "kule fale pole tysiące", es: "esferas ondas campo miles" },
  fightLeague: { en: "duel fighters weapons characters tournament 1v1", pl: "pojedynek wojownicy broń postacie turniej", es: "duelo luchadores armas personajes torneo" },
  landClaim: { en: "blocks columns teams conquer countries nations", pl: "bloki kolumny drużyny podbój państwa kraje", es: "bloques columnas equipos conquistar países naciones" },
  colourSort: { en: "color sorting gates", pl: "kolory bramki sortowanie", es: "colores puertas ordenar" },
  starChords: { en: "stars polygons geometry", pl: "gwiazdy wielokąty geometria", es: "estrellas polígonos geometría" },
  hoops: { en: "spinning beads climb", pl: "koraliki wirowanie obręcze", es: "cuentas giro aros" },
  ellipseFoci: { en: "focus shot volley billiards", pl: "elipsa salwa bilard", es: "elipse salva billar" },
  beatMachine: { en: "marbles xylophone staircase", pl: "kulki cymbałki schody", es: "canicas xilófono escalera" },
  waveTank: { en: "water ripple bells stripes", pl: "woda fale dzwonki", es: "agua ondas campanas" },
  brickRebuild: { en: "smash bricks picture pixels breakout arkanoid", pl: "cegły obraz piksele", es: "ladrillos imagen píxeles" },
  drawingMachine: { en: "pen harmonograph flower pendulums", pl: "pióro harmonograf kwiat wahadła", es: "pluma armonógrafo flor péndulos" },
  perfectFit: { en: "pieces puzzle blocks fill tetris pentomino", pl: "klocki układanka wypełnianie", es: "piezas rompecabezas bloques" },
  mergeRing: { en: "fuse fusion tiers overflow suika 2048", pl: "łączenie scalanie fuzja poziomy", es: "fusionar fusión niveles" },
  spiralGlass: { en: "chip laps frosted", pl: "szkło okrążenia kruszenie", es: "vidrio vueltas astillar" },
  songRing: { en: "guess name piano playhead quiz", pl: "zgadnij pianino wskazówka quiz", es: "adivina piano aguja quiz" },
  sandPlate: { en: "chladni cymatics resonance mandala", pl: "piasek chladni cymatyka figury rezonans mandala", es: "chladni cimática figuras resonancia mandala" }, // --- review fix (C3) --- (what the plate shows, no word of its panel)
  blueprint: { en: "mode lab custom experiments", pl: "własne eksperymenty", es: "propios experimentos" },
};

/** "fightLeague" → "fight league": the id as words, so the English name is found on every page. */
const idWords = (id: string) => id.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
const tokens = (text: string) => fold(text).split(/[^a-z0-9]+/).filter(Boolean);
const localeOf = (locale: string): SearchLocale => ((SEARCH_LOCALES as readonly string[]).includes(locale) ? (locale as SearchLocale) : "en");

/** A mode's own search words on a page in `locale`: that language's, the English ones and the id (never the shelf's). */
export function modeSearchWords(mode: ModeId, locale: string): string {
  const own = MODE_SEARCH_WORDS[mode];
  const at = localeOf(locale);
  return [own[at], at === "en" ? "" : own.en, idWords(mode)].filter(Boolean).join(" ");
}

/** A shelf's search words on a page in `locale`: that language's and the English ones. */
function shelfSearchWords(shelf: ShelfId, locale: string): string {
  const own = SHELF_SEARCH_WORDS[shelf];
  const at = localeOf(locale);
  return [own[at], at === "en" ? "" : own.en].filter(Boolean).join(" ");
}

/**
 * What a mode answers to in the studio's command palette: its own words and its shelf's ("fight" and "walka" list the
 * battle modes there too). The palette ranks a label above these words, so the settings keep the top of its list.
 */
export function modePaletteWords(mode: ModeId, locale: string): string {
  return `${modeSearchWords(mode, locale)} ${shelfSearchWords(shelfOf(mode), locale)}`;
}

/** Words of an English name that say nothing ("Capture the Flag"): a page in another language has no word for them. */
const STOP_WORDS = ["the", "a", "an", "of", "and", "to", "in", "on", "for", "with"];

/**
 * A plural or an inflected form of a stored word: both start with the same four letters or more, the stored word has at
 * most two letters after them and the typed one at most three. So "fights" and "fighting" find "fight", "merging" finds
 * "merge", "walki" finds "walka", "pojedynki" finds "pojedynek" and "canciones" finds "canción".
 */
function alike(typed: string, stored: string): boolean {
  const most = Math.min(typed.length, stored.length);
  let same = 0;
  while (same < most && typed[same] === stored[same]) same++;
  return same >= 4 && stored.length - same <= 2 && typed.length - same <= 3;
}

/** What a card shows of a mode, in the page's language. */
export interface ModeSearchItem {
  id: ModeId;
  name: string;
  description: string;
  /** The shelf's chip label. */
  shelf: string;
  /** --- mode-search --- (round three S2.3) More words the mode answers to, at the rank of its search words (Mode Lab's games by name). */
  words?: string;
}

/**
 * The modes a search finds, best first. Every word of the query must start a word of the mode's name, of its search words,
 * of its shelf (the label and the shelf's words) or of its one-liner, or sit inside the name ("rhythm" finds "Polyrhythms"),
 * or be a plural or an inflected form of such a word (`alike`), which counts half a step less than the word itself.
 * A mode counts as much as its weakest word: the name beats the words, the words beat the shelf, the shelf beats the
 * one-liner, and a name that starts with the whole query comes first. Equal modes keep the order they came in. Diacritics
 * fold, so "petla" finds "pętla". A word that says nothing ("the") is passed over where it matches nothing, and so is the
 * start of one while it is still being typed, but such words alone find no mode. An empty query finds every mode, in the
 * order given.
 */
export function searchModes(items: readonly ModeSearchItem[], query: string, locale: string): ModeId[] {
  const q = fold(query.trim());
  const words = q.split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return items.map((item) => item.id);
  const at = localeOf(locale);
  const scored: { id: ModeId; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    const name = fold(item.name);
    const inName = tokens(item.name);
    const inWords = tokens(item.words ? `${modeSearchWords(item.id, at)} ${item.words}` : modeSearchWords(item.id, at)); // --- mode-search --- (round three S2.3)
    const inShelf = tokens(`${item.shelf} ${shelfSearchWords(shelfOf(item.id), at)}`);
    const inLine = tokens(item.description);
    let worst = 4;
    let matched = 0;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const starts = (list: string[]) => list.some((t) => t.startsWith(w));
      const near = (list: string[]) => list.some((t) => alike(w, t));
      const worth =
        starts(inName) || (w.length >= 3 && name.includes(w)) ? 4 : near(inName) ? 3.5 : starts(inWords) ? 3 : near(inWords) ? 2.5 : starts(inShelf) ? 2 : near(inShelf) ? 1.5 : starts(inLine) ? 1 : near(inLine) ? 0.5 : 0;
      if (worth === 0) {
        if (STOP_WORDS.includes(w) || (i === words.length - 1 && STOP_WORDS.some((stop) => stop.startsWith(w)))) continue;
        return;
      }
      matched++;
      worst = Math.min(worst, worth);
    }
    if (!matched) return;
    scored.push({ id: item.id, score: worst * 2 + (name.startsWith(q) ? 1 : 0), index });
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((x) => x.id);
}

// --- lab-game-search ---
/*
 * --- lab-game-search --- (round four S3.1) A Mode Lab game opens by its own name. Typed on the landing page's wall, in the
 * studio's mode picker or in its command palette, "last one" or "thin ice" (Polish "cienki", Spanish "hielo fino") shows that
 * game first and opens it: until now they listed only Mode Lab's card, which opens Ring Breaker, the game of its picture.
 * A game is found by its names alone (no hidden words: D15's stay as they are): the folded query, as searchModes folds it, must
 * start one of its folded names and hold at least 60% of that name's letters, so a query still being typed ("thin", 4 of 7
 * letters; "hielo", 5 of 9) and a word that names modes ("peg", "ring", "glass", "colour") open no game. Exactly one game must
 * answer; with two, none is shown (the Mode Lab card lists them all).
 * The games are the page's Blueprints messages, one entry per game of the catalog keyed by its id (tests/siteRedesign.test.ts
 * pins the keys to the catalog), so a new game of the catalog opens by its name with no edit here, and the Blueprint language
 * stays imported by Mode Lab's own files alone (tests/blueprintSchema.test.ts). The landing page builds its list on the server
 * (its client messages hold no Blueprints namespace): the page's names, the English names on a Polish or Spanish page, and each
 * game's gallery look with its picture. The studio's picker and palette read the page's messages, so on a Polish or Spanish
 * studio page a game opens by that language's name alone, on Mode Lab's card look with its own blp (labGameLook).
 */

/** A Mode Lab game a search can open, in the page's language. */
export interface LabGame {
  /** Its catalog id: the Blueprints message key and the link's `blp`. */
  id: string;
  /** The names it opens by: the page's language's, and on a landing page in another language the English one too. */
  names: string[];
  /** Its name in the page's language. */
  name: string;
  /** Its one-liner in the page's language (the Blueprints message's `line`). */
  line: string;
  /** The studio link's query (no "?"): its gallery look, or Mode Lab's card look on this game. */
  look: string;
  /** Its gallery look's picture (`/gallery/<id>.webp`, before assetPath); none without one, never another game's. */
  image?: string;
}

/** --- plate-redesign --- A game's line as the lists of modes show it, among whole sentences: with a full stop where it has no closing mark. */
export function closedLine(line: string): string {
  return !line || /[.!?…]$/.test(line) ? line : `${line}.`;
}

/** A game's look in the gallery (src/content/gallery.ts): the link's query and the picture's address. */
export interface LabGameGalleryLook {
  query: string;
  image: string;
}

/** The share of a name's letters a query must hold before it opens that name's game. */
export const LAB_GAME_MIN_SHARE = 0.6;

/** A game's studio link (a query string): its gallery look's, or else Mode Lab's card look with `blp` set to it and no seed. */
export function labGameLook(id: string, galleryQuery?: string): string {
  if (galleryQuery) return galleryQuery;
  const params = new URLSearchParams(cardQuery("blueprint"));
  params.set("blp", id);
  params.delete("seed");
  return params.toString();
}

/** The gallery's Mode Lab looks by game: the first look of each `blp`, with its picture. */
export function labGalleryLooks(presets: readonly { id: string; mode: string; query: string }[]): Record<string, LabGameGalleryLook> {
  const looks: Record<string, LabGameGalleryLook> = {};
  for (const preset of presets) {
    const id = preset.mode === "blueprint" ? new URLSearchParams(preset.query).get("blp") : null;
    if (id && !looks[id]) looks[id] = { query: preset.query, image: `/gallery/${preset.id}.webp` };
  }
  return looks;
}

/** A text of a Blueprints message's game ("" where there is none). */
function gameText(game: unknown, key: "name" | "line"): string {
  const value = game && typeof game === "object" ? (game as Record<string, unknown>)[key] : undefined;
  return typeof value === "string" ? value : "";
}

/**
 * The games of a page's Blueprints messages, in their order. `english`: the English Blueprints messages, whose names open each
 * game too (the landing page in Polish or Spanish); `looks`: each game's gallery look (labGalleryLooks).
 */
export function labGamesOf(blueprints: unknown, english?: unknown, looks: Readonly<Record<string, LabGameGalleryLook | undefined>> = {}): LabGame[] {
  if (!blueprints || typeof blueprints !== "object") return [];
  const en = english && typeof english === "object" ? (english as Record<string, unknown>) : {};
  const games: LabGame[] = [];
  for (const [id, game] of Object.entries(blueprints as Record<string, unknown>)) {
    const name = gameText(game, "name");
    if (!name) continue;
    const other = gameText(en[id], "name");
    const look = looks[id];
    games.push({ id, names: other && other !== name ? [name, other] : [name], name, line: gameText(game, "line"), look: labGameLook(id, look?.query), ...(look ? { image: look.image } : {}) });
  }
  return games;
}

/** A text as searchModes reads it: folded, its words joined by one space. */
const foldedWords = (text: string) => tokens(text).join(" ");
const letterCount = (text: string) => text.replace(/[^a-z0-9]/g, "").length;

/** The one game a query names (it starts one of the game's names and holds 60% of its letters or more), or null. */
export function findLabGame<G extends Pick<LabGame, "names">>(games: readonly G[], query: string): G | null {
  const typed = foldedWords(query);
  if (!typed) return null;
  const hits = games.filter((game) =>
    game.names.some((name) => {
      const full = foldedWords(name);
      return full.startsWith(typed) && letterCount(typed) >= LAB_GAME_MIN_SHARE * letterCount(full);
    }),
  );
  return hits.length === 1 ? hits[0] : null;
}
// --- end lab-game-search ---
