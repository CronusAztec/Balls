# Changelog

The releases of JumpingBallsLive, newest first: the website ("Website x.y.z") and the Windows app ("Windows app x.y.z").
The website's version is the `version` in `package.json`, the Windows app's is the one in `desktop/package.json`.
The site shows the same list, in English, Polish and Spanish, at `/changelog`.

This file is generated from `src/content/changelog.json`. Do not edit it by hand: change the entry there, then run `npm run changelog`.
`npm run changelog:check` fails when this file is out of date.

## Website 1.24.1 · 2027-01-01

Small fixes for fights, publishing and the studio

### Improved

- In Fight League, Surprise me now picks fights that either side can win, in duels and in teams of two. You can still choose every pair by hand.
- When a platform refuses a post, Publish says so in plain words first. The platform's own message is under Error details.
- Captions written by the Windows app's AI and posts it plans now keep to five hashtags, and a planned clip's post says its question once.
- The playbook score now counts the question a clip opens with as its hook, so such a clip scores higher than before.
- Tips, notes and error messages in the studio and the Windows app now read as short, plain sentences.

### Fixed

- Publish now gives a Fight League clip the question it shows as its title, for example Thor or Loki. Before, every fight was called Who wins.
- A recording that its Clip Length ends before the run is over now says so on its result, as a fast export does.
- In the theme Plate, Classic, Lines and Paint now show their result at the end of a clip with captions of your own too.
- On a laptop, the answer of Make me a clip in Fight League is no longer hidden under the panel. On a phone, a finished export shows a tick.
- After you open an older planned link, Make me a clip starts from the normal look again. The opened link keeps its own look.

## Website 1.24.0 · 2026-12-31

Fight League rebuilt, with a weapon that grows

### New

- Fight League has new Heavy rules. Blows are fewer and harder, and a hurt fighter's weapon grows, so the one behind can still win.
- In the theme Plate a fight has a new picture. The clip asks who will win, and a health bar for each side stands above the arena. The last blow cuts the loser in two.
- In Plate the fighters and their weapons are drawn anew. Two fighters of a similar colour are now told apart.
- Struck is a new set of fight sounds. A blade, a hammer and a fist each sound different, and a hard blow sounds heavier. A new fight starts with it.

### Improved

- Under the Heavy rules the fight starts after half a second, with no card before it, and the clip ends two seconds after the last blow.
- The Fight League panel starts with the two fighters as pictures. Below them are the format, ready matchups and the fight's length. Every other setting is under More fight settings.
- You can find a fighter by name, weapon or power. The list is in groups such as Comics, Games and Anime.
- In Fight League, Make me a clip keeps your matchup and looks for a good run of it. It no longer writes a title or a caption.
- Older links and presets play the same fight, with the same winner. The ones in Plate show it in the new picture.
- For the old rules in a new fight, open More fight settings and choose Classic under Fight rules.

## Website 1.23.0 · 2026-12-30

A ball video guide with sources, and new tools for posting

### New

- The ball video guide is rewritten. It has six steps, each with its tool and its dated sources, and says what nobody knows.
- Same run, other opening exports the run again with a second line at the top. The run stays the same, so you can compare the two openings.
- Publish can save a cover picture from the finished clip. It is taken before the result is on screen.
- A clip that stops before its run ends now says so on its result, with a link to Clip check.

### Improved

- In Publish, the title and caption of a clip start with the question it shows. The post gets no more than five hashtags unless you type more.
- Publish shows a platform's rule when your clip meets it, such as a reel over 3 minutes. The notes never stop a post.
- Make me a clip now looks for a run whose winner is not clear early, in modes where sides compete.
- The Clip planner says that its posting times are a starting point, and tells you when all its clips share one template.

### Fixed

- The Clip editor no longer covers or crops out the question of a clip that already shows one.

## Website 1.22.0 · 2026-12-29

A light site, a calmer studio and a new look for clips

### New

- The site has a new look. Pages are light with black type, and the colour comes from the clips. The studio stays dark.
- Every mode now opens in a new look, the theme Plate. It draws flat shapes on a dark ground, with no glow. Today's run and past daily runs are drawn in it too.
- In Plate a clip starts with a short line, most often a question such as Will it get out? A count stands beside it. When the run ends, the result takes the line's place.
- The question is yours to change. Under Recording, Your Own Question takes your words and Question in the Clip turns it off.

### Improved

- A theme you pick stays when you change the mode. Old links, saved presets and project files keep their colours and play the same run.
- The themes are together under Visual Effects. The one called Default is now named Spectrum. It brings back a mode's own colours.
- Clips from Make me a clip and the Clip planner open in Plate too, with the hook as their first line. If you have picked another theme, they keep it.
- The words a mode draws in a clip now share one typeface and are no longer in capitals. This goes for every look, so the words in an old link change too.
- The studio is calmer. On a wide screen the stage has the shape of your clip. The run's details stand beside it, the buttons in one line below.
- The studio's settings are plain rows, and on a wide screen their tabs stand in three groups. One filled button at a time shows the next step, such as Export this run.
- The stage now shows the picture as the clip will have it, words and background included. It stays the same before, during and after a recording.
- The mode cards have new pictures, taken in Plate. The gallery opens with a first look for every mode, and the looks it had before follow. Their links are unchanged.
- The home page and Change mode now list the modes by family, each with a short description. On a wide screen a picture shows the mode you point at.
- On a phone the home page loads far less at first. The clip at the top starts when you scroll to it or press Play.
- A link you post shows a new picture, with a frame from a real run. The page of every mode has its own in English, Polish and Spanish.
- The logo is new, a ball just outside the gap of a ring. The tab icon, the installed site's icon and the offline page match it.
- On a phone the stage has your clip's shape. The bar below keeps its height when a run or an export ends. Tap the clock for the run's details and Find Simulation.
- Held sideways, a phone gives the stage its full height. The settings and dialogs keep clear of the on-screen keyboard. Record Video turns into a stop square while it records.
- The pricing page shows three plain plans, Free, Pro monthly and Pro yearly, with a picture of the watermark. The prices are the same.
- Words across the site and the studio are plainer in all three languages. The home page speaks of today's run, not of a seed. A found run simply says how long it lasts.
- When a mode can flash in the look you use, the studio now says so before the run starts. The settings also read in high contrast. Any file in them can be chosen with the keyboard.
- The Changelog groups its notes by kind, and its link has moved from the header to the footer. The Press page has a Copy button for each description.

