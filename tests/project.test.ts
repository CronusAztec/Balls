import { describe, expect, it } from "vitest";
import {
  PROJECT_EXTENSION,
  PROJECT_FORMAT,
  PROJECT_MAX_BYTES,
  PROJECT_VERSION,
  PROJECT_WARN_BYTES,
  assetToDataUrl,
  buildProject,
  dataUrlByteLength,
  dataUrlToAsset,
  defaultAssetName,
  formatBytes,
  looksLikeProjectFile,
  migrateProject,
  parseProject,
  projectFileName,
  projectMediaPatch,
  projectNameFromFileName,
  projectRunSeed,
  projectSizeCheck,
  projectTextLimit,
  resolveExtras,
  resolveProjectSettings,
  sanitizeProjectName,
  serializeProject,
  type ProjectAsset,
  type ProjectAssets,
} from "@/lib/project";
import { bytesToBase64 } from "@/lib/base64";
import { WALL_BREAK_SOUNDS } from "@/lib/audio/songs";
import { RANGES, defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { MEANINGFUL_FLOORS } from "@/lib/uncap"; // --- unlimited-sizes --- (the values a file keeps below a slider's start)
import { MODE_IDS } from "@/lib/physics/types";
// --- unlimited-sizes --- the list settings' own limits
import { BM_NOTES_MAX } from "@/lib/physics/beatMachine";
import { MAX_MARKERS, serializeMarkers } from "@/lib/simulation/beatSource";
import { MAX_CUSTOM_LENGTH, MAX_CUSTOM_RATIOS } from "@/lib/physics/modes/polyrhythm";
import { WT_GAPS_MAX, WT_SECTION_CEILING } from "@/lib/physics/waveTank";
import { FL_CONFERENCE_TOKEN, FL_DIVISION_TOKEN, FL_ENTRANT_CEILING } from "@/lib/physics/modes/fightLeagueShow";
import { FL_CONFERENCES, FL_DIVISIONS, FL_ROSTER } from "@/lib/physics/modes/fightLeagueRoster";
import { SC_STARS_MAX } from "@/lib/physics/starChords";
import { FS_BALL_CEILING_KEY } from "@/lib/physics/funnelSpin";
import { PF_LIST_MAX } from "@/lib/physics/perfectFit";
import { JOURNEY_STAGE_CEILING, MEMORY_CEILINGS } from "@/lib/uncap";

function bytesOf(length: number, seed = 7): Uint8Array {
  const out = new Uint8Array(length);
  let x = seed;
  for (let i = 0; i < length; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = x >>> 16;
  }
  return out;
}

const asset = (name: string, type: string, length: number, seed = 3): ProjectAsset => ({ name, type, bytes: bytesOf(length, seed) });

/** Captions, a roster, obstacles, keyframes and a Ball Drop board: everything a project has to carry in its settings. */
function richSettings(): SimulatorSettings {
  const s = settingsFromSearchParams(
    new URLSearchParams(
      "mode=shatter&g=700&s=450&cc=%23ff3366&top=Can+it+escape%3F&teams=Red*ff0000*%2CBlue*0000ff*&obs=p%3A0.2%2C-0.3%2C6%3Bb%3A-0.4%2C0.1%2C8&kf=g_0_0_4_1500*r_0_8_3_20&cap=tx*t*0*5*f*1*ffffff*000000*Hello%20world,cd*c*0*0*p*1.5*ffcc00**&theme=neon&dbc=12",
    ),
  );
  s.hitSoundMode = "sample";
  s.hitSampleId = "custom";
  s.sliceSong = true;
  s.backgroundType = "image";
  s.wallBreakSound = "blob:http://localhost:3000/5f1c9d1e";
  return s;
}

const MEDIA: ProjectAssets = {
  ballImage: asset("", "image/png", 300, 1),
  hitSample: asset("clap.wav", "audio/wav", 2000, 2),
  wallBreakSound: asset("boom.mp3", "audio/mpeg", 1500, 3),
  sliceSong: asset("song.mp3", "audio/mpeg", 5000, 4),
  musicBed: asset("bed.ogg", "audio/ogg", 4000, 5),
  midi: asset("tune.mid", "audio/midi", 120, 6),
  paintPicture: asset("cat.jpg", "image/jpeg", 800, 7),
  backgroundImage: asset("sky.webp", "image/webp", 600, 8),
};

describe("project files", () => {
  it("round-trip the settings, the extras and every medium", () => {
    const settings = richSettings();
    const file = buildProject({ name: "My clip", settings, extras: { ballEmoji: "🔥", melody: "fur-elise" }, assets: MEDIA, createdAt: "2026-09-29T12:00:00.000Z" });
    expect(file.format).toBe(PROJECT_FORMAT);
    expect(file.version).toBe(PROJECT_VERSION);
    expect(file.settings.wallBreakSound).toBeNull(); // a blob: URL only lives in the tab that made it
    expect(file.assets.ballImage?.name).toBe("ball-image.png");
    expect(file.assets.musicBed).toMatchObject({ name: "bed.ogg", type: "audio/ogg", size: 4000 });
    const text = serializeProject(file);
    const result = parseProject(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const p = result.project;
    expect(p.name).toBe("My clip");
    expect(p.createdAt).toBe("2026-09-29T12:00:00.000Z");
    expect(p.extras).toEqual({ ballEmoji: "🔥", melody: "fur-elise" });
    expect(p.skipped).toEqual([]);
    expect(p.settings).toEqual({ ...settings, wallBreakSound: null });
    expect(p.settings.obstacles).toHaveLength(2);
    expect(p.settings.teams).toHaveLength(2);
    expect(p.settings.keyframes).toHaveLength(4);
    expect(p.settings.captions).toHaveLength(2);
    expect(p.settings.hitSampleId).toBe("custom"); // its clip came along
    expect(p.settings.backgroundType).toBe("image"); // its picture came along
    for (const [kind, original] of Object.entries(MEDIA)) {
      const loaded = p.assets[kind as keyof ProjectAssets]!;
      expect(loaded.type).toBe(original!.type);
      expect(Array.from(loaded.bytes)).toEqual(Array.from(original!.bytes));
    }
    // The wall-break upload came along, so loading it selects it: the patch leaves that sound alone and puts the rest back.
    expect(projectMediaPatch(p)).toEqual({ hitSoundMode: "sample", hitSampleId: "custom", sliceSong: true, backgroundType: "image" });
  });

  it("drop a custom hit sample and a picture background whose media are missing", () => {
    const file = buildProject({ name: "x", settings: richSettings() });
    const result = parseProject(serializeProject(file));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.project.assets).toEqual({});
    expect(result.project.settings.hitSampleId).toBe(defaultSettings().hitSampleId);
    expect(result.project.settings.backgroundType).toBe("gradient"); // Neon's own background
    expect(projectMediaPatch(result.project)).toMatchObject({ wallBreakSound: null, sliceSong: true });
  });

  it("keep the built-in wall-break sound and refuse any other address", () => {
    const builtIn = WALL_BREAK_SOUNDS[1].url;
    expect(resolveProjectSettings({ mode: "classic", wallBreakSound: builtIn }).wallBreakSound).toBe(builtIn);
    expect(resolveProjectSettings({ mode: "classic", wallBreakSound: "https://tracker.example/x.wav" }).wallBreakSound).toBeNull();
    expect(resolveProjectSettings({ mode: "classic", wallBreakSound: 42 }).wallBreakSound).toBeNull();
  });

  it("validate the settings like a preset: unknown keys dropped, wrong types defaulted, numbers clamped", () => {
    const s = resolveProjectSettings({ mode: "shatter", gravity: "heavy", ballSpeed: 99999, wallCount: -3, topText: 12, bottomText: "x".repeat(2000), rainbowBall: "yes", evil: "<script>", obstacles: "p:0,0,6", ballInteraction: "explode" });
    const d = defaultSettings("shatter");
    expect(s.mode).toBe("shatter");
    expect(s.gravity).toBe(d.gravity);
    expect(s.ballSpeed).toBe(99999); // --- uncap-all --- (no maximum)
    expect(s.wallCount).toBe(1);
    expect(s.topText).toBe("");
    expect(s.bottomText).toHaveLength(60); // --- review fix (recording-export) --- (a link's length: a share link made after the import keeps it whole)
    expect(s.rainbowBall).toBe(false);
    expect(s.obstacles).toEqual([]);
    expect(s.ballInteraction).toBe(d.ballInteraction);
    expect("evil" in s).toBe(false);
    expect(Object.keys(s).sort()).toEqual(Object.keys(d).sort());
    expect(resolveProjectSettings({ mode: "nope" }).mode).toBe("classic");
    expect(resolveProjectSettings(null)).toEqual(defaultSettings("classic"));
  });

  it("refuse what is not a project, and projects of a newer version", () => {
    expect(parseProject("{not json")).toEqual({ ok: false, error: "not-json" });
    expect(parseProject("[]")).toEqual({ ok: false, error: "not-project" });
    expect(parseProject(JSON.stringify({ format: "something-else", version: 1, settings: {} }))).toEqual({ ok: false, error: "not-project" });
    expect(parseProject(JSON.stringify({ format: PROJECT_FORMAT, version: 0, settings: {} }))).toEqual({ ok: false, error: "not-project" });
    expect(parseProject(JSON.stringify({ format: PROJECT_FORMAT, version: 1 }))).toEqual({ ok: false, error: "not-project" });
    expect(parseProject(JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION + 1, settings: {} }))).toEqual({ ok: false, error: "newer-version" });
    const minimal = parseProject(JSON.stringify({ format: PROJECT_FORMAT, version: 1, settings: { mode: "drop" } }));
    expect(minimal.ok && minimal.project.settings).toEqual(defaultSettings("drop"));
    expect(minimal.ok && minimal.project.extras).toEqual({ ballEmoji: null, melody: null });
  });

  it("migrate files up to the current version and refuse newer ones", () => {
    expect(migrateProject({ format: PROJECT_FORMAT, version: 1, name: "a" })).toEqual({ format: PROJECT_FORMAT, version: 1, name: "a" });
    expect(migrateProject({ format: PROJECT_FORMAT, version: PROJECT_VERSION + 1 })).toBeNull();
  });

  it("leave out damaged media and ignore media of unknown kinds", () => {
    const file = JSON.parse(serializeProject(buildProject({ name: "m", settings: defaultSettings(), assets: { musicBed: MEDIA.musicBed, paintPicture: MEDIA.paintPicture, midi: MEDIA.midi, ballImage: MEDIA.ballImage } })));
    file.assets.musicBed.data = "%%% not base64 %%%";
    file.assets.paintPicture.type = "text/html"; // a picture must be an image
    file.assets.midi.size = 9999; // does not match its data
    file.assets.hologram = { name: "x", type: "model/gltf", size: 1, data: "AA==" }; // a medium of a later version
    const result = parseProject(JSON.stringify(file));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.project.skipped.sort()).toEqual(["midi", "musicBed", "paintPicture"]);
    expect(Object.keys(result.project.assets)).toEqual(["ballImage"]);
  });

  it("warn above 25 MB and refuse above 100 MB", () => {
    expect(projectSizeCheck(0)).toBe("ok");
    expect(projectSizeCheck(PROJECT_WARN_BYTES)).toBe("ok");
    expect(projectSizeCheck(PROJECT_WARN_BYTES + 1)).toBe("warn");
    expect(projectSizeCheck(PROJECT_MAX_BYTES)).toBe("warn");
    expect(projectSizeCheck(PROJECT_MAX_BYTES + 1)).toBe("too-large");
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(812)).toBe("812 B");
    expect(formatBytes(12 * 1024 + 100)).toBe("12 KB");
    expect(formatBytes(3.14 * 1024 * 1024)).toBe("3.1 MB");
    expect(formatBytes(31.6 * 1024 * 1024)).toBe("32 MB");
  });

  it("name files safely", () => {
    expect(sanitizeProjectName('  My <clip>: "final"/v2?  ')).toBe("My clip final v2");
    expect(sanitizeProjectName("..hidden")).toBe("hidden");
    expect(sanitizeProjectName(42)).toBe("");
    expect(Array.from(sanitizeProjectName("🔥".repeat(100)))).toHaveLength(60);
    expect(projectFileName("Gerald vs glass")).toBe(`Gerald vs glass${PROJECT_EXTENSION}`);
    expect(projectFileName("///")).toBe(`jumpingballslive-project${PROJECT_EXTENSION}`);
    expect(projectNameFromFileName("Gerald vs glass.jumpingballslive.json")).toBe("Gerald vs glass");
    expect(projectNameFromFileName("old.JSON")).toBe("old");
    expect(looksLikeProjectFile({ name: "a.jumpingballslive.json" })).toBe(true);
    expect(looksLikeProjectFile({ name: "blob", type: "application/json" })).toBe(true);
    expect(looksLikeProjectFile({ name: "song.mid", type: "audio/midi" })).toBe(false);
    expect(defaultAssetName("ballImage", "image/png")).toBe("ball-image.png");
    expect(defaultAssetName("musicBed", "")).toBe("music-bed.bin");
  });

  it("convert data: URLs both ways", () => {
    const picture = asset("p.png", "image/png", 1234, 9);
    const url = assetToDataUrl(picture);
    expect(url.startsWith("data:image/png;base64,")).toBe(true);
    expect(dataUrlByteLength(url)).toBe(1234);
    const back = dataUrlToAsset("p.png", url)!;
    expect(back.type).toBe("image/png");
    expect(Array.from(back.bytes)).toEqual(Array.from(picture.bytes));
    const svg = dataUrlToAsset("s.svg", "data:image/svg+xml,%3Csvg%2F%3E")!;
    expect(new TextDecoder().decode(svg.bytes)).toBe("<svg/>");
    expect(dataUrlToAsset("x", "https://example.com/a.png")).toBeNull();
    expect(dataUrlToAsset("x", "data:image/png;base64,***")).toBeNull();
    expect(dataUrlByteLength(`data:image/png;base64,${bytesToBase64(new Uint8Array(5))}`)).toBe(5);
  });

  it("keep only known melodies and short emoji", () => {
    expect(resolveExtras({ ballEmoji: " 😂 ", melody: "ode-to-joy" })).toEqual({ ballEmoji: "😂", melody: "ode-to-joy" });
    expect(resolveExtras({ ballEmoji: "a very long text", melody: "../../etc/passwd" })).toEqual({ ballEmoji: null, melody: null });
    expect(resolveExtras("junk")).toEqual({ ballEmoji: null, melody: null });
  });

  // --- kept-run --- (round five S3.1) a project exported while a run is pinned carries its seed, and only then
  it("carry the pinned run's seed in the extras when one is given, and no seed key otherwise", () => {
    const built = buildProject({ name: "run", settings: defaultSettings(), extras: { ballEmoji: null, melody: null, seed: 7 } });
    expect(built.extras).toEqual({ ballEmoji: null, melody: null, seed: 7 });
    expect(built.version).toBe(1); // the file layout is the same: an older site reads the file and ignores the seed
    const back = parseProject(serializeProject(built));
    expect(back.ok && back.project.extras).toEqual({ ballEmoji: null, melody: null, seed: 7 });
    // every seed Find hands out, the negative ones included (its order is signed 32-bit)
    for (const seed of [0, -1, 1618551066, -2147483648, 2147483647]) {
      const file = parseProject(serializeProject(buildProject({ name: "run", settings: defaultSettings(), extras: { seed } })));
      expect(file.ok && file.project.extras.seed, String(seed)).toBe(seed);
    }
    // no run pinned: the extras are the two they were, with no seed key at all
    for (const extras of [undefined, {}, { ballEmoji: "🔥" }, { seed: undefined }]) {
      const plain = buildProject({ name: "plain", settings: defaultSettings(), extras });
      expect("seed" in plain.extras, JSON.stringify(extras)).toBe(false);
      expect(serializeProject(plain)).not.toContain('"seed"');
      const read = parseProject(serializeProject(plain));
      expect(read.ok && "seed" in read.project.extras).toBe(false);
    }
  });

  it("import a file whose seed is no seed without one, and an older file as before", () => {
    const withSeed = (seed: unknown) => JSON.stringify({ format: PROJECT_FORMAT, version: 1, name: "s", settings: { mode: "drop" }, extras: { ballEmoji: null, melody: "fur-elise", seed } });
    for (const bad of ["x", "7", 1.5, null, true, [7], { seed: 7 }, 2147483648, -2147483649, 1e21]) {
      const result = parseProject(withSeed(bad));
      expect(result.ok && result.project.extras, JSON.stringify(bad)).toEqual({ ballEmoji: null, melody: "fur-elise" });
      expect(result.ok && "seed" in result.project.extras, JSON.stringify(bad)).toBe(false);
    }
    expect(resolveExtras({ seed: 7 })).toEqual({ ballEmoji: null, melody: null, seed: 7 });
    expect(resolveExtras({ seed: -0 }).seed).toBe(0);
    expect(Object.is(resolveExtras({ seed: -0 }).seed, 0)).toBe(true);
    // a file written before the seed existed
    const old = parseProject(JSON.stringify({ format: PROJECT_FORMAT, version: 1, name: "old", settings: { mode: "drop" }, extras: { ballEmoji: "🔥", melody: "fur-elise" } }));
    expect(old.ok && old.project.extras).toEqual({ ballEmoji: "🔥", melody: "fur-elise" });
    expect(old.ok && Object.keys(old.project.extras)).toEqual(["ballEmoji", "melody"]);
    expect(PROJECT_VERSION).toBe(1);
  });

  it("pin an imported project's seed, but never over a split-screen race", () => {
    const loaded = (settings: SimulatorSettings, seed?: number) => {
      const result = parseProject(serializeProject(buildProject({ name: "r", settings, extras: { seed } })));
      if (!result.ok) throw new Error(result.error);
      return result.project;
    };
    expect(projectRunSeed(loaded(defaultSettings(), 7))).toBe(7);
    expect(projectRunSeed(loaded(defaultSettings("box"), -5))).toBe(-5);
    expect(projectRunSeed(loaded(defaultSettings(), 0))).toBe(0);
    expect(projectRunSeed(loaded(defaultSettings()))).toBeNull();
    const race = loaded({ ...defaultSettings(), arenaCount: 2 }, 7);
    expect(race.settings.arenaCount).toBe(2);
    expect(race.extras.seed).toBe(7);
    expect(projectRunSeed(race)).toBeNull();
  });
  // --- end kept-run ---
});

