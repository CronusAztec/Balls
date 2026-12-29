import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ARRIVAL_MS, ARRIVAL_SOUND_WAIT_MS, arrivalByKeyboard, heldVoice, opensHere, playOnArrivalClick, resetPlayOnArrival, studioLinkQuery, takePlayOnArrival, type ArrivalClick } from "@/lib/playOnArrival";

/**
 * --- play-on-arrival --- (round two C2, J-1) A click on one of the site's own ways into the studio plays its run as the studio
 * opens (src/lib/playOnArrival.ts): a one-shot word in memory, for the address the click opened and for a short while, never
 * in the address or the browser's storage, so a shared, typed or outside link, a new tab and a reload keep waiting for Start.
 * The studio takes the word once its engine is ready (Simulator.tsx), and holds the run's sounds while the browser keeps the
 * sound off (heldVoice).
 */

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
/** A plain click of the main button. */
const click = (extra: Partial<ArrivalClick> = {}): ArrivalClick => ({ button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false, ...extra });

afterEach(() => {
  resetPlayOnArrival();
  vi.unstubAllGlobals();
});

describe("the click's word for the studio", () => {
  it("is one-shot: the studio's question uses it up, whatever the answer", () => {
    playOnArrivalClick(click(), "/simulator?mode=race&rcl=6&seed=3", 1000);
    expect(takePlayOnArrival("mode=race&rcl=6&seed=3", 1200)).toBe(true);
    expect(takePlayOnArrival("mode=race&rcl=6&seed=3", 1300)).toBe(false); // a second question (a Back, a Forward, a remount)
    playOnArrivalClick(click(), "/simulator?mode=race&rcl=6&seed=3", 2000);
    expect(takePlayOnArrival("mode=maze", 2100)).toBe(false); // a studio at another address...
    expect(takePlayOnArrival("mode=race&rcl=6&seed=3", 2200)).toBe(false); // ...used the word up all the same
    expect(takePlayOnArrival("", 2300)).toBe(false); // and with no click there is none
  });

  it("is for the address the link opens, in either spelling of its values, and for the studio's links only", () => {
    const gallery = "mode=shatter&wc=6&cc=%23ffd166&trc=%23ff9a3c%2C%23ff3c78&seed=103";
    playOnArrivalClick(click(), `/simulator?${gallery}`, 0);
    expect(takePlayOnArrival("mode=shatter&wc=6&cc=%23ffd166&trc=%23ff9a3c,%23ff3c78&seed=103", 10)).toBe(true);
    playOnArrivalClick(click(), "/simulator", 0); // the hero's Open the studio: a bare visit
    expect(takePlayOnArrival("", 10)).toBe(true);
    expect(studioLinkQuery("/en/simulator/?mode=race#modes")).toBe("mode=race");
    expect(studioLinkQuery("/simulator?mode=race&seed=3")).toBe("mode=race&seed=3");
    for (const other of ["/gallery", "/modes/race", "/simulator/x", "/pricing?from=simulator", "/#modes"]) {
      expect(studioLinkQuery(other), other).toBeNull();
      playOnArrivalClick(click(), other, 0);
      expect(takePlayOnArrival("", 10), other).toBe(false);
    }
  });

  it("lasts a short while: a click that never arrived leaves nothing for a later visit", () => {
    playOnArrivalClick(click(), "/simulator?mode=maze", 5000);
    expect(takePlayOnArrival("mode=maze", 5000 + ARRIVAL_MS - 1)).toBe(true);
    playOnArrivalClick(click(), "/simulator?mode=maze", 5000);
    expect(takePlayOnArrival("mode=maze", 5000 + ARRIVAL_MS)).toBe(false);
    playOnArrivalClick(click(), "/simulator?mode=maze", 5000);
    expect(takePlayOnArrival("mode=maze", 4999)).toBe(false); // a clock that went back
    expect(ARRIVAL_SOUND_WAIT_MS).toBeGreaterThan(0);
    expect(ARRIVAL_SOUND_WAIT_MS).toBeLessThan(1000);
  });

  it("is left only by a click that opens its link here: a new tab or window, another button or a click something else took leave none", () => {
    expect(opensHere(click())).toBe(true);
    for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { button: 2 }, { defaultPrevented: true }]) {
      expect(opensHere(click(extra)), JSON.stringify(extra)).toBe(false);
      playOnArrivalClick(click(extra), "/simulator?mode=race", 0);
      expect(takePlayOnArrival("mode=race", 10), JSON.stringify(extra)).toBe(false);
    }
  });

  it("is never written to the address, the history or the browser's storage", () => {
    const touched: string[] = [];
    const spy = (name: string) => new Proxy({}, { get: (_t, key) => (touched.push(`${name}.${String(key)}`), () => undefined) });
    for (const name of ["window", "localStorage", "sessionStorage", "history", "location", "document", "indexedDB"]) vi.stubGlobal(name, spy(name));
    playOnArrivalClick(click(), "/simulator?mode=race", 0);
    expect(takePlayOnArrival("mode=race", 10)).toBe(true);
    expect(touched).toEqual([]);
    // and the module's code names none of them (its comments may)
    const code = read("src/lib/playOnArrival.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/\b(window|localStorage|sessionStorage|history|location|document|cookie|indexedDB)\b/);
  });
});