### Fixed

- A payment that cannot start now says why under the button you pressed, in your language. Before, the line could stand below the screen and in English.
- The pay buttons work again when you go back from the checkout to the page. Before, they could stay busy until you reloaded it.
- On the Account page an error now stands under the field it is about. When you change the password or delete the account, a wrong password no longer blames the email too.
- The progress of a finished run's export now counts to the run's own end. Before, a run shorter than the clip could jump from part of the way straight to done.
- The settings search now finds Ball Glow, Wall Glow and Reactive BG by name. Plate does not draw them, so they are off while it is on.
- In Polish and Spanish the studio now writes seconds with a comma, such as 28,4 s. A line on a Polish page no longer ends on a one-letter word.
- Start pressed right after the studio opens on a slow phone now plays the run. Before, the run could stand at zero.

## Website 1.21.1 · 2026-12-26

Square, landscape and zoomed clips, tidied up

### Fixed

- The Loop HUD's title and counter now stand above and below the picture in a square or landscape clip, not on it.
- In a vertical clip with Camera Zoom, the rings now fade out above and below the picture. Before, they ended in a straight cut.
- A long Top Text or Bottom Text at a big Text Size now shrinks to fit the frame. Before, its first and last letters were cut off.
- Neon Web now paints its web on smooth pages and in the fast export too, and its gallery picture shows it.
- After Make me a clip, Find Simulation now looks for a run as long as the clip. Before, it could pick a run longer than the seconds the clip names.
- The finished daily challenge no longer covers the run's verdict. On a phone, the row above the tabs says it is done and copies its link.
- A video recorded at a speed other than 1x now says so in its result, for example 8x.
- The Clip editor no longer shows an old cut's length while a video opens, or beside a video it cannot open.
- On a phone held sideways, a finished export now shows its length, size and watermark tag in full.
- After Export this run from the keyboard, the finished clip's buttons are now the next Tabs. Publish is three Tabs away.
- Turning a phone while Find Simulation searches or a clip is made now gives a run for the new frame, with the length the page says.

## Website 1.21.0 · 2026-12-17

Words to post, a cut that keeps the ending and a clip check

### New

- Publish now has a Copy button on each platform's tab. It copies the caption and hashtags the way that platform takes them, and on YouTube the title and the description apart. Copying is free.
- A clip from Make me a clip now opens Publish with its own hook, its question and up to five hashtags. A clip made by hand opens with its mode's own description.
- The Clip editor now opens a finished run's export on a cut of 8 to 15 s that keeps the ending, marked on the scrub bar. A cut that stops short says so. Suggest a cut and My last cut switch between it and yours.
- A saved preset and a project file now keep the run you found. Load one and the same run plays again.
- Recording has a new Clip check. It plays your run ahead and says when the first sound comes, whether the run ends inside the clip and whether words open it. Its rules are this site's own, and it says so.

### Improved

- The quick share buttons now carry the Pro tag, and the line under them says what is free and what is Pro.
- Saved Presets now opens on your own presets. The Bouncing Orbs presets sit below them.
- On a phone, pressing Find no longer moves the bar under the stage, and the settings sheet slides up solid. A found run and a finished export now fade in instead of jumping in.
- The foot of the settings panel keeps one height in every group, and slider tracks use the site's own colours.
- On a phone the home page's row of four now shows Square Battle Royale in place of Fight League. The preview's badge reads Running, and Install app is a full-size button.
- Words drawn on a clip are plainer. Sound Vortex counts balls IN, String Battle carries its own name, and Maze Escape states its rule when a ball gets out.
- A planned clip's verdict, counters and closing question are now plain text with no emoji.
- A planned post's common hashtags drop #asmr and the extra spellings of satisfying, and its note calls the posting time the planner's own slot. Above the planned clips, a line says the score is this site's own checklist.
- The site's pages and tips now say what the tool or a setting does, with no promise about views.
- Some gallery looks, such as Neon Web, show less on screen so the run reads, and their pictures show what they now play. An old shared link to one of them plays as before but no longer lights its chip in the Looks row.
- The search in the settings panel now finds each word you type on its own, in any order.

### Fixed

- A Glass Smash post no longer carries rhythm hashtags.
- On a phone the pricing table now shows its Free and Pro columns, not the feature names alone.
- The seed over the stage keeps one width, so Time and Format no longer shift when the run changes.
- The fast export's progress now shows its frame count in full instead of cutting it off.
- The clip planner's Series, Length and Ending lists now show the chosen words whole.
- A file dropped on the panel that cannot be opened now says so in view, not far down the panel.
- Export this run, pressed from the keyboard, now hands the focus to the export's Cancel instead of losing it.

