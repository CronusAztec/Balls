# Virality playbook: what makes the simulation accounts go viral

This is the research behind the **Viral video bot** (`scripts/viral-bot.mjs`, the Bot section of the simulator and
`src/lib/bot/playbook.ts`). It was compiled on 29 September 2026 from the public Instagram profiles and reel pages of
three accounts the owner asked us to study, two creator playbooks and two 2026 guides to the Instagram Reels ranking
signals. Claims are marked **[observed]** (seen on the accounts), **[sourced]** (stated by a guide, with the source) or
**[inferred]** (our reading; treat as a hypothesis to test).

Words and looks quoted from our own clips below (a banner in capitals, neon and glow) are the record of what was watched at the
time. Since the redesign the canvas writes its words in sentence case (Glass cleared, Time's up) and a clip's own look is flat.

## 1. The three accounts

| Account | Size (Sept 2026) | Format | What their hits look like |
|---|---|---|---|
| **project.jdm** | 381K followers, 716 posts, bio "I do math to take the edge off", link to full animations | polyrhythms and DVD-style bouncing shapes, pendulum waves, collision playgrounds, double pendulum harps, square races and battle royales; series with names ("Rhythm Theory", "DVD Rhythms", "Pocket Changes") and 10-minute YouTube versions | pendulum waves ("Another way to think about a pendulum wave", 84K likes; "a good ol' pendulum wave for your Friday", 95K likes) and a **"bouncing square deathmatch featuring 2 new contestants"** with 1,099 comments: recurring contestants make people root and argue **[observed]** |
| **the character-ball account** | 17.5K followers, 26 posts, bio "[the character] always escapes. Freedom lasts about 4 seconds. New struggles daily" | one character ball with a face, a new obstacle every day (glass, multipliers, conveyors, vortex, bullseye, splat barriers, moving exits), ASMR piano notes | the character and the daily "struggle" turn physics clips into a serial; the promise in the bio (always escapes, freedom lasts 4 seconds) is the hook and the payoff **[observed]** |
| **oddplayground** | 15K followers, 389 posts, bio "Tiny random simulations. Seeds, rules, chaos." | numbered balls in a ring cutting each other's "web" strings (Web Dominion / string battles), rainbow "it doubles every time" layer breakers, pong-wars territory battles with Vortex and Bomber powers, maze escapes; neon on black, a "FLASHING LIGHTS / THE END GETS INTENSE" badge, deadpan absurdist captions | two pinned hits carry the account: the string battle (347K likes, 10K comments) and "It starts tiny and gets out of control" (137K likes, 355 comments); most other reels sit at 60 to 300 likes **[observed]** |

Patterns that repeat across all three **[observed]**:

- **A rule you understand in one second.** Every clip states its rule in the first frames, either in the picture (numbered balls, a stack of layers, a maze) or as a text pill ("Each hit x2 the power", "new sound every level", "PICK A SIDE").
- **A countdown you can feel.** Lives on the balls, layers left, a percentage bar, a timer, rings left. The viewer always knows how close the payoff is.
- **Sound as the second hook.** Bounces play notes; the pitch rises with progress ("new sound every level"); project.jdm frames the whole thing as music theory.
- **The ending is the comment engine.** oddplayground regularly cuts before the result; the top comments are "why'd you not show the winner", "who won, white or blue?" and answer requests. project.jdm's deathmatch with named contestants drew 1,099 comments. Unresolved or contested endings drive replies and re-watches **[inferred from the comments]**.
- **Series and characters over one-offs.** Named series (Rhythm Theory #2), recurring contestants, a character with a bio-level promise (the character ball), daily variations of one mechanic.
- **Cadence.** oddplayground posted about one reel a day in late September 2026 (twelve reels between 22 and 28 September); the character-ball account promises "new struggles daily".
- **Vertical, neon on black, one arena centred**, with the top-left reserved for a warning or sound badge and nothing important in the bottom fifth where the platform UI sits.
- **Virality is hit-driven.** On oddplayground two reels out of 389 hold almost all the likes. The strategy that works is volume plus variation of one recognisable format, so that the occasional hit lands on a profile full of similar clips to binge **[inferred]**.

## 2. What the platform rewards in 2026

Corrected on 30 December 2026: every line marked **[corrected 30 December 2026]** was checked against the source it links to,
opened that day. The page `/tiktok-ball-videos` says the same in short, with its list in `src/content/guideSources.ts`.

From creatorflow.so's "Instagram Algorithm 2026" (February 2026, updated September 2026) and clixie.ai's "4 ranking
signals" (June 2026). Where the two disagree both readings are given.

- **The three signals Instagram named** (Adam Mosseri, January 2025): **watch time**, **sends per reach** (DM shares) and **likes per reach**. Sends matter slightly more for viewers who do not follow you, likes slightly more for followers **[sourced: creatorflow]**. clixie.ai ranks DM shares above everything with watch-time-to-length ratio second **[sourced: clixie]**.
- **Watch time, not completion rate**, is the signal Instagram named; rewatches count through average watch time. TikTok names finishing and skipping among the actions it predicts ([recommendation system](https://www.tiktok.com/safety/en/policies-and-engagement/recommendation-system), undated), and YouTube names the share of viewers who chose to view, the average view duration and the average percentage viewed ([Shorts tips](https://support.google.com/youtube/answer/11914225?hl=en&co=YOUTUBE._YTVideoType%3Dshorts), undated) **[corrected 30 December 2026]**. Instagram publishes no 3-second cutoff but advises a strong hook in the first 3 seconds and watching View Rate, the share who go on after them ([26 February 2025](https://creators.instagram.com/blog/helping-creators-of-all-sizes-break-through)). Rules of thumb only: keep most viewers past 3 seconds, completion above 50 percent **[sourced: creatorflow, marked as rule of thumb]**.
- **Length: no best number is known [corrected 30 December 2026].** Earlier editions said 15 to 30 seconds "usually completes best"; that came from a guide with no data. What the counts say: in 2.7 million reels of January to August 2026, every length under 90 seconds stayed within about 3% of the account's own usual reach, 90 to 179 seconds was 7.4% above it and 180 seconds or more 49.3% below ([Buffer, 12 November 2026](https://buffer.com/resources/instagram-reels-length/)); reels over 3 minutes are not recommended to new audiences. In 916,086 Shorts, 46 to 60 seconds became big successes 15% more often than 21 to 30 seconds, and on channels under 10,000 subscribers 10 seconds or less did 35% more often ([1of10, updated 27 December 2026](https://1of10.com/research/youtube-shorts-length)). These are associations, not causes. YouTube's own advice is the length the content needs ([performance FAQ](https://support.google.com/youtube/answer/141805?hl=en), undated). Net: keep a clip as long as its idea needs, end it inside the clip, stay under 3 minutes.
- **A Short over one minute with a copyright claim is blocked** everywhere until the claim is resolved ([YouTube Help](https://support.google.com/youtube/answer/15424877?hl=en), undated): keep third-party songs out of the long cut **[added 30 December 2026]**.
- **Sound off by default.** The first 3 seconds must work silent: a text overlay and a visual hook **[sourced: clixie]**.
- **Originality and quality.** Instagram announced on [30 April 2024](https://creators.instagram.com/blog/recommendations-and-originality) that it removes accounts that mostly repost others' reels from recommendations, and extended the rule to photos and carousels on [30 April 2026](https://creators.instagram.com/blog/rewarding-original-creators-on-instagram); an account becomes eligible again when a significant share of its posts of the last 30 days is original. Content you designed counts as original; a border, a watermark or subtitles on someone else's clip does not make it so. Another app's watermark "may be impacting" a reel's reach ([FAQ](https://creators.instagram.com/faq), undated). YouTube's rule on interchangeable videos is about money, not reach: such channels may not monetize ([monetization policies](https://support.google.com/youtube/answer/1311392?hl=en), undated) **[corrected 30 December 2026]**.
- **Captions are search data** (since August 2026): natural keywords beat hashtag stuffing **[sourced: creatorflow, clixie]**. **Five hashtags at most**, not 5 to 10: Instagram began limiting captions to five in December 2025 ([Social Media Today, 18 December 2025](https://www.socialmediatoday.com/news/instagram-implements-new-limits-on-hashtag-use/808309/)) and TikTok's app has done so since mid-2025, later ones showing as plain text ([Buffer, 1 December 2026](https://buffer.com/resources/tiktok-hashtags-data/)) **[corrected 30 December 2026]**.
- **No first-hour window [corrected 30 December 2026].** Creators treat the first 30 to 60 minutes as decisive, but Instagram's [FAQ](https://creators.instagram.com/faq) (undated) answers "No" to whether reactions in the first 30 minutes rank a post higher, and suggests replying to comments within the first 7 days. Specific questions in the caption are said to outperform "what do you think?" **[sourced: creatorflow, clixie, no data]**.
- **Trial Reels** show a clip to non-followers first and can auto-share after 72 hours: use them to A/B hooks **[sourced: creatorflow]**.
- **Posting frequency: no daily quota [corrected 30 December 2026].** YouTube found growth in views not correlated with the time between uploads, but the same page lists "uploading less frequently than usual" among the most common reasons for a drop in recommendation traffic ([performance FAQ](https://support.google.com/youtube/answer/141805?hl=en), undated). Instagram says creators who grow post 10 or more reels a month on average, "just one factor of many" ([FAQ](https://creators.instagram.com/faq), undated), and advises posting regularly ([26 February 2025](https://creators.instagram.com/blog/helping-creators-of-all-sizes-break-through)). A Buffer study on Instagram, read only through creatorflow, linked 3 to 5 feed posts a week with faster follower growth than 1 to 2. "1 to 3 videos a day" (ballsimulator.com) has no source.

## 3. The recipe the bot follows

Ordered by how strongly the sources and the observations agree.

1. **Motion in frame one.** The ball is already moving toward its first impact; no slow build-up. The first impact happens inside the first second.
2. **A one-line rule on screen** for the silent viewer ("Every hit doubles the power", "4 lives each. Cut a string, cost a life", "Which colour takes the board?"), shown for the first 2 to 3 seconds and kept out of the bottom fifth and the right edge.
3. **A visible countdown to the payoff**: lives, layers left, walls left, a percentage bar or a timer.
4. **One payoff someone would send to a friend**: an escape, a shatter, a screen filled with balls, a last survivor, a board flipped by one bounce. Planned with the seed finder so it lands in the last 10 to 20 percent of the clip.
5. **Two endings, used deliberately**: resolved (payoff shown, clean loop back to frame one) for shares and re-watches, or cut-before-the-result (the "who won?" ending) for comments. The bot alternates and labels each clip so results can be compared.
6. **A note per bounce**, piano or xylophone by default, pitch rising with progress; a whoosh or fanfare on the payoff; no third-party audio.
7. **Length buckets per platform**: short 8 to 15 s, standard 15 to 30 s, long 60 to 90 s; the standard bucket is the default for Reels. The buckets are our working sizes, not a measured best (§2, 30 December 2026).
8. **Format**: 1080 by 1920, 60 fps, sharp, no watermark other than the site's own small one, action inside the safe zones.
9. **One look, one arena**, the badge top-left. Neon on black with glow and trails is what the three accounts of §1 used; no study shows that it, or any other colour, brings views (30 December 2026). The house look for planned clips is flat: bone walls and one vermilion ball on near-black, no glow.
10. **A specific question in the caption** ("Blue or white?", "How many hits until it breaks through?"), at most five niche hashtags (Instagram and TikTok take no more, 30 December 2026), natural keywords ("bouncing ball", "physics simulation", "satisfying").
11. **Series, not one-offs**: the bot rotates families (escape, rhythm, battle) day by day, keeps recurring team names and colours, and numbers the episodes.
12. **Cadence and timing**: as many clips as stay different from each other, at a pace the account can keep; no source supports a daily quota or a first-hour deadline (§2, 30 December 2026). Post when the audience is online, reply within the week; Trial Reels for new hooks.

**Beats from a video.** A recipe can run on a real song's beat instead of a fixed BPM: import the video or audio in the Sound section's *Beats from a video* block (or load a project file that carries it) and pick the **Media** source, or place the beats by hand (**Manual**, URL `bm`). Every rhythm feature then follows that grid, **On beat** (URL `onbeat`) lands the ring modes' wall hits on it, and the export carries the song as its music bed – so the bot's "a note per bounce" rule (6) can become "a hit on every beat" of a trending sound. The grid is part of the run, so the finder searches with it and reports how many beats a found seed covers **[inferred: that on-beat hits raise watch time is a hypothesis to test]**.

## 4. What we do not know

- No source has data on payoff timing, on-screen counters or comment-bait wording; those rules are observations of the three accounts, not measurements.
- The guides and the counts disagree on the best length, and the guides on whether DM shares outrank watch time.
- No study found (30 December 2026) looked at ball physics clips, and none measured what a counter, a loop, a colour, a near miss or a small watermark like ours does to their views. No platform publishes the weight of a signal.
- Chance is large: 1% of the Shorts of 70,000 channels drew 63% of their Shorts views ([arXiv, 1 March 2024](https://arxiv.org/abs/2403.00454)), so one clip that does well or badly proves little.
- The ballsimulator.com figures ("70 percent completion", "sound is 50 percent of virality", "1 to 3 videos a day") are marketing claims without sources.
- Nothing here replaces measurement: track average watch time, sends per reach, saves and comments per clip in Instagram Insights, and let the bot's recipe scores be corrected by what actually performs.

## 5. How the bot applies it, and what building it taught us

The bot (README, "Viral video bot") turns §3 into 19 recipes in three series that rotate day by day: **escape** (ring escape,
Pip escapes, grow until it fills, clone per pass, multipliers board, power layers), **rhythm** (pendulum wave, polyrhythm, drop
symphony, glass smash) and **battle** (string battle, territory, battle royale, square race, maze race, and the Fight League
duel, upset, bracket and boss rush). Every clip gets the
rule as a caption for the first 2–3 s, a countdown, a payoff planned with the seed finder, a note per bounce, neon on black, a
series label and a recurring cast, and a 0–100 score against the checklist below. The weights are ours, not measured:

| Checklist item | Points | §3 step |
| --- | --- | --- |
| Motion in the first second (first impact ≤ 1 s) | 10 | 1 |
| Hook on screen from 0 s for 2–3 s, inside the safe zone | 15 | 2 |
| A visible countdown (caption or the mode's HUD) | 10 | 3 |
| Payoff at 80–90 % of the clip (resolved) or 0.5–1 s after the cut | 20 | 4, 5 |
| Length inside the bucket, a bucket that suits the platform | 10 | 7 |
| Sound: a melody (or the mode's note ladder) on a scale, piano / xylophone | 10 | 6 |
| Ending: a tight loop after the payoff, or a closing question on a cut | 10 | 5 |
| Series: label, episode, recurring cast | 10 | 11 |
| Look: neon on black, glow, trails | 5 | 9 |

What the simulator taught us while building it **[observed in our own planner runs, not on Instagram]**:

- **A run that ends on its own ends right after its payoff.** Classic finishes about a second after the escape, Power Layers
  1.8 s after the ball breaks free, Ball Drop a second after the last ball settles. On a 15–30 s clip that puts the payoff at
  85–94 %; on a 60–90 s clip at 95–97 %. The bot accepts up to 97 % and the score marks anything past 90 % down; endless formats
  (pendulum wave, polyrhythm, grow, clone) are cut at exactly 85 %.
- **Battles are short.** String battles, battle royales and capture the flag are over in 10–30 s and then hold a 3 s winner
  banner, so they cannot fill a 60–90 s TikTok cut or an 8–15 s short one; the bot plays them in the standard bucket. The long
  bucket goes to pendulum waves, polyrhythms, clone loops, power layers, slow ring escapes, long glass runs, races and territory.
- **A race's 3-2-1-GO breaks rule 1.** The square race's gate opens at 1.8 s; the score flags it ("first impact at 1.8 s").
- **Growth varies by seed.** At two clones per escape Multiply takes 20–90 s to put 60 balls on screen; at four, most seeds fill
  it in 15–25 s. The planner measures the fill per seed instead of guessing.
- **The safe zone is a width limit.** A caption centred in a 1080×1920 frame stays out of the right 12 % only while it is at
  most 76 % of the frame wide; the bot splits the hook into one-line pills of at most ~68 % of the width (a conservative text
  estimate), and everything it places stays inside the centred square, above the bottom fifth.
- **Posting needs a public MP4.** The Instagram Graph API publishes a Reel in two steps (a `REELS` container from a public video
  URL, then `media_publish` once its `status_code` is `FINISHED`) and takes MP4 (H.264 + AAC). A Chromium without H.264 + AAC
  encoders exports WebM – Playwright's Chromium on Linux has neither, and Google Chrome on Linux has no AAC encoder – so the
  CLI converts every WebM clip to MP4 with ffmpeg before anything is uploaded (the daily job installs it) and never posts a WebM.
- **The race is won at the line, not on the podium.** The square race names its winner – callout, fanfare, "wins!" badge – the
  moment the first racer crosses; the podium comes 5–10 s later. The bot times the payoff (and a cliffhanger's cut) at that
  first crossing and cuts a resolved race at 85 % instead of waiting for the podium.
- **Say the rule the clip plays by.** Power Layers only reaches a long clip with a slower sequence than doubling (Fibonacci,
  +1 per hit); the hook names the sequence the clip really uses, and #itdoubles is only added when it doubles.
- **Arena games own the top of the square.** Battle royale and capture the flag draw their scoreboard band ("7 LEFT", the
  score and the clock) where the Top Text goes, so their series label is the Bottom Text and the captions start below the band.
- **Posting times are placeholders.** The slots (Reels 12:00 / 18:00 / 21:00, TikTok 13:00 / 19:00 / 22:00, Shorts 12:00 /
  17:00 / 20:00 local) are the usual lunch / after-work / evening windows **[inferred]**; replace them with the hours your own
  Insights show.

- **A fight is paced, not waited for.** Fight League duels are over in 11–20 s at 100 HP; the fight recipes set the HP so the
  KO lands where the clip wants it (about 18 s of fighting per 100 HP, the divisions' median), cut a duel's winner card at
  85 % instead of holding it, and play the shows (an 8-bracket, a boss rush) with short bouts and cards so a whole bracket fits
  a 60–90 s clip. The series label is the matchup itself with its running episode ("Thor vs Loki #3").

Next: feed each clip's average watch time, sends per reach, saves and first-hour comments back into the checklist weights, and
compare the resolved and cliffhanger clips the bot alternates, and the Simple look against the bot look, template by template
(below).

### The Simple score and the clarity gates

The AI studio's crew (`src/lib/crew/`) checks every clip with plain rules before any model looks at it, and a model may fix or
drop a clip that fails a rule, never keep it.

**The Simple score** (0–100, `simplicity.ts`) measures "simple, not a lot of distractions" from the settings and the caption
timeline. It is 100 minus:

- text on screen at once (a caption group, the Top or Bottom Text, a HUD's words, a name label, a cut's hook pill or address
  line): 2 messages cost 5, 3 cost 15, 4 or more cost 30;
- 20 × the share of the clip above 15 % with 2 or more messages on screen;
- 6 for every persistent message (on screen for more than 80 % of the clip) after the first;
- a hook over 7 words (2 a word, at most 10) or over 2 lines (5);
- a message said twice: an AI hook that is not the drawn one 10, a cut's hook pill that is not the clip's hook 6, a payoff line
  the hook already says 3, a countdown caption beside a HUD that counts down 5;
- effects: wall glow 2, thick trails 3, a colour-cycling trail 3, rainbow walls 4, a rainbow ball 3, a reactive background 5,
  shake up to 5, the cinematic camera 3, confetti bursts 2, a confetti wall break 2 (the wall effects only in ring modes);
- 5 for each mode HUD or badge the clip does not keep (the HUD that counts down is kept when it is the countdown);
- after a render: 5 for motion above twice the most viewed median, 5 for no motion by 1.5 s;
- a text over the action: 2 a second a text hides the run's moving balls for 1 s or more longer than it would at the other
  edge of the square (the top or the bottom), 10 at most. It reads the run itself (where its balls move, every half second),
  so a plan with no run is not charged.

80 or more is Simple, 60–79 a bit busy, below 60 busy. The watermark badge is not counted.

**The clarity gates** (`clarity.ts`):

| Gate | Passes when |
| --- | --- |
| G1 motion early | The first impact comes within 1 s (after a render: the measured first impact, the first motion or the first sound, within 1.5 s). |
| G2 payoff lands | The payoff comes at 60–97 % with at least 0.8 s shown after it, or the cut comes 0–3 s before it with a question at the end. A shown payoff happens in the run: a sound there where the clip promises one (a beat, or words that name a chord), the mode's own chord where the words name one, no chord as large after a hook that promises one, and never silence with the balls at a quarter of their usual motion or less (on a beat, never only a few lone notes, fewer than the run's usual moment plays). A clip that ends without words never ends on more than 1.5 s of silence over still balls. |
| G3 one idea | One mode since the plan, one hook, one ending (the payoff's words or a closing question, never both). |
| G4 words match the picture | The drawn hook is the clip's hook, its numbers are the clip's, a named winner is the run's, the run shows the claim, a bar or a timer of the clip's seconds stays on screen to within 1 s of its end, and the payoff's words leave before the run undoes what they name (Colour Sort's remix). |
| G5 readable | Every text is in the safe zone, 2 lines at most, 7 words at most in the hook, 1.2 s a line, nothing over a scoreboard band, and no text over a mode's own banner while it shows (Glass's "STAGE 2" as each floor begins). |
| G6 not too busy | Simple is 60 or more. |
| G7 length fits | The length is in a bucket the platform takes. |
| G8 rendered | At most 2 % lagged frames, and the watermark on every free clip, drawing an address a viewer can open (never localhost). |

**Today's bot clips are busy** **[observed in our own planner: 19 recipes × 3 platforms × 4 plan seeds, 228 plans, the bot's
look]**. Their median Simple is 44 (15–56), while their median checklist score is 100.

- Every clip stacks the hook, the countdown and the series label in its first seconds and keeps two messages on screen for the
  whole clip.
- Every clip has the colour trail and the cinematic camera. The ring modes add wall glow, shake and the confetti wall break.
- 74 plans fail G5, 60 of them with a hook of more than 7 words: 12 each of Grow until it fills, Power Layers, String Battle,
  Territory and Fight League's boss rush. 12 fail G1 (the square race's 3-2-1). 7 fail G7.
- 7 fail G2. 4 show their payoff for 0.5 s only, at 97 % of the clip. In 1 cliffhanger the seed search never found the
  escape, 1 Grow clip never fills, and 1 cliffhanger race shows its finish 2.7 s before the cut instead of just after it.
- 2 fail G4: their seed search found no seed, so the run never shows the escape or the fill.

| Recipe | Simple (median) | Simple (range) | Checklist (median) |
| --- | --- | --- | --- |
| ring-escape | 47 | 47–47 | 98 |
| pip-escape | 26 | 26–26 | 98 |
| grow-fill | 40 | 40–40 | 100 |
| clone-per-pass | 44 | 44–44 | 100 |
| multipliers-board | 30 | 30–30 | 100 |
| power-layers | 26 | 26–28 | 100 |
| pendulum-wave | 56 | 56–56 | 100 |
| polyrhythm | 30 | 30–30 | 100 |
| drop-symphony | 56 | 56–56 | 100 |
| glass-smash | 24 | 24–24 | 100 |
| string-battle | 52 | 52–52 | 100 |
| territory | 28 | 28–28 | 100 |
| battle-royale | 56 | 56–56 | 100 |
| square-race | 25 | 25–25 | 95 |
| maze-race | 15 | 15–15 | 99 |
| fight-duel | 51 | 51–51 | 100 |
| fight-upset | 51 | 51–51 | 100 |
| fight-bracket | 51 | 51–51 | 94 |
| fight-boss | 49 | 47–49 | 100 |

These are the plans' own scores: settings and captions. Read with its run (where its balls move, half a second at a time),
the bot look also pays for its texts over the action, which all sit at the top of the square: 78 of the 228 plans, most of
all Grow until it fills, Clone per pass, Pendulum Wave, Ball Drop, Polyrhythm, Territory and the maze race. The median then
drops to 35 (8–56). The Simple look puts each text at the edge its run leaves clear and owes none of it.

The Simple look (below) is measured against this baseline.

**The cinematic camera is not only a look** **[observed in our own planner runs]**. Its slow motion changes the physics steps,
so turning `cinematicEnabled` off changes the run in 12 modes: Classic, Accumulation, Multiply, Shatter, Color Match, Ball Drop,
Multipliers, String Battle, Maze, Conveyor, Fight League and Land Claim. A seed found with the camera on plays differently with it
off, so a calmer look must keep it or plan its seeds with it off. Every other look setting the Simple score reads leaves the run
alone.

### The viral templates and the Simple look

The templates (`src/lib/bot/templates.ts`) bind every mode to one of ten formats: get out, smash, fill, count, who wins, aim,
line up, on the beat, reveal and Mode Lab game. A format promises one thing the run must visibly do, its claim, which the crew
checks (G4).

- **Ready now:** 36 modes as 46 templates. 14 of the 16 modes a recipe plays give 19 of them: Classic and Portal also have a
  Gerald variant, and Fight League has the duel, the upset, the bracket and, since AI studio step 6, the boss rush. A template
  plans its recipe pinned to its own mode.
  Gerald's Portal escape takes the standard length only: in the short one, Shorts' own, its seed search found no escape in time
  on about half the plans. Five modes without a recipe play their own settings (AI studio step 3): Shatter, Color Match, Target,
  Brick Smash and Perfect Fit, a trial tier each; Perfect Fit's was hidden again in the first review round (below). Classic adds a variant of its own settings, one ring with one gap
  ("Classic · Get out · One ring"). Six more do since AI studio step 4: the conveyor, the Maze, Territory, Land Claim, Bullseye
  and Bouncing Shapes. Two more since step 4b: the Journey and Spiral Glass, each with a setting that switches its own overlay
  off. Nine more since step 5: Chord Stars, Focus Shot, Spinning Hoops, Bouncing Orbs, Colour Sort and the Double Pendulum Harp
  line up, and Beat Machines, Collision Playground and Wave Tank play on the beat. Ball Drop's template was ready again in
  step 5, its rain looped. The first review round hid Beat Machines', the Wave Tank's and Ball Drop's again, as nothing at their
  payoff stands out from the run before it, and timed Collision Playground's by its anti-collision drop (below). Two more since step 6: the Drawing Machine reveals its flower, and the Mode Lab plays four of its
  six built-in games, a template each (five until the second review round hid Tier Climb's: its hook had no clear edge, below). Their numbers are in the tables of steps 3, 4, 4b, 5 and 6 and the first review round
  below, and the whole table's counts and medians per format after them.
- **Hidden for now:** the other 13 modes are bound but wait, each with its reason. Eleven sit in the experimental table
  (`EXPERIMENTAL`), which a test lets only shrink: a binding leaves it when its plans pass, and joins it only by a deliberate
  edit of the test's pinned list, with what was measured. Each was planned and measured and stays with the reason found: Paint
  in step 3, Merge Ring and Paddle Keep-Up in step 4, Beat Drop, Beat Runner and the Sound Vortex in step 5, Lines and Circle
  Illusion in step 6, and Perfect Fit, Beat Machines and the Wave Tank, ready before, in the first review round (below). The
  other two are recipes' bindings whose one variant is hidden: the square race and, since the first review round, Ball Drop
  (below). The Journey and Spiral Glass, hidden in step 3, left the table in step 4b, and the Drawing Machine
  and the Mode Lab in step 6. The payoff timing of every binding is in place
  (`src/lib/bot/outcomeStrategy.ts`). The **outcome** strategy asks the seed finder for the
  binding's outcome around the payoff target, such as Shatter's first escape, and reads the moment off the finder's own run
  of the seed. The **atEnd** strategy puts the payoff in the clip's last 1.5 s, for a run that loops. Its clips end resolved,
  in the short and standard lengths. A binding's own settings switch on the option its outcome needs, such as the chaos fan
  for the Double Pendulum's split. The finder searches six outcomes over settings, not seeds: Chord Stars, Focus Shot, Beat
  Machines, the vortex's ring waves, Brick Smash and Perfect Fit. Each of the six plans from a run of its own instead: the
  template's settings draw what the finder would search (a star set, a transit, a phrase, a wave interval), and the planner
  plays the seed's run with them and reads the moment off it, such as the last brick of the picture or the last piece landed
  (`OWN_RUN_MOMENTS`). Fight League's boss rush was hidden until step 6: its recipe's hook names the boss and the division in
  one clause of 8–9 words, more than the 7 G5 allows, so its template now draws its format's own (below). The square race is
  hidden: its 3-2-1-GO opens the gate at 1.8 s, so no plan passes G1, and no setting skips the count (step 4 tried 96
  seeds, 8 for each of its 12 plans: the gate opened at 1.8 s on every one). Ball Drop's was hidden until step 5 and is
  again since the first review round. Its run fades out: its last note is one faint tick over a board at rest, then silence
  until a SETTLED! banner the recorder shows for 0.5 s, so no plan timed by that note lands (G2). Its template of step 5 loops
  the rain, whose end plays what the whole rain did, so nothing stands out at its payoff (G2, the first review round, below).
  A template that fails a gate on every plan is hidden with its reason, never kept by an exception. A binding is ready only
  while one of its templates is, so the race's and Ball Drop's bindings are not ready either, though each wraps a recipe.
- **Unchanged:** the templates sit beside the recipes, so the daily rotation, its pinned days, the bot's own plans and every
  fingerprint stay as they were.
- **Words:** a template that wraps a recipe speaks with the recipe's words. The 32 bindings without one speak with their format's, written
  once per format in English, Polish and Spanish (`ViralBot.formats` in messages/*.json, read by `src/lib/bot/copy.ts`): a
  name, three hooks to pick from, a hook for a clip cut before its payoff, the payoff's words, the closing question and the
  post's question. `{thing}` is the mode's own noun ("the ball", "the orbs", "Gerald": `ViralBot.things`). In Polish and
  Spanish the formats put it where nothing has to agree with it ("Piłka w pułapce. Uda się wyjść?", "¿Hay salida para la
  pelota?"), so one hook reads right on every mode. A test fills every hook with every noun of its format, in each language:
  at most 7 words on 2 lines, broken at its clause, at most 42 characters in English and 52 in Polish and Spanish. A number
  the planner cannot fill yet (a count format's "{count}!") leaves the text out, never a brace. A template is named "{Mode
  name} · {Format name}" ("Shatter · Get out"). A binding's further variant adds its recipe's name ("Classic · Get out ·
  Gerald escapes"), or without a recipe its own (`ViralBot.variants`: "Classic · Get out · One ring", and since step 6 a Mode
  Lab game's name: "Mode Lab · Lab game · Ring Breaker"). Since step 2's first review round every Mode Lab game is named by
  its game, the first one too ("Mode Lab · Lab game · Glass Hatchery"), so the Template choice lists no bare Mode Lab entry. The two looks have a name and a line each (`ViralBot.looks`: Bold, today's bot look, and Simple).
  A binding whose run its format's words do not describe has words of its own: a hook (`ViralBot.ownHooks`: Merge Ring's,
  Bouncing Shapes', Spiral Glass's, the Double Pendulum's, since step 6 each Mode Lab game's rule, and since the first review
  round the conveyor's, with its count) or a payoff
  (`ViralBot.ownPayoffs`, step 4b: the Journey's "Home! 🏠"), or a post (`ViralBot.ownPosts`, since the second review round:
  the question and the hashtags of Bouncing Shapes, the conveyor and the chaos fan, whose format's asked about something else).
  A variant that wraps a recipe may draw one of its format's hooks
  instead of the recipe's (step 6: Fight League's boss rush, "Pick one before it starts.").

**The Simple look** (`SIMPLE_LOOK`; templates plan in it, the daily bot keeps its own look):

- neon on a dark gradient (#05070a to #141a24, both under the look item's 0.12 luminance), ball glow and thin single-colour
  trails;
- no wall glow, colour trail, rainbow walls, rainbow ball, reactive background, shake or confetti: a wall breaks into shards;
- every HUD switched off but the one that counts down (String Battle's panel, Fight League's HP bars), and no name label.
  Since AI studio step 4b that includes the Journey's and Spiral Glass's own overlays (`journeyHud`, `sgHud`), which their
  templates switch off in the bot look too since the first review round;
- one text at a time: the hook for 2.5 s, then the countdown caption until the next text, then the payoff's words or the
  closing question. No countdown caption appears where a HUD on screen counts down already. The caption counts walls only,
  where the format takes one: a bar or a timer counts the clip's seconds and would leave at the payoff short of its 100 % or
  0:00, so Grow, Clone per pass, Pendulum Wave and Polyrhythm let the picture count and give up the checklist's 10 countdown
  points;
- each text at the edge of the square its run leaves clear: the top, or the bottom where the text would hide the moving
  balls there for at least 1 s less (Ball Drop's hook while the balls enter at the top, Pendulum Wave's texts over the short
  pendulums), and the hook wherever it hides any of them at the top and none at the bottom (the first review round, 13: the
  conveyor's first ball on its belt). Never the bottom where the mode draws something of its own there (Fight League's
  boxes, Multipliers' counter, the loop HUD's counter, Bullseye's dartboard). A mode's own banner counts first: a text takes the edge where it covers the banner for less time, so
  Glass's hooks sit at the bottom, clear of its "STAGE n" banner (G5);
- a text of two lines broken where a reader breaks it: at its clause ("15 pendulums." / "Wait for the chord."), a size step
  or two smaller where only that fits, else evenly, never with a last line of one or two words;
- a hook of at most 7 words. A longer one keeps its own whole clauses ("Pick a side: which colour takes the board?" becomes
  "Which colour takes the board?"). Pendulum Wave's asks its question instead of promising a chord ("22 pendulums. Do they
  line up?"): its run plays the same chord at the release and at half a cycle. Power Layers' keeps the rule it plays by, as
  the mode's own counter shows the layers left;
- one ending (AI studio step 4): where the mode draws its own finish banner as its payoff comes (Power Layers' "FREEDOM! 10
  hits · 16.7s", a battle's winner card, Bullseye's BULLSEYE!), the banner stays and the look draws no payoff words beside
  it. The banners and when they show are a table (`MODE_END_BANNERS` in `src/lib/crew/hudFlags.ts`); the Simple score counts
  one as a text on screen, the crew's screen view names it, and G2 reads it as the words the clip ends on where it covers the
  clip's quiet end;
- a payoff cut the same way toward 3 words ("FREE! Gerald made it 🎉" becomes "FREE!"). A payoff of one clause keeps its
  words ("Thor is the champion! 🏆", "Znów w jednej linii. 🎼"). It gets 1.2 s a line: where the seconds after it are too
  short for two lines, as on Shorts, it takes one line, without its closing emoji and a size smaller if need be. Its words
  come in on the half second before the payoff only where the payoff is at most 0.2 s past it (half the words' 0.4 s
  entrance), else on the next half second, so their entrance is at most half done when the moment comes; where less than a line's
  1.2 s is left after that, the clip ends on its picture without them (the first review round). The closing
  question gets the last 2 s, or 2.5 s on two lines;
- the series label and the rest of a long hook go in the post caption, not on the clip.

It changes look settings only. The cinematic camera stays as the mode plays it, since it moves the run. The seed search ranks
and stops on the bot look's score, so the series label's 4 points never send it on to another seed. A test checks that the
Simple look leaves the seed, every other setting and the run's facts (`runFactsSync`) of every ready template as they are,
with the seed search on and off, on every platform the template is offered on.

**What it costs and what it buys** **[observed in our own planner: the 19 recipes × 3 platforms × 4 plan seeds, 228 plans in
each look]**:

| | Bot look | Simple look |
| --- | --- | --- |
| Simple score, median (range) | 44 (15–56) | 92 (85–97) |
| Simple score with the run read, median (range) | 34 (8–56) | 91 (84–97) |
| Checklist score, median | 100 | 94 |
| Plans that pass every clarity gate | 0 | 179 |

- Both looks pick the same seed. The checklist loses the series item's label points, 4 on every plan, and the countdown's 10
  on the 60 plans of Grow, Clone per pass, Pendulum Wave, Polyrhythm and Drop Symphony, whose bar counts the clip's seconds.
  The look item stays at 5 on every plan.
- The Simple score still charges every plan 3 for the cinematic camera. 138 plans show two messages at once for a while: a
  mode's own HUD (an arena's band, the layer count, the stage dots) beside a text, or its end banner beside the HUD.
- AI studio step 4 measured the table again once the Simple score counted the modes' own end banners (above): the bot look's
  median with the run read went from 35 to 34 (its payoff words stand beside the banner), the Simple look's from 91 to 92
  without the run (no payoff words beside a banner) and its lowest with the run from 85 to 84; 132 plans had shown two messages
  at once. The checklist and the gates did not move.
- 49 plans still fail a gate. 12 square races fail G1: the 3-2-1-GO opens the gate at 1.8 s. 12 boss rushes fail G5 on their
  hook. 7 clips run outside their platform's buckets (G7), among them 4 brackets on Shorts. The bot look's 7 G2 misses stay,
  on the same seeds, and the 4 of them that show their payoff for 0.5 s give its one line under 1.2 s (G5). A payoff of two
  lines whose clip ends too soon for both is drawn on one line (above). 12 Drop Symphony and Pendulum Wave plans fail G2's
  reading of the payoff's moment: "Final chord. 🎹" over a silent board, and a realignment that plays no chord. Pendulum
  Wave's template asks whether they line up instead, and Ball Drop's is hidden (below).

**The 18 ready templates** **[observed: each on the platforms its buckets fit, 4 plan seeds, 212 plans]** have a median Simple
of 97 (83–97) and a median checklist score of 96. 208 plans pass every gate, G2's reading of the payoff's moment included,
and every template passes on at least 3 of 4 plan seeds on each platform it is offered on, in English, Polish and Spanish
alike (208 of the 212 plans in each; a test checks it). Pendulum Wave's template sounds its chord at the realignment and asks
whether the pendulums line up, where the bot's own Pendulum Wave fails G2 (a realignment with no chord). The four templates
whose counter would count the clip's seconds score 82–84 on the checklist: the picture counts instead.

| Template | Simple (median) | Checklist (median) | Pass every gate |
| --- | --- | --- | --- |
| get-out-classic | 97 | 96 | 12/12 |
| get-out-classic-gerald | 97 | 96 | 12/12 |
| get-out-accumulation | 97 | 96 | 12/12 |
| get-out-portal | 97 | 96 | 12/12 |
| get-out-portal-gerald | 97 | 96 | 12/12 |
| get-out-glass | 88.5 | 96 | 11/12 |
| smash-power-layers | 89.5 | 96 | 12/12 |
| fill-grow (short only since the first review round, no trails or glow since the second: below) | 97 | 82 | 10/12 |
| count-multiply | 97 | 82 | 12/12 |
| count-multipliers | 90 | 96 | 12/12 |
| who-wins-ctf | 90 | 96 | 12/12 |
| who-wins-battle | 89.5 | 96 | 12/12 |
| who-wins-string-battle | 89 | 96 | 11/12 |
| who-wins-fight-league | 89.5 | 96 | 12/12 |
| who-wins-fight-league-upset | 90 | 96 | 12/12 |
| who-wins-fight-league-bracket | 92 | 90 | 8/8 |
| line-up-pendulum | 97 | 82 | 12/12 |
| line-up-polyrhythm | 97 | 84 | 12/12 |

- The square race is not in the table: it failed G1 on every plan (0 of 12), as the bot's own race clips do, so it is hidden
  (above). Nor is Ball Drop: timed at its last note, every plan fails G2, so that template stayed hidden. Its template of
  step 5 loops the rain and is timed by the clip's end (below).
- Portal and Accumulation end the run with the escape. A resolved clip would show it for the recorder's 0.5 s only, under
  G2's 0.8 s, so their templates take the cliffhanger ending and cut before it.
- The other misses are seeds the search could not fit: no fill found in time, a length outside the bucket, a cut too far
  from the payoff, and one String Battle whose first hit comes at 1.4 s.
- Multipliers' and Fight League's rows are AI studio step 4's: their own end banner is the clip's one ending now, with no
  payoff words beside it (above), and their Simple medians moved from 89 to 90 and 89.5. Power Layers, CTF, the battle royale,
  String Battle, the upset and the bracket kept theirs; their counts did not move.
- Glass's row is AI studio step 3's. Its hook moved to the bottom of the square, clear of the mode's "STAGE n" banner (G5,
  above), and its Simple score is 88.5 in English, 89 in Polish and 88 in Spanish (83–97 over its plans). Its one miss is a
  Shorts cliffhanger, the same in each language: its seed search found no seed that fits, and the cut comes 1 s after the
  payoff instead of before it.

**AI studio step 3's templates** **[observed: 4 plan seeds × 3 platforms, the Simple look, in English, Polish and Spanish:
the same counts in each]**. Five modes without a recipe play settings of their own, drawn from the planner's seeded context
on their sliders' steps (`src/lib/bot/templates.ts`), and Classic adds one ring. Each also passed its watch: one clip of each
rendered watermarked through the page's own fast export, and its hook and contact sheets looked at.

| Template | Its own settings | Simple (median) | Checklist (median) | Pass every gate |
| --- | --- | --- | --- | --- |
| get-out-shatter | 8–12 rings of glass (short) or 16–20 (standard), ball speed 380–440; cut before the escape (its rings turning at a fifth of the speed since the second review round: below) | 97 | 86 | 12/12 |
| get-out-color-match | one ring of 12 segments in 2 colours, ball speed 600–800; standard only, cut before the escape | 97 | 86 | 12/12 |
| smash-target | 5 numbered segments (short) or 6–7 (standard), ball speed 600–720, no gravity; cut before the last (its texts clear of the segment to hit next since the second review round: below) | 97 | 86 | 12/12 |
| smash-brick-rebuild | a new ball every max(1, target ÷ 5) bricks, ball speed 420–520; the last brick of the picture (since the second review round its settle held past the clip's end, and its bricks' counter counted: below) | 100 | 86 | 12/12 |
| fill-perfect-fit | the 12 pentominoes in a 10 × 6, 12 × 5 or 15 × 4 box, timed to fill at the target; the tiling with the most pieces on the floor | 97 | 82 | 12/12 |
| get-out-classic-ring | one ring with a 15–25 % gap, ball speed 420–560, spin 0.8–1.6, ball 8–11 | 97 | 86 | 11/12 |

- Their runs are the bot look's: the seed and every run fact (`runFactsSync`) are the same in both looks, on every plan.
- They let the picture count (the rings left, the segment's number, the bricks, the empty box), so each gives up the
  checklist's 10 countdown points, as Grow does, and the series item's 4. Perfect Fit loses 4 more: a looping run's payoff
  is close to its end (below).
- Shatter, Color Match and Target end their run with the payoff: a resolved clip would show it for the recorder's 0.5 s, under
  G2's 0.8 s, so they cut before it and ask, as Portal does. Color Match's escape comes 17–36 s in, the standard length's.
- Brick Smash never finishes: it rebuilds its picture and smashes it again. Perfect Fit loops too: it fills its box, bursts
  it and starts again. Both plan from a run of their own (`OWN_RUN_MOMENTS` in `outcomeStrategy.ts`). Perfect Fit's page
  records whole loops, so its clip ends on the loop's seam, 1.4 s after the box is full, and its payoff lands at 85–94 %,
  inside G2's band but past the checklist's 90 % on TikTok and Reels.
- Classic's one ring misses one Shorts plan: in the short length its seed search found no escape in time.
- In the bot look, Brick Smash and Perfect Fit are busy (G6), as Glass is: the Simple look is what makes them ready.
- Perfect Fit's row is history. The first review round watched its box full for a 0.15 s flash before it bursts, with "Full!"
  on screen while the last piece fell, and hid it (below).

Hidden after measuring, each with its reason in `EXPERIMENTAL` (a template that fails a gate on every plan, or a screen that
is not calm when watched, is hidden, never kept by an exception):

- **Paint** fills its picture and ends the run at 95 %: a resolved clip shows the fill for the recorder's 0.5 s only, and
  the fill format ends resolved only. 0 of 12 plans passed. Grow's own variant whose fill ends the run (`fills-by`) fails the
  same way, 0 of 12; the grow-fill recipe's ring goes on after its fill.
- **Spiral Glass** passed every gate on 12 of 12 plans in each language, timed at its GLASS CLEARED, 2 s before its run ends.
  Watched, it draws a question of its own over the spiral for the whole run ("Will the ball multiply?"), with its title, its
  tiles left and a progress ring, and no setting switched them off then: a template's hook stacked a second question over it.
  Ready since step 4b (below).
- **Journey** passed every gate on 11 of 12 plans in each language, home as its way out. Watched, its own HUD (a banner as each
  stage begins, a mini-map, a clock, every stage's label) and its HOME! card beside the payoff's words put two or three texts
  on screen at once, and no setting switched them off then. Ready since step 4b (below).

**AI studio step 4's templates** **[observed: 4 plan seeds × 3 platforms, the Simple look, in English, Polish and Spanish:
the same counts in each]**. Six more modes play settings of their own, and each is timed by a moment of its own run: the
planner reads the moment the run marks it (`MARK_MODES` in `src/lib/bot/planner.ts`: the first bullseye, the first shape at
zero, the last ball out) or, for the Maze, the moment its first ball leaves (`OWN_RUN_MODE_MOMENTS` in `outcomeStrategy.ts`). Each
passed its watch: one clip of each rendered watermarked and its hook and contact sheets looked at.

| Template | Its own settings | Simple (median) | Checklist (median) | Pass every gate |
| --- | --- | --- | --- | --- |
| count-conveyor | a ball every 2–3 s up to as many as fill the clip; standard only; ALL OUT!, 1.5 s before the run ends (with its chord since the second review round: below) | 91 | 82 | 12/12 |
| who-wins-maze | 8–10 columns (short) or 11–13 (standard), 3–4 balls, each trail in its ball's colour; the first one out | 97 | 86 | 12/12 |
| who-wins-territory | its countdown on its 5 s step at or past the target; cut before the verdict | 97 | 86 | 12/12 |
| who-wins-land-claim | the claim rule (a block takes its hitter's colour), 2 balls a side over 12–20 rows (short) or 2–3 a side, no new balls, 12–16 rows (standard); cut before the verdict (two sides that snowball since the second review round, cut where one leads: below) | 97 | 86 | 11/12 |
| aim-bullseye | 4–5 rings (short) or 6–7 (standard), most pegs in play (chaos 0.6–0.75), 16 or 20 shots; the first BULLSEYE! | 90 | 86 | 12/12 |
| aim-box | two squares at speeds 2 : 3, each counting down from twice the target; the first one at zero (hidden since the second review round: below) | 97 | 82 | 12/12 |

- Their runs are the bot look's: the seed and every run fact are the same in both looks, on every plan.
- The plan said the conveyor and Merge Ring loop and should take the clip's last 1.5 s. The code says otherwise: both runs
  end, the conveyor 1.5 s after its last ball is out (ALL OUT!), Merge Ring 2 s after its final form or its OVERFLOW. So they
  take their own finish, as the code has it.
- Territory and Land Claim end their run with the verdict, its banner shown for the recorder's 0.5 s: they cut before it and
  ask, as Portal does. Land Claim's one miss is a standard plan of 42 s, past Reels' lengths. Its knock rule was watched first:
  the walls stay white, and who leads is a blind guess; the claim rule colours each block its hitter's, so the land shows.
- Bouncing Shapes' hook is its own, "It stops at zero." (`ViralBot.ownHooks`, in English, Polish and Spanish): its format's
  three ask about a corner. The DVD logo's corner comes 1.4–6 s in at a speed whose first bounce is inside G1's first second,
  too soon for any length; one shape counting down ends the run as it reaches zero (0.5 s shown). Two shapes leave the other
  counting on. Merge Ring's hook is its own too, "How far can it merge?", though its template stays hidden (below).
- Bullseye's pegs: at chaos 0.3–0.5 a short clip's first shot fell clear to the board in 1.3 s on 2 of 4 Shorts plans (G1);
  with most pegs in play every first shot hits one within the first second.
- The Maze names its winner by its colour ("AQUA", "SNOW"), as its banner does, in the plan, the payoff and the crew's run.
- The battle family keeps the Maze, Territory and Land Claim: they are offered only when that family is asked for.
- The conveyor spoke its format's hook until the first review round ("One ball. How many by the end?"), with its count only in
  the grey line under it. Its run loads balls one by one and never multiplies, so its hook is its own since, with the count
  in it (below).

Hidden after measuring in step 4 (`EXPERIMENTAL`):

- **Merge Ring** passed every gate on 12 of 12 plans in each language, timed at its FINAL FORM. Watched, it asks "Will it
  merge into its final form?" under its ring for the whole run, with its title, its merge count and its ladder of sizes, and
  no setting switches them off: a template's hook stacks a second question over it, as Spiral Glass's did before step 4b.
- **Paddle Keep-Up** passed every gate on 12 of 12 plans, timed at its GAME OVER. Watched, its score, lives and streak sit in a
  band over its ceiling at the top of the square, which the hook covers for its 2.5 s, and the bottom is its paddle. The
  canvas starts the top captions below a mode's top HUD only where the mode reports one, and Paddle reports none
  (docs/agents/STUDIO.md, known gaps).
- **The square race** stays hidden: its gate opens at 1.8 s on every seed searched.

**AI studio step 4b's templates** **[observed: 4 plan seeds × 3 platforms, the Simple look, in English, Polish and Spanish:
the same counts in each]**. The two step 3 hid for what they draw of their own get a setting that switches it off, with its
mode's own link key: the Journey's `journeyHud` (`jshud=0`: the stage banners and names, the mini-map, the clock and score, and
the HOME! card) and Spiral Glass's `sgHud` (`sghud=0`: its title and tiles left, its progress ring and its question over the
spiral). Each is a toggle in its mode's panel, in English, Polish and Spanish. The default shows the overlay, so every link,
preset, project file and the daily bot look as before. Both are HUD flags, so the Simple look switches them off, and both are
drawn only: the canvas reads them and the engine never does, so the run is the same either way (a test checks that the
engine's request and `runFactsSync` are the same with each switch on and off, and that each mode's fingerprint is its
BASELINE's). Each passed its watch: one clip of each rendered watermarked and its hook and contact sheets
looked at.

| Template | Its own settings and words | Simple (median) | Checklist (median) | Pass every gate |
| --- | --- | --- | --- | --- |
| get-out-journey | three stages before HOME (short) or four (standard), none with badges or a score; hook b "Will Gerald make it home?", its own payoff "Home! 🏠"; resolved only | 97 | 86 | 12/12 |
| smash-spiral-glass | 5 turns of 1-hit glass at speed 2 (short), 3–4 turns of 2-hit glass at 1.5–2 (standard); its own hook "Will the ball multiply?"; GLASS CLEARED, 2 s before the run ends; resolved only | 97 | 86 | 12/12 |

- Their runs are the bot look's: the seed and every run fact are the same in both looks, on all 72 plans.
- What stays for the clip to make sense with the overlay off. The Journey: the door marked HOME, which is the picture's, and
  the payoff's own words say HOME where the card did. Spiral Glass: the badge at the spiral's entrance, which counts the balls
  as they multiply (x1 to x7 in the clip watched), and GLASS CLEARED with the balls' count, the clip's one ending. Its hook asks
  the question the overlay asked ("Czy kulka się pomnoży?", "¿Se multiplicará la bola?").
- Both end resolved only: a cut clip's closing question ("Out or not?", "One more hit?") would ask another question than the
  hook. Step 3 had planned both endings: the Journey then missed one Shorts cliffhanger, whose seed search fit no cut.
- In the bot look they keep their overlays and are busy (G6: Simple 9 and 24), as Glass is: the Simple look is what makes them
  ready. The bot look also draws the Journey's hook over its stage banner (G5).
- Both changed in the first review round (below): their templates switch the overlays off in the bot look too, and Spiral
  Glass's hook asks what GLASS CLEARED answers ("Can it clear all the glass?"). Its old hook, "Will the ball multiply?", was
  answered by the badge mid-clip, and its payoff never said so.

**AI studio step 5's templates** **[observed: 4 plan seeds × 3 platforms, the Simple look, in English, Polish and Spanish:
the same counts in each]**. Nine more modes play settings of their own, six that line up and three on the beat, and Ball
Drop's template plays its recipe with the rain looped. Each is timed by its outcome's moment (the **outcome** strategy) or by
the clip's last 1.5 s (**atEnd**). Each passed its watch: one clip of each rendered watermarked, its payoff heard (the render's
notes) and its hook and contact sheets looked at.

| Template | Its own settings | Simple (median) | Checklist (median) | Pass every gate |
| --- | --- | --- | --- | --- |
| line-up-star-chords | 4–6 balls, each drawing a star of a set (the best of 40 drawn, one star with as many points as the drawing has seconds) that closes 85 % into the clip, then its hold and fade; the clip ends on the loop's seam; short only | 97 | 84 | 12/12 |
| line-up-ellipse-foci | a volley of 36–72 balls fired from one focus, its transit whole 2 s bars nearest the target, so every ball lands on the other focus at once; two passes a loop; short only (a standard clip's target asks a transit past the slider's 20 s) | 97 | 84 | 12/12 |
| line-up-hoops | the spin's ramp that brings every bead up by the target | 97 | 86 | 12/12 |
| line-up-orb-grid | 21 × 21 orbs (the default 33 × 33 was busy when watched), their cycle on the target; the mode's IN PHASE banner the one ending | 97 | 82 | 12/12 |
| line-up-colour-sort | 40 balls a colour at size 8, passing through each other, the speed that sorts them about the target; the clip ends on the loop's seam after the remix (since the second review round: no words over a 2 s remix, standard clips only, no seed whose sort stalls: below) | 100 | 86 | 12/12 |
| line-up-double-pendulum | the chaos fan 10⁻⁵° apart (short) or 10⁻⁶° (standard), played forward; its own hook "Same start. Watch them split." | 97 | 86 | 12/12 |
| on-the-beat-drop | Drop Symphony's draw with the rain looped; the clip's last 1.5 s | 97 | 82 | 12/12 |
| on-the-beat-beat-machine | 120 bpm, one loop the clip's length, 5 marbles a tube; a seed whose phrase needs no spare marble, the note nearest 85 % of the loop its payoff; the clip ends on the loop's seam | 97 | 86 | 12/12 |
| on-the-beat-collide | 100–140 orbs; the clip's last 1.5 s (ten orbs and its own hook since the second review round: below) | 97 | 82 | 12/12 |
| on-the-beat-wave-tank | the mode's own double slit; the clip's last 1.5 s | 97 | 82 | 12/12 |

- Their runs are the bot look's: the seed and every run fact are the same in both looks, on all 156 plans measured (the ten
  above and the three hidden below).
- The beat format has its first ready templates. Ball Drop's run fades out (above), so its template loops the rain
  (`dropLoop`): the balls fall through the board and in again, its notes never thin out, and the clip's last 1.5 s land on a
  full board, heard (a test checks two plans: at least 3 notes at the payoff and under 0.5 s of quiet after it). The words
  are the recipe's.
- Four of the six outcomes the finder searches over settings plan this way since step 5 (`OWN_RUN_MOMENTS`): the template draws
  Chord Stars' star set, Focus Shot's transit, Beat Machines' tempo and loop, and the vortex's wave interval and friction as
  the finder would, and the planner reads the seed's moment off its run. A Beat Machines seed writes its own phrase: at five
  marbles a tube about every other seed's needs no spare, at the default auto count none of 40 did.
- Chord Stars, Colour Sort and Beat Machines end on their loop's seam. The page exports whole loops, so the plan ends the clip
  where the loop closes and holds nothing after it: each rendered length is the planned one, to the frame.
- Colour Sort's balls pass through each other (`csContacts` off). With contacts, the page's run of 160 touching balls parted
  from the planner's run within seconds: the page sorted 0.8–1.1 s before the plan's second, so "There it is." came over the
  remix (watched, then checked with page stills at the plan's seconds). Without contacts both runs sort on the same frame.
- Bouncing Orbs draws its own IN PHASE banner as the field lands together ("441 orbs land together at 19.0s"): a row of
  `MODE_END_BANNERS` now, so the Simple look draws no payoff words beside it.
- The Double Pendulum's hook is its own (`ViralBot.ownHooks`: "Ten sam start. Patrz, jak się rozchodzą.", "Mismo inicio. Mira
  cómo se separan."): the format's hooks promise a line-up, and its fan splits.
- A beat format's claim is a beat heard at the payoff. The crew's claim check (`claimSeen`) now takes the run's moment with its
  sounds at the payoff where the run has no finish of its own, and, where no moment was read (the bot's own runs), a run that
  sounds before its payoff.
- In the bot look, Spinning Hoops, the Double Pendulum and Collision Playground pass every gate (Simple 85–89). The others are
  busy there (G6: Simple 30–46), as Glass is: the Simple look is what makes them ready.
- Four rows are history since the first review round (below): Ball Drop's, Beat Machines' and the Wave Tank's templates are
  hidden, as nothing at their payoff stands out from the run before it, and Collision Playground's is timed by its
  anti-collision drop instead of the clip's last 1.5 s.

Hidden after measuring in step 5 (`EXPERIMENTAL`):

- **Beat Drop** passed every gate on 12 of 12 plans in each language, the clip's end its payoff (its run is its recording).
  Watched, it draws a HUD of its own at the top left of the square, with BEAT DROP, the tempo, the landings on the beat and
  the bar's four dots. No setting switches it off, and the hook covers its title for 2.5 s, as with Paddle Keep-Up's score band.
- **The Sound Vortex** passed every gate on 12 of 12 plans, its last ring swallowed on a bar line of its bed (0 ms off).
  Watched, it writes a title of its own in the corner for the whole run ("why marbles speed up in a funnel"), which no
  setting switches off: the hook stacks over it.
- **Beat Runner** passed none of 12. Its square runs a second before its first take-off, so its first note comes 1.5 s in on
  every plan (G1 asks 1 s), and its LEVEL COMPLETE comes 0.5 s before the clip's end (G2).

**AI studio step 6's templates** **[observed: 4 plan seeds × 3 platforms, the Simple look, in English, Polish and Spanish:
the same counts in each]**. The last group: the reveal format's first ready template, the Mode Lab's built-in games, and
Fight League's boss rush. Each passed its watch: one clip of each rendered watermarked and its hook and contact sheets looked
at, Glass Hatchery's three times.

| Template | Its own settings and words | Simple (median) | Checklist (median) | Pass every gate |
| --- | --- | --- | --- | --- |
| reveal-drawing-machine | the orbits machine: Earth and Venus over 8 years, a line between them every few days, so a five-petal flower comes out of the lines, its five conjunction marks left unjoined (no five-pointed star since the first review round); the years' pace on its slider's step so the flower is done 0.25–0.65 s into the clip's last 1.5 s (atEnd), the hold past the clip's end; hook "Guess what it draws." | 97 | 82 | 12/12 |
| lab-game-blueprint | Glass Hatchery, the Mode Lab's default game; standard only; its own hook "Every broken tile hatches a new ball." | 92 | 82 | 12/12 |
| lab-game-blueprint-ring-breaker | Ring Breaker; short only; "Every broken ring doubles the balls." | 87.5 | 84 | 12/12 |
| lab-game-blueprint-tier-climb | Tier Climb; standard only; "Matching orbs merge into a bigger one." (hidden since the second review round: its hook covered the merges, below) | 91.5 | 82 | 12/12 |
| lab-game-blueprint-plinko-race | Peg Race; short only; "Through the pegs. First one out wins." | 87.5 | 84 | 12/12 |
| lab-game-blueprint-grow-escape | Grow or Go; short only; "Bigger every bounce. Will it still fit?" | 89 | 84 | 12/12 |
| who-wins-fight-league-boss | the boss rush recipe, with its format's hook b "Pick one before it starts." | 89.5 | 96 | 12/12 |

- Their runs are the bot look's: the seed and every run fact are the same in both looks, on all 84 plans.
- The Drawing Machine draws its orbits: its default harmonograph draws a figure no viewer could name (watched), and the
  format's hooks ask to guess a picture. Its last lines are drawn as the payoff comes. Measured first with a pace that closed
  the flower by the payoff, it was done 0–0.4 s before it on 3 of 12 plans, which failed G2: a still, quiet moment, the bed playing on and the
  last conjunction's pluck 1.6 years before the flower closes. Its cycle of drawing, hold and rewind is longer than
  the clip, which the page's whole-loop export records at its set length (rendered 21 s of 21 planned).
- A Mode Lab template per built-in game that bp-check calls playable (all six are; Colour Conquest's is hidden, below). Its
  hook is the game's rule (`ViralBot.ownHooks`, in English, Polish and Spanish), its series the game's own family, its words
  the variant's name ("Mode Lab · Lab game · Ring Breaker"). Its payoff is the moment its finish rule fires, read off the run
  (`MARK_MODES`), and the game's end banner, with its result and its time, holds 1.5 s before the run ends: the clip's one
  ending (`MODE_END_BANNERS`), with no payoff words beside it.
- The lengths a game fills: Glass Hatchery's shell is cleared about 17 s in and Tier Climb's top tier about 25 s in, so their
  seed search found no seed in a short clip (0 of 4 Shorts plans each): standard only. Ring Breaker, Peg Race and Grow or Go
  end 8–14 s in, and in a standard clip their seed search took the seeds that drag (four balls waiting 8 s for the last
  rings, the racers resting 10 s on the bowl's floor, watched): short only. Glass Hatchery's payoff lands at 93 % of its
  clip, past the checklist's 90 %, and Tier Climb's at 90–93 %.
- A game draws its title block at the top left of the square: its name and counters. Watched, the first hook at the top
  covered it, so the block is a banner on the run's action track (`labTitleBox` in `src/lib/bot/actionTrack.ts`): the
  Simple look puts each game's hook at the bottom, and G5 fails a text over the block.
- The boss rush's hook in the recipe names the boss and the division in one clause of 8–9 words, over G5's 7. Its template
  draws its format's hook b instead ("Wybierz, zanim ruszy.", "Elige antes de que empiece."): a variant may take one of its
  format's hooks (`hookKey`), and the bot's own Boss rush keeps its words. It stays in the battle family.
- In the bot look none of them passes: the Mode Lab's hooks sit at the top over the game's title (G5), and all are busy
  (G6: Simple 30–41). The Simple look is what makes them ready.

Hidden after measuring in step 6:

- **Colour Conquest** (`lab-game-blueprint-conquer`, a variant hidden with its reason; its game is a battle) passed every gate on 12
  of 12 plans. Its 24 balls collide and convert each other, and the page's run parted from the planner's: rendered twice,
  its run ended 0.8 s after the planned finish once, and had two colours left at the clip's end the other time (13 s, the
  plan's last colour standing 11 s in), so its ending never came (watched). Glass Hatchery's page run parts by less: rendered
  three times, it ended 0.13 s before and 0.18 and 0.58 s after the planned length, with its SHELL CLEARED shown inside the
  clip each time (watched), so it stays ready (docs/agents/STUDIO.md, known gaps).
- **Lines** (`EXPERIMENTAL`) passed every gate on 12 of 12 plans, the clip's last 1.5 s its payoff. Watched, its strings run from every
  bounce point to the moving ball, so they make a fan that follows the ball and never a picture, and the reveal format's
  hooks ask to guess one.
- **Circle Illusion** (`EXPERIMENTAL`) runs a fixed length, whole cycles that cover the clip. Its lines and rings types passed every gate
  on 12 of 12 plans but show no picture to guess (watched): the rolling circle the lines make is there from the first second,
  and the rings line up every cycle, a line-up rather than a reveal. Its white-spaces type hides a picture and reveals it as
  its run ends, shown for the recorder's 0.5 s only: 0 of 12 plans passed (G2), as Paint's fill.

**The whole table after AI studio step 6 and the first review round** **[observed: every ready template, 4 plan seeds × 3
platforms, on the platforms its buckets fit: 536 plans in the Simple look in each of English, Polish and Spanish, and 536 in
the bot look in English, measured after the review round's findings 7–12]**.
48 of 48 modes are bound. 35 are ready, as 45 templates. The other 13 are not ready, each with its reason: the 11 bindings of
the experimental table, and the square race and Ball Drop, recipes' bindings whose one variant is hidden. Three variants of
ready bindings are hidden with theirs: Grow's fill that ends the run, Colour Conquest and the square race's. A test pins the
counts per format (`tests/botTemplates.test.ts`).

| Format | Bindings ready | Not ready, and why | Templates ready | Pass every gate (each language) | Simple median (range) | Checklist median |
| --- | --- | --- | --- | --- | --- | --- |
| get out | 7 | – | 10 | 118/120 | 97 (84–97) | 94 |
| smash | 4 | – | 4 | 48/48 | 97 (86–100) | 86 |
| fill | 1 | Paint: its run ends at its fill, shown 0.5 s; Perfect Fit: its box full for a 0.15 s flash | 1 | 12/12 | 97 (97–97) | 84 |
| count | 3 | Merge Ring: its own question under the ring | 3 | 36/36 | 91 (87–97) | 85 |
| who wins | 7 | the square race: its count-in opens the gate at 1.8 s (G1) | 10 | 114/116 | 90 (87–97) | 94 |
| aim | 2 | Paddle Keep-Up: its score band under the hook | 2 | 24/24 | 94 (87–97) | 86 |
| line up | 8 | – | 8 | 96/96 | 97 (97–100) | 84 |
| on the beat | 1 | Beat Drop and the Sound Vortex: their own HUD or title under the hook; Beat Runner: its first note at 1.5 s (G1); Beat Machines, the Wave Tank and Ball Drop: nothing at their payoff stands out from the run (G2) | 1 | 12/12 | 97 (97–97) | 86 |
| reveal | 1 | Lines and Circle Illusion: no picture to guess | 1 | 12/12 | 97 (97–97) | 82 |
| Mode Lab game | 1 | – | 5 | 60/60 | 89 (86–92) | 84 |
| **All** | **35** | **13** | **45** | **532/536** | **97 (84–100)** | **86** |

- The ranges are the English plans'. Polish and Spanish pass the same 532 plans, miss the same 4 and have the same medians
  per format. A template's Simple median moves by half a point at most, and a lowest plan by one (Glass's lowest Spanish
  plan scores 83, Power Layers' lowest Polish one 85).
- Every ready template passes every gate on at least 3 of its 4 plan seeds on every platform it is offered on, at Simple 80
  or more and a checklist score of 75 or more, in each language. Its runs are the bot look's: the seed and every run fact are
  the same in both looks.
- The 4 misses are the ones the tables above name: Classic's one ring and Glass on one Shorts plan each, a Land Claim plan of
  42 s past Reels' lengths, and one String Battle whose first hit comes at 1.4 s.
- The lowest checklist score of a passing plan is Grow's 75 (its short clips, below); the lowest Simple score is Glass's 84.
- In the bot look 107 of the 536 plans pass every gate (median Simple 39; 95 of 584 before the round): the Simple look is what
  makes most templates ready. Spiral Glass passes all 12 there now and Collision Playground 12 of 12 (below).
- Each format has at least one ready template. Who wins holds the battle family: its 10 templates, Fight League's among them,
  are offered only where that family is asked for (`readyTemplates("battle")` or `"all"`, and the `templates` tool's
  `family`). The default menus offer the other 35, as the daily bot leaves its battles out.

**Grow until it fills, short only (the first review round)** **[observed: `fill-grow`, plan seeds beyond the
test's and the studio's 800×450 world]**. Its seed search often found no fill inside the band in the standard length, the
Reels and TikTok default: it handed back a 32–46 s clip that failed G7, or one with no fill in it (G2 and G4). On Reels, 16 of
24 English plans passed every gate on plan seeds 101–124, 2 of 4 in Polish and in Spanish, and 2 of 4 in the 800×450 world;
the readiness test's own seeds 1–4 had passed 3 of 4, with no margin. The template now plans the short length (8–15 s) on
every platform, as Gerald's Portal escape plans the standard one only. Measured since:

| Plans | Seeds | Pass every gate | Simple (median) | Checklist (median, lowest) |
| --- | --- | --- | --- | --- |
| English, 3 platforms | 1–20 and 101–124 | 132/132 | 97 | 84 (75) |
| Polish and Spanish, 3 platforms | 1–4, 21–24, 31–34 | 72/72 | 97 | 84 (75) |
| 800×450, en, pl and es, 3 platforms | 1–8 | 72/72 | 97 | 84 (75) |
| The studio's `plan`, 8 clips a platform, 800×450 | 1–8 | 24/24 | 97 | 84 (75) |
| The bot look, en, pl and es | 1–4 | 0/36 (G5 and G6: busy by design) | 30 | 98 |

The run is the bot look's in both looks (the readiness test checks `runFactsSync`). A test now also plans every ready template
on plan seeds 5–8 in the 800×450 world, one platform and one language a seed: all 45 pass 4 of 4 there, where Grow's standard
clips had passed 2 of 4.

**The first review round, findings 7–12** **[observed: 4 plan seeds × 3 platforms, the Simple look, in English, Polish and
Spanish (the same counts in each), and the bot look in English; the changed templates rendered watermarked and watched]**.
The review watched what the tables above had passed and found six things a stranger would not get. Each is fixed at its root,
or its template is hidden with what was measured:

| Finding | What a viewer saw | What changed | Measured since |
| --- | --- | --- | --- |
| Spiral Glass's hook | "Will the ball multiply?" answered by the entrance badge mid-clip; the payoff said GLASS CLEARED | its own hook asks what its ending answers, "Can it clear all the glass?" ("Czy zbije całe szkło?", "¿Romperá todo el cristal?"); no payoff words beside GLASS CLEARED | 12/12, Simple 97, checklist 86 |
| Overlays in the bot look | Spiral Glass's question under the hook for the whole clip; the Journey's hook over its stage banner | both templates switch their overlay off in both looks (their binding's settings: `sgHud`, `journeyHud`); G5 now fails a top text where a mode writes its own words at the top centre for the whole run (`topCentre` in `src/lib/crew/hudFlags.ts`) | bot look: Spiral Glass 12/12 (Simple 86, from 24), the Journey 0/12 on G6 alone (Simple 47, from 9; no G5) |
| Perfect Fit's full box | full for 0.15 s, then it bursts; "Full!" came while the last piece fell | G2 now asks that the payoff's state holds 0.8 s (`payoffHoldSec`); the payoff words start at most 0.2 s before the moment they name (above) | 0/12: hidden (`EXPERIMENTAL`) |
| Beat payoffs | Beat Machines' payoff note repeats a bar heard twice before it, as loud (two renders: 0.1 dB apart) | G2 asks a beat payoff to stand out from the run before it: a quarter more sounds than its busiest moment, a larger chord, or an accent none before matched (`beatStandsOut`) | Beat Machines 0/12, the Wave Tank 0/12, Ball Drop 0/12: hidden; Collision Playground re-timed on its anti-collision drop (`cpAntiCollisionAt`, a 4-note chord where the run had played 1 at most): 12/12, Simple 97, checklist 86, in the bot look 12/12 too |
| The conveyor's hook | "One ball. How many by the end?" over a belt that loads balls and never multiplies; its count only in a grey line | its own hook states its count and asks what ALL OUT! answers ("7 balls. Will they all get out?") | 12/12, Simple 91 (90–92), checklist 82 |
| `viral-bot.mjs --plan --template` | a usage message that sent the caller round in a loop | the message says `--template` and `--look` plan a dry run, `--dry-run` without `--plan` | `tests/botSection.test.ts` |

- The Simple look's payoff words used to start on the half second before the payoff, up to 0.5 s early. They start there
  now only within 0.2 s of it, else on the next half second, and where under 1.2 s would be left for them the clip ends on its
  picture (above). No ready template lost a plan to it: the whole table above passes 532 of 536 in each language, the same 4
  misses as before the round.
- The beat format keeps one ready template, Collision Playground's. Its claim is a beat heard at the payoff, and only a payoff
  that stands out answers it: a run that sounds the same from its first second to its last asks nothing a viewer waits for.
- The role eval's corpus moved with Ball Drop's template (docs/agents/CREW-EVAL.md, run round1b).

**The first review round, findings 13–18** **[observed: the 14 templates whose plans moved, 4 plan seeds × 3 platforms, the
Simple look, in English, Polish and Spanish; 14 clips rendered watermarked and watched]**. Two of the six are in what a viewer
sees, one in what is posted, and three in what the crew and the studio's tools are told:

| Finding | What a viewer saw | What changed | Measured since |
| --- | --- | --- | --- |
| The hook over the only action | the conveyor's first ball rode its belt under "One ball." for half a second while the bottom of the square stayed empty; the 1 s margin kept the hook at the top | the hook moves to the bottom wherever it hides any action at the top and none at the bottom (`placeSimpleTexts`); a later text keeps the second's margin. Bullseye's dartboard lies along the bottom, which a moved hook covered in the page's 800×450 world (watched), so Bullseye joins the modes whose bottom edge is taken (`bottomEdgeFree`) | the hook moved on 33 of the 536 English plans of every ready template (4 plan seeds on each platform it fits), all 12 of the conveyor's, none failing a gate it passed; every number in the tables above is unchanged in the three languages (conveyor 12/12, Simple 91, checklist 82; Bullseye 12/12, 90, 86) |
| The Drawing Machine's star | five bright lines closed a five-pointed star in the orbit's circle over the flower: a pentacle, which some read as an occult sign, while the notes named a flower | the template leaves the conjunction marks unjoined (`dmPentagram` off, a drawn-only switch: the run and the mode's default unchanged); the flower is the reveal. Whether to post the star is the owner's call | 12/12, Simple 97, checklist 82; the run identical with the star on |
| The posts' hashtags | "#escape #ballescape" on a target smashed, a conveyor counted and a bullseye shot; "#polyrhythm" on hoops | each format has hashtags of its own (`ViralBot.formats.<format>.hashtags`, en, pl and es), posted in place of its series' by a template without a recipe | a test checks every format's tags name only its own claim |

- The crew's producer is told the scene the viewer is told, the template's own line where it has one, and its numbers: the
  hoops' 8 is no longer refused. The studio's `templates` listing says why every binding that waits waits (the square race and
  Ball Drop too: their hidden variants' reasons), and `plan` refuses a battle template, mode or recipe named without `family`
  `all` or `battle`, as `viral-bot.mjs --template` and the listing do.
- The role eval's corpus moved with one hook (Gerald's Portal escape, at the bottom now): docs/agents/CREW-EVAL.md, run round1c.

**The second review round, findings 1–6** **[observed: Colour Sort's 4 plan seeds × 3 platforms in the Simple look in English,
Polish and Spanish, plan seeds 5–8 in the 800×450 world, and the bot look in English; plan seeds 1–8 × 3 platforms with the
payoff's moment read, as Why this clip and the studio read it; every ready template planned on plan seed 1 on each platform it
fits, before and after, in both looks; one clip rendered watermarked and watched]**. Four of the six were in the website's Bot
section, one in a clip:

| Finding | What a viewer saw | What changed | Measured since |
| --- | --- | --- | --- |
| Fight League's bracket on Shorts | the Template choice offered it on Shorts, which takes no long clip; Plan clips gave a 74–86 s clip whose own line said it fits none of Shorts' lengths (G7), under a Playbook 87; `viral-bot.mjs` planned it too | the choice lists on a platform only the templates that plan a length it takes (`templatePlayOf`), a platform button that leaves the chosen one out goes back to Auto, and `viral-bot.mjs --template` refuses the pair, naming the platforms that take it | every template offered on a platform plans a length it takes, on all three (`tests/botSection.test.ts`); the bracket is the only one left out, on Shorts alone |
| Length and Ending beside a template | Long and Cliffhanger chosen beside "Journey · Get out", three resolved clips of about 20 s planned, under "Endings alternate" | beside a chosen template the selects offer only what it plays (34 of the 45 cannot be long, 34 end one way) and show what it plans, with one line saying so; the note under the plan and the posting schedule's intro say the endings alternate only where they do; `--bucket` and `--ending` outside the template's own are refused | every length and ending the selects offer, for every ready template on Reels, plans as shown |
| Hooks in the bot look | "Gerald w drodze. Cel:" / "dom.", "Can it clear all the" / "glass?": the bot look's greedy lines broke 24 English template hooks inside a clause | a template's texts break at their clauses in either look (`evenCaptionLines`), as its copy was written and measured; the rotation keeps its greedy lines, its plans byte for byte | the bot look's template plans moved in their line breaks alone: the same seeds and scores on all 77 compared; two hooks of two long clauses still break inside one, as in the Simple look (Capture the Flag's, the Plinko race's in Polish) |
| Why this clip | "Turn on Simple look" under a bot-look clip with the switch on already | it says to plan again: the switch changes the next plan, not the one on screen | `tests/botSection.test.ts` |
| Colour Sort | the bands looked formed by 9 s, then 5 s of waiting for the last ball (3.35 s of it silent), then "There it is. ✨" over the remix's mixed balls for the clip's last 2.8 s | no words over the remix: the chord and the bullseye speak; a 2 s remix (`csRemix`, the mode's default 2.8 s unchanged: with no words at the end, 2.8 s left 1.3–1.52 s of still, quiet balls on every plan, G2's dead tail being 1.5 s); standard clips only; a seed whose sort stands still for over 2.5 s before it completes is refused (`OUTCOME_REFUSALS`, `CS_STALL_SEC`). G4 now fails payoff words still on screen once the run undoes what they name (`payoffUndone`), and the screen view says what the picture does from then on | 12/12 in each language, Simple 100, checklist 86 (82 before); 4/4 in the 800×450 world; the bot look 12/12 at checklist 90; 24/24 with the payoff's moment read, a quiet end of 0.75–1 s |

- No other plan moved: the rotation's day plans in both looks and every other ready template's Simple plans are byte for byte
  the same, and the fingerprints are unchanged.
- The panel's intro still says the rotation's endings alternate. It describes Auto, the default; beside a chosen template the
  Ending select and its one line say what that template plays.

**The second review round, findings 7–12** **[observed: every ready template's 4 plan seeds × 3 platforms in the Simple look in
English, before and after; the changed ones in Polish and Spanish too, on plan seeds 5–8 in the studio's 800×450 world, and in the
bot look; one clip of each changed template rendered watermarked and watched, two of Land Claim's]**. The review watched the
renders and found six things a stranger would not get, or hear. Each is fixed at its root, or its template is hidden:

| Finding | What a viewer saw or heard | What changed | Measured since |
| --- | --- | --- | --- |
| Brick Smash's end | the picture flying back in under "Smashed. 💥": the rebuild began 1 s after the payoff, 155 bricks back at 25.5 s of 27 | the template holds the settle past the clip's end (`brickSettleSec`: a fifth of its length's longest clip and 0.5 s, 3.6 s short, 6.6 s standard; the mode's own 1 s unchanged); G4 fails payoff words over a rebuild (`payoffUndone`) and the screen view names it, and the bricks' counter under the box, which no view had named | 12/12 in each language, 12/12 on plan seeds 5–8 at 800×450; Simple 92.5 (90–95; 100 before, the counter now counted on screen), checklist 86; the render ends on the balls at rest on an empty box |
| Tier Climb's hook | "Matching orbs merge into a bigger one." over the bottom of the bowl, the merges into 3 and 4 behind it | no edge was clear: the game's title block takes the top, where the rain and the first merge are. G5 fails a hook the mode's own text pushes onto the action for more than half its samples (`hookPushedOverAction`) | hidden (9 of 12 plans hid the orbs 1.5 s of the hook's 2); the other games' and Glass's hooks hide 0–1 s |
| Collision Playground's notes | 140 orbs playing the sound's ceiling (644 events a second), then an unexplained ANTI-COLLISION | ten orbs at Ball Size 4, 200–240 px/s, and its own hook "Bumps play notes. Then they slip through." ("Zderzenia grają nuty. Potem się przenikają.", "Cada choque suena. Luego se atraviesan."); G4 fails a beat played faster than 40 notes a second (`beatWashPerSec`: Ball Drop's cascade plays 8–32) | 12/12 in each language, 24/24 on plan seeds 1–8 at 800×450; 9–17 notes a second, the render 15; the drop 12 dB above the run; Simple 97, checklist 86; the bot look 12/12 |
| Land Claim's cut | "Who wins? 👇" over four sides level to 1–3 points, the HUD off | two sides, a ball more for every 8–12 blocks a side claims, so the leader pulls ahead; a seed is kept only where one side leads by a tenth of the land at the cut (`LC_LEAD_MIN`, `OUTCOME_REFUSALS`) | 12/12 in each language (11/12 before: a 42 s plan), 12/12 on plan seeds 5–8 at 800×450; Simple 97, checklist 86; the two renders cut with 58/42 % and 73/26 % of the two colours on screen |
| The posts' words | Bouncing Shapes posted with "Did you think it would hit?" and "#bullseye #trickshot"; the conveyor's stated count asked for as a guess; the chaos fan's split tagged "#perfectsync" | a binding's own post (`ViralBot.ownPosts`: its question and hashtags) in en, pl and es, read by the post, the producer's brief and the templates listing, which shows no payoff words where none are drawn | a test reads each one's post in the three languages |
| The conveyor's climax | ALL OUT! came in silent, then 2.3 s of digital silence | the mode plays a chord with its final banner (`conveyorFinishChord`; TIME'S UP none), as Spiral Glass, Merge Ring and Paddle Keep-Up do; G2 fails a payoff that plays nothing with more than 1.5 s of silence after it (`payoffLandsSilentEnd`) | 12/12 in each language, 12/12 on plan seeds 5–8 at 800×450; the chord the loudest moment of the render (-2 dB peak), then 1.45 s of silence under the banner |

- The whole table after the round: 35 ready bindings as 44 templates (the Mode Lab's four), 521 of 524 English plans passing
  every gate (the same three misses as before: Classic's one ring and Glass on one Shorts plan each, a String Battle's first hit
  at 1.4 s), and every other template's plans the same as before, byte for byte in what they draw.
- Spiral Glass's silent hold after GLASS CLEARED is the house's end banner: every mode's own banner holds 1.5–4.7 s in silence
  after a payoff that is heard (Merge Ring's FINAL FORM, an arena's champion, the conveyor's ALL OUT! now). G2 accepts it there,
  and a bed or a chord that rings through the hold is the owner's call (docs/agents/STUDIO.md, known gaps).
- Bouncing Shapes' silent stretch after its first shape stops (0.65 s) was under G2's 1.5 s, and sound comes back: no change.
- The conveyor's chord changes its mode for every user, the website's too: the run, its timing and its fingerprint are as they
  were, and its end is heard.
- The role eval's corpus moved with the payoff moment's silent end and the menu (docs/agents/CREW-EVAL.md, run round2b).

**The second review round, findings 13–18** **[observed: the changed templates' 4 plan seeds × 3 platforms in the Simple look in
English, Polish and Spanish (the same counts in each), plan seeds 5–8 × 3 platforms in the studio's 800×450 world, and the bot look
in English; every ready template's 4 plan seeds in English after the round; one clip of each changed template rendered
watermarked and watched]**. The review watched the renders and found five things a stranger would plainly see, and one the
studio did that no render could finish:

| Finding | What a viewer saw | What changed | Measured since |
| --- | --- | --- | --- |
| Grow's trails and glow | from 6 s, translucent teal wedges sticking out of the ring (the ring read as breaking), and the ball's glow lit the square as a hard-edged box | the Simple look draws a ball that grows to its arena's size without trails or glow (`BALL_FILLS_ARENA_MODES`: a single-colour trail is one polyline 0.8 of the ball wide, its corners spiking past the ring at each bounce; the glow, twice the ball, was cut at the square's edges); the template grows at its short length's fastest rate (`growRate` 10, the recipe's 7–10), where one plan in eight found no fill in time and ran on to 16–22 s | 12/12 in each language, 12/12 at 800×450; Simple 97, checklist 82 (82–84, the look item 3 of 5 now), 24 of 24 plans on plan seeds 1–8 finding the fill in 10–13 s; the render shows no wedge and no box; the bot look as before (0/12: G5 and G6, busy by design) |
| Shatter's flicker | the whole disc flipping from spokes to bricks 4.5 times a second (at 10 rings as at 19) | its rings turn at a fifth of the mode's speed (`rotationSpeed` 0.2; the mode's default 1 stays): neighbouring rings line up 4.6 × that a second, about once now | 12/12 in each language, 12/12 at 800×450; Simple 97, checklist 86; the render, read at 10 frames a second, goes spokes to bricks and back once a second; the bot look 12/12 |
| Brick Smash's counter | "896 bricks" … "0 bricks" under the box, which the screen view named and the checklist still charged as no countdown (−10) | the count of the bricks the renderer draws with the loop HUD off is the template's countdown (`hudShowsCountdown`, `MODE_HUDS` counts) | 12/12 in each language, 12/12 at 800×450; Simple 92.5 (89–95), checklist 96 (88–96; 86 before); the bot look keeps its loop HUD, uncredited, as before |
| Target's texts | "Will it break?" over the glowing segment it asked about, and "One more hit? 👇" grazing the last one | the action track records a mode's stake, Target's segment to hit next with its number (`stakes`), a text over it hides the action, and the Simple look puts a text at the edge clear of it before it weighs the balls (`stakeCoverSec`) | 12/12 in each language, 12/12 at 800×450; Simple 97, checklist 86; at the top, the bot look's place, 13 of the 24 hooks and questions sat over the segment for 0.5–2 s; placed, 22 cover none of it and two Shorts hooks 1 s, where the segment moves from the top to the bottom under the hook; the render's hook and question sit at the bottom, the segments clear |
| Bouncing Shapes' payoff | the first square at zero stopped in its corner as the dimmest thing on screen, no words, while the other went on bright | tried: a race hook ("Which one hits zero first?") with payoff words ("Zero! 🎯") in the short length, the clip ending 1.8 s after the zero – 12/12 in each language, Simple 97, checklist 84 –, and watched: the stopped square sank, faded, into the corner under the watermark while "6" went on bouncing. The mode draws a stopped shape at 35 %, no setting changes it, and one square ends the run at its zero (shown 0.5 s, G2) | hidden (`EXPERIMENTAL.box`); the aim format keeps Bullseye |
| Long clips in the studio | the brainstormer offered "long" on every template whose recipe fills it, a 63 s Classic and an 86 s Pendulum Wave were planned and kept, then refused by render; the reviewer's changeLength to long ran its seed search | the studio's menu offers each template the lengths render plays (short and standard), the panel drops a planned clip past 60 s before any role looks at it (`tooLong`), and changeLength names short or standard only there (`maxClipSec`); the brainstormer's card and menu lines name the endings and lengths each template takes | `tests/agentStudio.test.ts` |

- The whole table after the round: 34 ready bindings as 43 templates, 509 of 512 English plans passing every gate (the same
  three misses as before: Classic's one ring and Glass on one Shorts plan each, a String Battle's first hit at 1.4 s).
- Grow's fill gives up the checklist's 2 points for glow and trails: a ball the ring's size covers its own trail, and its glow
  outgrows the square the clip shows.
- A flicker over the whole picture is not measured by any rule (docs/agents/STUDIO.md, known gaps): the post-render Simple score
  reads motion, not a moiré. Shatter's binding turns its rings slowly; another mode's pattern would need its own.
- The role eval's corpus moved with Grow's clips and the menu (docs/agents/CREW-EVAL.md, run round2c).

**The second review round, findings 19–24** **[observed: Brick Smash's and Spiral Glass's 4 plan seeds × 3 platforms in the
Simple look in English, Polish and Spanish (the same counts in each), plan seeds 5–8 in the studio's 800×450 world, and the bot
look in English; the counters read on the review's own renders]**. One finding was in what the crew is told, three in what the
studio's tools say, one in the release notes, and one the first part of this round had fixed already:

| Finding | What was wrong | What changed | Measured since |
| --- | --- | --- | --- |
| The counters a mode draws | Brick Smash's "900 bricks" … "0 bricks" and Spiral Glass's x1–x7 badge were on screen, but the producer's "897 bricks down to 0" and "One ball becomes 7" were refused as numbers the clip did not have; the dossier gave the badge as no HUD, and the GLASS CLEARED banner's words named the tiles where it shows the count and the time | the run's action track reads a mode's own counter after every step (`COUNTER_MODES`, `counter`: its first and last readings, its least and its most) and those numbers are the clip's facts (`counterNumbersOf`, in `factNumbersOf` and the producer's numbers: 900, 0 and 7, while a reading on the way, 897, stays no fact to state); the badge is a HUD of Spiral Glass's own (`MODE_HUDS`, counting the balls, not down to the payoff); the screen view says what the counter reads at the start and the end; the banner's words name the count and the time | both 12/12 in each language and 12/12 at 800×450; Brick Smash as before (Simple 92.5, checklist 96); Spiral Glass Simple 89 (88–90), was 97 with its badge uncounted, checklist 86; its bot look 0/12 now (Simple 56, G6: the series label, the hook and the badge at once), where it had passed at 86 |
| Plan by template id | a waiting template was refused with its design note or outcome ("one life, its GAME OVER") | the reason the templates listing and the mode route give (`bindingWaits`): an experimental binding's measured reason, a hidden variant's own | every template of a waiting binding, by id and by mode alike (`tests/agentStudio.test.ts`) |
| An open request's links | plan.json's plans linked to http://localhost:3000 | they link to the live site, as the plan tool's do | `tests/agentStudio.test.ts` |
| The bracket and viral-bot.mjs | the refusal sent the bracket to `viral-bot.mjs` to render, which refuses `--template` without `--dry-run`; CLI.md said `plan` covers every ready template | the refusal and docs/agents/STUDIO.md say the website's Bot section renders it and `viral-bot.mjs` plans the template only, rendering the recipe in its rotation's long clips with the battle family asked for; `plan` covers 42 of the 43 | the refusal's words pinned in `tests/agentStudio.test.ts` |
| The 1.17.0 notes | "A viral template for every mode" and switches that "hide that mode's banners and counters" | "Viral templates for most modes", and what each switch hides: GLASS CLEARED and the ball count stay | `npm run changelog:check` |
| The bracket on Shorts | (the first part of this round, above) | verified: Shorts lists no bracket, a Shorts platform button drops it back to Auto, and `viral-bot.mjs --template … --platform shorts` refuses the pair | `tests/botSection.test.ts` |

- No plan moved: the counter is read beside the run, the badge costs no HUD points, and every fingerprint is unchanged.
- The whole table: 34 ready bindings as 43 templates, as after the round's findings 13–18.
- The Spiral Glass badge is the clip's own count of the balls, which its hook does not ask about. It stays on screen with the
  overlay off by design (its tip says so), so it now costs the Simple score its text on screen; the template stays ready.

**Song Ring, bound when the mode was added** **[observed: 28 plans read as the studio reads them, with the payoff's moment
(plan seeds 1–24 across English, Polish and Spanish, the three platforms and the worlds 800×600, 800×450 and 450×450), and 400
seeds of its default run]**. Song
Ring (`on-the-beat-song-ring`) joins the on the beat format with settings of its own: the mode's defaults, standard clips,
resolved. Its payoff is its final chord, 1.5 s before its run's end: the phrase has just played whole and the ring names the
tune. Its hook is its own ("Name the tune before it ends.", "Zgadnij melodię, zanim się skończy.", "Adivina la melodía antes
del final."), its post is its format's ("Which song should it play next?"), and it draws no payoff words beside the name.

| | Measured |
| --- | --- |
| Plans passing every gate | 28 of 28, gate G2 measured on the payoff's moment as the studio does (`studioKit.ts` runOfPlan): plan seeds 1–4 in English, 5–8 in Polish and 9–12 in Spanish at 800×600, 13–16 at 800×450 and 17–20 at 450×450 on Reels, 21–24 on TikTok and on Shorts |
| Simple score | 91 (90–91) |
| Checklist score | 94 (90–96): 16 of 20 for a payoff close to the clip's end on some plans, 8 of 10 for the length on Shorts |
| Clip length | 18.2–23.2 s |
| Countdown | the mode's own count of the notes lit in the hub ("3/7"), credited as the HUD's (`hudShowsCountdown`, `MODE_HUDS` counts) |
| The payoff's moment | the final chord is the run's one accented event and its one chord (four notes: root, third, fifth, octave), so it stands out from the finale lap before it (`beatStandsOut`: a chord larger than any before) |
| The default run over 400 seeds at 800×450 | it ends 15.0–24.3 s in (median 20.4 s, 399 of 400 between 15 and 25 s); the last note lights 8.8–18.1 s in (median 14.2 s); the first sung note comes 0.5–1.0 s in (median 0.5 s); the longest wait for a note is 4.6 s at the median and 8.3 s at most; 3.8 sound events a second at the median (3.7–4.0 from the 10th to the 90th percentile), never more than 0.8 s of silence; the same within 0.3 s over 100 seeds at 450×450, as the ring, the ball and its speed scale with the square |
| The same run without the help (`srh=0`) | over 400 seeds it ends 10.3–46.0 s in, 219 of them between 15 and 25 s, and a note waits up to 32.0 s |

- Watched, a Simple clip of plan seed 1 on Reels (21.8 s, rendered at 1080×1920): the hook stands at the top of the square for
  2.5 s while the first two tiles light, the count in the hub goes from 1/7 to 7/7, the last tile lights at 15.1 s, the
  playhead swings to the top and the phrase plays whole, and at 19.8 s the shared end banner names the tune over the ring
  ("TWINKLE TWINKLE", "7 notes in 15.1 s"). The planned page plays in D pentatonic, and the phrase is still Twinkle: its
  finale's notes read C5 C5 G5 G5 A5 A5 G5 off the rendered audio, each within a cent (`loopExact`: a fixed tune is never
  snapped to the page's scale). The finale is the loudest part, 74–75 dB a second against 67–71 before it.
- A fault no gate measures: until that flag the bot's pages, which play in a pentatonic scale, would have turned the phrase
  into another tune. `tests/songRing.test.ts` holds it.
- Corrected after review: the first count, 12 of 12 in each language, was read without the payoff's moment (the readiness tests
  of `tests/botTemplates.test.ts` call runSync without it), so G2 never ran. Read as the studio reads it, every plan failed G2
  (`payoffLandsPlain`: 2–3 sounds at the chord against 7–9 in the finale lap) while the chord was one plain event. It is now
  accented and four notes wide, and `tests/songRing.test.ts` reads four plans the studio's way. The same review moved the ball's
  start onto the hub's edge (the first frame read "0●7" with the ball over the count) and aims the first ball at a tile the
  playhead reaches 0.2–1 s after it lights (the first sung note came 2.0 s in at the median, 3.0 s at most).
- The whole table: 35 ready bindings as 44 templates, 49 of 49 modes bound. On the beat has 2 ready bindings of 8.

**Mode Lab's Thin Ice and Hot Potato, two games added as data (new modes lane, C2)** **[observed: plans read as the studio
reads them, with the payoff's moment: 24 for Thin Ice and 16 for Hot Potato, plan seeds across English, Polish and Spanish, the
three platforms and the worlds 800×600, 800×450 and 450×450; and 100 seeds of each game's default run]**. Two contests, so the
battle family offers them (`--family all` or `battle`), each a variant of the Mode Lab's binding with its own hook.

| Template | Its own words | Simple | Checklist | Pass every gate |
| --- | --- | --- | --- | --- |
| lab-game-blueprint-thin-ice | Thin Ice; standard only; "Bounces crack the ice. Who stays dry?" ("Odbicia kruszą lód. Kto zostanie suchy?", "El hielo se agrieta. ¿Quién sigue seco?") | 90 (87–91) | 84 (82–86) | 24/24 |
| lab-game-blueprint-hot-potato | Hot Potato; standard only; "Touch passes the bomb. Last one wins." (hidden: below) | 90 (87–91) | 86 (82–86) | 6/16 |

- Thin Ice over 100 seeds: the first ball falls 0.7–14.1 s in (median 1.8 s: a ball slides off the broken edge or drops
  through the first hole), the last colour stands 7.0–27.9 s in (median 17.3 s, 72 of 100 between 15 and 25 s), 3.1 sounds a
  second at the median (only the landings on the ice, the breaks and the falls sound), and each colour wins 30 to 38 of the 100.
- Hot Potato over 100 seeds: the last ball stands 16.0–20.6 s in (median 17.5 s, 100 of 100 between 15 and 25 s), the last
  two pass the bomb at least once on every seed, 3.7 sounds a second at the median, and each colour wins 28 to 39 of the 100.
- The C2 review (new modes lane) remade both games, so the two lines above and the table describe the games as first added.
  The winner the banner named often fell through the ice in the next two seconds (94 of 300 Thin Ice runs), most outs slid off
  a fixed broken edge, a quarter of Hot Potato's duels had no pass, and duels of one colour against itself were common. Thin
  Ice now runs its ice from wall to wall over a water line that takes a ball the moment it drops through, and a decided run
  breaks no more tiles: over 100 seeds the last colour stands 13.7–22.4 s in (median 17.6 s, 94 of 100 between 15 and 25 s),
  every ball out went through a hole, the winner still has a ball on the ice 2 s after the banner in 98 of 100, 3.1 sounds a
  second. Hot Potato now plays four balls in four colours, a longer final fuse and a nudge every 0.4 s: the last ball stands
  16.1–19.6 s in (median 17.4 s, 100 of 100 between 15 and 25 s), 3 of 100 duels have no pass, 3.1 sounds a second. The plans
  in the table were not read again after the remake.
- Hot Potato waits, hidden with its reason (`LAB_GAME_HIDDEN`): the game's title block takes the top of the square, and at
  the bottom its hook hid the moving balls on more than half of its samples on 10 of 16 plans (G5, `hookPushedOverAction`),
  with hooks of 29 to 52 characters alike. Its balls fly all over the ring, and a smaller ring (0.84 and 0.76 of the square)
  failed as often. It needs a game whose action leaves one edge of the square clear, or a hook placed off the action.
- The whole table: 35 ready bindings as 45 templates.

**Sand Plate, a new mode bound when it was added (new modes lane, C3; measured again after its review)** **[observed: plans
read as the studio reads them, with the payoff's moment: plan seeds 1–4 on reels, TikTok and Shorts in English, Polish and
Spanish, 36 plans; 30 seeds of the default run headless; two 1080×1920 renders watched (seeds 3 and 5)]**. A reveal with a hook
of its own, timed by its full chord.

| Template | Its own words | Simple | Checklist | Pass every gate |
| --- | --- | --- | --- | --- |
| reveal-sand-plate | standard only; "Every note draws a new shape." ("Każda nuta rysuje nowy wzór.", "Cada nota dibuja una figura nueva.") | 88 (88–88) | 82 (80–82) | 36/36 |

- The run's length is its settings', never the seed's: 8 notes of 2 s and the finale's 1.8 s hold, 17.8 s; the full chord
  lands 15.3 s in on the last, finest figure, a centred mandala with no corner-to-corner line (the payoff at 84 % of an 18.3 s
  clip), the plate flashes, colour floods its lines, the plate rises a little and THE FINAL SHAPE comes in under it 0.45 s
  later, held about 2 s to the end with none of the figure covered. Every note is a visible event: the sand leaps off the old
  lines and settles on the new ones within about a second (26–38 % of the grains still flying 0.25 s into a note, 10–13 % at
  its end, p10–p90), the brightest stroke moves too (no diagonal line survives a note change: 0 of 210 changes over 30 seeds,
  against 88 of 180 before the review), and the parts of the plate that shake glow in the note's colour, their lobes taking
  turns about once a second, so a settled figure still moves.
- The review measured the 2.5 s notes of the first build as mostly still (motion at 2 Hz: mean 0.0046, median 0.0029; the
  sand about 80 % on its lines 1 s into a note) and the last figure blurring in its hold (the share of grains on its lines
  falling from 0.80 at the chord to 0.53–0.56 at the end). Now the same render (seed 5) measures mean 0.0067 and median
  0.0047: better, still about half a ring mode's, since the 16 × 16 cells the motion is measured on average the swapping lobes
  of a fine figure away. The last figure sharpens in its hold instead: 0.79 of the grains on its lines at the chord, 0.86 at
  the end (0.83 at least, 30 of 30 seeds), as the floor hop follows the square of the plate's ring.
- About 3.7 sound events a second (3.5–3.8 over 30 seeds: a struck bar and the plate's hum on every note, plucks and a hiss
  that fade as the sand settles), every pitch under 800 Hz; the render measured −19.4 LUFS, no silence, the first sound at
  0.03 s, the longest quiet 2 s (the hold after the chord).
- 30 seeds, the same in the phone's 450×450 world and the laptop's 800×450 (the sand lives in plate units): every run ends
  17.8 s in with its chord at 15.3 s, one final figure (7, 9) and all five keys, no grain ever off the plate, about 0.5 ms a
  step.
- Its format's own hook asks to guess the picture, and a figure of sand is none a viewer can name, so the binding speaks its
  own (`own.sandPlate`). Its post is the format's ("What did you think it was drawing?").
- The whole table: 36 ready bindings as 46 templates, 50 of 50 modes bound. Reveal has 2 ready bindings of 4.

**Where the templates are offered** (AI studio steps 7 and 8):

- **The website's Bot section.** A Template choice beside the daily rotation lists the chosen series' ready templates, grouped
  by format, as "{Mode name} · {Format name}"; the battle family's only under All series and Battle, and on a platform only
  the templates that plan a length it takes (the second review round, above). Beside a chosen template the Length and Ending
  selects offer only what it plays. Auto, the default, keeps
  the rotation and its pinned days exactly. A Simple look switch draws the clips of both buttons in the Simple look: off by
  default for Auto, on by default for a chosen template (its own look: in the bot look its plans fail the gates it was made
  ready on, step 2's review round 1, 21), and Why this clip shows a Simple clip's score and the clarity lines G1–G7 (a clip in the bot look, busy by
  design, gets one line saying the rules judge the Simple look). `scripts/viral-bot.mjs` plans
  one template's clips in Node with `--dry-run --template <id>`, in the look `--look` names, and refuses a `--platform`,
  `--bucket` or `--ending` the template does not play.
- **Claude's studio** (docs/agents/STUDIO.md). The `templates` tool lists every ready template and `plan` plans the ones
  its render plays, all but Fight League's bracket (long only), in the Simple look; a binding that waits says why, by its
  mode and by its template's id alike. The crew judges each clip before its render and again after it, and a fix offered
  after the render is a second version of the same clip: the owner picks one.
- **The app's crew and the autopilot** are to plan from the templates in the Simple look once their own steps land (the
  owner's answer). Today the app's AI plans the recipes in the bot look.
- **Measuring what works.** A template clip's plan id, `<episode>-<template>-<seed>`, names its video, its caption file and
  its manifest entry, so its watch time, sends, saves and comments can be read back per template and per look. Until those
  numbers exist, the tiers and medians above are our own planner's, not the platforms' (§4).

Sources: instagram.com/project.jdm, a second account (its handle is left out of this repository) and instagram.com/oddplayground (profiles and 30 reel
pages, September 2026); ballsimulator.com, "How to Create Viral Bouncing Ball Videos" and "10 Pro Tips to Make Your
Bouncing Ball Videos Go Viral"; creatorflow.so, "Instagram Algorithm 2026: What Changed"; clixie.ai, "Instagram
algorithm 2026: the 4 ranking signals that matter"; reddit.com/r/learnprogramming, "how to make bouncing balls tiktok
videos" (implementation notes only).

## 6. What is trending: the trend data and how to use it

The playbook above is research from September 2026. What goes viral moves faster, so the owner decided (October 2026) that
agents study other creators' trending and viral simulation videos and feed what they learn into the app. The data lives in
`src/content/trends.json`, and the app's AI reads it fresh; it never reads this section, whose findings are one day's
(`docs/agents/CLI.md`, under `npm run trends`, says how the data is made, read and refreshed). This section is for people:
how to read the numbers, and what the first runs found.

- **How to read it.** A run is a few dozen videos on one day: tendencies, not laws. A pattern is "clear" from 5 videos,
  |ρ| of 0.4, a two-sided p-value of ρ below 0.05 and a step's difference, a "hint" from 3 videos, |ρ| of 0.3, p below 0.2
  and half a step, and it is dropped when one search on its own says the opposite. The p-value is what makes the bar
  depend on the sample: ρ has to reach 1.0 over 5 videos, 0.74 over 8 and 0.45 over 20, and a pattern of fewer than 20
  videos is a hunch to test, not a finding. Every pattern says its n and p, and the prompt tags every advice with what it
  rests on: a pattern's ρ, n and p, or "benchmark" when the most viewed do it but the rest as well. A trait whose
  searches' most viewed differ by more than two steps (one search's top is dark, another's light) is "split": no advice
  comes from it, and the prompt gives its range by search. A theme is advice only from three videos, when they rank above
  the other videos with and without the best of them, and never for "satisfying", which most titles of the genre carry:
  summed views never decide it, since one hit would. When a site refuses a download, `inspire` sees a YouTube video
  through its public stills (the opening frame, 25, 50 and 75 % and the cover): its colours then come from four moments,
  and its motion and sound are unknown.

### What the October 2026 runs found

These are the numbers of 26 October 2026, frozen: `npm run trends` refreshes `trends.json`, not this list, so whoever
refreshes the data rewrites it from the new reports (or marks it as the older runs'). A refresh replaces the summary with
the reports it is given and only those, and the reports live in the git-ignored `.agent-out/`: keep the earlier runs'
report.json files and pass them again to merge them, or the summary forgets them. The app marks a summary old 60 days
after its date and stops reading it after 120, so refresh it about once a month.

Two searches on 26 October 2026, "ball simulation" (mostly 2D clips) and "satisfying physics simulation shorts" (read from
#physicssimulation, mostly 3D renders), gave 39 short-form videos on YouTube Shorts, 14.5 million views together. YouTube
refused every download from the server, so none was measured whole: the colours come from the public stills of all 39
(the second pass of the day; the first read only the top 8 of each search, so its "most viewed" and "rest" were both in
the top 40 %). The 3D search has five times the views of the 2D one, so each search is read on its own and the two are
pooled by rank, never by views.

- **Short clips.** In "ball simulation" the most viewed third runs 11 s against 24 s for the rest (ρ −0.55, n 20, p
  0.01: the one clear pattern of that search). In the 3D search length does not separate them (11 s against 9 s, ρ +0.29,
  p 0.21), so the pooled numbers show no pattern (ρ −0.04 over 39): the summary's "11 s" is a benchmark. Our 10–15 s clips
  fit **[observed]**.
- **Light pictures; the saturation depends on the search.** In both searches the most viewed are lighter than the rest:
  "ball simulation" brightness 0.39 against 0.10 and dark share 0.04 against 0.64 (most of its lower ranks are
  near-black clips), the 3D search 0.60 against 0.52 (ρ +0.34, n 20, p 0.14: a hint) with no video darker than a dark
  share of 0.15. But a dark clip can top a list: the second most viewed of "ball simulation" (734,000 views) is almost black (dark share
  0.97, brightness 0.03), and 3 of its 7 most viewed have a dark share of 0.4 or more. Saturation goes the other way
  between the searches: the most viewed 2D clips are more saturated than the rest (0.57 against 0.24), the 3D renders
  are not (0.31 against 0.29). The "calm colours" pattern of the first pass (saturation 0.32 against 0.59, ρ −0.52 over
  only 8 videos, p 0.20: a hint by today's bar, though the old one called it clear) was the 3D renders' muted look
  against the 2D clips', not what separates the most viewed **[observed]**. Our test renders measured a brightness of
  0.06 and a dark share of 0.90, darker than nearly every trending clip: try a light-to-mid background on a few renders
  (a gradient of its own colours, `bg1` and `bg2` with `bgt` gradient: every theme's background is dark, so no theme
  gives it), and saturated colours for 2D clips, before making either a default **[inferred]**.
- **Themes.** Only "drops and piles" ranks above the rest: its 4 videos have a median view percentile of 63 against 47
  for the others (58 without the best of them). The "×5 escaping rings" and "×4.9 loops" of the first pass were both
  carried by one video, "This Ball Is Trapped in a Perfect Loop" (3.6 million views, a quarter of the pool, 96 and 98 %
  of the two themes' views), and the other "escape" was an apple bursting "out" of a grid; mazes rank high (86 against
  47) but are two videos. Battles and "vs" crashes are a third of the videos and rank below the others (32 against 61)
  **[observed]**.
- **Title formats.** A versus in 28 % of the titles ("Glass Pipes vs Soft Body"), a question in 18 %, a scale stepped up
  in 15 % ("0% vs 100% Softness", "Small to Big") and a numbered series in 13 %. Only the series is more common among the
  most viewed third (13 of the 39 titles): 23 % against 8 % of the rest ("Day 56 → 1K Subscribers"); the others are rarer
  there (a versus 15 against 35 %, a question 8 against 23 %, a scale stepped up 8 against 19 %), so they are common, not
  trending **[observed]**.
- **What the stills showed.** A big label on screen that names the variable and its level, stepped up through the clip
  (1 m FACE → 16k FACE, 0% SOFT → 100% SOFT, 9% POWER → 100% POWER), or a running counter (the rings left: 200 → 52);
  3D balls poured into a grid or a pile; escape rings and glass spirals with a counter on a black background; and often
  an empty stage in the opening frame, with the action by the first quarter **[observed]**.
- **What to make of it.** A numbered daily series; an escalation clip, the same seed with one number stepped up and a
  `progress` or `text` caption naming the level (the stills show it on screen, though titles that say so are rarer among
  the most viewed: test it); drops into a grid or a pile (`drop`, `conveyor`, `accumulation`); a
  `wallCounter` or `progress` caption on every escape and spiral clip; 11–15 s; and the playbook's motion in frame one
  still stands, as the trending openings that start empty are 3D renders we do not make **[inferred]**.

Sources: the `inspire` reports of 26 October 2026: the second pass (`.agent-out/inspiration/2026-10-26-ball-simulation/`,
`.agent-out/inspiration/2026-10-26-satisfying-physics-simulation-shorts/`), which `src/content/trends.json` sums up with
the links, and the first (the same folders with `-run1`).
