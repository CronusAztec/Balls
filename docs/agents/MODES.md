# Adding a coded mode: the exact checklist

A coded mode is the last resort. Read the decision tree in `AGENTS.md` first: settings, presets and the data-driven blocks
cover a lot, and so does a Blueprint, a mechanic as data (`docs/agents/BLUEPRINTS.md`; the site plays any of them in Mode Lab).
When a coded mode really is the answer, it has to be wired by hand into every place below. Two recent modes did exactly
this: Merge Ring (`mergeRing`) and Spiral Glass (`spiralGlass`). Copy them, and still go through every row: neither has
every optional point (Spiral Glass reports its HUD through `noteTitleBlock` alone, row 39).

The table names each registration point by its file and by a symbol you can grep for, not by line number. The placeholders
stand for the new mode: `<id>` (`mergeRing`), `<Name>` (`MergeRing`), `<NAME>` (`MERGE_RING`), `<px>` (the 2-3 letter
settings prefix, `mr`) and `<kebab>` (`merge-ring`). `tests/agentDocs.test.ts` fills them in with Merge Ring's values and
checks that every file exists and holds every symbol, so the symbols listed cannot go stale. A new registration point still
has to be added here by hand: the test proves the list true, not complete.

"Caught by" says what fails when the point is missed:

- **typed**: `npm run typecheck` fails, for example through a `Record<ModeId, …>` table.
- **tested**: a named test fails.
- **partly**: a test catches part of it.
- **escalated**: the guard runs it when the mode's files change.
- **none**: nothing fails. The mode just works worse: the finder, the app's AI, the bot or the watermark layout quietly skip
  it. These are the points agents miss. Check each one by hand.

## Physics

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 1 | `src/lib/physics/types.ts` | `MODE_IDS` | The id, after its neighbour. | **typed**: every `Record<ModeId, …>` table needs it then |
| 2 | `src/lib/physics/modes/<id>.ts` | `export class <Name>Mode implements GameMode`, `DEFAULT_<NAME>_SETTINGS`, `export const <NAME>_RANGES`, `export function default<Name>Fields`, `export function <id>ModeDefaults`, `export function resolve<Name>Fields`, `export function write<Name>Params`, `export function read<Name>Params`, `export function <id>SettingsOf` | The new file: the class and its settings boilerplate. `<NAME>_RANGES` is keyed by the `SimulatorSettings` field names. Randomness only from `ctx.random()`, and `init()` resets every field. | **typed** (`GameMode`), and `tests/physicsPurity.test.ts` |
| 3 | `src/lib/physics/modes/index.ts` | `export { <Name>Mode }` | Export the class and its types. | **tested**: `tests/docsConsistency.test.ts` |
| 4 | `src/lib/physics/engine.ts` | `readonly <id>Mode = new <Name>Mode()` | The instance, with its import. | **typed** (used by rows 5 and 7) |
| 5 | `src/lib/physics/engine.ts` | `init<Name>()`, `this.activateMode(this.<id>Mode, "none")` | The init method. `activateMode` takes the ring layout: `"classic"`, `"single-gap"`, `"solid"`, or `"none"` for a mode that builds its own playfield. | **typed** (row 6 calls it) |
| 6 | `src/lib/physics/engine.ts` | `initMode(`, `case "<id>":` | A case in the `initMode()` switch. Its `never` default makes a missing case a type error. | **typed**, and `tests/engine.test.ts` boots every mode |
| 7 | `src/lib/physics/engine.ts` | `is<Name>Mode()`, `get<Name>Settings()`, `set<Name>Settings(`, `get<Name>View()`, `get<Name>Progress()` | The accessor block. The canvas reads the view through it. | **partly**: `tests/docsConsistency.test.ts` checks each setter is applied in `initEngineForMode` |
| 8 | `src/lib/physics/bounceMathRuntime.ts` | `BOUNCE_MATH_BALL_MODES`, `BOUNCE_MATH_COLLIDE_MODES`, `BOUNCE_MATH_PASS_MODES`, `BOUNCE_MATH_BREAK_MODES` | The lists the mode's contacts belong to. A mode that resolves its own contacts calls `ctx.noteBounce?.(ball)` and `ctx.noteCollide?.(a, b)`. | **partly**: `tests/bounceMath.test.ts` checks the bounce trigger only. The hit, pass and break lists: none |
| 9 | `src/lib/uncap.ts` | `MEMORY_CEILINGS` | A ceiling for each whole-number setting that sizes an allocation, such as a tier or ball count. Every other step-1 setting goes in row 10 instead: each needs exactly one of the two. Protected: owner review. | **tested**: `tests/uncap.test.ts` (missed in both recent modes, fixed later in 916a3bb) |
| 10 | `tests/uncap.test.ts` | `SIZES_NOTHING` | Each whole-number setting (a step-1 range) that sizes nothing, with what it counts, such as `mrSpawnTiers` or `sgGlassHp`. Never a count that sizes an allocation (a ball or tier count): it would lose its memory ceiling. Protected: owner review. | **tested**: `tests/uncap.test.ts` (missed in both recent modes, fixed later in 916a3bb) |
| 11 | `src/lib/audio/songs.ts` | `MODE_WALL_BREAK_SOUNDS` | Optional: the wall-break clip of a mode that shatters something. | **none** |

