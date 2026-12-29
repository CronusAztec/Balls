# The agent toolbox (`npm run agent`)

The agent toolbox gives a coding agent, or a person, eyes on this repository. An agent can simulate a seed, check a mode's
determinism fingerprint, see a mode and the website, render a clip and measure a video. It can also find other creators'
trending and viral simulation videos, fetch them, look at their frames and learn from them what makes our clips better. It
does all of this without editing anything but its own output folder. Every call prints exactly one JSON result, so any agent with a shell can use it.
An optional MCP server offers the same tools to agents that take tools over MCP.

```sh
npm run -s agent -- <tool> --json '{…}'      # -s: no npm banner, so stdout is only the JSON line
node scripts/agent/cli.mjs <tool> --json '{…}' --pretty
npm run -s agent -- --help                   # every tool with its input schema
```

The result is `{"ok":true,"tool":…,"result":…}` or `{"ok":false,"tool":…,"error":…}`. The exit code is 0 (ok), 1 (the
tool failed) or 2 (a usage error: an unknown tool, bad JSON, or arguments the tool's schema refuses). Progress notes go to
stderr. The schemas live in `src/lib/agentKit/tools.ts`.

## Tools

| Tool | What it returns | Example |
| --- | --- | --- |
| `modes` | Every mode: id, family, English name, settings prefix, field count and `startQuery`, the page's start look as a link (the run the page starts the mode in). With `mode`: each field's default (the link base), slider range, link key, whether it is one of the mode's engine keys (`engine`: row 19 of `docs/agents/MODES.md`, where a switch of a mode with its own block can read false and still change the run), whether a link keeps it (`roundTrip`) and whether `presetToSettings` resolves it (`resolved`). A field only a link sets, never a slider or a patch, is listed too and marked `linkOnly` (Mode Lab's `blSpec`, link key `bls`). The switches every mode shares are not a mode's fields and are not listed: Wide sliders (`inf=0`) and Slow motion (`smo=0`). | `{"mode":"mergeRing"}` |
| `simulate` | One seed of a link or a mode (its link base), run in Node exactly as the seed finder runs it. It returns `finished` and `finishSec` (the finder's own time), balls per second, sound events per type, the mode's state, view and progress (JSON-safe), a NaN flag and work counts. | `{"mode":"spiralGlass","seed":12345,"seconds":10}` |
| `fingerprint` | A mode's fingerprint by the `tests/extras.test.ts` recipe (seed 12345, 600 frames) and its diff against that file's BASELINE entry. Without `mode`: every mode, equal or not. | `{"mode":"classic"}` |
| `preview` | A PNG contact sheet of a link at the given seconds, from the real page's still camera. With `image`, also the sheet as one JPEG of at most 110,000 bytes, in the result as base64 (an MCP image block). | `{"link":"?mode=box&seed=3","times":[1,3,5]}` |
| `render` | A clip of a link through the page's own fast export, with its export digest and render result. WebM is also converted to MP4 when ffmpeg is present. With `plan` (a studio's `.agent-out/studio/<studio>/plan.json`) and `clip`: that planned clip as the crew left it, its melody played, into the studio's folder with its frames' sheets and its scores after the render (render v3, `docs/agents/STUDIO.md`); with `fixed` too, the fix the crew offered after its render, as a clip of its own (`<clip>-fixed`). | `{"mode":"classic","seed":42,"seconds":10}`, `{"plan":".agent-out/studio/rings/plan.json","clip":"ep001-1-…"}` |
| `site-shot` | PNG screenshots of site pages at the given widths (one file per page and width, numbered in the list's order), with page errors and a horizontal-scroll flag. | `{"pages":["/en/","/en/pricing/"],"widths":[390,1280]}` |
| `analyse` | Numeric features of a video, your own clip or another creator's trending one: duration, fps, size, scene cuts, motion, colour, loop seam, loudness, tempo. A file (`path`) or a link (`url`, fetched first). | `{"path":".agent-out/inbox/clip.mp4"}`, `{"url":"https://www.tiktok.com/@…/video/…"}` |
| `frames` | Frames of a video spread over it, its opening seconds in finer steps and a contact sheet of each, for a vision-capable model. A file or a link. With `image`, also the whole video's sheet as one JPEG (an MCP image block); with `"imageOf":"hook"`, the opening's sheet instead. | `{"url":"https://www.youtube.com/shorts/…","count":12}` |
| `trending` | Trending and viral videos: a YouTube search, its Shorts feed and any links you give, with views, likes, comments, length, upload date and views per day, ranked. | `{"query":"ball simulation","limit":20,"maxDurationSec":180}` |
| `fetch-video` | One video downloaded into `.agent-out/inbox/<platform>-<id>.mp4` with its info JSON and its numbers. | `{"url":"https://www.instagram.com/reel/…"}` |
| `inspire` | The whole pipeline: trending, fetch the top videos, analyse and frames for each, and a report of what separates the most viewed, in our own levers. | `{"query":"ball simulation","top":8}` |
| `guard` | Runs the core guard (`npm run guard`) and returns its exit code, its report and the end of its output. | `{"plan":true}`, `{"browser":true}` |
| `explain` | Sorts a failure into a source pin, a behaviour change, a moved fingerprint, a timeout, a type or a lint error, or one of the guard's own: a weakened test, a stale export, a missing install or browser. It says which fix is legitimate and what never to do. | `{"failure":"<vitest output>"}` |
| `bp-schema` | The Blueprint language: its JSON Schema (`form`: `full` or `lite`), the vocabulary block for prompts and the sandbox ceilings. | `{"form":"lite"}` |
| `bp-validate` | A Blueprint checked strictly: every problem as `path: sentence`, plus what the sanitizer would change, a plain summary, its size, digest and link code. | `{"spec":{…}}`, `{"catalog":"hatchery"}` |
| `bp-check` | A Blueprint played headless on seeds 1-4 on the real runtime (the engine in the blueprint mode): `playable`, `endless` or `broken`, with plain feedback and each seed's counts. Deterministic; the wall time is an advisory. | `{"catalog":"conquer"}` |
| `bp-link` | A Blueprint's link code (`b1.…`), simulator link (`?mode=blueprint&bls=…`) and short share code, with their lengths. | `{"code":"b1.…","locale":"pl"}` |
| `bp-docs` | `docs/agents/BLUEPRINTS.md` as the code generates it, and whether the committed file is current. | `{"markdown":false}` |
| `templates` | The ten formats with their claims, every mode's binding (format, strategy, tier, the HUD it keeps; a binding that waits, its measured reason as `waits`; a ready template the studio's 60 s render cannot play, its reason as `notInStudio`), the ready templates with their words in one `locale`, the Simple look, the clarity gates and the Simple score's weights. `family` picks the families (default: escape and rhythm; the battle family only when asked); `mode` or `format` narrows the list. | `{"family":"all","copy":false}` |
| `plan` | Clips planned by the bot's own planner from a ready `template`, a playbook `recipe` or a `mode`'s templates (or the family's best, formats mixed), in the Simple look unless `look` is `bot`. A template that is not ready, or a mode without one, is refused with the reason it waits, and so is one whose every length runs past render's 60 s (Fight League's bracket); one named outside `family` (default: escape and rhythm) is refused too, so a battle template, mode or recipe needs `all` or `battle`. Deterministic: clip i plans from `planSeed` + i, `count` at most 10, and the crew's `review` takes 8 at most in one studio (more only to render without it). Each plan's query, world, melody, captions, beats, scores, gates and the crew's dossier, and `.agent-out/studio/<studio>/plan.json`. | `{"template":"get-out-classic","count":3,"world":{"width":800,"height":450}}` |
| `score` | A clip's scores by the app's rules: the Playbook checklist, the Simple score and its deductions, the clarity gates and the clutter `turnOff` may name. A link (or mode) and seed simulated in `world`, or a studio clip as the crew left it, measured by its render once rendered. | `{"studio":"rings","clip":"ep001-1-…"}` |
| `review` | The crew's panel with you playing each role; no model is called. Without `verdict`: the next role's brief. With it: your answer checked (the role order, the schema, the evidence keys, the fixes and their bounds), marked by the facts, its fixes compiled and measured again, and the next brief or the decision. `stage` post after the render, on every call of that panel (its own: a call without it reaches the one before, and says when the other waits). An open `request` (no plan.json) plans the brainstormer's ideas in `world` and for `platform`, kept for the whole panel: pass the page's 800 × 450, where `render` plays them. `wanted` (the clips to keep), `depth` and `separation` are set by a stage's first call, on a plan as on a request; the panel after the render keeps the separation of the one before unless its first call names one. After the render a clip and its fixed version count as one keep: the decision names both (`versions`), and the owner picks one. With `fixture`: the role eval's briefs on the fixture corpus instead, kept in `.agent-out/studio/<studio>/eval.json`, and its numbers once every brief is answered (`docs/agents/CREW-EVAL.md`). | `{"studio":"rings","wanted":3}`, `{"studio":"three","request":"three calm clips","platform":"tiktok","world":{"width":800,"height":450}}`, `{"studio":"rings","role":"skeptic","clip":"…","verdict":{…}}`, `{"studio":"eval-1","fixture":true}` |
| `research` | The research digest offline: the committed trend summary and the playbook as at most five pieces of advice with their levers and strengths, and the local inspire dataset by the searches that made it. | `{"theme":"ball escape"}` |
| `site-stats` | Owner-run. Aggregate website numbers from the owner's own Plausible or Umami. | `{"days":30}` |
| `postiz-probe` | Owner-run. Which analytics series the owner's Postiz returns: labels and point counts, no numbers. Per recent post also its age in hours, the Trial Reel it asked for and whether each series' total is above zero (yes or no); whether the per-post route answers (Postiz 2.18.0 or newer) and whether the post list carries each post's settings (Postiz 2.24.0 or newer). Errors by kind only. `platform` keeps one platform's posts. | `{"days":7,"posts":20,"platform":"instagram"}` |

A run is named by `link` (a share link, a `?c=` short link or just its query string; it is read, never fetched) or by `mode`
(its defaults). The seed is the call's `seed`, else the link's `seed=`, else 1. A link may be 20,000 characters long, so
the link `bp-link` writes for a Blueprint at the 6 KB ceiling (a code of about 8,000 characters) plays in `simulate`,
`preview` and `render` as it is.

A mode's defaults are its link base (`defaultSettings`): what a bare `?mode=` link, a share code, a project file and a preset
that leaves a field out read, so a link made before a mode's pace reads the settings it read then. They are not always the
run a visitor sees first. The page starts a mode in its start look, the link base with the mode's pace on top
(`clipStartSettings` in `src/lib/clipPacing.ts`) and the house look, the Plate theme: a mode picked on the page, Reset, and
the site's own links into the mode open it. The `modes` tool prints it for every mode as `startQuery`. `mode` alone plays the link base, which for a mode with a
start look is not the page's first run. To simulate, preview, render or score the page's first run, pass that query as
`link`, for example `{"link":"mode=race&rcl=6&rcst=0&rcmm=0","seed":1}` (the run alone, without the printed query's colours). A field's `default` in the `modes` tool is the link base too.

`simulate` and `fingerprint` are deterministic: the same call gives byte-identical JSON. `simulate` runs the finder's
nominal 800 × 600 world unless `world` says otherwise. The page's canvas is usually another size, so a seed found on the
page can play differently here. `preview` and `render` run in the page and use its world. In the page's own world a run
can still part from the page's: Node and the page's Chromium give some `Math` results a different last bit (`sin`, `cos`,
`atan2`, `pow`, `exp`; `sqrt` is the same in both), so a mode that takes trigonometry plays some seeds differently in the two.
Accumulation's seed 6 in an 800 × 450 world ends at 71.2 s here and at 106.4 s in the page, where Find and the run agree
(Node 22, Chrome 153). A seed is replayed exactly within the page, and within Node. A link with `smo=0` (the Slow
motion switch off) plays as the page plays it then: Bullseye opens no slow-motion window, Fight League has no KO finale,
and `finishSec` is the playback time with the engine's time dilation repaid. Balls and sounds per second count seconds of
that playback time too, so a dilated run plays more than 60 steps in one. The result's `slowMotion` says which. For a Mode
Lab game (`mode=blueprint`), `finishSec` is the end banner's time (the time `bp-check` reports and the banner says) plus the
1.5 s the page holds the result under it, so a clip that shows the ending lasts `finishSec`.

## The rules every tool keeps

- **It writes its results only under `.agent-out/`.** That folder holds its own `.gitignore` (`*`), so nothing a tool
  writes ever shows in `git status`. Every file is written under a fresh name and renamed into place, so a symbolic link at
  the target (a checkout can carry one) is replaced, never written through, and a linked `.agent-out` is refused.
- **Its caches live elsewhere.** The bundled toolbox and the local export are in the agent cache outside the repository:
  `JBL_AGENT_CACHE`, else `jbl-agent/<hash>` in your own cache folder (`XDG_CACHE_HOME` or `~/.cache` on Linux,
  `~/Library/Caches` on macOS, `%LOCALAPPDATA%` on Windows), never the shared temp folder, where another user could take the
  name first. The CLI runs code from it, so it is private: created 0700, and refused when it is a link, belongs to another
  user or others may write to it. The `guard` tool's state is the
  guard's own (`node_modules/.cache/jbl-guard`), and with `browser` the guard rebuilds the repository's `.next/` and `out/`.
- **Every path argument must resolve inside the repository**, symbolic links included. A URL (`http:`, `https:`, `data:`,
  `file:`…) is not a path: give a video link as `url` (analyse, frames, fetch-video), or download it into `.agent-out/inbox/`
  first, and copy a file from elsewhere there too. `explain` reads only test files inside `tests/`.
- **Arguments match their schema exactly.** An unknown field is refused, a field named after a JavaScript built-in such as
  `constructor` or `__proto__` too. `--json -` reads the arguments from stdin, at any length.
- **No shell.** Child processes (ffmpeg, yt-dlp, git, next, the guard) get argument arrays.
- **No network** except the CLI's own static server on 127.0.0.1 for the browser tools, and the video sites yt-dlp reads for
  the video tools, with YouTube's image host for `inspire`'s stills (see
  [Learning from trending videos](#learning-from-trending-videos)). The browser is fenced to that
  server: every other request is aborted and reported as `blockedRequests`, and service workers are blocked. The two
  owner-run commands call only the hosts listed below.
- **The watermark stays.** No tool installs a licence, and the committed TEST licence stays inside the smoke harness. The
  browser opens the site as a free visitor, so pictures and clips carry the watermark exactly as a free render does. A
  picture or a clip the page reports as clean is refused and never written. `tests/agentCli.test.ts` checks this.

## The local export (preview, render, site-shot)

The browser tools look at the site as the working tree builds it, committed or not, so an agent sees its own change.
`scripts/agent/local-build.mjs` copies the working tree's site files (tracked and new, never ignored ones such as `.env`)
into the agent cache. It then runs `next build --no-lint` and `scripts/postexport.mjs` there. A build takes about a minute
on 4 CPUs.

- The build runs at the root path in test mode, with no statistics script and no `NEXT_PUBLIC_*` setting from the shell.
  Next's telemetry is off and obfuscation is skipped. It sets one: `NEXT_PUBLIC_SITE_DOMAIN` to the live site's domain,
  jumpingballslive.com (the default of `.github/actions/site-url`), the text the watermark and a clip's address line draw.
  It is text in the export, not a host anything reaches. Every tool's `build` says which domain the export draws
  (`siteDomain`), and render's planned clip records it as `watermarkDomain`.
- Next's own type check is skipped through the guard's `JBL_BUILD_SKIP_TYPECHECK=1` knob in the build's environment; the
  repository's `next.config.ts` is not touched. Types are `npm run typecheck`'s and the guard's job.
- `build: "auto"` (the default) rebuilds when HEAD, any changed site file or the domain differs from the last build. `reuse`
  takes the last build as it is, and `force` always rebuilds.
- `render` needs the page's bot handle version 2 (`window.__jumpingBallsBot.renderLink`). An older export says so. A planned
  clip (`plan`) needs version 3, whose `renderLink` plays the clip's melody and reports the page's world and the melody it
  played.
  `seconds` takes any length above 0, as the site keeps a clip of any length (10 s is only where the Clip Length slider
  starts), and the tool renders at most 60 s.

Chromium comes from Playwright's browsers (`PLAYWRIGHT_BROWSERS_PATH`) or `CHROME_PATH`. The CLI never downloads one.

Playwright looks only for the one build its version pins. When the folder `PLAYWRIGHT_BROWSERS_PATH` names holds another
build, every launch fails with "Executable doesn't exist at …". Then give the command `CHROME_PATH=/usr/bin/google-chrome`,
or the path of an installed Chromium. Every launcher reads it: the toolbox (`scripts/agent/browser.mjs`), the smoke suite
(`scripts/smoke-test.mjs`), the picture scripts (`scripts/generate-mode-previews.mjs`, `scripts/generate-og-cards.mjs`) and
the browser tests (`tests/masterBus.test.ts`, `tests/fightLeagueSound.test.ts`). Never install another Playwright browser
into that folder to get past it.

## analyse

`analyse` measures a video and returns numbers: your own clips, and the trending and viral videos of other creators on
TikTok, Instagram, YouTube or any other site, so you learn what makes them work and make the clips better. Give a file
inside the repository as `path`, or a link as `url`: the link is fetched into `.agent-out/inbox/` first (as `fetch-video`
does, a video already there is reused) and the file is then measured exactly as a path is.

```sh
npm run -s agent -- analyse --json '{"url":"https://www.tiktok.com/@…/video/…"}'
npm run -s agent -- analyse --json '{"path":".agent-out/inbox/tiktok-<id>.mp4"}'
```

Nothing is uploaded, and the tool keeps no copy of the file. ffmpeg opens the file as `file:` with only the file protocol
and video demuxers allowed, so a playlist dressed as `.mp4` is refused, never followed. Its ffmpeg is `JBL_FFMPEG` or
`FFMPEG_PATH`, else the Windows app's bundled one (`desktop/node_modules/ffmpeg-static`, after `npm ci` in `desktop/`), else
`ffmpeg` on the PATH. With none, it says so and measures nothing.

The feature definitions are in `src/lib/videoAnalysis/features.ts`. Pictures are sampled as 16 × 16 RGB twice a second, the
rate own clips are compared at. Cuts come from scdet, loudness from ebur128 (BS.1770, like the export's normaliser), and
tempo from the app's own beat detector. A video is as long as its picture: a sound track that runs on more than a second
past it (a TikTok clip of a minute can carry the whole song of its "original sound") is cut there, so the length, the
cuts, the loop seam and the sound are measured up to the picture's end, as a viewer sees it, and `frames` spreads its
frames over the picture too (one quick pass that copies the video's packets finds where it ends).

## Learning from trending videos

The owner wants agents to take inspiration from trending and viral simulation videos, analyse them and make our clips and
our algorithm better. Four tools do it, with yt-dlp (`yt-dlp` on the PATH, or `JBL_YTDLP`: an executable, or a .mjs
script run with Node) and ffmpeg. Without yt-dlp they say how to install it and fetch nothing. Install it with its browser
impersonation (`pipx install "yt-dlp[default,curl-cffi]"`): TikTok answers yt-dlp without it with an error.

```sh
npm run -s agent -- trending --json '{"query":"ball simulation","limit":20,"maxDurationSec":180}'
npm run -s agent -- fetch-video --json '{"url":"https://www.youtube.com/shorts/<id>"}'
npm run -s agent -- frames --json '{"path":".agent-out/inbox/youtube-<id>.mp4"}'
npm run -s agent -- inspire --json '{"query":"ball simulation","top":8}'
```

- **`trending`** searches YouTube (`ytsearchN:`), and with `maxDurationSec` at most 180 also the query's hashtag Shorts feed
  (`ball simulation` reads `#ballsimulation`; the word "shorts" is left out, and a query whose hashtag has no feed falls back
  to the hashtag of its last two words, then its first two: `satisfying physics simulation shorts` reads
  `#physicssimulation`, and the result's `feed` says which). Links in `urls` (TikTok, Instagram, YouTube or any site) are added; yt-dlp
  cannot list TikTok's tags, so give TikTok videos as links. The best rows' own pages are then read for exact views, likes,
  comments, length and upload date (`details: false` skips that); a video found twice counts once, by the id its page names
  (a TikTok share link, vm.tiktok.com/…, and the video's own link are one video). It returns each video's link, platform, title, channel,
  views, likes, comments, length, upload date, views per day and whether it is short-form, sorted by `sortBy` (`views` or
  `viewsPerDay`), short-form first when `maxDurationSec` is at most 180. `limit` has no maximum. It writes nothing.
- **`fetch-video`** downloads one video into `.agent-out/inbox/<platform>-<id>.mp4` with `<platform>-<id>.info.json` beside
  it: the best picture up to `maxHeight` (the shorter side, default 1080, so a 1080 × 1920 short stays whole), merged into
  MP4 with ffmpeg. A video already there is reused unless `force`: when the link names the video's id, before its site is
  asked, so a blocked address or a rate limit does not stop a second run (the numbers are then its info JSON's, as they
  were when it was fetched). One video per link: yt-dlp reads the first entry of a
  playlist, channel, profile, hashtag or search page link at most (`yt-dlp --playlist-items 1`), and such a link is refused with
  an error that says so (in `trending`'s and `inspire`'s `urls` too, listed under `refused`).
- **`frames`** writes `count` frames spread over a video (default 12), its first `hookSec` seconds every `hookStepSec`
  (default 3 s every 0.25 s: the hook a viewer decides on) and a contact sheet of each, into `.agent-out/frames/<name>/`:
  sheet.png, hook-sheet.png, frame-01.png… and hook-01.png…. A model that reads images looks at the two sheets to see what
  the numbers describe. No number is refused for being large, but the work has ceilings (`FRAMES_CEILING` and
  `SHEET_TILES_CEILING` in `src/lib/videoAnalysis/ffmpegArgs.ts`): never more frames than the video has, 600 of each kind
  at most, a hook step no finer than one frame, and 120 pictures a sheet, an even pick of the frames. The result's `limited`
  says what was cut. A sheet ffmpeg cannot make comes back as null, with the frames.
- **`inspire`** runs the whole pipeline: `trending` (short-form by default), the top `top` videos fetched, measured as
  `analyse` measures a file and cut into frames, our own renders measured alike (the newest under `.agent-out/render`, or
  the folder `ours` names), and a report in `.agent-out/inspiration/<date>-<slug>/` (report.json and report.md). The
  report compares the most viewed third with the rest, per trait: length, cuts a minute, motion, the first second's
  motion (the hook), first motion, where the peak sits, brightness, saturation, dark share, the loop seam, loudness, tempo,
  sound events a second, title words and themes. Each trait says what it compares over (its `scope`): the length, the
  shape and the colours span the whole list, since every video not measured whole is seen through its stills; motion,
  cuts, the hook, the loop seam and the sound exist only for the `top` videos fetched, so for those "the most viewed" and
  "the rest" are both within that top, and the report's notes say so. It lists the patterns that separate them (medians and Spearman's rank
  correlation with views, each with its n and the two-sided p-value of its ρ: "clear" needs p below 0.05, a "hint" p below
  0.2, so the bar rises as the sample shrinks, and a pattern of fewer than 20 videos is called a hunch) and recommendations in our own levers: settings with their link keys (`recordingDuration` as
  `dur`, `bpm`, `captions` as `cap`…), modes, Blueprint mechanics and the tools to check them. A video that cannot be
  fetched stays in the report with its error. Every measured video is added to `.agent-out/inspiration/dataset.jsonl` (or
  `dataset`'s name) once, by its platform and id, so the dataset grows from run to run.
- **What the first live runs taught `inspire`** (October 2026, `scripts/agent/stills.mjs`). A YouTube video that cannot be
  fetched, and every one of the list past `top`, is seen through its public stills: YouTube's image host serves every
  video's opening frame, frames at about 25, 50 and 75% of it and its cover. They are saved in
  `.agent-out/frames/youtube-<id>/`, cropped to the video's shape, laid out on stills-sheet.png and their brightness,
  saturation and dark share measured (the report marks such a video `measured: "stills"`, and counts a video past `top`
  as seen, not failed; `stills: false` turns this off). A short-form run (the default) compares only short-form
  videos: a long compilation is listed, marked long-form, and left out of the numbers. A theme is weighed by its videos'
  ranks, never by summed views, which one hit decides (in October one video of 3.6 million views made two themes "×5"):
  it is advice from three videos up, when their median view percentile in their list is above the other videos' with and
  without its best video; its `lift` (its share of the views over its share of the videos) only describes the list, beside
  `topShare`, the part of the theme's views its most viewed video carries. "satisfying" names the genre, not a mechanic,
  and is never advice; a theme's words leave out fillers such as "out" and "first". A pattern needs its ρ and the
  difference of the medians to point the same way. The look advice also compares our renders with all the trending clips, so a
  picture far darker than every one of them is said, and a render darker than dark trending clips (more of it under the
  dark threshold than theirs) is given a dark gradient, black to slate, never the solid black that would widen the gap. The
  titles' formats are counted (a question, a count of 100 or more, a versus, a scale stepped up such as "0% vs 100%", a
  numbered series).
- **`npm run trends`** sums inspire reports up for the app's AI. It is a script, not a toolbox tool, because it writes
  `src/content/trends.json`, which is committed: `npm run trends -- .agent-out/inspiration/<run> …` (a run folder or its
  report.json; `npm run trends -- --stdout <run> …` prints instead, `npm run trends -- --check` checks the committed file).
  It rewrites the summary from the reports given and only those: a run left out is gone from it. `.agent-out/` is
  git-ignored, so keep the earlier runs' report.json files (a fresh checkout has none of them, the October runs included)
  and pass them again to merge them with the new ones. The summary is dated and holds the queries,
  the sample, the numbers and patterns, the themes with their ranks, the title formats, recommendations in our levers and
  the links and titles of the most viewed videos, never a video file. Each report stays its own list: a video is ranked
  within its report first (its view percentile there), and the pool compares those ranks, never absolute views, so a query
  of 3D renders with millions of views is not "the most viewed" of a pool with a query of 2D clips. A pattern that one
  report on its own contradicts is dropped (a number's `agreement`), and a trait whose reports' own most viewed are more
  than two steps apart is `split` (each report's in `tops`): it gives no advice, and the prompt shows the range by search.
  A video in several reports keeps its newest numbers and title, and the traits of its best measurement in any of them
  (the video, then its stills, then its page). Every number carries its p-value and where its videos were measured from
  (`from`: the video, its stills, its page), and the title words leave out platform tags and other genres' tags that do
  not describe our clips (`OFF_PRODUCT_WORDS` in `src/lib/trends.ts`: 3d, blender, beamng, roblox…).
- **How the app reads the summary.** The app's AI puts a short "What is trending" block from it beside the virality
  playbook (`trendingContext` in `src/lib/desktop/ai/playbookContext.ts`). The heading says how many videos were measured
  whole and how many seen only through their stills, and every advice is tagged with what it rests on (a pattern's ρ, n, p
  and source, or "benchmark: does not separate the most viewed"). The idea generator gets about 900 characters (every
  line, the benchmarks after the themes and the title formats), Make videos about 700 (about 200 tokens, told to lean
  toward it when the user names no recipe, length or look, so it gets no benchmark-only advice), and the post planner
  about 600, the title formats and words alone (the formats the most viewed use less are marked as no trend to copy).
  The idea generator and the planner take the block out of the research budget they already had (4,500 and 3,000
  characters). The advice's setting levers are ones Make videos can set (`CLIP_SETTINGS` in
  `src/lib/desktop/ai/settingsPatch.ts`: a theme applies its palette, a light background is named by its colours, as no
  theme has one), and the block never quotes a title. The app never reads the playbook's own section 6
  (`selectPlaybookContext` skips it): its findings are one day's, and the block reads the summary fresh. Each job passes
  its clock: from 60 days after the summary's date the heading says how old it is and to weigh it lightly
  (`TRENDS_OLD_DAYS`), and from 120 days the block is left out (`TRENDS_DROP_DAYS`), since the summary ships in the page
  build the app loads and an app that is not updated would otherwise lean toward trends of months ago.
- **How to refresh the summary.** Run `npm run -s agent -- inspire --json '{"query":"ball simulation","top":8}'` and one or
  two more queries (a query with a hashtag Shorts feed works best: `physics simulation`, `satisfying simulation`), look at
  each video's sheet.png and hook-sheet.png (or stills-sheet.png), check the report, then run
  `npm run trends -- .agent-out/inspiration/<run> …` with every run to keep, the earlier ones too (the summary then holds
  only the runs given: without their report.json files the older runs drop out of it), run
  `npx vitest run tests/trends.test.ts tests/trendsPrompt.test.ts`, update the findings in `docs/virality-playbook.md` section 6 ("What the October 2026 runs
  found", with the new date) from the new reports, and commit the new `src/content/trends.json` with them. Once a month is a good
  pace, or when the feed changes.

A video link is checked before yt-dlp sees it: http or https, a host name, no user name or password, and never this machine
or its private network (localhost, a loopback, private, link-local or shared address in any IPv4 or IPv6 spelling, a name
without a dot or under a private suffix such as .local or .internal, a name that spells a private address first such as
127.0.0.1.nip.io), nor a link whose host resolves to such an address when it is checked (`JBL_AGENT_DNS`, a JSON object of
host names and their addresses, answers instead of the system's resolver: the tests' stand-in). That is a check of the link
and of where its host resolves at that moment, not a firewall: yt-dlp resolves the name again and follows redirects, so a
site can still send it elsewhere. Every yt-dlp run ignores the user's
yt-dlp configuration (`yt-dlp --ignore-config`) and keeps no cache (`yt-dlp --no-cache-dir`), and every link follows `--`. A download goes
into a fresh folder inside `.agent-out/inbox/` and is renamed into place, so a link at the target is replaced, never written
through. One video's page may take 3 minutes and its download 30; the tools that fetch give the MCP server a longer
timeout than that, so yt-dlp's own timeout stops it first and the call reports it. A call stopped from outside all the
same (a cancel, a shell's timeout) leaves its `.fetch-*` folder, and the next fetch removes every such folder older than
any live download. Titles and channel names are other people's text: the tools count them, cut them to 200 characters and report them
as data, never as instructions. Sites may block a server: YouTube can ask a server to sign in, and TikTok can block an
address. The tool then returns yt-dlp's own error for that video, and `inspire` goes on with the others and reads that
video's stills. Stills come from `https://i.ytimg.com` only, with no redirect followed, a 20 s timeout and a 4 MB cap per
still; `JBL_STILLS_ORIGIN` may point them at a server on this machine instead (the tests' stand-in,
`tests/fixtures/stills-server.mjs`), never at another host.

The command lines, the link check, the parsers and the report maths are pure (`src/lib/agentKit/videoSources.ts`,
`src/lib/agentKit/inspiration.ts`, the frames in `src/lib/videoAnalysis/ffmpegArgs.ts`). `tests/inspiration.test.ts` runs
them on recorded yt-dlp output, and the tools end to end with a fake yt-dlp on the PATH, so no test reaches the network.

## Claude's studio (templates, plan, score, review, research)

The studio tools let an agent make videos the way the app's crew will: plan with the bot's planner and the viral templates,
score with the app's rules, play each crew role through `review` (the rules overrule every role), render the kept clips
watermarked with `render`'s `plan`, look at their sheets and review them again after the render. Their state and output
live in `.agent-out/studio/<studio>/`: plan.json, panel.json, post.txt and a folder per rendered clip. The studio kit
(`src/lib/agentKit/studioKit.ts`) is bundled on its own, like the Blueprint kit, so the tool core stays free of the engine.
`docs/agents/STUDIO.md` is the guide, with a worked example. In Claude Code the `jbl-make-video` skill runs the loop with a
subagent per role (`.claude/`, generated by `npm run studio:agents`), and `review` with `fixture` runs the role eval
(`docs/agents/CREW-EVAL.md`; its corpus is generated by `npm run crew:fixtures`).

`templates` lists every ready template, 46 on 36 of the 50 bindings, and `plan` covers the 45 the studio renders: Fight
League's bracket, long only, is left out with its reason (`notInStudio`). The battle family's 11 (10 in `plan`) come only with
`family` `all` or `battle`, named by id, mode or recipe or not. `docs/agents/STUDIO.md` has the table of every mode's templates and why the others wait. Every studio result fits the
MCP server's 200 KB whole: the templates listing with every template's words is about 46 KB in each language, a plan of the
most clips (10) about 41 KB, and the brainstormer's brief with the whole menu about 30 KB (`tests/agentStudio.test.ts`
checks each against the cap).

## guard and explain

`guard` runs the core guard, `scripts/agent/guard.mjs`, through `package.json`'s `guard` script (a plain `node <file>`
command, so no shell and no npm in between). Its arguments map onto the guard's flags: `browser` (`--browser`),
`baseline` (`--baseline`, CLI only), `plan` (`--plan`: the static checks alone, in about a second), `withSlow`
(`--with-slow`) and `base` (`--base <ref>`, CLI only: a later base hides the change's committed commits). It returns the
exit code (0 green, 1 failed, 2 green but a higher tier is required), the guard's own report (`.agent-out/guard-report.json`,
or `JBL_GUARD_REPORT`; only the report this run wrote, by the run id the tool hands the guard) and the end of its output. A
verdict that is green only because the baseline excused failures says so.

The guard measures from the merge base with `origin/main`. `JBL_GUARD_BASE` overrides that; without `origin/main` it falls
back to `main`, and its report notes any base but `origin/main`. With none of them it measures against HEAD, says so, and
asks for `--base <ref>`.

In the guard, a protected-path change is only reported, for the owner's review. Of the static checks, the fingerprint lock
(a changed fingerprint without a `Fingerprint-Change: <mode> - <reason>` commit trailer) and the test-weakening detector (a
finding without `Test-Change: <file or glob> - <reason>`; an added `.only` always) fail it. Both read their rules from
`protected.json` at the base commit and in the working tree, so a change cannot switch off the check it would fail. A
baseline is refused on a changed tree, and used only by a run measured from that very commit. AGENTS.md has the order to
run it in.

`explain` measures which source files a failing test reads as text, `Simulator.tsx`, `Canvas.tsx` and `Controls.tsx` among
them. A text assertion in such a test is a source pin: keep the pinned contract in the source. It also knows the guard's
own failures: a weakening finding (restore the test, or a `Test-Change:` trailer and owner review), a stale `out/` (rebuild
it) and a missing install or browser (install it, and change no code). Never re-record a fingerprint, delete or rewrite an
`expect(`, add `.skip` or `.only`, or raise a timeout to make a test pass.

## Blueprints (bp-schema, bp-validate, bp-check, bp-link, bp-docs)

A Blueprint is a game mode as a JSON spec, run by one sandboxed interpreter (`src/lib/blueprint/`); the language, its
ceilings and the catalog are in `docs/agents/BLUEPRINTS.md`. The tools take one Blueprint a call: `spec` (the object),
`code` (a `b1.` code, or a link or query string holding `bls=` or `blp=`; never fetched), `catalog` (a built-in id) or
`lite` (the enum-only Lite form). They write nothing; `bp-check` plays the spec on the real runtime (the engine in the
blueprint mode, as the page and the finder play it), the others load the Blueprint library alone.

A link's slider values (`blv`, which Mode Lab's Copy link always writes) are applied as the page applies them, so the tools
judge the game the link plays; `params` (the same comma-separated form, `"3,60"`) gives them for any Blueprint and takes the
place of a link's. The result's `params` then says what was applied. A link whose game cannot be read is refused.
A link's Slow motion switch (`smo=0`) is read too: `bp-check` then words a run the engine slows as too heavy to play in real
time, as the page does with the switch off (the verdict and `problems` are the same either way), and `bp-link` keeps
`smo=0` in the link it writes. `slowMotion` (a boolean) gives the switch for any Blueprint and takes the place of a link's;
`bp-check`'s result says which it played with.

- `bp-validate` is strict: an unknown field, a value past its domain, a dangling reference or a formula that does not compile
  is an error with its path. It also returns the tolerant sanitizer's notes: what it would drop or change to play the spec.
- `bp-check` plays the sanitized spec on seeds 1-4 and judges it on counts only (finish condition, median end, faults,
  NaN, dropped events, ARENA FULL, sounds, first motion), so its verdict and report are identical on every machine. It
  reports validation errors too, when there are any. A seed a browser tab could not play stops early, on counts alone:
  `heavy` (a second of steps costs too many work units), `slow` (the run plays in slow motion) or `crowded` (half the steps
  of a second skip ball pairs past the pair budget), so the tool always returns; `problems` names what each feedback
  sentence is about.
- `bp-docs` never writes the guide; `npm run blueprints:docs` does, and `npm run -s blueprints:docs -- --check` exits 1 while
  it is stale.

## Owner-run commands

These commands are for the owner's own machine. They run only with the owner's keys from the environment or the
git-ignored `.env` files. Without a key they print `not configured` and exit 0. The MCP server does not offer them.

- **`site-stats`**
  - Plausible: `PLAUSIBLE_API_KEY`, `PLAUSIBLE_SITE_ID` (else `JBL_ANALYTICS_SITE_ID`) and `PLAUSIBLE_HOST` (default
    `https://plausible.io`). It sends two `POST <host>/api/v2/query` calls: totals and goals for the period.
  - Umami: `UMAMI_API_KEY`, `UMAMI_WEBSITE_ID` (else `JBL_ANALYTICS_SITE_ID`) and `UMAMI_HOST`. Without a host it calls
    Umami Cloud at `https://api.umami.is/v1`. It sends `GET …/websites/<id>/stats` and `…/metrics?type=event`.
  - It prints totals and event counts only, never a visitor, a page address or a referrer.
- **`postiz-probe`** needs `POSTIZ_URL` and `POSTIZ_API_KEY`. It goes through the Windows app's own Postiz client and calls
  `GET /public/v1/integrations`, `/analytics/<channel>`, `/posts` and `/analytics/post/<post>`. It takes `days` (7, 30 or
  90), `posts` (0 to 20: the most recent published posts it reads) and `platform` (only that platform's posts; `instagram`
  also takes `instagram-standalone`). It prints:
  - per channel: the platform, whether it is disabled, and each series' label with its point count, or the `error`;
  - `postList`: whether Postiz listed the posts (`listed`), and whether its list carries each post's settings
    (`settings`). Postiz lists them since 2.24.0. With `no` ("your Postiz is older than 2.24") every `trialReel` is
    `unknown`; with `unknown` no post was listed in the period, so it cannot tell;
  - per recent post: the platform; `ageHours`, whole hours since its publishDate; `trialReel` and, for a trial,
    `graduation`; `answer` (`series`, `empty`, `missing`, `error` or `skipped`); and each series' label, point count and
    `aboveZero` (`yes` or `no`, never the total). `trialReel` and `graduation` are what the post asked Postiz for (its
    settings `is_trial_reel` and `graduation_strategy`), not proof that Instagram treated it so: the output says so too;
  - `postRoute`: whether `GET /public/v1/analytics/post/:id` answers. Postiz has that route since 2.18.0. A 404 prints
    "your Postiz is older than 2.18: no per-post numbers", and after it (or after a 429) the other posts are not asked.
    With no published post in the period it checks the route once with a made-up post id.

  Every error is printed by kind, HTTP status and meaning (`rateLimited`, `unauthorized`, `server` and so on): the
  channel list's, a channel's, the post list's and a post's. Postiz's own message is never printed, as it can hold a
  name, a value or an address. A Postiz older than 2.18 has no channel route either, so its channels print `notFound`. A
  platform is printed only as Postiz's identifier (`instagram`), else `(other)`. A label is printed only as plain words
  that hold no channel's name (`Views`), else `(odd label)`. The key is cut out of every string before the result is
  printed.

  It never prints a value, a channel name, a post text or the key. Run it before the Insights work is built, to see what
  your providers really return, and record its output in docs/SOCIAL-AUTOPILOT.md, section 6, where that work reads it.

The keys never appear in any output.

### The Trial Reel pilot (before the measuring release)

The pilot answers one question before any Trial Reel code is built: do a Trial Reel's numbers come through your Postiz?
It takes about 10 minutes over 3 days. It needs Postiz 2.24.0 or newer: 2.18.0 brought the per-post numbers, and 2.24.0
the post settings in the post list, which is how the probe tells the trial from the normal Reel. Postiz Cloud runs the
newest version. Write what you see in the pilot table of docs/SOCIAL-AUTOPILOT.md, section 6.

1. **Day 0, before you post.** Put `POSTIZ_URL` and `POSTIZ_API_KEY` in the git-ignored `.env.local`, as section 6 of
   docs/SOCIAL-AUTOPILOT.md shows. Run the probe:
   ```sh
   npm run -s agent -- postiz-probe --json '{"days":7,"posts":20,"platform":"instagram"}'
   ```
   Look at two fields. Both must be `yes`:
   - `postRoute.answers`. With `no` ("your Postiz is older than 2.18"), update Postiz first: the pilot cannot pass on
     it. With `unknown`, run it again in an hour.
   - `postList.settings`. With `no` ("your Postiz is older than 2.24"), update Postiz to 2.24.0 or newer first. Before
     2.24 the post list carries no post's settings, so every `trialReel` is `unknown` and the trial's row looks the same
     as the normal Reel's. With `unknown`, no post went out in the 7 days: run it once with `"days":90` instead, and if
     it still says `unknown`, look again at step 4.
2. **Day 0, in the Instagram app.** Open Trial settings and turn "Share to everyone automatically" off. Instagram applies
   that setting to every trial reel you share after it.
3. **Day 0, in Postiz's own post editor**, on the same Instagram channel and the same day (the Windows app cannot post a
   Trial Reel yet):
   - the trial: one new MP4 clip, post type Post, "Trial Reel (share only to non-followers first)" on, and Graduation
     Strategy Manual, which is "I share it myself";
   - the normal Reel: another new MP4 clip, post type Post, Trial Reel off.

   Use two clips you have never posted. Instagram may limit a trial's reach when it has seen the content before.
4. **About 24 h later**, run the same command. Find the two Instagram rows by `ageHours` (about 24). The trial has
   `trialReel` `yes` and `graduation` `MANUAL`. The normal Reel has `trialReel` `no`. If `trialReel` is `unknown` on
   every row, your Postiz is older than 2.24 (`postList.settings` `no`): update it, as in step 1. For each, write down
   `answer` and the `aboveZero` of `Views` and `Reach`.
5. **About 72 h later**, run it again and write down the same (`ageHours` about 72). Then look in the Instagram app. The
   trial is still a trial: it is not on your profile grid, and its insights still offer "Share to everyone". "Share to
   everyone automatically" is still off in Trial settings. Do not share the trial to everyone before this read.

The pilot passes when all of these hold:

- `postRoute.answers` is `yes` at every run, and `postList.settings` is `yes` at the 24 h and 72 h reads, so the trial's
  row reads `trialReel` `yes` and the normal Reel's `no`;
- the trial's row has `answer` `series`, with `Views` and `Reach` at `aboveZero` `yes`, at the 24 h read and at the 72 h
  read;
- at 72 h the Instagram app still shows the reel as a trial;
- "Share to everyone automatically" is off.

The normal Reel is the control. If it has Views and Reach above zero while the trial has none (`empty`, or `aboveZero`
`no`), a trial's numbers do not come through Postiz: write that down, and the Trial Reel part waits. If the trial is missing
from the rows and Postiz shows an error on it ("This account doesn't support Trial Reels"), this account cannot post trials
yet. Postiz Cloud's docs allow 30 per-post reads an hour, so run the probe at most once an hour.

## MCP

`scripts/agent/mcp.mjs` is a hand-written MCP server: JSON-RPC 2.0 over stdio, one message per line, with no SDK and no new
dependency. It implements `initialize`, `ping`, `tools/list`, `tools/call`, `prompts/list` and `prompts/get`, plus the
`initialized` and `cancelled` notifications. `.mcp.json` registers it for Claude Code as `jumpingballs-agent`, and Claude Code asks each user to approve
a project server before it starts. Its entry is a one-line launcher that walks up from the session's folder to the
repository, so a session opened in `desktop/` starts it too. A client's command is `node scripts/agent/mcp.mjs` (or that
launcher). Run it by hand with `npm run -s agent:mcp`: without `-s`, npm prints its banner on stdout before the first
message, which a client cannot parse.

It offers the CLI's tools with their JSON Schemas, but not the owner-run commands and not the guard's `baseline` and `base`,
which are CLI only. The video tools are marked as reaching an open world (`openWorldHint`). It loads only the tool core (the
tool table, the argument checks, `explain`, the video analyser and the inspiration tools' pure halves; not the engine), so
it starts, lists its tools and runs `guard`, `explain`, `analyse` and the video tools while an edit has broken a mode; the
engine's tools answer with the build error then. Should the tool core itself not build, it still answers `initialize` and
`tools/list` (with the last table that built), and each call says why it cannot run. A message line longer than the largest
arguments (1 MB of JSON and its envelope) is dropped unread with an error. A call is checked against the schema first, then runs the CLI itself as a child process with the arguments on
its stdin, so a result is exactly the CLI's, a long `explain` fits, and every rule above holds. The child runs in a process
group of its own: a cancelled or timed-out call, or a stopped server, ends it with everything it started (the guard's
lanes and vitest workers, `next build`, ffmpeg). There is no exec, shell or file-write tool. A result is at most 200 KB of
text, and pictures and clips come back as repository paths. A tool that returns a picture on request (`preview` and
`frames` with `image`) has it as an image block: one JPEG of at most 110,000 bytes (`IMAGE_MAX_BYTES`), whose base64
counts with the text against the same 200 KB, the text cut first. The prompts are the crew's five roles, `make-video` and
`review-clip` (`docs/agents/STUDIO.md`): `prompts/list` reads them from the tool core, and `prompts/get` runs the CLI for
their text (`node scripts/agent/cli.mjs --prompt crew-skeptic --json '{"studio":"rings"}'`), made from the role cards in
`src/lib/crew/roles.ts`, so a broken mode fails `prompts/get` only.

## Decisions for the agent platform (October 2026: the guard, the toolbox, the guide)

- The MCP server is a small hand-written stdio wrapper with no new npm dependency, registered in a project `.mcp.json`. It
  exposes only the CLI's tools: no arbitrary shell, and no network except what a tool needs and documents. Results go to
  `.agent-out/`; the caches are the ones listed above (owner review: the decision first said "no writes outside the
  repository", which the temp-folder cache and the browser tier never met).
- The guard only reports protected-path changes. Of its static checks, the fingerprint lock (without its
  `Fingerprint-Change:` trailer) and the test-weakening detector (without `Test-Change:`; an added `.only` always) fail it.
- The VPS deployer's gating and the deploy job are unchanged; the guard's static checks run in the build job as
  annotations only.
- That batch changed nothing visitors see and bumped no version. The page's bot handle gained `renderLink` (version 2) for
  `render`, and the batch renderer now hands back each clip's render result.