## Website 1.20.0 · 2026-12-14

Two new games in Mode Lab and a studio that keeps your run

### New

- Mode Lab has a new game, Wake the Sleepers. A touch from red or blue can wake a grey ball for that colour, and once nobody sleeps the bigger colour wins.
- Mode Lab's other new game is Bar Jump, where four balls leap on every bar of the song to smash the bricks above. Both new games have a look on the gallery's Lab shelf and in the studio's Looks row.
- The home page now offers Continue where you left off, back to your last studio in one tap. Its moving preview can be paused, and a phone held upright no longer shows Download for Windows at the top.

### Improved

- Copy link to this run and Export this run now give back exactly what you watched, on a page's first run too. Where fast export works, Export this run keeps the whole run, even past the Clip Length.
- Copy share link pressed mid-run now links to the run you are watching. Record Video pressed mid-run starts that run over and records it from its first frame. A split-screen race works as before.
- On a phone the end of a run no longer scrolls the page or moves the stage. One row above the tabs offers Export, Copy link to this run and Next mode.
- Fast export and Record Video now end with one result, the same on every screen, and the page no longer scrolls for it. It offers Download again, Copy link to this run and Publish.
- Search now finds a Mode Lab game by its name, such as Last One In, and opens it. It works on the home page, in the studio's mode picker and with Ctrl+K.
- Find now offers a length each look's runs reach. Before, looks such as Mode Lab's games, Fight League and Sand Plate offered 30 s, which their runs never reached.
- The Challenge look now plays the way its mode opens, so its run ends inside the clip, often in about 12 s in Classic and Target. The daily challenge itself, and every link to a past one, plays as before.
- Where the Challenge look now plays just like another look, as in Glass Smash and Capture the Flag, it leaves the studio's Looks row and the mode's page.
- Land Claim's card look and the gallery's Four Flags now play runs of about 16 s instead of under 10 s, and most still end in a close battle.
- The studio has less to download, so it opens sooner on a slow connection. If a piece of it fails to arrive, the page now reloads once by itself, straight away.
- A tapped card or link now dims at once while its page loads, and links inside sentences are underlined. Opening the studio from the keyboard puts you on Pause, and Escape cancels a running export.
- With reduced motion on, the home page's preview now starts paused, and an escape in Mode Lab shows a small fading ring instead of a bright flash.
- A large phone held sideways now fits the whole stage, Start Simulator and the playback bar in the first screen. The home page's buttons fit there too.
- On a phone held sideways, the stage's ready note and Make me a clip now share one row at its foot. On a large one, Show Advanced Options now scrolls with the settings, which leaves them more room.
- The studio's Mode block now puts the mode's own settings right under the three steps. On a wide stage a frame now shows what a 9:16 clip records.
- The run clock now stops on the second the Run over line names instead of counting on while the verdict shows. The clip length beside it turns green once a run reaches it. A split-screen race keeps its clock as before.
- On a touch screen, a tap far along a slider such as Ball Speed now stops at the end of its usual range. A drag or a typed number still goes past it.
- The studio now names the Mode Lab game you play, such as Last One In, above the stage and in the Mode block. Continue where you left off, a clip's Publish card and a Batch Render row name it too.
- Make me a clip keeps the Mode Lab game you play, and a screen reader hears its name when the clip is ready.
- When a run ends, a screen reader now also hears the verdict drawn on the stage, in Mode Lab and in many modes, such as Fight League and Square Racing Grand Prix. With Teams on, it hears the winning team too.
- Last One In now starts with its balls apart and aimed inward, so no two touch at the start. Links to its runs shared before 1.20.0 start differently.
- At the end of a Mode Lab run, the banner no longer hides a winning ball under it. Exits look like lit doorways, and Grow or Go shows from the start how big a ball still fits.
- String Battle now opens without the FLASHING LIGHTS badge, and when the threads crown the winner at the time limit, its banner reads MOST THREADS HELD. In the Circle style, 0% chips no longer show mid-battle.
- Maze Escape now opens with each racer painting its corridors in a darker shade of its own colour, so you can tell whose path is whose, and the scoreboard reads bigger.
- Double Pendulum Harp now opens on three pendulums that split apart within seconds. Spinning Hoops now opens on a run that ends at 19 s, soon after all eight beads are up.
- Focus Shot, Chord Stars and Colour Sort now open on a shorter clip of one or two whole loops, instead of the same loop up to five times.
- Several lines read better in Polish and Spanish, and a few in English too, such as Double Pendulum Harp's card line. Hot Potato's How it plays now says the spark, not a ball called spark.
- The cards and gallery pictures of the changed modes and Mode Lab games show what they now play. Shared in Polish or Spanish, a link to Mode Lab's page now shows its picture in that language.

### Fixed

- A Mode Lab link with no balls now ends at once instead of showing an empty ring for a minute.
- In Mode Lab's Tier Climb, a rare run whose orbs stop merging now ends at its top tier about 5 s after the last merge, instead of standing still until the two-minute limit.
- On the pricing page, a long payment button label now wraps inside its button on a narrow phone instead of running past its edges.

## Website 1.19.0 · 2026-12-13

An easier phone studio and runs that end in time

### New