The Slow motion switch (`smo=0`) needs nothing from a mode whose slow motion is the camera's: `ctx.noteNearMiss?.()` and a
dip are ignored while it is off. A mode that slows its own clock (a slow-motion window, a finale) reads it the way Bullseye
and Fight League do, `ctx.config.slowMotion !== false`, and keeps time with the simulation when it is off. The parser scan
in `tests/slowMotionPhysics.test.ts` lists the files that read it: add the new one there, with its switch-off run pinned.

## Settings and links (`src/lib/settings.ts`)

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 12 | `src/lib/settings.ts` | `import { <NAME>_RANGES, default<Name>Fields` | The import of the mode's helpers. | **typed** |
| 13 | `src/lib/settings.ts` | `export interface SimulatorSettings`, `// --- <kebab> ---` | The mode's `<px>…` fields, under the feature's comment. | **typed** (through the defaults) |
| 14 | `src/lib/settings.ts` | `...default<Name>Fields(),`, `...<id>ModeDefaults(mode),` | The spreads in `defaultSettings()`, outside the core literal: past about 550 properties V8 leaves its fast path. | **typed** |
| 15 | `src/lib/settings.ts` | `keyof <Name>Fields` | The fields in `coreDefaultSettings`'s `Omit<>`. | **typed** |
| 16 | `src/lib/settings.ts` | `...<NAME>_RANGES,` | The spread in `RANGES`. | **typed**: the section reads `RANGES.<px>…` |
| 17 | `src/lib/settings.ts` | `write<Name>Params(settings, base, params)` | The link writer in `settingsToSearchParams`. It writes only values that differ from the mode's defaults. | **none** (only the mode's own test) |
| 18 | `src/lib/settings.ts` | `read<Name>Params(params, settings)` | The link reader in `settingsFromSearchParams`. | **none** (only the mode's own test) |
| 19 | `src/lib/settings.ts` | `MODE_ENGINE_KEYS`, `<id>: rangeKeys(<NAME>_RANGES)` | The mode's own keys its engine reads, as `engineSettingKeys` returns them: the keys `uncappedEngaged` and `pastAnyMemoryCeiling` check against the sliders and the memory ceilings, and the `modes` tool's `engine` flag. A visual key, such as a rainbow switch, is left out. For a mode without a block of its own (row 25), a new pick or switch goes here too: these keys are then the fields the `modes` tool lists (an older switch can still be missing, such as the spikes, `spikesEnabled`). A switch of a mode with a block may be missing as well, so `engine: false` on a switch does not say the run ignores it. | **typed** (`Record<ModeId, …>`) |
| 20 | `src/lib/settings.ts` | `Object.assign(merged, resolve<Name>Fields(merged))` | The resolver in `presetToSettings`, the final word for links, presets, project files and share codes. | **none** |

A pace never goes into the defaults. `defaultSettings()` is the link base: every link, share code, project file and preset
that leaves a field out reads it, so a default that moves changes the run of every link made before. The mode's own
`DEFAULT_<NAME>_SETTINGS` are what the engine runs without a setter, the fingerprint's recipe among them. A mode whose
default run does not end inside the default 30 s clip gets its pace in `clipPacingDefaults()` (`src/lib/clipPacing.ts`),
which `clipStartSettings()` returns: the page starts the mode in it (`startSettings` and `startQuery` in
`src/lib/studioLooks.ts`), drawn in the house look, the Plate theme, and Reset and the site's own links into the mode open
it. The theme is the picture alone: the run is the same without it (`tests/startLookPlate.test.ts`, every mode). A card, a gallery look or a daily look
of a paced mode names the pace in its query, since a bare key reads the link base (`tests/linkBase.test.ts`). The app's AI
makes a custom mode as a base mode plus a settings patch (`src/lib/desktop/ai/customMode.ts`). From another mode the page
switches to the base mode in its start look and then applies the patch, so a custom mode saved on a paced base mode before
its pace now plays with the pace under its patch: a decision the owner reviews.

## The finder, the bot and the app's AI

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 21 | `src/lib/simulation/finder.ts` | `export interface ModeSettings`, `<id>?: Partial<<Name>Settings>` | The mode's settings for the finder. | **none** |
| 22 | `src/lib/simulation/finder.ts` | `if (mode === "<id>") engine.set<Name>Settings(settings.<id> ?? {})` | The branch in `createEngineForSettings`. Without it the finder runs the mode with its defaults. | **none** |
| 23 | `src/lib/simulation/finder.ts` | `export function runNeverFinishes`, `export function fixedRunDurationSec` | Only when a run cannot finish, or its length is fixed by its settings. Otherwise the run must end (`isFinished`), with a timeout if it can stall. A fixed length also needs the finder's own words, or Find Simulation tells the visitor about the Pendulum Wave: `Simulator.finderFixed<Name>` (the overlay, routed in `finderFixedKey` in `src/components/simulator/Simulator.tsx`) and `Controls.<prefix>FixedRunLength` (the strip under the finder, routed beside `Controls.fixedRunLength`), in en, pl and es, naming the settings that set the length. | **none** |
| 24 | `src/lib/bot/finderRequest.ts` | `<id>: <id>SettingsOf(s)` | The mode in `modeSettingsOfSettings`, for the bot, the live preview and the page's Find Simulation (row 29). | **none** |
| 25 | `src/lib/desktop/ai/settingsPatch.ts` | `MODE_PREFIXES`, `<id>: "<px>"` | The prefix, so the app's AI can tune the mode. A key counts when the prefix is followed by a capital letter or a digit. | **none** |

## The page (`Simulator.tsx`, `Canvas.tsx`, `Controls.tsx`)

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 26 | `src/components/simulator/Simulator.tsx` | `const initEngineForMode`, `engine.set<Name>Settings(<id>SettingsOf(s))` | The setter. The page, the fast export, the batch and the desktop render queue all build their engine through it. | **tested**: `tests/docsConsistency.test.ts` |
| 27 | `src/components/simulator/Simulator.tsx` | `engine.init<Name>()` | The restart effect on the restart keys (with `setFinished(false)` and `setSeed(null)`), and a live effect that only calls the setter. | **none** |
| 28 | `src/components/simulator/Simulator.tsx` | `const splitHooks` | The split-screen arena's live setter. | **none** |
| 29 | `src/lib/simulation/pageFinderRequest.ts` | `export function pageFinderRequest`, `...modeSettingsOfSettings(settings)`, `PAGE_FINDER_OVERRIDES` | Nothing for most modes: the page's Find (`runFinderWith` in `Simulator.tsx`) builds on row 24. An input only the page holds (a loaded song, melody or picture) goes into `pageFinderModeSettings` and `PAGE_FINDER_OVERRIDES`. | **partly**: `tests/pageFinderRequest.test.ts` checks every other key against row 24, for every mode |
| 30 | `src/components/simulator/Simulator.tsx` | `useMemo<CanvasLabels>`, `t("<Name>.canvasTitle")` | The canvas labels from the messages. | **none** (the field is optional) |
| 31 | `src/components/simulator/<id>Renderer.ts` | `export class <Name>Layer`, `export class <Name>Dataset`, `export const DEFAULT_<NAME>_LABELS`, `export interface <Name>Labels` | The new renderer file: render options, labels and their defaults, a layer with `drawWorld`, `drawEffects` and `drawOverlay`, and a dataset for the smoke test. | **none** (the smoke block only) |
| 32 | `src/components/simulator/sections/<Name>Section.tsx` | `export const <NAME>_KEYS`, `RANGES.<px>` | The new section file: sliders and toggles from `RANGES`, with a `labelKey` and a `tipKey` each. | **none** |
| 33 | `src/components/simulator/Canvas.tsx` | `export interface CanvasLabels`, `<id>?: <Name>Labels`, `<id>: DEFAULT_<NAME>_LABELS` | The labels field and its default. | **none** |
| 34 | `src/components/simulator/Canvas.tsx` | `new <Name>Layer()`, `new <Name>Dataset()` | The layer, its options and the dataset, built once. | **none** |
| 35 | `src/components/simulator/Canvas.tsx` | `engine.is<Name>Mode() ? engine.get<Name>View() : null` | The view fetch each frame. | **none** |
| 36 | `src/components/simulator/Canvas.tsx` | `<id>Layer.drawWorld(`, `<id>Layer.drawEffects(`, `<id>Layer.drawOverlay(` | The phases: the world under the balls, effects over them, and the screen-space HUD, which is part of the recording. | **none** |
| 37 | `src/components/simulator/Canvas.tsx` | `bigBanner(` | The end banner. | **none** |
| 38 | `src/components/simulator/Canvas.tsx` | `<id>Data.write(<id>View, setCanvasData)` | The `data-*` dataset that the smoke test reads. | **none** |
| 39 | `src/components/simulator/Canvas.tsx` | `<id>Layer.noteHud(hud)`, `noteTitleBlock(` | The HUD report, so the live watermark badge avoids the mode's HUD (2669b37 fixed the Merge Ring HUD under the badge). `noteTitleBlock(` for every mode with a title; `noteHud` only when the mode draws a HUD beyond its title block, as Merge Ring does and Spiral Glass does not. | **none** |
| 40 | `src/components/simulator/Controls.tsx` | `import <Name>Section, { <NAME>_KEYS }`, `SECTION_KEYS.ball.push(...<NAME>_KEYS)` | The section and its search keys. | **none** |
| 41 | `src/components/simulator/Controls.tsx` | `const modeNames`, `<id>: t("mode<Name>")` | The mode's name. | **typed** (`Record<ModeId, string>`) |
| 42 | `src/components/simulator/Controls.tsx` | `s.mode === "<id>" && !!search && <<Name>Section` | The section in the search results. | **none** |
| 43 | `src/components/simulator/Controls.tsx` | `const modeSpecific`, `case "<id>":` | The section in the Mode group. | **none** |
| 44 | `src/components/simulator/panelKeys.ts` | `export function wallControlsOf`, `if (mode === "<id>")` | Which wall controls the mode offers. | **none** |
| 45 | `src/components/simulator/panelKeys.ts` | `MODE_BLOCK_KEYS`, `<id>: <NAME>_KEYS` | The section's keys for the command palette, in this mode only. | **none** |

## Cards, previews and copy

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 46 | `src/lib/modes.ts` | `MODE_CARD_ORDER`, `0, "<id>")` | The card, spliced in after its neighbour. | **tested**: `tests/siteStatic.test.ts` (every id), `tests/bullseye.test.ts` (the neighbours) |
| 47 | `src/lib/modes.ts` | `MODE_CATEGORIES` | The family: `escape`, `rhythm`, `battle`, `journey` or `lab`. A new family needs more (README "Add a game mode", step 4). | **typed** |
| 48 | `src/lib/thumbnails/heroMoments.ts` | `HERO_MOMENTS` | The card picture's moment, query, seed and second. | **typed**, and `tests/modeThumbnails.test.ts` |
| 49 | `public/modes/<id>.webp` | | The card picture: `MODES=<id> npm run previews` against the served build. | **tested**: `tests/modeThumbnails.test.ts` |
| 50 | `messages/en.json` | `"mode<Name>"`, `"<Name>": {` | `Controls.mode<Name>`, the section's `<px>Title`, `<px>Desc`, field labels and tips, `Modes.<id>.name` and `.description`, and a `<Name>` namespace for the canvas. Follow `docs/COPY-STYLE.md`. | **tested**: `tests/i18nParity.test.ts`, `tests/copyStyle.test.ts` |
| 51 | `messages/pl.json` | `"mode<Name>"`, `"<Name>": {` | The same keys in Polish. | **tested**: `tests/i18nParity.test.ts` |
| 52 | `messages/es.json` | `"mode<Name>"`, `"<Name>": {` | The same keys in Spanish. | **tested**: `tests/i18nParity.test.ts` |

## Tests, smoke, docs and the release

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 53 | `tests/<id>.test.ts` | `describe(` | The mode's own tests: one seed gives the same balls and sound events, another seed differs, a restart replays exactly, the run ends, and the link round-trips. | **escalated**: the guard runs `tests/<id>*.test.ts` when the mode's file changes |
| 54 | `tests/extras.test.ts` | `BASELINE`, `<id>:` | The default run's fingerprint. An added entry passes the fingerprint lock; a changed one needs a `Fingerprint-Change:` trailer. | **typed** (`Record<ModeId, Fingerprint>`) |
| 55 | `tests/bullseye.test.ts` | `"<id>"` | The card neighbours. | **tested** |
| 56 | `tests/beatDrop.test.ts` | `"<id>"` | The modes whose default ball size is not 8. Update the list, never loosen the check. | **tested** |
| 57 | `tests/powerLayers.test.ts` | `"<id>"` | The same default ball size list. | **tested** |
| 58 | `scripts/smoke-test.mjs` | `smokeBlock("<kebab>"` | The mode's block: the card picture, the card, link to controls, controls to link, the search, and a fast run to the end through the dataset. | **tested**: `tests/docsConsistency.test.ts`, `tests/coreGuard.test.ts` |
| 59 | `scripts/smoke-timing.json` | `"<kebab>"` | The block's time. No workflow writes it: copy the merged timing file that `scripts/smoke/summary.mjs` puts into a CI run's smoke-screenshots artifact over it, or run the block locally with `SMOKE_ONLY=<kebab> npm run smoke -- --write-timing`. Until then the block counts at the median. | **none** |
| 60 | `scripts/agent/core.json` | `modeSmoke` | Only when the mode's smoke block is not named `<kebab>` or `*-<kebab>`. Protected: owner review. | **tested**: `tests/coreGuard.test.ts` |
| 61 | `README.md` | `\| **<Title>** \|`, `### <Title>`, `` \| `<id>` \| `` | The Game modes row, the mode's section, and its row in the hero-moments table. | **tested**: `tests/docsConsistency.test.ts`, `tests/modeThumbnails.test.ts` |
| 62 | `src/content/changelog.json` | `"items"` | The release entry. Bump the version in `package.json` and run `npm run changelog` for `CHANGELOG.md`, all in one commit (`docs/RELEASING.md`). | **tested**: `tests/changelog.test.ts` |

`<Title>` is the mode's English name (`Merge Ring`).

## The viral templates (the bot, the Template choice and Claude's studio)

Every mode is bound to one of the ten viral formats, so the bot, the website's Template choice and Claude's studio can plan
its clips (`docs/agents/STUDIO.md`). A binding is ready only when its plans pass the readiness bar in
`docs/virality-playbook.md` §5 (at least 3 of 4 plan seeds on every platform it is offered on, passing every clarity gate at
Simple 80 or more and Playbook 75 or more, in en, pl and es) and a watched Simple clip makes sense; otherwise it waits in row
64 with what was measured.

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 63 | `src/lib/bot/templates.ts` | `MODE_TEMPLATES`, `<id>: bind("<id>"` | The mode's binding: its format, the strategy that times its payoff and the outcome it waits for (a looping mode never binds to `"finish"`), a settings patch or a seeded generator (`ctx.rng`, every value on its `RANGES` step, no mode default changed) that switches on the context flag its outcome needs, the one HUD it keeps and its scene line. Words of its own go in row 66. | **typed** (`Record<ModeId, ModeBinding>`), and `tests/botTemplates.test.ts` checks its ids, settings and outcomes |
| 64 | `src/lib/bot/templates.ts` | `EXPERIMENTAL`, `<id>:` | Only for a binding whose plans do not pass yet: its measured reason, over 80 characters. It keeps every template of the binding hidden. | **tested**: `tests/botTemplates.test.ts`, which lets the table only shrink (row 65) |
| 65 | `tests/botTemplates.test.ts` | `expect(perFormat).toEqual({`, `EXPERIMENTAL_PINNED`, `"<id>"` | The pinned numbers a new binding changes: its format's count in "binds every mode once" and in "binds N of N" (N, the number of modes, is in that test's title, so the title moves too), the ready bindings and templates beside them, and for a binding in row 64 the mode in `EXPERIMENTAL_PINNED`, the shrink-only list. Each is a deliberate edit of a pinned list: the commit carries `Test-Change: tests/botTemplates.test.ts - <reason>`. | **tested**: these tests fail until then |
| 66 | `messages/en.json` | `"things": {`, `"<id>":` | `ViralBot.things.<id>`, the one- or two-word noun its format's `{thing}` takes, in `MODE_IDS` order, and the same in `messages/pl.json` and `messages/es.json`. A binding whose run its format's words do not describe adds its own under `ViralBot.ownHooks` and `ViralBot.ownPosts`. Follow `docs/COPY-STYLE.md`. | **tested**: `tests/botFormatCopy.test.ts` (all three locales), `tests/i18nParity.test.ts` |
| 67 | `docs/agents/STUDIO.md` | `## Every mode's templates`, `\| <Title> \|`, `-<kebab>` | The mode's row in the table, with each of its template ids, ready or waiting, and the counts above the table. | **tested**: `tests/agentStudio.test.ts` (every template id named) |
| 68 | `docs/virality-playbook.md` | `### The viral templates and the Simple look`, `<Title>` | The binding's measured numbers in §5: the seeds planned, the gates passed, the median Simple and Playbook scores, what the watched clip showed, and the whole table's counts per format; README's bot section has the same counts. | **none** |