// --- arrival-focus --- (round four S4.3) a link pressed from the keyboard (a click of detail 0) opens a run whose Pause takes the
// focus: the word says so, and the studio asks once, after the run is taken
describe("a keyboard arrival (--- arrival-focus ---)", () => {
  it("is a word left by a key's press (detail 0), said once and only for the run the studio took", () => {
    playOnArrivalClick(click({ detail: 0 }), "/simulator", 1000);
    expect(takePlayOnArrival("", 1100)).toBe(true);
    expect(arrivalByKeyboard()).toBe(true);
    expect(arrivalByKeyboard()).toBe(false); // (used up by the question)
    // a mouse, a finger or a pen (detail 1 or more), and a click that says nothing, are no keyboard arrival
    for (const extra of [{ detail: 1 }, { detail: 2 }, {}]) {
      playOnArrivalClick(click(extra), "/simulator?mode=race", 2000);
      expect(takePlayOnArrival("mode=race", 2100), JSON.stringify(extra)).toBe(true);
      expect(arrivalByKeyboard(), JSON.stringify(extra)).toBe(false);
    }
  });

  it("is never said for a run the studio did not take: another address, a word too old, a new tab, no word, a reset", () => {
    playOnArrivalClick(click({ detail: 0 }), "/simulator?mode=race", 0);
    expect(takePlayOnArrival("mode=maze", 10)).toBe(false);
    expect(arrivalByKeyboard()).toBe(false);
    playOnArrivalClick(click({ detail: 0 }), "/simulator?mode=race", 0);
    expect(takePlayOnArrival("mode=race", ARRIVAL_MS)).toBe(false);
    expect(arrivalByKeyboard()).toBe(false);
    playOnArrivalClick(click({ detail: 0, ctrlKey: true }), "/simulator?mode=race", 0);
    expect(takePlayOnArrival("mode=race", 10)).toBe(false);
    expect(arrivalByKeyboard()).toBe(false);
    expect(takePlayOnArrival("", 10)).toBe(false);
    expect(arrivalByKeyboard()).toBe(false);
    // a later question without a key's word forgets an earlier one that was never asked about
    playOnArrivalClick(click({ detail: 0 }), "/simulator", 0);
    expect(takePlayOnArrival("", 10)).toBe(true);
    playOnArrivalClick(click({ detail: 1 }), "/simulator", 20);
    expect(takePlayOnArrival("", 30)).toBe(true);
    expect(arrivalByKeyboard()).toBe(false);
    playOnArrivalClick(click({ detail: 0 }), "/simulator", 0);
    expect(takePlayOnArrival("", 10)).toBe(true);
    resetPlayOnArrival();
    expect(arrivalByKeyboard()).toBe(false);
  });

  it("hands the bar the focus in the studio's arrival block, after the pinned question, through the run-focus effect that gives Pause the focus", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    const block = sim.slice(sim.indexOf("// --- play-on-arrival --- (round two C2, J-1)"), sim.indexOf("// --- end play-on-arrival ---"));
    const asked = block.indexOf("if (!takePlayOnArrival(arrivalQuery) || !audio || dailyAtLoad || makeAtLoad || isRecording || isSearching || isStarted || batchActiveRef.current) return;");
    const keyed = block.indexOf("if (arrivalByKeyboard()) transportFocused.current = true;");
    expect(asked).toBeGreaterThan(0);
    expect(keyed).toBeGreaterThan(asked);
    expect(keyed).toBeLessThan(block.indexOf("beginRun(); // (C-g3 review: as start() does)"));
    expect(sim.match(/arrivalByKeyboard\(\)/g) ?? []).toHaveLength(1);
    // (the effect that takes it: a run that plays while the bar holds the focus and the focus fell to the page goes to Pause)
    expect(sim).toContain("if (!runPlays || !transportFocused.current) return;");
    expect(sim).toContain("if (lost) pauseButtonRef.current?.focus({ preventScroll: true });");
  });
});