- Mode Lab has a new game, Last One In. A ball that slips through the one gap in a turning ring is out, and the last colour inside wins.
- Mode Lab now has six finished looks, not two. They sit on the gallery's Lab shelf, on Mode Lab's page and in the studio's Looks row.
- A finished run offers Next mode, with the name of the mode that follows, and it plays at once. On a small phone the stage and its ending stay whole under the header.
- Six more links now open a run that plays, such as the changelog's Try links and the footer's Studio link. The TikTok guide ends with six looks to try and a link to the modes.
- Search finds a mode by the game it reminds you of, or by words such as who wins and asmr. Mode Lab's games come up by name, and the footer links to all modes.

### Improved

- On a phone a fast export keeps the page as wide as the screen, with Cancel in reach. The open settings sheet shows more settings, and sliders are easier to grab.
- On a phone the Mode tab brings Make me a clip and the three steps back in one tap. Make me a clip now comes first, right under the mode card.
- Find shows the run it found on the stage, ready to play from Resume. On a phone the Find block has its own button, and it brings the stage back into view.
- The studio no longer shows ball and theme settings that change nothing in a mode, such as Ball Color in Wave Tank or Ball Size in Grow.
- A double tap on Record Video no longer saves an empty file. A mode change or Reset All ends the clip where you tapped. Your browser now asks before you leave during an export or a recording.
- Square Battle Royale opens on twelve fast squares, and Portal on a faster ball. Both now end inside a 30 s clip on almost every first visit.
- The gallery's Neon Web, Neon Escape and Four in the Maze now end inside a 30 s clip on a fresh run too. Sunset Keep-Up plays to a goal of 15 catches.
- Find offers a length the run can reach on more looks, such as Marimba Pachinko and Land Claim's pyramid. Ball Drop's card look and Power Layers' 800 Layers get one too.
- Power Layers shows the layers left as a big count, and each hit shows how many it broke. Bouncing Orbs counts down to IN PHASE, and Maze Escape's racers wear a ring that stands out.
- Colour Sort opens on balls nearly twice as wide that sort and mix again several times in a clip. Focus Shot fires a fresh volley every 3 s, and Brick Smash opens on six bigger balls.
- No more white specks down the stage's right edge. A screen reader names the stage after its mode and says once when a run is over. The keyboard keeps its place as a run or an export starts.
- Several mode card lines read better in Polish and Spanish, and Wave Tank's and Land Claim's in English too.
- Asked whether the studio works on a phone, the FAQ now says yes and how.
- The cards and gallery pictures of the changed modes show what they now play. Seven older gallery pictures were drawn again too.

### Fixed

- A page that breaks no longer leaves a black screen with an English error. It reloads once or says so in your language, with a way home. A fast export that fails to load says so too.
- Brick Smash's counter reads 1 brick, not 1 bricks.
- When String Battle's Circle style ends on a winner with none of the rim, the banner shows the name alone, not 0%.
- In Mode Lab's Peg Race, the balls left in the bowl no longer fall out through the exit once a colour has won.

## Website 1.18.0 · 2026-12-13

Song Ring, Sand Plate and rebuilt modes

### New

- Song Ring is a new mode in the Music family. A ball lights up a tune one bounce at a time. At the end the ring names the tune.
- Sand Plate is a new mode in the Loops family. Every note shakes the sand on a ringing plate into a finer shape. The last note floods it with colour.
- Click a mode card, a look or Open in the studio, and the run starts at once. A card opens the look its picture shows. A link someone shares with you still waits for you to start it.
- The studio's Mode group starts with a row of looks, and Undo takes one back. Make me a clip plans a clip of your mode and plays it to the mode's own finish.
- Every mode has a page of its own. It says how the mode plays, shows its looks and opens it in the studio. The modes index lists every page, family by family.
- The home page groups the modes into seven families, with a search and a sort. Search by name or by what you want to see, such as race or music. A mode from the last two versions wears a New badge.
- Mode Lab has two new games. In Thin Ice every bounce cracks the ice. In Hot Potato, whoever holds the bomb when its fuse runs out is out.
- String Battle has a Steady Verdict switch that crowns the ball that led the last seconds. Maze Escape can end at the first exit, and Paddle Keep-Up has a Goal to reach.
- Accumulation can keep its first ball away from the gap until it freezes. Shatter can cut its inner rings into even bricks, so a broken one lets the ball through.

### Improved

- Opened from the site, most modes now start on a look that ends inside a 30 s clip. Bullseye, Sound Vortex and Paddle Keep-Up reach their end in time, and Reset brings that look back.
- Every ending sits on a dark plate you can read over the balls. Many endings no longer fall silent. A closing chord rings on to the end of the clip.
- Shatter cracks a brick with every bounce, and the whole wall falls apart once the ball is out. Merge Ring ends on its final form or an overflow, and Territory's board swings both ways.
- Wave Tank lights its water with its own ripples, and Beat Machines play tunes you know. Lines draws rainbow string art on a ring that plays like a keyboard.
- Circle Illusion builds its trick ball by ball before it shows the circle. Collision Playground pours its jar out in plain sight, and Portal shows the charges each portal has left.
- Multiply can race one ball to a swarm. Grow fills its ring to the brim, and Paint covers its whole canvas. Each one finishes inside a 30 s clip.
- Glass Smash looks and sounds like glass, and Bouncing Shapes ends on a corner with confetti. Beat Runner runs a neon course to its own drum beat.
- Conveyor Belt counts its balls out in big numbers, and Capture the Flag flies a big flag home. Ball Drop colours each ball by its note and ends on a chord.
- Classic lights the ring the ball has to beat, and its tone climbs towards the way out. Color Match shows its rule, and Accumulation turns its frozen balls to ice.
- Chord Stars opens on a bright pentagram and lights each star in turn before they close. Spinning Hoops ends with all eight beads up, and Beat Drop builds bar by bar.
- Every mode has a finished look in the gallery. Neon Escape, Paint the Circle and Matrix Growth now end inside a 30 s clip. The gallery filters by mode, and the home page offers six looks to start from.
- Every page has a Modes link in the header and the phone menu. Switching language keeps your page and your place. The studio's Back arrow returns to the page you came from.
- An address typed without a language, such as /pricing/, opens that page in your browser's language. The 404 page speaks your language too, and its language links work.
- On a phone or an upright tablet, the stage stays in view while you change a setting. The run keeps playing. On a laptop the settings sit beside the stage.
- The studio opens with three steps and the six settings you change first. Undo or Ctrl+Z takes a change back, and the studio offers to continue where you left off.
- Your link and the address bar keep the run you found, and a phone opens its share sheet. When a run ends, you can export it, copy its link or start a new one.
- Fast exports and batch renders of quiet clips now come out louder. A clip with few sounds, such as Bullseye, plays about as loud as other short videos.
- Links shared before this version keep their settings, even where a mode now opens on a new look. Shatter and Territory play differently now, so their old links play a new run.