// --- review fix (recording-export) --- legacy files: enumerations, texts and the pre-rename default watermark
describe("project files from before the checks (review fix: recording-export)", () => {
  const legacy = (settings: Record<string, unknown>) => JSON.stringify({ format: "viralballs-project", version: 1, name: "old", settings: { mode: "classic", recordingDuration: 10, ...settings }, assets: {} });

  it("a bogus resolution, wall-break style and rainbow mode fall back; texts are cut at a link's 60 characters", () => {
    const result = parseProject(legacy({ recordingResolution: "20000x20000", wallBreakStyle: "bogus", rainbowWallMode: "bogus", topText: "t".repeat(300), watermarkText: "w".repeat(80) }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const s = result.project.settings;
    expect(s.recordingResolution).toBe("1080x1920");
    expect(s.wallBreakStyle).toBe("confetti");
    expect(s.rainbowWallMode).toBe("gradient");
    expect(s.topText).toHaveLength(60);
    expect(s.watermarkText).toHaveLength(60);
    expect(s.recordingDuration).toBe(10);
  });

  it("the old default watermark (viralballs.com) opens as today's default; a custom one stays", () => {
    const old = parseProject(legacy({ watermarkText: "viralballs.com" }));
    expect(old.ok && old.project.settings.watermarkText).toBe("");
    // --- review fix (site-static) --- so does the post-rename default (jumpingballslive.com, a domain nobody serves)
    const renamed = parseProject(legacy({ watermarkText: "jumpingballslive.com" }));
    expect(renamed.ok && renamed.project.settings.watermarkText).toBe("");
    const own = parseProject(legacy({ watermarkText: "@me" }));
    expect(own.ok && own.project.settings.watermarkText).toBe("@me");
  });

  it("a negative ball size or no rings open at their slider's minimum, a big wall count stays", () => {
    const r = parseProject(legacy({ ballRadius: -5, wallCount: 0 }));
    expect(r.ok && r.project.settings.ballRadius).toBe(4);
    expect(r.ok && r.project.settings.wallCount).toBe(1);
  });

  // --- unlimited-sizes --- a file lifted every value below a slider's start onto it, the meaningful floors too
  it("every meaningful floor below a slider's start comes back through a saved and opened file, as a link keeps it", () => {
    const ranges = RANGES as unknown as Record<string, { min: number; max: number } | undefined>;
    // values below each slider's start, from its floor up (the finder's search length is a field, not a setting a file holds)
    const below: Record<string, number[]> = {
      rotationSpeed: [0, 0.05],
      gapSize: [0.05],
      recordingDuration: [3, 5],
      targetCount: [1, 2],
      multiplySpawnCount: [0, 1],
      growRate: [1, 2],
      slowMoFactor: [0, 0.1],
      slowMoMs: [50, 100],
    };
    const settingKeys = Object.keys(MEANINGFUL_FLOORS).filter((key) => ranges[key] && MODE_IDS.some((m) => key in (defaultSettings(m) as unknown as Record<string, unknown>)));
    expect(settingKeys.sort()).toEqual(Object.keys(below).sort());
    for (const [key, values] of Object.entries(below)) {
      const floor = MEANINGFUL_FLOORS[key];
      const range = ranges[key]!;
      const mode = MODE_IDS.find((m) => key in (defaultSettings(m) as unknown as Record<string, unknown>))!;
      for (const value of values) {
        expect(value, key).toBeLessThan(range.min);
        const settings = { ...defaultSettings(mode), [key]: value } as SimulatorSettings;
        const linked = settingsFromSearchParams(settingsToSearchParams(settings)) as unknown as Record<string, unknown>;
        expect(linked[key], `${key} ${value} through a link`).toBe(value);
        const opened = parseProject(serializeProject(buildProject({ name: "Floors", settings })));
        expect(opened.ok, key).toBe(true);
        expect(opened.ok && (opened.project.settings as unknown as Record<string, unknown>)[key], `${key} ${value} through a file`).toBe(value);
      }
      // below the floor (or at a refused one) the file still lifts it onto the slider's start
      const under = floor.above ? floor.min : floor.min - 1;
      expect((resolveProjectSettings({ mode, [key]: under }) as unknown as Record<string, unknown>)[key], `${key} below its floor`).toBe(range.min);
    }
  });
});

// --- review fix (security-robustness) --- a project's resolution, wall-break style and rainbow mode come back as known values
describe("project enumerations (review fix: security-robustness)", () => {
  it("an unknown recording resolution (30000x30000 made Record Video hang), wall-break style or rainbow mode falls back to the mode's default", () => {
    for (const mode of ["classic", "shatter"] as const) {
      const text = JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, settings: { mode, recordingResolution: "30000x30000", wallBreakStyle: "bogus", rainbowWallMode: "weird" } });
      const result = parseProject(text);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const d = defaultSettings(mode);
      expect(result.project.settings.recordingResolution).toBe(d.recordingResolution);
      expect(result.project.settings.wallBreakStyle).toBe(d.wallBreakStyle);
      expect(result.project.settings.rainbowWallMode).toBe(d.rainbowWallMode);
    }
    const ok = parseProject(JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, settings: { mode: "classic", recordingResolution: "500x500", wallBreakStyle: "all", rainbowWallMode: "pulse" } }));
    expect(ok.ok && ok.project.settings).toMatchObject({ recordingResolution: "500x500", wallBreakStyle: "all", rainbowWallMode: "pulse" });
  });

  it("a wall-break sound that is not a built-in clip is none", () => {
    expect(resolveProjectSettings({ mode: "classic", wallBreakSound: "https://attacker.example/x.wav" }).wallBreakSound).toBeNull();
    expect(resolveProjectSettings({ mode: "classic", wallBreakSound: 5 }).wallBreakSound).toBeNull();
  });
});