describe("the held voice: a run's sounds while the browser keeps the sound off", () => {
  class Voice {
    played: string[] = [];
    level = 3;
    playWallHit(i: number) {
      this.played.push(`hit ${i}`);
    }
    playGapPass() {
      this.played.push("gap");
    }
    playFightCue() {
      this.played.push("cue");
    }
    getAnalyser() {
      return this.level;
    }
    hasOwnSound() {
      return this.played.length > 0;
    }
  }

  it("drops every play call and keeps every other call, on the voice itself, with one stand-in per voice", () => {
    const voice = new Voice();
    const held = heldVoice(voice);
    held.playWallHit(2);
    held.playGapPass();
    expect(typeof held.playFightCue).toBe("function"); // (the Fight League dispatch asks before it plays)
    held.playFightCue();
    expect(voice.played).toEqual([]);
    expect(held.getAnalyser()).toBe(3);
    expect(held.level).toBe(3);
    voice.playWallHit(1); // the voice itself still plays
    expect(held.hasOwnSound()).toBe(true);
    expect(voice.played).toEqual(["hit 1"]);
    expect(heldVoice(voice)).toBe(held);
    expect(heldVoice(new Voice())).not.toBe(held);
  });
});

describe("the ways into the studio that leave the word, and the studio that takes it", () => {
  it("is left by the hero's call to action and pictures, the wall's cards, the landing row's and the gallery's Try it and a mode page's Open in the studio", () => {
    expect(read("src/components/site/StudioLink.tsx")).toContain('playOnArrivalClick(e, "/simulator")');
    expect(read("src/components/site/LivePreview.tsx")).toContain("onClick={(e) => playOnArrivalClick(e, cardHref(mode))}");
    expect(read("src/components/site/ModesOverview.tsx")).toContain("playOnArrivalClick(e, cardHref(id))");
    // --- plate-redesign --- (the hero's pictures are the live plate's now, the line above: its row of four PlayLinks is gone)
    expect(read("src/components/site/Hero.tsx")).toMatch(/<StudioLink className=[^\n]*data-track-id="hero_studio">[\s\S]*<LivePreview words=\{words\} \/>/);
    // --- plate-redesign --- (the row and the gallery's first list are the mode cards' runs)
    expect(read("src/components/site/HomeGallery.tsx")).toMatch(/<PlayLink\s+href=\{startLookHref\(mode\)\}/);
    expect(read("src/app/[locale]/gallery/page.tsx")).toMatch(/<PlayLink\s+href=\{startLookHref\(mode\)\}/);
    expect(read("src/app/[locale]/gallery/page.tsx")).toMatch(/<PlayLink\s+href=\{galleryHref\(preset\)\}/);
    const modePage = read("src/app/[locale]/modes/[mode]/page.tsx");
    expect(modePage.match(/<PlayLink href=\{studio\}/g) ?? []).toHaveLength(3);
    expect(modePage).not.toMatch(/<Link href=\{studio\}/);
    const playLink = read("src/components/site/PlayLink.tsx");
    expect(playLink).toMatch(/^"use client";/);
    expect(playLink).toContain("playOnArrivalClick(e, href)");
    // today's challenge keeps its own Play: its card leaves no word
    expect(read("src/components/site/DailyChallengeCard.tsx")).not.toContain("playOnArrival");
  });

  it("is left by the links with the same words as those (C-g3 review): the header's Open the studio, in the bar and in the phone's sheet, and a mode page's looks (Try it and the other looks)", () => {
    const navbar = read("src/components/site/Navbar.tsx");
    // --- plate-redesign --- the bar's Open the studio is a text link with an arrow now, not a solid button: the same click
    expect(navbar).toMatch(/<Link href="\/simulator" onClick=\{\(e\) => playOnArrivalClick\(e, "\/simulator"\)\} className="[^"]*lg:inline-flex[^"]*" \{\.\.\.tracked\("nav_cta"\)\}/);
    expect(navbar).toContain('<Link href="/simulator" onClick={(e) => { setMenuOpen(false); playOnArrivalClick(e, "/simulator"); }} className={buttonClass({ variant: "primary", size: "md", block: true })}');
    const modePage = read("src/app/[locale]/modes/[mode]/page.tsx");
    expect(modePage.match(/<PlayLink (key=\{look\.id\} )?href=\{look\.href\}/g) ?? []).toHaveLength(2);
    expect(modePage).not.toMatch(/<Link (key=\{look\.id\} )?href=\{look\.href\}/);
  });

  // --- play-on-arrival --- (round three S2.2) six more of the site's own ways into the studio
  it("is left by six more links: the changelog's Try links, the TikTok guide's button, the closing buttons of the modes index, About and the gallery, and the footer's Studio link outside the studio; the 404 page's own links leave none", () => {
    const changelog = read("src/app/[locale]/changelog/page.tsx");
    expect(changelog).toMatch(/<PlayLink\s+key=\{mode\}\s+href=\{`\/simulator\?\$\{startQuery\(mode\)\}`\}/);
    expect(changelog).not.toMatch(/<Link\s+key=\{mode\}/);
    const tiktok = read("src/app/[locale]/tiktok-ball-videos/page.tsx");
    expect(tiktok).toContain('<PlayLink href={`/simulator?${startQuery("classic")}`}');
    expect(tiktok).not.toMatch(/<Link\s+href=\{`\/simulator/);
    for (const page of ["modes", "about", "gallery"]) {
      const source = read(`src/app/[locale]/${page}/page.tsx`);
      expect(source.match(/<StudioLink href="\/simulator"/g) ?? [], page).toHaveLength(1);
      expect(source, page).not.toMatch(/<Link\s+href="\/simulator"/);
    }
    // the footer's Studio row, on every page but the studio's own (open already: no studio would take the word there)
    const footer = read("src/components/site/Footer.tsx");
    expect(footer).toContain('onClick={l.href === "/simulator" && !inStudio ? (e) => playOnArrivalClick(e, "/simulator") : undefined');
    expect(footer).toContain('const inStudio = shortcuts === "studio";');
    expect(footer.match(/playOnArrivalClick\(/g) ?? []).toHaveLength(1);
    // the 404 page: every click on it loads a whole page, which drops a word kept in memory, so its links leave none
    const notFound = read("src/components/site/NotFoundContent.tsx");
    expect(notFound).not.toContain("playOnArrivalClick");
    expect(notFound).not.toMatch(/playOnArrival|PlayLink|StudioLink/);
    expect(notFound).toContain('<Link href="/simulator" className={buttonClass({ variant: "primary", size: "xl" })}>'); // --- plate-redesign --- (the page's one solid button now; it was an outlined one)
  });

  it("is taken once by the studio when its engine is ready, after the seed effects, and never for a daily challenge, ?make=1, a recording or a Find", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    const block = sim.slice(sim.indexOf("// --- play-on-arrival --- (round two C2, J-1)"), sim.indexOf("// --- end play-on-arrival ---"));
    expect(block.length).toBeGreaterThan(500);
    expect(block).toContain("const [arrivalQuery] = useState(() => searchParams.toString());");
    expect(block).toContain("if (!engineReady || arrivalAskedRef.current) return;");
    expect(block).toContain("if (!takePlayOnArrival(arrivalQuery) || !audio || dailyAtLoad || makeAtLoad || isRecording || isSearching || isStarted || batchActiveRef.current) return;");
    expect(block).toContain("}, [engineReady]);");
    // (the seed of the address, a picker card's and the daily's are pinned in effects declared before it: they run first)
    expect(sim.indexOf("// --- play-on-arrival --- (round two C2, J-1)")).toBeGreaterThan(sim.indexOf("if (urlSeed !== null) pinBotSeed(urlSeed);"));
    expect(sim.indexOf("// --- play-on-arrival --- (round two C2, J-1)")).toBeGreaterThan(sim.indexOf("const daily = useDailyChallenge({"));
    // a refused sound: the run plays, its sounds held, and a tap or key brings the sound in
    expect(block).toMatch(/for \(const type of presses\) window\.addEventListener\(type, wake, true\);/);
    expect(block).toContain('["pointerup", "touchend", "keydown"]');
    expect(sim).toContain("const audio = soundWaitsRef.current && audioRef.current ? heldVoice(audioRef.current) : audioRef.current;");
  });

  it("begins the run as Start does, and holds a face's chirp with the run's other sounds (C-g3 review)", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    const block = sim.slice(sim.indexOf("// --- play-on-arrival --- (round two C2, J-1)"), sim.indexOf("// --- end play-on-arrival ---"));
    // one place sets what a run's start sets: Start (which a pick in the picker presses) and the arrival both call it
    const begin = sim.slice(sim.indexOf("const beginRun = useCallback(() => {"), sim.indexOf("const start = useCallback(async () => {"));
    expect(begin).toMatch(/setIsStarted\(true\);\s*setAudioEnabled\(true\);\s*setIsPaused\(false\);\s*\}, \[\]\);/);
    const start = sim.slice(sim.indexOf("const start = useCallback(async () => {"), sim.indexOf("// Mode picked from the \"Game Modes\" cards"));
    expect(start).toMatch(/await audioRef\.current\.start\(\);\s*beginRun\(\);\s*\}, \[beginRun\]\);/);
    expect(block).toContain("beginRun();");
    expect(block).not.toMatch(/setIsStarted|setAudioEnabled|setIsPaused/);
    expect(sim.match(/setIsStarted\(true\)/g) ?? []).toHaveLength(1);
    // the cat face's chirp: dropped by the held voice while the sound waits, as the frame loop's sounds are
    expect(sim).toContain("const onCharacterChirp = useCallback((kind: ChirpKind) => (soundWaitsRef.current && audioRef.current ? heldVoice(audioRef.current) : audioRef.current)?.playCharacterChirp(kind), []);");
    const chirps: string[] = [];
    const voice = { playCharacterChirp: (kind: string) => chirps.push(kind) };
    heldVoice(voice).playCharacterChirp("meow");
    expect(chirps).toEqual([]);
    voice.playCharacterChirp("meow");
    expect(chirps).toEqual(["meow"]);
  });
});