### Fixed

- Rings no longer blink out for a frame in ring clips. Every dropdown shows its arrow again.
- Fight League's Make a clip no longer crowns a question mark after a double knockout. It now looks for a fight that someone wins.
- The pricing table scrolls with the keyboard. A screen reader names each Fight League fighter button by what it shows.

## Windows app 1.7.0 · 2026-11-02

Viral templates and the Simple look in the app

### New

- The Clip planner's new Template choice comes to the app, with viral templates for most modes. A chosen template plays in the calm Simple look.
- Journey's Stage HUD switch and Spiral Glass's Spiral HUD switch come to the app too. Off, they hide the mode's own banners and counters.

### Fixed

- A TikTok text on the approval card now stops at 2,000 characters, the most Postiz takes. Before, a longer text was refused when you sent it.
- A TikTok post that promotes your own brand can now be seen by you only. TikTok refuses that only for branded content.

## Website 1.17.0 · 2026-11-02

Viral templates for most modes in the Clip planner

### New

- The Clip planner has a new Template choice, with viral templates for most modes. Pick one, and Plan clips makes clips from it. Auto keeps the daily mix.
- A new Simple look switch draws the clips dark and calm, with one line of text at a time. It is on for a chosen template and off for Auto.
- Journey has a Stage HUD switch and Spiral Glass a Spiral HUD switch. Off, they hide Journey's stage banners, map and clock and Spiral Glass's title, tile count and question. The run stays the same.

### Improved

- Why this clip now shows a Simple clip's score and seven clarity checks. A check that fails says why.

## Windows app 1.6.0 · 2026-10-27

Mode Lab and a playbook score for the clips you render

### New

- Clips you render get a playbook score from 0 to 100, but not their TikTok cuts. The Library, the Render queue and the approval card show it with its reasons. It is only advice and never holds a post back.
- The app now has Mode Lab, with six new games built from rules. Each game has its own sliders and ends by itself.

### Improved

- The Slow motion switch and the sliders that go further come to the app too. Turn Slow motion off and a knockout plays at normal speed.
- The Render queue takes any frame rate from 30 up. Type one in the field beside 30 and 60 and it joins them as a choice of its own.

## Website 1.16.1 · 2026-10-27

Clearer words in Paddle Keep-Up and the Clip planner

### Fixed

- Paddle Keep-Up's Skill past 100% now says it plays 100%. Before, the note said your number ran as typed. The link still keeps the number you typed.
- The Clip planner now names the countdown in plain words, like wall counter or health bars. Before, Why this clip showed a code such as walls or hp. The downloaded ZIP names it the same way.

## Website 1.16.0 · 2026-10-26

A Slow motion switch and sliders that go further

### New

- Ball & Physics has a new Slow motion switch, on by default. Turn it off and a near miss, a bullseye or a knockout plays at normal speed. Exported videos follow the switch too.
- Numbers below a slider's start now work where they still make sense. Type 1 for a single target, or make a clip of 3 seconds. Links, project files and batch renders keep them.
- Double Pendulum Harp now swings a chain of up to 64 arms. Five fixed limits became settings, like the Swarm Limit and Paddle Keep-Up's Top Tempo. Each starts where it was.

### Improved

- The Wide sliders switch is now on by default. The sliders stretch far past their usual range, the clip length and the BPM included. Find Simulation and the Clip editor get number fields too.
- Mode Lab's number fields go below the slider too, as far as each game allows. Type a number the game does not allow and the field names the limit. When a link holds one, the field says what the game plays instead.

### Fixed

- Spiral Glass takes a Glass Strength past 255. Before, 256 played as 0 and 300 as 44. A Wall Bounciness above 100% now adds its kick on pegs and bumpers too.
- Short links and project files keep big setups whole, like a thousand obstacles or long note lists. Before, the end was cut off. When a setup is too big for a short link, the full link is copied.

## Website 1.15.0 · 2026-10-25

Mode Lab and six new games built from rules

### New

- Mode Lab brings six new games built from rules. Glass that hatches balls, rings that double every ball and a race through pegs. Every game ends by itself.
- Every game has its own sliders, like how many rings or how strong the glass is. Check playability tells you whether your version still plays to an ending.
- Copy link shares the game with your settings. Playing and sharing are free, and free videos carry the watermark as always.