## Finding the mode on the site (the shelves, the search, the "New" badge)

The modes wall, the studio's mode picker and the footer group the cards by what a visitor looks for, not by the family of
row 47. A visitor also finds a mode by searching and by sorting on its arrival.

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 69 | `src/lib/siteDesign.ts` | `MODE_SHELVES` | The shelf the card stands on: `escape`, `smash`, `battle`, `music`, `loops`, `journey` or `lab`. Write the entry on its shelf's line, where the card should stand among its neighbours: the written order is the Featured order. | **typed** |
| 70 | `src/lib/siteDesign.ts` | `MODE_SINCE` | The website version the mode ships in, for the Newest sort and the card's "New" badge. | **typed**, and `tests/siteRedesign.test.ts` once a release note names the mode |
| 71 | `src/lib/modeSearch.ts` | `MODE_SEARCH_WORDS` | A few search words in English, Polish and Spanish: what the mode shows, and the parts of its English name its id does not spell. Never a word that names a setting of the panel. | **typed**, and `tests/siteRedesign.test.ts` |

## What the crew and the planner know of the mode

Song Ring (`songRing`) found these when it was added: none is typed, and the first three change what the crew is told of
every clip of the mode.

| # | File | Look for | Add | Caught by |
| --- | --- | --- | --- | --- |
| 72 | `src/lib/crew/hudFlags.ts` | `MODE_HUDS`, `MODE_END_BANNERS`, `mode: "<id>"` | What the mode always draws over its square, in plain words: its own HUD (with `counts: true` only when it counts to the payoff: then the mode also joins `hudShowsCountdown` of row 73's file and its binding takes `countdown` from the HUD) and its end banner with the seconds it leads the run's end by. A counter the crew should read goes in `COUNTER_MODES` of `src/lib/bot/actionTrack.ts` too. | **partly**: `tests/crewSimplicity.test.ts` holds `counts` and the planner together; a missing entry: none |
| 73 | `src/lib/bot/planner.ts` | `export function payoffSecOf`, `MARK_MODES` | Where the payoff is when it is not the run's last step: a mode that holds after its payoff (a banner, a chord) gives the moment here, as the finish less its hold or as its mark. Without it a template times the payoff at the end of the hold. | **none** |
| 74 | `src/lib/desktop/ai/settingsPatch.ts` | `SETTING_OPTIONS` | Only for a setting that takes one of a list of words (Song Ring's `srSong`): its options, so the app's AI names them, a patch with another word is refused and the `modes` tool can try another value in a link. | **none** (the `modes` tool then shows `roundTrip` null for it) |
| 75 | `tests/botTemplates.test.ts` | `OVERLAY_DEFAULTS` | The mode's new settings fields. Every plan's settings carry them, so the recipes' pinned digests leave them out at their defaults (spread the mode's default fields in) and the test checks that every plan carries them. A deliberate edit: the commit carries `Test-Change: tests/botTemplates.test.ts - <reason>`. | **tested**: the digests fail until then |

A mode that plays a fixed tune through the loop voices marks its pitched events `loopExact` (`SoundEvent` in
`src/lib/physics/types.ts`), or a page whose Sound section plays in a scale, as every clip the bot plans does, snaps the tune
into another one.

A mode whose run ends on a held picture (a banner, a podium, a final form's pulse) rings an end sting on its verdict's step,
so the clip does not end in silence: `ringEndSting()` of `src/lib/physics/endSting.ts`, the held completion chord on a note
of the mode's own state, minor for a loss, lower over a quiet run. It is a `SoundEvent` of type "hit" with ringVoice "extra",
so the crew's moments, the planner's last note and a visitor's own sound leave it out. It is never a "gap": bounce math's
on-break rule and the camera count gaps, so a gap would play other physics on a link with that rule. It takes no
`ctx.random()` draw, writes no physics state and rings after the run's first contact, because the planner's `firstImpactSec`
counts any event. So no fingerprint, plan or digest moves. A mode with a protected pin that counts or hashes its sounds checks
first that its verdict lands outside the pin's window. `tests/endSting.test.ts` holds every verdict that rings it. A mode that
holds its verdict with a constant of its own (Bullseye's `FINAL_HOLD_MS`, Paddle Keep-Up's `GAME_OVER_HOLD_SEC`) rings it
there, and a verdict that lands on a beat closes on `endCrashEvent()` instead, the impact accent under the same rules (Beat
Drop, whose hold's landings sound as extras too). Set its level as a tail against the body: the loudest 3 s of the fast
export's last 3.5 s stay within about 1 LU of the loudest 3 s before them, or of the clip's own ending without the sting, so a
sparse run rings it far under `END_STING_LEVEL`. A new extra sound also updates every smoke check of `scripts/smoke-test.mjs`
that counts the mode's oscillators (their types, pitches or note ladder), and the mode's smoke blocks run with `SMOKE_ONLY`
before the commit.

## Checking the mode as you go

- `npm run -s agent -- modes --json '{"mode":"<id>"}'` lists the fields with their defaults, ranges, link keys and whether
  the engine reads them (row 19). It also writes another value of each field into a link and reads it back (`roundTrip`:
  rows 17 and 18), and hands `presetToSettings` a value of the wrong type (`resolved`: row 20); `linkProblems` names every
  field that fails either. Rows 14 to 16 are typed.
- `npm run -s agent -- simulate --json '{"mode":"<id>","seed":1,"seconds":30}'` runs a seed as the finder does, on the link
  base. Run it twice: the output must be byte-identical. For a mode with a start look, the `modes` tool's `startQuery`
  given as `link` plays the page's first run.
- `npm run -s agent -- fingerprint --json '{"mode":"<id>"}'` prints the fingerprint to put in `BASELINE`, once the mode
  plays the way you want.
- `npm run -s agent -- preview --json '{"mode":"<id>","times":[1,5,10]}'` shows the mode on the real page, watermarked.
- `npm run guard` runs the mode's tests and asks for its smoke block. `npm run guard:browser` runs that block, plus
  `core-every-mode`, which starts, steps and draws every mode.
- `docs/agents/CORE.md` lists what the guard proves for the 13 core functions. A new mode touches most of them.