// --- unlimited-sizes --- a project file keeps every list a link keeps (it cut every text setting at 500 characters)
describe("project files keep long lists whole (unlimited-sizes)", () => {
  /** Tokens repeated up to exactly `length` characters (the last one may be cut: the list settings below keep the text as typed). */
  const typed = (tokens: readonly string[], length: number, separator = " ") => {
    let out = "";
    for (let i = 0; out.length < length; i++) out += (i ? separator : "") + tokens[i % tokens.length];
    return out.slice(0, length);
  };
  /** The longest list each setting keeps, in the form presetToSettings() leaves it (so a link round-trips it). */
  const longest = (): Record<string, { mode: SimulatorSettings["mode"]; value: string }> => {
    const entrants = [...FL_ROSTER.map((r) => r.id), ...FL_DIVISIONS.map((d) => FL_DIVISION_TOKEN + d), ...Object.keys(FL_CONFERENCES).map((c) => FL_CONFERENCE_TOKEN + c)];
    const longestEntrant = entrants.reduce((a, b) => (b.length > a.length ? b : a));
    const markers = Array.from({ length: MAX_MARKERS }, (_, i) => 1000 + i * 700 + (i % 7) * 31); // uneven gaps: no runs to fold
    return {
      bmNotes: { mode: "beatMachine", value: typed(["C4", "E4", "G4", "B4", "D5", "-"], BM_NOTES_MAX) },
      beatMarkers: { mode: "classic", value: serializeMarkers(markers) },
      prCustom: { mode: "polyrhythm", value: typed(Array.from({ length: MAX_CUSTOM_RATIOS }, (_, i) => String(999 - i)), MAX_CUSTOM_LENGTH, ",") },
      wtGaps: { mode: "waveTank", value: typed(Array.from({ length: WT_SECTION_CEILING }, (_, i) => `${(i % 4096) + 1}@${10 + (i % 50)}`), WT_GAPS_MAX, ", ") },
      journeyStages: { mode: "journey", value: [...Array.from({ length: JOURNEY_STAGE_CEILING }, (_, i) => ["multipliers-s", "bullseye-l", "funnel-s"][i % 3]), "home"].join(",") },
      flEntrants: { mode: "fightLeague", value: Array.from({ length: FL_ENTRANT_CEILING }, () => longestEntrant).join(",") },
      scStars: { mode: "starChords", value: Array.from({ length: SC_STARS_MAX }, (_, i) => `${9007199254740991 - i}/${9007199254740990 - i}`).join(",") },
      vxWaves: { mode: "vortex", value: Array.from({ length: MEMORY_CEILINGS[FS_BALL_CEILING_KEY] }, (_, i) => (i % 2 ? "1.7976931348623157e+308" : String(9007199254740991 - i))).join(", ") },
      pfBoxes: { mode: "perfectFit", value: typed(["500×500", "499×498", "12×5"], PF_LIST_MAX, ", ") },
      pfSections: { mode: "perfectFit", value: typed(["2000", "1999", "4"], PF_LIST_MAX, ",") },
    };
  };

  it("a 4,000-character beat machine list comes back whole through a saved and opened file", () => {
    const settings = { ...defaultSettings("beatMachine"), bmNotes: typed(["C4", "E4", "G4", "B4"], BM_NOTES_MAX) };
    expect(settings.bmNotes).toHaveLength(4000);
    const opened = parseProject(serializeProject(buildProject({ name: "Long notes", settings })));
    expect(opened.ok && opened.project.settings.bmNotes).toBe(settings.bmNotes);
  });

  it("every list setting at its longest comes back exactly as a link keeps it", () => {
    for (const [key, { mode, value }] of Object.entries(longest())) {
      const kept = (presetToSettings({ mode, [key]: value } as Partial<SimulatorSettings>) as unknown as Record<string, unknown>)[key];
      expect(typeof kept, key).toBe("string");
      if (!["pfBoxes", "pfSections"].includes(key)) expect((kept as string).length, key).toBeGreaterThan(500); // past the old cut
      const settings = { ...defaultSettings(mode), [key]: kept } as SimulatorSettings;
      expect((resolveProjectSettings(settings) as unknown as Record<string, unknown>)[key], key).toBe(kept);
      expect(projectTextLimit(key), key).toBeGreaterThanOrEqual((kept as string).length);
    }
  });

  it("a Fight League entrant list has room for its ceiling of custom fighters (my- and 24 more characters)", () => {
    expect(projectTextLimit("flEntrants")).toBeGreaterThanOrEqual(FL_ENTRANT_CEILING * ("my-".length + 24 + 1));
  });

  it("other texts still stop at 500 characters, and a list past its own limit at that limit", () => {
    expect(projectTextLimit("ballColor")).toBe(500);
    expect(projectTextLimit("brText")).toBe(500);
    expect(resolveProjectSettings({ mode: "classic", ballColor: "x".repeat(600) }).ballColor).toHaveLength(500);
    expect(resolveProjectSettings({ mode: "beatMachine", bmNotes: "C4 ".repeat(2000) }).bmNotes).toHaveLength(BM_NOTES_MAX);
  });
});