## Website 1.14.1 · 2026-10-21

Readable Fight League names and exact loops

### Fixed

- Fight League's noir stage keeps long ability names readable. A name too long for its column takes two lines instead of shrinking to tiny text.
- A Fill and loop fast export always ends on a whole number of loops. Before, a clip could come out one frame short per loop.

## Website 1.14.0 · 2026-10-21

Cut clips for TikTok, and a smooth Merge Ring

### New

- The new Clip editor cuts a finished video for TikTok. Pick the start and the length, crop in on the action and put a hook at the top.
- Open it with Edit for TikTok on a clip in the Publish list. The cut ends on a Make your own card and downloads. Free cuts carry the watermark.

### Fixed

- Merge Ring runs smoothly on phones and big screens. Its glowing rim, merge halos and tier ladder are drawn once instead of blurred again every frame.

## Windows app 1.5.0 · 2026-10-21

An update button, and the AI cuts clips for TikTok

### New

- The top bar has an update button on every tab. It checks, shows the download and offers Restart and update when the update is ready.
- Edit for TikTok in the Library opens the Clip editor and saves the cut next to the clip. Suggest with AI proposes a cut for you.
- Make videos can also cut each clip for TikTok after rendering. Tick Start rendering right away and one prompt fills the Library with clips and their cuts.

### Improved

- Check for updates now works with Update automatically off. A manual check downloads the update and you choose when to restart.
- The portable app says it does not update itself and links to the download page for the latest version.

## Website 1.13.0 · 2026-10-20

Fight League's big hits freeze the frame

### Improved

- Fight League hits harder. The big signature blows take up to half the foe's health. Every big hit freezes the frame, rings the arena and slams a huge number on screen.

## Website 1.12.1 · 2026-10-20

Power Layers breaks layer by layer, smoother merges

### Improved

- Power Layers: the ball drills down through the stack one layer at a time. Every layer cracks with its own glassy note that climbs the scale, and showers its own colour.

### Fixed

- Merge Ring: balls land softly and settle into a pile instead of bouncing around forever, and a big ball is no longer shoved aside by a small one.
- Spiral Glass: the spiral is a real wall now. Balls run the channel, eat the glass along it from the entrance in and queue behind the front ball, and every ball in the queue helps grind.

## Website 1.12.0 · 2026-10-20

Merge Ring and Spiral Glass join the modes

### New

- Merge Ring is a new rhythm mode. Balls drop through a chute into a rainbow ring and two of the same tier fuse into the next one. The run ends with the final form or an overflow.
- Every tier has its own emblem, colour and note. A ladder beside the ring lights the tiers reached, and Find Simulation searches for the final form at your clip length.
- Spiral Glass is a new rhythm mode. Balls circle a spiral of frosted glass and chip it away from the outside in, and every lap past the badge adds a ball. The run ends when the glass is cleared.

### Improved

- Fight League opens on a new noir stage. A black arena with a white outline, the weapons and a pixel title above it, a stats block below, and every hit bursts into white particles, debris and sparks.

## Windows app 1.4.1 · 2026-10-19

Third-party licences in the Help menu

### New

- Help has a Third-party licences entry. It opens the notices file: ffmpeg under the GPL with an offer of its source code, Electron, Chromium, llama.cpp, the fonts and the model licences.

### Improved

- The model list no longer offers Qwen2.5 3B, whose licence allows research only. Qwen3 4B covers that size and allows commercial use.

## Website 1.11.1 · 2026-10-19

Clearer terms, a licences page and one secure address

### New

- A third-party licences page lists the packages and fonts the site is built with, each with its licence text.

### Improved

- The terms add the EU and UK right of withdrawal, keep your consumer rights in the liability and warranty clauses, and add an age rule, AI features, how to report content and the law that applies.
- The privacy policy names the legal basis of each use, the retention periods, where the data goes, the one-month answer time and a switch that turns the action counts off in your browser.
- Plain http addresses and the www address now lead to the secure bare domain, and the site publishes a security.txt for researchers.
- Fight League division names are generic words and a fan-made badge is drawn on the canvas. The viral video bot is now the Clip planner, and it does not promise views.

## Windows app 1.4.0 · 2026-10-19

Post through Postiz, with an autopilot that proposes

### New

- The Accounts tab takes your Postiz API key. It is stored encrypted on your PC and used only with your own Postiz, where your channels are connected.
- Post with Postiz sends a clip from the Library to TikTok, Instagram or YouTube through Postiz. Every post goes out only after you approve it on a card.
- The approval card asks for the TikTok, Instagram and YouTube settings of each post, such as the audience, the comments and the title.
- The Posts tab lists what is scheduled, posted, failed and drafted in Postiz, with retry and delete.
- The autopilot proposes posts for your unposted clips, within the channels, the daily number and the quiet hours you set. It never posts by itself. Nothing goes out until you approve it.
- The AI studio has a Plan posts job that drafts proposals and sends them to the Posts tab.

## Website 1.11.0 · 2026-10-19

The Account page points to Postiz for the Windows app

### Improved

- The Account page says that an account serves the browser studio's relay, and that the Windows app connects channels in Postiz and posts from its Accounts and Posts tabs.
- The privacy policy and the terms describe posting through Postiz from the Windows app: what stays on your PC, what goes to your Postiz and whose rules apply.
- The download and pricing pages name posting through Postiz among the Windows app's Pro features, with the autopilot that proposes posts you approve.

## Website 1.10.0 · 2026-10-14

Versions, a changelog and pages ready to share

### New

- The footer shows which version and build you are on, and /version.json names the build that is live.
- A changelog page lists the releases of the website and the Windows app, newest first.
- A press page has the facts, the description in three lengths, the logo files and the brand colours.

### Improved

- Shared links to the main pages show a picture made for the page and the language, and every page has its own title and description.
- Pages open faster on phones. The landing, pricing and download pages no longer load the studio's code up front, and the offline copy downloads later, not on a slow or metered connection.
- The privacy policy, the terms, the disclaimer and the download page are clearer about cookies, what is free and what the Windows app sends.

### Fixed

- The pricing page no longer mentions PayPal, which is switched off, and no longer scrolls sideways on phones.
- Offline, a page you had not opened before now shows the offline page instead of the browser's error page.

## Windows app 1.3.0 · 2026-10-14

Your version, and what changed in it

### New

- The window title shows the app version, and says portable or safe mode when they apply.
- The About dialog lists the app version, how it is installed and the website build inside it, with Copy details and What's new buttons.
- A What's new entry in the Help menu opens the changelog.
- From the next update on, the app shows what's new in that version once, with a link to its release in the changelog.

### Improved

- The App card on the GPU tab shows the website build and the install type, with a Copy details button.
- The privacy policy and terms inside the app are updated, including what the app sends and where.

## Website 1.9.0 · 2026-10-13

Accounts, a lower price and its own web address

### New

- Accounts arrive. Sign up once and sign in on any browser or in the Windows app.

### Improved

- Pro now costs $6.99 a month or $49 a year.
- The site has its own web address, with and without www.
- Windows downloads now come from a new public installers page, and the download page links a checksum for every file.

## Windows app 1.2.0 · 2026-10-13

The AI makes fighters and modes

### New

- New fighter. Describe one and the AI builds a Fight League fighter with a weapon and an ability.
- The app tests your fighter in practice fights and balances it against the built-in fighters.
- New mode. The AI picks a base mode and tunes its settings, and you can undo it.
- The My creations list shows what you made. Play a mode, delete anything or fight with a fighter.

### Improved

- Your creations are saved on your PC only, and each list holds up to 24 of them.

## Windows app 1.1.0 · 2026-10-13

Accounts and a new update feed

### New

- The Account page lets you sign in to the same account you use on the website.

### Improved

- The installed app checks for updates soon after it starts and every four hours.
- A finished download shows a Windows notification and a banner with Restart and update. The button waits while a render is running.
- Downloads and updates now come from a new public installers page, with checksums for every file.
- Using 1.0.3 or older? Download the installer once, because those versions cannot find new updates.
- The app includes the modes added since 1.0.3, such as Focus Shot, Brick Smash and Colour Sort.

## Website 1.8.0 · 2026-10-12

Beat machines, pyramids and plainer words

### New

- Beat Machines joins the modes. Sound Vortex can now send rings of marbles down in waves.
- Land Claim can build a stepped pyramid and knock it down, summit last.
- Classic gets Ring Escape options, such as a spiral of gaps, rainbow rings and a time-in-ring display.
- Brick Smash, Perfect Fit and Wave Tank join the modes.
- The Drawing Machines mode draws with pendulums, or with Earth and Venus.

### Improved

- Every page and panel now reads shorter and plainer, in English, Polish and Spanish.
- String Battle balls stay alive while a string holds, and the last two meet in a final duel.

### Fixed

- Mode card text now reads in full on phones and small tablets.

## Website 1.7.0 · 2026-10-11

Fight League overhaul and more loops

### New

- Focus Shot and Colour Sort join the modes.
- The Double Pendulum can swing a chaos fan, and the metronome rings can wind into a Phase Spiral.
- Fight League gets a much bigger roster, sorted into divisions.
- Fight League adds team fights, best-of series, brackets and boss rushes.
- Every fight has a VS card, a countdown, its own sounds and an announcer, and ends in a slow-motion finish.
- The Make a clip button builds a fight video for you, and a tier list card ranks the fighters.

### Improved

- Fights are fairer, and they go to sudden death when time runs out.

## Website 1.6.0 · 2026-10-05

Mode pictures and the first loop clips

### New

- Every mode card shows its mode mid-action, with the payoff on screen.
- Grow can fill its ring and then start again as a loop.
- The Export whole loops option cuts a clip to a whole number of cycles.
- New original sounds for loop clips, such as plucks, tuned bars and a finishing chord.
- Chord Stars and Spinning Hoops join the modes.

### Improved

- Free visitors now see the watermark on the live canvas too. Pro removes it everywhere.

## Windows app 1.0.3 · 2026-10-05

An AI that works with small models

### New

- An AI status panel shows the runtime, the model, your cloud provider, the network and the last error.
- The Run checks button tests everything, Copy report gathers the details, and a switch forces CPU only.
- Pro plans and the small watermark on free videos arrive in the app.
- Mode pictures arrive too, along with new modes such as Conveyor Belt, Bouncing Orbs and Land Claim.

### Improved

- A first-run card helps you pick a model, and a finished download is selected for you.
- The AI shows its progress, such as Reading the request and Writing.

### Fixed

- The AI studio now works with small local models. Replies are cleaned up and checked first.
- Model downloads and cloud calls now work behind a company proxy or an antivirus that scans HTTPS.

## Website 1.5.0 · 2026-10-04

Pro plans, Bouncing Orbs and Fight League

### New

- Pro plans arrive on the pricing page. Restore a purchase on any device with your email and receipt reference.
- Free videos carry a small watermark that is drawn into the picture. Pro removes it and adds Publish.
- Bouncing Orbs fills a field with thousands of orbs that bounce on their own spot, with a metronome and polyrhythms.
- Land Claim lets balls knock blocks off columns for their colour. The most blocks wins.
- Fight League is a duel mode where each fighter is a ball with its own weapon and ability.
- String Battle gets a round String Circle style, where flag balls fan their strings to the rim.

## Website 1.4.0 · 2026-10-01

A new look and no limits

### New

- The whole site has a new calm, dark look. The studio has a control rail, a stage and a panel.
- Every slider has a number field that takes any value, and Wide sliders stretch them far past their usual range.
- Territory and Maze Escape join the modes.
- Conveyor Belt drops a new ball every few seconds. Classic and Multiply can respawn balls on a timer.
- Ring exits can jump, flee or shrink. A splat barrier leaves paint where the ball hits.
- A Windows app page offers an installer and a portable EXE.

### Improved

- Find Simulation keeps searching for up to 25 seconds when its first seeds find nothing.
- The simulation runs in one fixed world, so a seed plays the same on every screen.

## Windows app 1.0.2 · 2026-10-01

The new look and more modes

### New

- The app takes on the new calm, dark look of the site.
- Territory and Maze Escape come to the app.

### Improved

- Every slider takes any number you type.
- The simulation runs in one fixed world, so a seed plays the same on every screen.
- Find Simulation keeps searching for up to 25 seconds when its first seeds find nothing.

## Windows app 1.0.1 · 2026-10-01

Fixes for the AI and cancelled renders

### Fixed

- The local AI now starts in the installed app.
- A cancelled render no longer leaves a half-written MP4 behind.
- String Battle credits every kill when you run more than six balls.

## Windows app 1.0.0 · 2026-10-01

The first Windows app

### New

- Install it for your user only, with no administrator rights, or run the portable EXE from a folder or a USB stick.
- The whole simulator runs in the app, with no browser needed.
- The app encodes videos on your graphics card, in H.264, HEVC or AV1 where the card supports them, and falls back to the processor.
- A render queue works through seeds, share links and viral bot plans while you do something else. It saves to a folder, lets you retry failures and carries on after a restart.
- An AI studio plans clips, writes captions and hashtags and changes settings. Download a model once to run it offline, or use your own cloud key.
- A library keeps every clip you rendered, with its thumbnail, length and post text.
- The app has menus in English, Polish and Spanish, and it stays in the tray when you close the window.

## Website 1.3.0 · 2026-09-30

Races, beats and a daily challenge

### New

- Race two or four arenas on one canvas and in one recording.
- Sound Vortex, Bullseye and Journey join the modes.
- Beat Drop lands on every beat. Follow the beat of a song, a video or markers you place.
- The viral video bot plans clips with a hook in the first seconds and the payoff at the end.
- The daily challenge gives everyone one mode and one seed a day. The gallery holds ready-made setups to open.
- Install the site as an app. The home page works offline, and so does the simulator once you have opened it.
- Bounce math changes any value by a step on every bounce, gap pass or beat.
- Publish prepares a caption and hashtags for TikTok, Instagram and YouTube. It opens the share sheet on a phone, or downloads the clip and opens the upload page on a computer.

## Website 1.2.0 · 2026-09-29

Fast export, project files and more modes

### New

- Fast export renders a clip frame by frame, usually faster than real time. Batch render queues many and packs them in a ZIP.
- Save a project file with every setting, or share a short code instead of a long link.
- Place pegs, bumpers and spinners in the ring modes, and add animated captions such as countdowns.
- Choose how a run ends, such as the winner, and Find Simulation looks for it. Keyframes change settings as the clip plays.
- Square Racing Grand Prix, Square Battle Royale and Capture the Flag join the modes.
- String Battle, Power Layers and Circle Illusion join the modes.
- Beat Runner, Paddle Keep-Up and Double Pendulum Harp join the modes.

## Website 1.1.0 · 2026-09-29

Looks, faces and a camera

### New

- Ball Drop, Bouncing Shapes and Pendulum Wave join the modes.
- Metronomes & Polyrhythms brings hundreds of ticking voices, and Collision Playground hundreds of bumping orbs.
- Glass Smash and Multipliers join the modes. A ball drops through floors of glass, and gates clone balls into hundreds.
- Picture Paint reveals a picture of your own in Paint mode, and can follow the beat of a song.
- Pick one of ten themes with one click, or put your own picture behind the arena.
- Give the ball a face. It looks where it flies, blinks and reacts to hard hits.
- Put balls into teams. A scoreboard keeps score, and a winner banner appears when the run ends.
- A cinematic camera zooms in, shakes on wall breaks, slows down on near misses and replays the escape.

## Website 1.0.0 · 2026-09-28

The first release

### New

- Ring modes where a ball bounces its way out, such as Classic, Multiply and Paint.
- Record a vertical clip with sound. You get an MP4, or a WebM in browsers that cannot make one.
- Find Simulation searches for a run that lasts exactly as long as your clip needs.
- Every setting lives in the link, so you can share a setup. Presets save in your browser.
- Pick a built-in melody or one of seven instruments. Snap the notes to a scale or lock them to a tempo.
- Use your own hit sound. Slice a song so each bounce plays the next bit, or add a music bed that dips on every bounce.
- Add wind, drag and breathing walls. Let balls merge when they touch, or split each time one breaks a wall.
- The site speaks English, Polish and Spanish.
