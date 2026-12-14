# Blueprints: new game modes as data

<!-- Generated from src/lib/blueprint/ by `npm run blueprints:docs`. Do not edit by hand: tests/blueprintDocs.test.ts fails while this file differs from the code. -->

A Blueprint is a game mode written as a small JSON spec: an arena, up to four kinds of ball, tiles and obstacles, spawners,
rules (when something happens, do something) and a finish. One sandboxed interpreter runs every spec, so a new mechanic never
touches `src/lib/physics/engine.ts`, `src/components/simulator/Canvas.tsx` or `src/components/simulator/Simulator.tsx`.
No code is generated or run: a spec is data, checked by one validator and bounded by fixed work ceilings, so a stranger's
link cannot freeze a tab.

The language and its checks live in `src/lib/blueprint/` (pure data: no DOM, no engine). The site plays Blueprints in the
`blueprint` mode, Mode Lab (`src/lib/physics/modes/blueprint.ts`): the interpreter (`src/lib/blueprint/runtime/`) is hosted
by the engine, so live play, the fast export, the finder and the Windows app's queue all play a spec the same way. The
playability check and the agent toolbox run the same engine headless (`src/lib/blueprint/headless.ts`).

## Write one in four steps

1. Read the vocabulary below (or `npm run -s agent -- bp-schema` for the JSON Schema).
2. Write the spec and check it: `npm run -s agent -- bp-validate --json '{"spec":{…}}'`. Every problem comes back as
   `path: sentence` (`rules[3].do[0].body: unknown body "x" (the bodies: ball)`).
3. Play it headless on four seeds: `npm run -s agent -- bp-check --json '{"spec":{…}}'`. Fix what the feedback says until
   the verdict is `playable`.
4. Get its link: `npm run -s agent -- bp-link --json '{"spec":{…}}'` (`?mode=blueprint&bls=b1.…`).

A link keeps three keys: `blp` (a catalog id below), `bls` (a spec's code, played instead of the catalog entry) and `blv`
(the sliders' values, see Sliders). A code that cannot be read plays the catalog entry, with a note in Mode Lab's panel.

Every tool also takes `code` (a `b1.` code or a link holding one), `catalog` (an id below) or `lite` (the Lite form) instead
of `spec`. A new built-in entry is a file in `src/lib/blueprint/catalog/` plus its id in `BLUEPRINT_CATALOG_IDS`; it must
sanitize with no note and be `playable` (tests/blueprintCheck.test.ts), and the owner approves it.

## Units

- Bodies are in world px, like every mode: radius 8 px, speed 400 px/s, gravity 300 px/s². The world's shorter side is 450 px.
- Obstacles and tile areas are in arena units: −1…1 from the centre, 1 = the rim. A layout keeps its shape at any arena size.
- Angles are clock degrees: 0 = top, 90 = right, 180 = bottom, 270 = left.
- Physics numbers (speeds, radii, gravity, bounciness, spin) take any finite value. Only the structure has ceilings.

## The vocabulary in one block

This is the text a model's prompt gets (`blueprintVocabulary()`, at most 500 tokens):

```text
Blueprint v1 (JSON). Bodies in px; obstacles in arena units -1..1; angles 0=top, clockwise.
{v:1,meta:{name<=28,description,family:escape|rhythm|battle},
arena:{shape:circle|box|rings,size .5-.95,restitution,gravity:{x,y},spinDegPerSec,exits<=4:[{atDeg,widthDeg}],rings:{count,gapDeg,breakOnPass,rim}},
bodies<=4:[{id,radius,color 0-5,gravityScale,hp,tier,team 0-5,collide:bounce|pass}],
tiles:{layout:grid|ring,rows,cols(<=600),hp,hpStep,pierce,style:glass|brick|neon},
obstacles<=8:[{kind:peg|bumper|pegGrid|pegRing|bar|spinner,x,y,...}],vars<=4:[{id,start}],
spawners<=6:[{body,at:center|top|random|rim,count 1-8,speed,dir,startSec,everySec,maxTotal}],
rules<=16:[{when,of,every,chance,cooldownSec,maxFires,do<=4:[{act,...}]}],
finish:{any<=3:[{when,...,say}],timeoutSec 5-180,winner},hud<=2:[{show,label}],look,sound}
when: start timer beat bar wallHit obstacleHit tileHit tileBroken ballHit escape ringPass countReached; ballHit with:body|any|same|sameTier|sameTeam|otherTeam|smaller; timer sec; countReached what,atLeast|atMost
act (target self|other|all): spawn{body,count,at,speed,dir} split{into} merge remove grow{by} speed{scale} recolor{color} tier{by} team{to} damage{amount} var{id,op,value} impulse{dir,amount} fx{kind} sound{voice}
finish when: escaped tilesCleared ringsCleared count tier teamsLeft; winner none|firstOut|lastOut|mostBalls|highestTier|lastBall; what: balls|tiles|rings|escaped|teams|tier|time|fit|var
Formulas (text) in count,speed,by,scale,amount,value: n t b r balls tiles escaped tier size speed vars; + - * / ^ min max clamp sin
say: {winner} {time} {balls} {var}
```

## Triggers (`when`)

| Trigger | Fires |
| --- | --- |
| `start` | once, when the run starts (after the first balls appear) |
| `timer` | every `sec` seconds |
| `beat` | on every beat of `sound.bpm` |
| `bar` | on every fourth beat |
| `wallHit` | a ball (self) bounces off the rim, a box wall or a ring |
| `obstacleHit` | a ball (self) hits a peg, bumper, bar or spinner |
| `tileHit` | a ball (self) hits a tile (every hit chips 1 HP off it) |
| `tileBroken` | a ball (self) breaks a tile (the `tile` spawn point is where it was) |
| `ballHit` | two balls start to touch (once a contact): self is the one that was faster before (or the one `of` names, or with `smaller` the bigger one), other the second |
| `escape` | a ball (self) leaves the arena through an exit or past the last ring |
| `ringPass` | a ball (self) passes outward through a ring's gap |
| `countReached` | a count (`what`) crosses `atLeast` or `atMost` (fires again only after it goes back) |

A rule's filters: `of` (self's body), `with` (ballHit: a body id or `any`, `same`, `sameTier`, `sameTeam`, `otherTeam`, `smaller`),
`every` (every n-th match), `chance` (0-1, a seeded draw), `cooldownSec`, `maxFires` (0: no limit). Rules run in list order.
An event an action causes (a tile a `damage` breaks) waits for the next step, so rules never recurse. Every event runs its
rules even when an earlier rule removed its ball that step (actions on that ball are refused; a spawn `at` `tile` still lands
at the tile); only a ballHit whose ball is gone by then is skipped. A contact raises one ballHit, as it starts: balls resting
on each other or passing through each other raise no more, until they part or a rule changes either one's tier or team.

## Actions (`do`, up to 4 a rule)

| Action | What it does | Fields and defaults |
| --- | --- | --- |
| `spawn` | new balls: body, count (f), at self\|tile\|center\|top\|bottom\|left\|right\|random\|rim\|scatter (random, clear of the other balls)\|low (scatter in a band just below the centre), speed (f, px/s), dir | body (required), count 1, at "self", speed 250, dir "random" |
| `split` | the ball becomes `into` (f, 2-8) balls fanned out, each radius × `scale` | target "self", into 2, scale 1 |
| `merge` | other merges into self: tier + 1, radius = max × `scale` (default: areas add up) | scale 0 |
| `remove` | the ball disappears (no escape) | target "self" |
| `grow` | radius + `by` px (f; negative shrinks; below 1 px the ball pops) | target "self", by 2 |
| `speed` | velocity × `scale` (f) | target "self", scale 1.1 |
| `recolor` | colour = palette index, or next\|random\|team\|tier | target "self", color "next" |
| `tier` | tier + `by` (f) | target "self", by 1 |
| `team` | team = 0-5, or self\|other\|next | target "self", to "next" |
| `damage` | `amount` (f) HP off the event's tile (target tile) or off a ball with HP (a ball at 0 HP pops) | target "tile", amount 1 |
| `var` | variable `id` add\|set\|mul `value` (f) | id (required), op "add", value 1 |
| `impulse` | push `amount` px/s (f) towards dir (or away from the other ball) | target "self", dir "out", amount 200 |
| `fx` | a visual effect: burst\|flash\|shake\|confetti\|slowmo (the camera's near-miss slow motion; nothing while Slow motion is off) | kind "burst" |
| `sound` | a note: voice hit\|gap\|merge\|split, `pitch` scale steps up | voice "hit", pitch 0 |

`target` is `self` (the event's ball), `other` (ballHit's second ball) or `all` (every ball of the rule's `of`). A rule with a trigger that has no ball (start, timer, beat, bar, countReached) acts on every ball.

## Finish (`finish.any`, up to 3, and `timeoutSec`)

| Condition | Met when | Default result line |
| --- | --- | --- |
| `escaped` | `atLeast` balls (of `of`) escaped (default 1) | `ESCAPED` |
| `tilesCleared` | every tile is broken | `CLEARED` |
| `ringsCleared` | every ring is broken | `ALL RINGS DOWN` |
| `count` | a count (`what`, `of`) reaches `atLeast` or `atMost` | `DONE` |
| `tier` | a ball reaches tier `atLeast` | `TIER {tier}` |
| `teamsLeft` | at most `atMost` teams have balls left (default 1) | `{winner} WINS` |

A condition ends the run only after it was once unmet. `timeoutSec` (5-180 s) is required: every run ends. The result line
(`say`, `timeoutSay`) may hold `{winner}`, `{time}`, `{balls}`, `{escaped}`, `{tier}`, `{tiles}`, `{rings}` and variable ids.
A run that has placed no ball by 1 s and has none to come (no spawner or rule left that can spawn) ends
then, as its timeout would.

The end banner shows the result at the moment the run ends: that is the time `bp-check` reports, and `{time}`. The page holds
the result under the banner for 1.5 s more before the run counts as over, so `simulate`'s `finishSec`, the seed finder and a
clip's length read the banner's time plus 1.5 s. A clip that shows the ending must last that long.

| Winner | Who |
| --- | --- |
| `none` | no winner |
| `firstOut` | the team of the first ball out |
| `lastOut` | the team of the last ball out |
| `mostBalls` | the team with the most balls left |
| `highestTier` | the team of the highest-tier ball |
| `lastBall` | the team of the last ball left |

## Counts (`what`, `show`)

| Count | Reads |
| --- | --- |
| `balls` | balls in the arena (of `of`, when given) |
| `tiles` | tiles left |
| `rings` | rings left |
| `escaped` | balls that escaped (of `of`, when given) |
| `teams` | teams with a ball in the arena |
| `tier` | the highest tier of a ball in the arena |
| `time` | seconds of the run |
| `fit` | balls in the arena small enough to pass between the edges of a rim exit (of `of`, when given; none without exits) |

A variable's id (`vars`) is a count too.

## Obstacles

| Kind | Fields and defaults |
| --- | --- |
| `peg` | x 0, y 0, r 0.04 |
| `bumper` | x 0, y 0, r 0.06, kick 150 |
| `pegGrid` | x 0, y 0, w 1.2, h 0.8, rows 4, cols 5, r 0.03, stagger true |
| `pegRing` | x 0, y 0, radius 0.5, count 8, r 0.04 |
| `bar` | x 0, y 0, len 0.4, angleDeg 0, thick 0.03 |
| `spinner` | x 0, y 0, len 0.5, angleDeg 0, spinDegPerSec 90, thick 0.03 |

## Sliders (`params`, up to 4)

A spec may offer sliders, each `{ id, label, at, min, max, step }`: `at` is the path of one number of the resolved spec
(for example `arena.rings.count`, `tiles.hp`, `spawners[0].speed`), in one of these sections:
`arena`, `bodies`, `tiles`, `obstacles`, `vars`, `spawners`, `rules`, `finish`, `look`, `sound`.
`min` and `max` lie inside the number's own domain (a ring gap from 5 to 180, a radius above 0), so the drag never gives a
value the language would change. A bound across numbers (rows × columns, the tiles' inner edge below their outer one)
moves with the other sliders, and Mode Lab says what a value past it plays.
Mode Lab shows one slider each, and a link carries their values as `blv`, comma-separated (an empty place keeps the spec's
own value). A value past a slider's ends plays as typed: the spec is sanitized again, so only a structural ceiling or a
design domain puts it back in range, exactly as in a spec written that way.

## Formulas

A number slot (a spawner's `count` and `speed`, an action's `count`, `speed`, `into`, `by`, `scale`, `amount`, `value`) also
takes a formula, as text of at most 200 characters, compiled by bounce math's own parser (never eval). Operators `+ - * / ^`,
functions sin, cos, tan, abs, sqrt, floor, ceil, round, log, exp, pow, min, max, clamp, constants pi and e. The variables:

| Name | Value |
| --- | --- |
| `n` | how many times this rule or spawner has fired (1 the first time) |
| `t` | seconds of the run |
| `b` | beats so far |
| `r` | a seeded random number in [0, 1) |
| `balls` | balls in the arena |
| `tiles` | tiles left |
| `escaped` | balls escaped |
| `tier` | self's tier (0 without a ball) |
| `size` | self's radius in px |
| `speed` | self's speed in px/s |

and the spec's own variable ids. A result that is not a finite number refuses the action (counted, never applied).

## Ceilings

Fixed work and memory ceilings (`BLUEPRINT_CEILINGS` in `src/lib/uncap.ts`, the one deliberate exception to "uncapped"):

| Ceiling | Value | What it bounds |
| --- | --- | --- |
| `balls` | 400 | balls alive at once; past it ARENA FULL |
| `tiles` | 600 | tiles of the one tiles block (rows × columns) |
| `obstacles` | 48 | obstacles after peg grids and rings expand |
| `rules` | 16 | rules in one spec |
| `timeoutSec` | 180 | the longest run, in seconds |
| `specBytes` | 6000 | UTF-8 bytes of the spec's canonical JSON |
| `eventsPerStep` | 512 | world events one step queues for the rules |
| `ruleFiringsPerStep` | 64 | rule firings one step runs |
| `spawnsPerStep` | 8 | balls one step adds (the rest wait, in order) |
| `soundsPerStep` | 6 | sounds one step plays |
| `ballRadius` | 225 | a ball's radius in px (a body, a grow, a merge or a split stops there) |
| `ballSpeed` | 100000 | a ball's speed in px/s (a faster ball is taken out and counted) |
| `subStepsPerStep` | 16 | sub-steps of one step (beyond it the step shortens: slow motion, or more steps a frame with Slow motion off) |
| `pairTestsPerStep` | 64000 | ball pairs one step tests for a contact (the rest of a sub-step's are skipped and counted) |
| `pairVisitsPerStep` | 160000 | pair-grid entries one step walks to find those pairs (the rest of a sub-step's are skipped and counted) |
| `tileTestsPerStep` | 40000 | tiles one step's sweeps look at and test, and tile-grid cells they visit (past it a ball's tile sweep is skipped and counted) |
| `actionBallsPerStep` | 4096 | balls the rules' actions change in one step (further actions are dropped and counted) |

The shape of a spec (`BLUEPRINT_LIMITS` in `src/lib/blueprint/limits.ts`): 4 bodies, 4 exits, 8 obstacle patterns, 4 variables, 6 spawners, 4 actions a rule, 3 finish conditions, 2 HUD counters, 6 colours, 6 teams, 8 rings, 8 balls a spawn, names of 28 and descriptions of 160 characters. A step has 4 to 16 sub-steps: the engine plans enough that no ball moves more than half its radius in one, and past 16 the step shortens instead: the run plays in slow motion, or, with the Slow motion switch off (`smo=0`), the page runs more steps a frame to keep real time as far as the device can.

## The playability check

`bp-check` plays the spec in the engine on seeds 1-4, exactly as the page plays it, and judges it on deterministic counts
only (never wall time, so every machine agrees). Mode Lab's Check playability button runs the same check:

- **playable:** at least 3 of 4 seeds end by a finish condition; the median end is between 6 s and the timeout; no seed has a fault (a rule's or a crash the sandbox caught), a ball gone NaN or past the speed ceiling, dropped events, firings, pair tests, tile sweeps or actions, or ARENA FULL; the median seed plays at least 5 sounds; something moves within 1 s;
- **endless:** every seed runs into the timeout;
- **broken:** anything else. The feedback says what to change, in plain sentences.

A seed a browser tab could not play is stopped early and broken, on counts alone: **heavy** when a second of steps costs more than 60000 work units a step on average (ball sub-steps, contact and pair tests, tile work, rule firings and the balls their actions change), **slow** when five seconds of steps move the run's clock less than half that (slow motion: balls too fast for their size; with the Slow motion switch off the feedback calls it too heavy to play in real time), **crowded** when 30 of a second's 60 steps skip ball pairs past the pair budgets or tile sweeps past the tile budget (balls that overlap so much, or cover so many tiles, that the sandbox only bounds them).

## The Lite form (small local models)

Only enums and level words, no free numbers or ids: a 1.5B model's grammar holds it to valid values. `liteSchema()` is its
JSON Schema; `liteToBlueprint()` maps it onto a full spec, which goes through the same sanitizer. At most 3 bodies (a, b, c),
3 starts, 6 rules of one action each, one tiles block, one pegs block and 2 HUD counters.

| Word | Means |
| --- | --- |
| size | tiny 5 px, small 8 px, medium 12 px, large 18 px, huge 26 px |
| speed | still 0 px/s, slow 150 px/s, normal 300 px/s, fast 500 px/s, wild 800 px/s |
| gravity | none 0, low 150, normal 350, high 700, reverse -350 |
| bounce | soft 0.6, normal 0.9, bouncy 1 |
| spin | none 0°/s, slow 25°/s, fast 70°/s |
| amount | one 1, few 3, some 6, many 12 |
| hp | low 1, medium 3, high 6 |
| timeout | short 30 s, medium 60 s, long 90 s |

## The catalog

The built-in Blueprints, each `playable`. Their specs are the best examples of the language.

### Glass Hatchery (`hatchery`)

Every glass tile a ball breaks hatches a new ball. One ball becomes a swarm before the shell is gone.

Link: `?mode=blueprint&blp=hatchery` · digest `1fcd12b7` · check: playable, median end 17.18 s, outcomes "SHELL CLEARED".

```text
"Glass Hatchery": "Every glass tile a ball breaks hatches a new ball. One ball becomes a swarm before the shell is gone."
Arena: a circle, no gravity, bounce 1.
Bodies: ball (8 px).
Tiles: 6 × 20 glass tiles in a ring, 2 HP (+3 a row).
Start: 1 ball at the center at 240 px/s.
Rule: when a ball breaks a tile: spawn 1 ball at the tile, then recolour it (random).
Ends: when every tile is broken "SHELL CLEARED"; after 60 s at the latest "STILL IN THE SHELL".
```

```json
{
 "arena": {
  "size": 0.92
 },
 "bodies": [
  {
   "color": 1,
   "id": "ball",
   "radius": 8
  }
 ],
 "finish": {
  "any": [
   {
    "say": "SHELL CLEARED",
    "when": "tilesCleared"
   }
  ],
  "timeoutSay": "STILL IN THE SHELL",
  "timeoutSec": 60
 },
 "hud": [
  {
   "label": "tiles",
   "show": "tiles"
  },
  {
   "label": "balls",
   "show": "balls"
  }
 ],
 "look": {
  "rim": 5,
  "trail": true
 },
 "meta": {
  "author": "builtin",
  "description": "Every glass tile a ball breaks hatches a new ball. One ball becomes a swarm before the shell is gone.",
  "name": "Glass Hatchery"
 },
 "params": [
  {
   "at": "tiles.rows",
   "id": "layers",
   "label": "layers",
   "max": 10,
   "min": 2
  },
  {
   "at": "tiles.hp",
   "id": "glass",
   "label": "glass strength",
   "max": 6,
   "min": 1
  },
  {
   "at": "spawners[0].speed",
   "id": "speed",
   "label": "ball speed",
   "max": 600,
   "min": 100,
   "step": 10
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "spawn",
     "at": "tile",
     "body": "ball",
     "speed": 150
    },
    {
     "act": "recolor",
     "color": "random"
    }
   ],
   "when": "tileBroken"
  }
 ],
 "sound": {
  "root": 2,
  "scale": "pentatonic",
  "voices": {
   "ballHit": "none",
   "wallHit": "none"
  }
 },
 "spawners": [
  {
   "body": "ball",
   "speed": 240
  }
 ],
 "tiles": {
  "cols": 20,
  "hp": 2,
  "hpStep": 3,
  "inner": 0.3,
  "layout": "ring",
  "outer": 0.88,
  "pitchBy": "col",
  "rows": 6
 },
 "v": 1
}
```

### Ring Breaker (`ringBreaker`)

Every ring a ball gets through shatters and doubles every ball. Break every ring.

Link: `?mode=blueprint&blp=ringBreaker` · digest `ff9d47cc` · check: playable, median end 7.85 s, outcomes "ALL RINGS DOWN".

```text
"Ring Breaker": "Every ring a ball gets through shatters and doubles every ball. Break every ring."
Arena: 8 spinning rings with 28° gaps that break when a ball gets through, inside a solid rim, no gravity, bounce 1.
Bodies: ball (7 px).
Start: 1 ball at the center at (260 + 80 * r) px/s.
Rule: at the start: push every ball right at (15 + 25 * r) px/s.
Rule: when a ball passes a ring: split every ball into 2, then recolour it (next), then a burst.
Ends: when every ring is broken "ALL RINGS DOWN"; after 60 s at the latest "RINGS LEFT: {rings}".
```

```json
{
 "arena": {
  "rings": {
   "count": 8,
   "gapDeg": 28,
   "inner": 0.2,
   "rim": true
  },
  "shape": "rings",
  "size": 0.92
 },
 "bodies": [
  {
   "color": 5,
   "id": "ball",
   "radius": 7
  }
 ],
 "finish": {
  "any": [
   {
    "say": "ALL RINGS DOWN",
    "when": "ringsCleared"
   }
  ],
  "timeoutSay": "RINGS LEFT: {rings}",
  "timeoutSec": 60
 },
 "hud": [
  {
   "label": "rings",
   "show": "rings"
  },
  {
   "label": "balls",
   "show": "balls"
  }
 ],
 "look": {
  "rim": 5,
  "trail": true
 },
 "meta": {
  "author": "builtin",
  "description": "Every ring a ball gets through shatters and doubles every ball. Break every ring.",
  "name": "Ring Breaker"
 },
 "params": [
  {
   "at": "arena.rings.count",
   "id": "rings",
   "label": "rings",
   "max": 8,
   "min": 3
  },
  {
   "at": "arena.rings.gapDeg",
   "id": "gap",
   "label": "gap",
   "max": 30,
   "min": 24
  },
  {
   "at": "arena.rings.spinDegPerSec",
   "id": "spin",
   "label": "ring spin",
   "max": 120,
   "min": 0,
   "step": 5
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "impulse",
     "amount": "15 + 25 * r",
     "dir": "right",
     "target": "all"
    }
   ],
   "when": "start"
  },
  {
   "do": [
    {
     "act": "split",
     "target": "all"
    },
    {
     "act": "recolor"
    },
    {
     "act": "fx"
    }
   ],
   "when": "ringPass"
  }
 ],
 "sound": {
  "root": 4,
  "scale": "minor"
 },
 "spawners": [
  {
   "body": "ball",
   "dir": "up",
   "speed": "260 + 80 * r"
  }
 ],
 "v": 1
}
```

### Colour Conquest (`conquer`)

Four colours collide: the faster ball converts the slower one. The last colour standing wins.

Link: `?mode=blueprint&blp=conquer` · digest `258755ef` · check: playable, median end 7.93 s, outcomes "BLUE WINS", "GREEN WINS".

```text
"Colour Conquest": "Four colours collide: the faster ball converts the slower one. The last colour standing wins."
Arena: a circle, no gravity, bounce 1.
Bodies: red (9 px), blue (9 px, team 1), green (9 px, team 2), gold (9 px, team 3).
Start: (per) reds at random places at (200 + 20 * r) px/s; (per) blues at random places at (200 + 20 * r) px/s; (per) greens at random places at (200 + 20 * r) px/s; (per) golds at random places at (200 + 20 * r) px/s.
Rule: when a ball touches a ball of another team: the other ball joins its team, then recolour the other ball (team), then a merge note.
Rule: every 6 s: speed every ball × 1.12.
Rule: at the start: speed every ball × (1 + 0.2 * r).
Ends: when 1 team or fewer are left "{winner} WINS"; after 90 s at the latest "{winner} LEADS"; the winner is mostBalls.
```

```json
{
 "arena": {
  "size": 0.92
 },
 "bodies": [
  {
   "id": "red",
   "radius": 9
  },
  {
   "color": 1,
   "id": "blue",
   "radius": 9,
   "team": 1
  },
  {
   "color": 2,
   "id": "green",
   "radius": 9,
   "team": 2
  },
  {
   "color": 3,
   "id": "gold",
   "radius": 9,
   "team": 3
  }
 ],
 "finish": {
  "any": [
   {
    "atMost": 1,
    "say": "{winner} WINS",
    "when": "teamsLeft"
   }
  ],
  "timeoutSay": "{winner} LEADS",
  "timeoutSec": 90,
  "winner": "mostBalls"
 },
 "hud": [
  {
   "label": "colours left",
   "show": "teams"
  },
  {
   "label": "time",
   "show": "time"
  }
 ],
 "look": {
  "teamNames": [
   "RED",
   "BLUE",
   "GREEN",
   "GOLD",
   "PURPLE",
   "CYAN"
  ]
 },
 "meta": {
  "author": "builtin",
  "description": "Four colours collide: the faster ball converts the slower one. The last colour standing wins.",
  "family": "battle",
  "name": "Colour Conquest"
 },
 "params": [
  {
   "at": "vars[0].start",
   "id": "per",
   "label": "balls per colour",
   "max": 8,
   "min": 2
  },
  {
   "at": "rules[1].sec",
   "id": "boost",
   "label": "speed-up every",
   "max": 20,
   "min": 2
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "team",
     "target": "other",
     "to": "self"
    },
    {
     "act": "recolor",
     "color": "team",
     "target": "other"
    },
    {
     "act": "sound",
     "voice": "merge"
    }
   ],
   "when": "ballHit",
   "with": "otherTeam"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": 1.12,
     "target": "all"
    }
   ],
   "sec": 6,
   "when": "timer"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": "1 + 0.2 * r",
     "target": "all"
    }
   ],
   "when": "start"
  }
 ],
 "sound": {
  "root": 9,
  "scale": "minor",
  "voices": {
   "wallHit": "none"
  }
 },
 "spawners": [
  {
   "at": "random",
   "body": "red",
   "count": "per",
   "speed": "200 + 20 * r"
  },
  {
   "at": "random",
   "body": "blue",
   "count": "per",
   "speed": "200 + 20 * r"
  },
  {
   "at": "random",
   "body": "green",
   "count": "per",
   "speed": "200 + 20 * r"
  },
  {
   "at": "random",
   "body": "gold",
   "count": "per",
   "speed": "200 + 20 * r"
  }
 ],
 "v": 1,
 "vars": [
  {
   "id": "per",
   "start": 6
  }
 ]
}
```

### Tier Climb (`tierClimb`)

Orbs rain down and two of a tier merge into the next. The first to the target tier ends it.

Link: `?mode=blueprint&blp=tierClimb` · digest `20a774b2` · check: playable, median end 25.29 s, outcomes "TIER 8 REACHED".

```text
"Tier Climb": "Orbs rain down and two of a tier merge into the next. The first to the target tier ends it."
Arena: a circle, gravity 0, 520 px/s², bounce 0.55.
Bodies: orb (9 px).
Start: 1 orb at the top at 80 px/s, again every 0.08 s (up to 400).
Rule: when a ball touches a ball of its tier: merge the two into one of the next tier, then recolour it (tier).
Rule: when a ball touches a ball of its tier: quiet = 0.
Rule: every 1 s: quiet + 1.
Ends: when a ball reaches tier 8 "TIER {tier} REACHED", or when quiet reaches 5 "TOP TIER {tier}"; after 120 s at the latest "TOP TIER {tier}".
```

```json
{
 "arena": {
  "gravity": {
   "x": 0,
   "y": 520
  },
  "restitution": 0.55,
  "size": 0.92
 },
 "bodies": [
  {
   "id": "orb",
   "radius": 9
  }
 ],
 "finish": {
  "any": [
   {
    "atLeast": 8,
    "say": "TIER {tier} REACHED",
    "when": "tier"
   },
   {
    "atLeast": 5,
    "say": "TOP TIER {tier}",
    "what": "quiet",
    "when": "count"
   }
  ],
  "timeoutSay": "TOP TIER {tier}",
  "timeoutSec": 120
 },
 "hud": [
  {
   "label": "top tier",
   "show": "tier"
  },
  {
   "label": "orbs",
   "show": "balls"
  }
 ],
 "look": {
  "palette": [
   "#ff4d6d",
   "#ff922b",
   "#ffd43b",
   "#51cf66",
   "#22d3ee",
   "#b197fc"
  ]
 },
 "meta": {
  "author": "builtin",
  "description": "Orbs rain down and two of a tier merge into the next. The first to the target tier ends it.",
  "family": "rhythm",
  "name": "Tier Climb"
 },
 "params": [
  {
   "at": "finish.any[0].atLeast",
   "id": "target",
   "label": "target tier",
   "max": 8,
   "min": 6
  },
  {
   "at": "spawners[0].everySec",
   "id": "rain",
   "label": "seconds per orb",
   "max": 0.25,
   "min": 0.04,
   "step": 0.01
  },
  {
   "at": "arena.gravity.y",
   "id": "gravity",
   "label": "gravity",
   "max": 1200,
   "min": 200,
   "step": 20
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "merge",
     "scale": 1.24
    },
    {
     "act": "recolor",
     "color": "tier"
    }
   ],
   "when": "ballHit",
   "with": "sameTier"
  },
  {
   "do": [
    {
     "act": "var",
     "id": "quiet",
     "op": "set",
     "value": 0
    }
   ],
   "when": "ballHit",
   "with": "sameTier"
  },
  {
   "do": [
    {
     "act": "var",
     "id": "quiet"
    }
   ],
   "when": "timer"
  }
 ],
 "sound": {
  "root": 5,
  "scale": "pentatonic",
  "voices": {
   "ballHit": "none",
   "wallHit": "none"
  }
 },
 "spawners": [
  {
   "at": "top",
   "body": "orb",
   "dir": "down",
   "everySec": 0.08,
   "maxTotal": 400,
   "speed": 80
  }
 ],
 "v": 1,
 "vars": [
  {
   "id": "quiet"
  }
 ]
}
```

### Peg Race (`plinkoRace`)

Four balls fall through the pegs and chase a turning exit. First one out wins.

Link: `?mode=blueprint&blp=plinkoRace` · digest `36c4fc5e` · check: playable, median end 8.87 s, outcomes "GREEN WINS THE RACE", "GOLD WINS THE RACE".

```text
"Peg Race": "Four balls fall through the pegs and chase a turning exit. First one out wins."
Arena: a circle with an exit that turns, gravity 0, 380 px/s², bounce 0.9.
Bodies: red (8 px), blue (8 px, team 1), green (8 px, team 2), gold (8 px, team 3).
Obstacles: pegGrid.
Start: 1 red at the top at 60 px/s; 1 blue at the top at 60 px/s; 1 green at the top at 60 px/s; 1 gold at the top at 60 px/s.
Ends: when 1 ball escaped "{winner} WINS THE RACE"; after 60 s at the latest "NOBODY GOT OUT"; the winner is firstOut.
```

```json
{
 "arena": {
  "exits": [
   {
    "atDeg": 270,
    "widthDeg": 14
   }
  ],
  "gravity": {
   "x": 0,
   "y": 380
  },
  "restitution": 0.9,
  "size": 0.92,
  "spinDegPerSec": 30
 },
 "bodies": [
  {
   "id": "red",
   "radius": 8
  },
  {
   "color": 1,
   "id": "blue",
   "radius": 8,
   "team": 1
  },
  {
   "color": 2,
   "id": "green",
   "radius": 8,
   "team": 2
  },
  {
   "color": 3,
   "id": "gold",
   "radius": 8,
   "team": 3
  }
 ],
 "finish": {
  "any": [
   {
    "atLeast": 1,
    "say": "{winner} WINS THE RACE",
    "when": "escaped"
   }
  ],
  "timeoutSay": "NOBODY GOT OUT",
  "timeoutSec": 60,
  "winner": "firstOut"
 },
 "hud": [
  {
   "label": "time",
   "show": "time"
  }
 ],
 "look": {
  "rim": 4,
  "teamNames": [
   "RED",
   "BLUE",
   "GREEN",
   "GOLD",
   "PURPLE",
   "CYAN"
  ]
 },
 "meta": {
  "author": "builtin",
  "description": "Four balls fall through the pegs and chase a turning exit. First one out wins.",
  "family": "rhythm",
  "name": "Peg Race"
 },
 "obstacles": [
  {
   "cols": 7,
   "h": 0.9,
   "kind": "pegGrid",
   "r": 0.028,
   "rows": 6,
   "w": 1.3,
   "y": 0.1
  }
 ],
 "params": [
  {
   "at": "arena.exits[0].widthDeg",
   "id": "exit",
   "label": "exit width",
   "max": 40,
   "min": 8
  },
  {
   "at": "arena.spinDegPerSec",
   "id": "spin",
   "label": "exit spin",
   "max": 35,
   "min": 15,
   "step": 5
  },
  {
   "at": "obstacles[0].rows",
   "id": "rows",
   "label": "peg rows",
   "max": 6,
   "min": 2
  }
 ],
 "sound": {
  "root": 7
 },
 "spawners": [
  {
   "at": "top",
   "body": "red",
   "speed": 60
  },
  {
   "at": "top",
   "body": "blue",
   "speed": 60
  },
  {
   "at": "top",
   "body": "green",
   "speed": 60
  },
  {
   "at": "top",
   "body": "gold",
   "speed": 60
  }
 ],
 "v": 1
}
```

### Grow or Go (`growEscape`)

Every bounce makes the ball bigger and faster. Can it find the gap before it no longer fits?

Link: `?mode=blueprint&blp=growEscape` · digest `fbbd4d4a` · check: playable, median end 13.72 s, outcomes "TOO BIG TO ESCAPE", "ESCAPED AFTER BOUNCE 8", "ESCAPED AFTER BOUNCE 4".

```text
"Grow or Go": "Every bounce makes the ball bigger and faster. Can it find the gap before it no longer fits?"
Arena: a circle with an exit that turns, no gravity, bounce 1.
Bodies: ball (8 px).
Start: 1 ball at the top at 110 px/s.
Rule: when a ball hits a wall: grow it by 1 px, then speed it × (min(1.15 + 0.05 * min(3, bounces), 5000 / max(speed, 1))), then bounces + 1.
Rule: on every beat: a gap note.
Ends: when 1 ball escaped "ESCAPED AFTER BOUNCE {bounces}", or when fit reaches 0 or less "TOO BIG TO ESCAPE"; after 60 s at the latest "TIME UP".
```

```json
{
 "arena": {
  "exits": [
   {
    "atDeg": 180,
    "widthDeg": 21
   }
  ],
  "size": 0.92,
  "spinDegPerSec": 40
 },
 "bodies": [
  {
   "color": 3,
   "id": "ball",
   "radius": 8
  }
 ],
 "finish": {
  "any": [
   {
    "atLeast": 1,
    "say": "ESCAPED AFTER BOUNCE {bounces}",
    "when": "escaped"
   },
   {
    "atMost": 0,
    "say": "TOO BIG TO ESCAPE",
    "what": "fit",
    "when": "count"
   }
  ],
  "timeoutSec": 60
 },
 "hud": [
  {
   "label": "bounces",
   "show": "bounces"
  },
  {
   "label": "time",
   "show": "time"
  }
 ],
 "look": {
  "rim": 1,
  "trail": true
 },
 "meta": {
  "author": "builtin",
  "description": "Every bounce makes the ball bigger and faster. Can it find the gap before it no longer fits?",
  "name": "Grow or Go"
 },
 "params": [
  {
   "at": "rules[0].do[0].by",
   "id": "grow",
   "label": "grow per bounce",
   "max": 3,
   "min": 0.2,
   "step": 0.1
  },
  {
   "at": "arena.exits[0].widthDeg",
   "id": "exit",
   "label": "exit width",
   "max": 40,
   "min": 14
  },
  {
   "at": "bodies[0].radius",
   "id": "size",
   "label": "starting size",
   "max": 20,
   "min": 4
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "grow",
     "by": 1
    },
    {
     "act": "speed",
     "scale": "min(1.15 + 0.05 * min(3, bounces), 5000 / max(speed, 1))"
    },
    {
     "act": "var",
     "id": "bounces"
    }
   ],
   "when": "wallHit"
  },
  {
   "do": [
    {
     "act": "sound",
     "pitch": -7,
     "voice": "gap"
    }
   ],
   "when": "beat"
  }
 ],
 "sound": {
  "bpm": 100
 },
 "spawners": [
  {
   "at": "top",
   "body": "ball",
   "dir": "up",
   "speed": 110
  }
 ],
 "v": 1,
 "vars": [
  {
   "id": "bounces"
  }
 ]
}
```

### Thin Ice (`thinIce`)

Every bounce cracks the ice. Fall through and you are out. The last colour still dry wins.

Link: `?mode=blueprint&blp=thinIce` · digest `20164efe` · check: playable, median end 16.48 s, outcomes "GREEN STAYS DRY", "GOLD STAYS DRY", "PURPLE STAYS DRY".

```text
"Thin Ice": "Every bounce cracks the ice. Fall through and you are out. The last colour still dry wins."
Arena: a circle with an exit, gravity 0, 200 px/s², bounce 1.
Bodies: green (15 px, team 2), gold (15 px, team 3), purple (15 px, team 4).
Tiles: 1 × 11 glass tiles in a grid, 8 HP.
Obstacles: bar.
Start: 1 green at the left at 100 px/s; 1 gold at the top at 100 px/s; 1 purple at the right at 100 px/s; (per) greens at the center at 200 px/s; (per) golds at the center at 200 px/s; (per) purples at the center at 200 px/s.
Rule: when a ball hits a tile: (melt) damage to the tile.
Rule: every 10 s: melt + 1.
Rule: when a ball hits an obstacle: remove it, then a gap note, then a burst.
Ends: when 1 team or fewer are left "{winner} STAYS DRY"; after 90 s at the latest "THE ICE HELD"; the winner is mostBalls.
```

```json
{
 "arena": {
  "exits": [
   {
    "atDeg": 180,
    "widthDeg": 110
   }
  ],
  "gravity": {
   "x": 0,
   "y": 200
  },
  "size": 0.95
 },
 "bodies": [
  {
   "color": 2,
   "id": "green",
   "radius": 15,
   "team": 2
  },
  {
   "color": 3,
   "id": "gold",
   "radius": 15,
   "team": 3
  },
  {
   "color": 4,
   "id": "purple",
   "radius": 15,
   "team": 4
  }
 ],
 "finish": {
  "any": [
   {
    "atMost": 1,
    "say": "{winner} STAYS DRY",
    "when": "teamsLeft"
   }
  ],
  "timeoutSay": "THE ICE HELD",
  "timeoutSec": 90,
  "winner": "mostBalls"
 },
 "hud": [
  {
   "label": "dry",
   "show": "balls"
  },
  {
   "label": "ice",
   "show": "tiles"
  }
 ],
 "look": {
  "background": "#07111f",
  "palette": [
   "#7fd8ff",
   "#4dabf7",
   "#51cf66",
   "#ffd43b",
   "#b197fc",
   "#22d3ee"
  ],
  "teamNames": [
   "RED",
   "BLUE",
   "GREEN",
   "GOLD",
   "PURPLE",
   "CYAN"
  ]
 },
 "meta": {
  "author": "builtin",
  "description": "Every bounce cracks the ice. Fall through and you are out. The last colour still dry wins.",
  "family": "battle",
  "name": "Thin Ice"
 },
 "obstacles": [
  {
   "kind": "bar",
   "len": 1.8,
   "thick": 0.02,
   "y": 0.515
  }
 ],
 "params": [
  {
   "at": "vars[0].start",
   "id": "per",
   "label": "extra balls",
   "max": 2,
   "min": 0
  },
  {
   "at": "tiles.hp",
   "id": "hp",
   "label": "ice strength",
   "max": 15,
   "min": 3
  },
  {
   "at": "tiles.cols",
   "id": "cols",
   "label": "panes of ice",
   "max": 14,
   "min": 6
  },
  {
   "at": "rules[1].sec",
   "id": "melt",
   "label": "melt every",
   "max": 40,
   "min": 6
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "damage",
     "amount": "melt"
    }
   ],
   "when": "tileHit"
  },
  {
   "do": [
    {
     "act": "var",
     "id": "melt"
    }
   ],
   "sec": 10,
   "when": "timer"
  },
  {
   "do": [
    {
     "act": "remove"
    },
    {
     "act": "sound",
     "voice": "gap"
    },
    {
     "act": "fx"
    }
   ],
   "when": "obstacleHit"
  }
 ],
 "sound": {
  "root": 2,
  "scale": "pentatonic",
  "voices": {
   "ballHit": "none",
   "obstacleHit": "none",
   "wallHit": "none"
  }
 },
 "spawners": [
  {
   "at": "left",
   "body": "green",
   "speed": 100
  },
  {
   "at": "top",
   "body": "gold",
   "speed": 100
  },
  {
   "at": "right",
   "body": "purple",
   "speed": 100
  },
  {
   "body": "green",
   "count": "per",
   "speed": 200,
   "startSec": 0.4
  },
  {
   "body": "gold",
   "count": "per",
   "speed": 200,
   "startSec": 0.8
  },
  {
   "body": "purple",
   "count": "per",
   "speed": 200,
   "startSec": 1.2
  }
 ],
 "tiles": {
  "area": {
   "h": 0.1,
   "w": 2,
   "x": -1,
   "y": 0.4
  },
  "cols": 11,
  "hp": 8,
  "pitchBy": "none",
  "rows": 1
 },
 "v": 1,
 "vars": [
  {
   "id": "per",
   "start": 1
  },
  {
   "id": "melt"
  }
 ]
}
```

### Hot Potato (`hotPotato`)

One ball holds the bomb and a touch passes it on. Whoever holds it when the fuse runs out is out.

Link: `?mode=blueprint&blp=hotPotato` · digest `59184350` · check: playable, median end 16.75 s, outcomes "BLUE SURVIVES", "PURPLE SURVIVES", "GREEN SURVIVES".

```text
"Hot Potato": "One ball holds the bomb and a touch passes it on. Whoever holds it when the fuse runs out is out."
Arena: a circle, no gravity, bounce 1.
Bodies: spark (22 px), blue (22 px, team 1), green (22 px, team 2), gold (22 px, team 3).
Start: 1 blue at the top at 300 px/s; 1 green at the right at 300 px/s; 1 gold at the bottom at 300 px/s; 1 spark at the center at 380 px/s.
Rule: at the start: every ball joins team 4, then recolour every ball (team), then spawn 1 blue at the left.
Rule: when a ball touches a smaller ball (at most every 0.25 s): grow it by (22 - size) px, then grow the other ball by (32 + 12 * (1 - fuse / length) - size) px.
Rule: when a ball touches a smaller ball (at most every 0.25 s): a hit note, then a burst.
Rule: when spark touches another ball: a merge note, then fuse = (length * 0.88 ^ ((4 - left) * (left - 2)) * (1 + 0.15 * (4 - left) * (3 - left))).
Rule: when spark touches another ball: remove it, then grow the other ball by (32 + 12 * (1 - fuse / length) - size) px.
Rule: every 0.1 s: fuse + (-0.1 * (1 - min(1, balls - left))), then secs = (ceil(fuse)).
Rule: every 0.5 s: a hit note.
Rule: when fuse reaches 0.05 or less: a gap note, then a flash, then left + -1, then a shake.
Rule: when fuse reaches 0.05 or less: grow every ball by (-999 * min(1, floor((size - 22) / 10 + 0.5))) px, then spawn (min(1, balls - 1)) sparks at the center, then fuse = 0.
Rule: every 0.25 s: speed every ball × (300 * 1.25 ^ (4 - left) / max(speed, 1)), then grow every ball by (min(1, floor((size - 22) / 10 + 0.5)) * (32 + 12 * (1 - fuse / length) + 2 * cos(pi * n) - size)) px.
Rule: every 0.25 s: speed every ball × (1.6 * 300 * 1.25 ^ (4 - left) / max(speed, 1)).
Rule: every 0.4 s: push every ball random at 250 px/s.
Ends: when balls reaches 1 or less "{winner} SURVIVES"; after 60 s at the latest "THE FUSE IS STILL LIT"; the winner is lastBall.
```

```json
{
 "arena": {
  "size": 0.92
 },
 "bodies": [
  {
   "id": "spark",
   "radius": 22
  },
  {
   "color": 1,
   "id": "blue",
   "radius": 22,
   "team": 1
  },
  {
   "color": 2,
   "id": "green",
   "radius": 22,
   "team": 2
  },
  {
   "color": 3,
   "id": "gold",
   "radius": 22,
   "team": 3
  }
 ],
 "finish": {
  "any": [
   {
    "atMost": 1,
    "say": "{winner} SURVIVES",
    "when": "count"
   }
  ],
  "timeoutSay": "THE FUSE IS STILL LIT",
  "timeoutSec": 60,
  "winner": "lastBall"
 },
 "hud": [
  {
   "label": "fuse",
   "show": "secs"
  },
  {
   "label": "left",
   "show": "left"
  }
 ],
 "look": {
  "palette": [
   "#ff5a1f",
   "#4dabf7",
   "#51cf66",
   "#ffd43b",
   "#b197fc",
   "#22d3ee"
  ],
  "rim": 3,
  "teamNames": [
   "RED",
   "BLUE",
   "GREEN",
   "GOLD",
   "PURPLE",
   "CYAN"
  ],
  "trail": true
 },
 "meta": {
  "author": "builtin",
  "description": "One ball holds the bomb and a touch passes it on. Whoever holds it when the fuse runs out is out.",
  "family": "battle",
  "name": "Hot Potato"
 },
 "params": [
  {
   "at": "vars[3].start",
   "id": "fuse",
   "label": "first fuse",
   "max": 8,
   "min": 1.5,
   "step": 0.5
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "team",
     "target": "all",
     "to": 4
    },
    {
     "act": "recolor",
     "color": "team",
     "target": "all"
    },
    {
     "act": "spawn",
     "at": "left",
     "body": "blue",
     "speed": 300
    }
   ],
   "of": "blue",
   "when": "start"
  },
  {
   "cooldownSec": 0.25,
   "do": [
    {
     "act": "grow",
     "by": "22 - size"
    },
    {
     "act": "grow",
     "by": "32 + 12 * (1 - fuse / length) - size",
     "target": "other"
    }
   ],
   "when": "ballHit",
   "with": "smaller"
  },
  {
   "cooldownSec": 0.25,
   "do": [
    {
     "act": "sound",
     "pitch": 5
    },
    {
     "act": "fx"
    }
   ],
   "when": "ballHit",
   "with": "smaller"
  },
  {
   "do": [
    {
     "act": "sound",
     "voice": "merge"
    },
    {
     "act": "var",
     "id": "fuse",
     "op": "set",
     "value": "length * 0.88 ^ ((4 - left) * (left - 2)) * (1 + 0.15 * (4 - left) * (3 - left))"
    }
   ],
   "of": "spark",
   "when": "ballHit"
  },
  {
   "do": [
    {
     "act": "remove"
    },
    {
     "act": "grow",
     "by": "32 + 12 * (1 - fuse / length) - size",
     "target": "other"
    }
   ],
   "of": "spark",
   "when": "ballHit"
  },
  {
   "do": [
    {
     "act": "var",
     "id": "fuse",
     "value": "-0.1 * (1 - min(1, balls - left))"
    },
    {
     "act": "var",
     "id": "secs",
     "op": "set",
     "value": "ceil(fuse)"
    }
   ],
   "sec": 0.1,
   "when": "timer"
  },
  {
   "do": [
    {
     "act": "sound",
     "pitch": -4
    }
   ],
   "sec": 0.5,
   "when": "timer"
  },
  {
   "atMost": 0.05,
   "do": [
    {
     "act": "sound",
     "voice": "gap"
    },
    {
     "act": "fx",
     "kind": "flash"
    },
    {
     "act": "var",
     "id": "left",
     "value": -1
    },
    {
     "act": "fx",
     "kind": "shake"
    }
   ],
   "what": "fuse",
   "when": "countReached"
  },
  {
   "atMost": 0.05,
   "do": [
    {
     "act": "grow",
     "by": "-999 * min(1, floor((size - 22) / 10 + 0.5))",
     "target": "all"
    },
    {
     "act": "spawn",
     "at": "center",
     "body": "spark",
     "count": "min(1, balls - 1)",
     "speed": 380
    },
    {
     "act": "var",
     "id": "fuse",
     "op": "set",
     "value": 0
    }
   ],
   "what": "fuse",
   "when": "countReached"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": "300 * 1.25 ^ (4 - left) / max(speed, 1)",
     "target": "all"
    },
    {
     "act": "grow",
     "by": "min(1, floor((size - 22) / 10 + 0.5)) * (32 + 12 * (1 - fuse / length) + 2 * cos(pi * n) - size)",
     "target": "all"
    }
   ],
   "sec": 0.25,
   "when": "timer"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": "1.6 * 300 * 1.25 ^ (4 - left) / max(speed, 1)",
     "target": "all"
    }
   ],
   "of": "spark",
   "sec": 0.25,
   "when": "timer"
  },
  {
   "do": [
    {
     "act": "impulse",
     "amount": 250,
     "dir": "random",
     "target": "all"
    }
   ],
   "sec": 0.4,
   "when": "timer"
  }
 ],
 "sound": {
  "root": 2,
  "scale": "pentatonic",
  "voices": {
   "ballHit": "none",
   "wallHit": "none"
  }
 },
 "spawners": [
  {
   "at": "top",
   "body": "blue"
  },
  {
   "at": "right",
   "body": "green"
  },
  {
   "at": "bottom",
   "body": "gold"
  },
  {
   "body": "spark",
   "speed": 380
  }
 ],
 "v": 1,
 "vars": [
  {
   "id": "fuse",
   "start": 5
  },
  {
   "id": "secs",
   "start": 5
  },
  {
   "id": "left",
   "start": 4
  },
  {
   "id": "length",
   "start": 5
  }
 ]
}
```

### Last One In (`lastIn`)

One gap in a turning ring. Slip through it and you are out. The last colour inside wins.

Link: `?mode=blueprint&blp=lastIn` · digest `3e7e15d8` · check: playable, median end 16.17 s, outcomes "RED STAYS IN", "GREEN STAYS IN", "GOLD STAYS IN".

```text
"Last One In": "One gap in a turning ring. Slip through it and you are out. The last colour inside wins."
Arena: a circle with an exit that turns, no gravity, bounce 1.
Bodies: red (12 px), blue (12 px, team 1), green (12 px, team 2), gold (12 px, team 3).
Start: (per) reds at random places apart at 200 px/s; (per) blues at random places apart at 200 px/s; (per) greens at random places apart at 200 px/s; (per) golds at random places apart at 200 px/s.
Rule: when a ball escapes: a flash, then a shake.
Rule: every 0.25 s: speed every ball × ((200 * 1.06 ^ t) * 1.04 ^ (4 * per - balls) / max(speed, 1)).
Ends: when 1 team or fewer are left "{winner} STAYS IN"; after 60 s at the latest "{winner} LEADS"; the winner is mostBalls.
```

```json
{
 "arena": {
  "exits": [
   {
    "atDeg": 180,
    "widthDeg": 30
   }
  ],
  "spinDegPerSec": 40
 },
 "bodies": [
  {
   "id": "red",
   "radius": 12
  },
  {
   "color": 1,
   "id": "blue",
   "radius": 12,
   "team": 1
  },
  {
   "color": 2,
   "id": "green",
   "radius": 12,
   "team": 2
  },
  {
   "color": 3,
   "id": "gold",
   "radius": 12,
   "team": 3
  }
 ],
 "finish": {
  "any": [
   {
    "atMost": 1,
    "say": "{winner} STAYS IN",
    "when": "teamsLeft"
   }
  ],
  "timeoutSay": "{winner} LEADS",
  "timeoutSec": 60,
  "winner": "mostBalls"
 },
 "hud": [
  {
   "label": "still in",
   "show": "balls"
  },
  {
   "label": "colours",
   "show": "teams"
  }
 ],
 "look": {
  "rim": 5,
  "teamNames": [
   "RED",
   "BLUE",
   "GREEN",
   "GOLD",
   "PURPLE",
   "CYAN"
  ],
  "trail": true
 },
 "meta": {
  "author": "builtin",
  "description": "One gap in a turning ring. Slip through it and you are out. The last colour inside wins.",
  "family": "battle",
  "name": "Last One In"
 },
 "params": [
  {
   "at": "vars[0].start",
   "id": "per",
   "label": "balls per colour",
   "max": 4,
   "min": 2
  },
  {
   "at": "arena.exits[0].widthDeg",
   "id": "gap",
   "label": "gap width",
   "max": 45,
   "min": 24
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "fx",
     "kind": "flash"
    },
    {
     "act": "fx",
     "kind": "shake"
    }
   ],
   "when": "escape"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": "(200 * 1.06 ^ t) * 1.04 ^ (4 * per - balls) / max(speed, 1)",
     "target": "all"
    }
   ],
   "sec": 0.25,
   "when": "timer"
  }
 ],
 "sound": {
  "root": 4,
  "scale": "pentatonic",
  "voices": {
   "ballHit": "none"
  }
 },
 "spawners": [
  {
   "at": "scatter",
   "body": "red",
   "count": "per",
   "dir": "in",
   "speed": 200
  },
  {
   "at": "scatter",
   "body": "blue",
   "count": "per",
   "dir": "in",
   "speed": 200
  },
  {
   "at": "scatter",
   "body": "green",
   "count": "per",
   "dir": "in",
   "speed": 200
  },
  {
   "at": "scatter",
   "body": "gold",
   "count": "per",
   "dir": "in",
   "speed": 200
  }
 ],
 "v": 1,
 "vars": [
  {
   "id": "per",
   "start": 3
  }
 ]
}
```

### Wake the Sleepers (`sleepers`)

A touch can wake a sleeping ball, and it wakes up on your side. When nobody sleeps, the bigger colour wins.

Link: `?mode=blueprint&blp=sleepers` · digest `36e709f1` · check: playable, median end 15.66 s, outcomes "RED WOKE MORE", "BLUE WOKE MORE".

```text
"Wake the Sleepers": "A touch can wake a sleeping ball, and it wakes up on your side. When nobody sleeps, the bigger colour wins."
Arena: a box, no gravity, bounce 1.
Bodies: sleeper (9 px, team 5), red (10 px), blue (10 px, team 1).
Start: (max(0, min(8, total))) sleepers at random places apart; (max(0, min(8, total - 8))) sleepers at random places apart; (max(0, min(8, total - 16))) sleepers at random places apart; (max(0, min(8, total - 24))) sleepers at random places apart; (max(0, min(8, total - 32))) sleepers at random places apart; (max(0, min(8, total - 32 - 8 * n))) sleepers at random places apart, again every 0.02 s (up to 400).
Rule: at the start: spawn 1 red at the left, then spawn 1 blue at the right.
Rule: when sleeper touches red (18% of the time): spawn 1 red at the ball, then remove it, then red + 1, then a burst.
Rule: when sleeper touches blue (18% of the time): spawn 1 blue at the ball, then remove it, then blue + 1, then a burst.
Rule: when sleeper touches red: a hit note.
Rule: when sleeper touches blue: a hit note.
Rule: every 0.25 s: speed every ball × 0.2.
Rule: every 0.25 s: speed every ball × ((200 + 4 * t) * (1 + 0.2 * max(0, red + blue - total + 1)) / max(speed, 1)).
Rule: every 0.25 s: speed every ball × ((200 + 4 * t) * (1 + 0.2 * max(0, red + blue - total + 1)) / max(speed, 1)).
Ends: when balls of sleeper reaches 0 or less "{winner} WOKE MORE"; after 60 s at the latest "{winner} LEADS"; the winner is mostBalls.
```

```json
{
 "arena": {
  "shape": "box"
 },
 "bodies": [
  {
   "color": 5,
   "id": "sleeper",
   "radius": 9,
   "team": 5
  },
  {
   "id": "red"
  },
  {
   "color": 1,
   "id": "blue",
   "team": 1
  }
 ],
 "finish": {
  "any": [
   {
    "atMost": 0,
    "of": "sleeper",
    "say": "{winner} WOKE MORE",
    "when": "count"
   }
  ],
  "timeoutSay": "{winner} LEADS",
  "timeoutSec": 60,
  "winner": "mostBalls"
 },
 "hud": [
  {
   "label": "red",
   "show": "red"
  },
  {
   "label": "blue",
   "show": "blue"
  }
 ],
 "look": {
  "palette": [
   "#ff4d6d",
   "#4dabf7",
   "#51cf66",
   "#ffd43b",
   "#b197fc",
   "#6b7385"
  ],
  "rim": 4,
  "teamNames": [
   "RED",
   "BLUE",
   "GREEN",
   "GOLD",
   "PURPLE",
   "GREY"
  ]
 },
 "meta": {
  "author": "builtin",
  "description": "A touch can wake a sleeping ball, and it wakes up on your side. When nobody sleeps, the bigger colour wins.",
  "family": "battle",
  "name": "Wake the Sleepers"
 },
 "params": [
  {
   "at": "vars[0].start",
   "id": "total",
   "label": "sleepers",
   "max": 61,
   "min": 31,
   "step": 2
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "spawn",
     "at": "left",
     "body": "red",
     "dir": "right",
     "speed": 240
    },
    {
     "act": "spawn",
     "at": "right",
     "body": "blue",
     "dir": "left",
     "speed": 240
    }
   ],
   "when": "start"
  },
  {
   "chance": 0.18,
   "do": [
    {
     "act": "spawn",
     "body": "red",
     "dir": "out",
     "speed": 200
    },
    {
     "act": "remove"
    },
    {
     "act": "var",
     "id": "red"
    },
    {
     "act": "fx"
    }
   ],
   "of": "sleeper",
   "when": "ballHit",
   "with": "red"
  },
  {
   "chance": 0.18,
   "do": [
    {
     "act": "spawn",
     "body": "blue",
     "dir": "out",
     "speed": 200
    },
    {
     "act": "remove"
    },
    {
     "act": "var",
     "id": "blue"
    },
    {
     "act": "fx"
    }
   ],
   "of": "sleeper",
   "when": "ballHit",
   "with": "blue"
  },
  {
   "do": [
    {
     "act": "sound"
    }
   ],
   "of": "sleeper",
   "when": "ballHit",
   "with": "red"
  },
  {
   "do": [
    {
     "act": "sound",
     "pitch": 2
    }
   ],
   "of": "sleeper",
   "when": "ballHit",
   "with": "blue"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": 0.2,
     "target": "all"
    }
   ],
   "of": "sleeper",
   "sec": 0.25,
   "when": "timer"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": "(200 + 4 * t) * (1 + 0.2 * max(0, red + blue - total + 1)) / max(speed, 1)",
     "target": "all"
    }
   ],
   "of": "red",
   "sec": 0.25,
   "when": "timer"
  },
  {
   "do": [
    {
     "act": "speed",
     "scale": "(200 + 4 * t) * (1 + 0.2 * max(0, red + blue - total + 1)) / max(speed, 1)",
     "target": "all"
    }
   ],
   "of": "blue",
   "sec": 0.25,
   "when": "timer"
  }
 ],
 "sound": {
  "root": 7,
  "scale": "pentatonic",
  "voices": {
   "ballHit": "none",
   "spawn": "merge"
  }
 },
 "spawners": [
  {
   "at": "scatter",
   "body": "sleeper",
   "count": "max(0, min(8, total))",
   "speed": 0
  },
  {
   "at": "scatter",
   "body": "sleeper",
   "count": "max(0, min(8, total - 8))",
   "speed": 0
  },
  {
   "at": "scatter",
   "body": "sleeper",
   "count": "max(0, min(8, total - 16))",
   "speed": 0
  },
  {
   "at": "scatter",
   "body": "sleeper",
   "count": "max(0, min(8, total - 24))",
   "speed": 0
  },
  {
   "at": "scatter",
   "body": "sleeper",
   "count": "max(0, min(8, total - 32))",
   "speed": 0
  },
  {
   "at": "scatter",
   "body": "sleeper",
   "count": "max(0, min(8, total - 32 - 8 * n))",
   "everySec": 0.02,
   "maxTotal": 400,
   "speed": 0
  }
 ],
 "v": 1,
 "vars": [
  {
   "id": "total",
   "start": 41
  },
  {
   "id": "red",
   "start": 1
  },
  {
   "id": "blue",
   "start": 1
  }
 ]
}
```

### Bar Jump (`barJump`)

On every bar the balls leap and smash the bricks above. Will the ceiling fall before the song ends?

Link: `?mode=blueprint&blp=barJump` · digest `1d26e7b2` · check: playable, median end 18.23 s, outcomes "CEILING DOWN".

```text
"Bar Jump": "On every bar the balls leap and smash the bricks above. Will the ceiling fall before the song ends?"
Arena: a box, gravity 0, 900 px/s², bounce 0.8.
Bodies: red (12 px), blue (12 px, team 1), green (12 px, team 2), gold (12 px, team 3).
Tiles: 6 × 8 neon tiles in a grid, 1 HP.
Start: 1 red apart just below the centre; 1 blue apart just below the centre; 1 green apart just below the centre; 1 gold apart just below the centre.
Rule: on every bar (at most 12 times): jumps + -1, then speed every ball × 0, then push every ball up at (900 + 200 * r) px/s, then push every ball left at ((r - 0.5) * 360) px/s.
Rule: on every bar: song + -1, then a merge note.
Rule: on every beat: a hit note.
Rule: when a ball breaks a tile: a burst.
Ends: when every tile is broken "CEILING DOWN", or when song reaches 0 or less "BRICKS LEFT: {tiles}"; after 45 s at the latest "BRICKS LEFT: {tiles}".
```

```json
{
 "arena": {
  "gravity": {
   "x": 0,
   "y": 900
  },
  "restitution": 0.8,
  "shape": "box"
 },
 "bodies": [
  {
   "id": "red",
   "radius": 12
  },
  {
   "color": 1,
   "id": "blue",
   "radius": 12,
   "team": 1
  },
  {
   "color": 2,
   "id": "green",
   "radius": 12,
   "team": 2
  },
  {
   "color": 3,
   "id": "gold",
   "radius": 12,
   "team": 3
  }
 ],
 "finish": {
  "any": [
   {
    "say": "CEILING DOWN",
    "when": "tilesCleared"
   },
   {
    "atMost": 0,
    "say": "BRICKS LEFT: {tiles}",
    "what": "song",
    "when": "count"
   }
  ],
  "timeoutSay": "BRICKS LEFT: {tiles}",
  "timeoutSec": 45
 },
 "hud": [
  {
   "label": "bricks",
   "show": "tiles"
  },
  {
   "label": "jumps left",
   "show": "jumps"
  }
 ],
 "look": {
  "rim": 4,
  "teamNames": [
   "RED",
   "BLUE",
   "GREEN",
   "GOLD",
   "PURPLE",
   "CYAN"
  ],
  "trail": true
 },
 "meta": {
  "author": "builtin",
  "description": "On every bar the balls leap and smash the bricks above. Will the ceiling fall before the song ends?",
  "family": "rhythm",
  "name": "Bar Jump"
 },
 "params": [
  {
   "at": "tiles.rows",
   "id": "rows",
   "label": "rows",
   "max": 6,
   "min": 2
  },
  {
   "at": "sound.bpm",
   "id": "bpm",
   "label": "tempo",
   "max": 150,
   "min": 110,
   "step": 5
  }
 ],
 "rules": [
  {
   "do": [
    {
     "act": "var",
     "id": "jumps",
     "value": -1
    },
    {
     "act": "speed",
     "scale": 0,
     "target": "all"
    },
    {
     "act": "impulse",
     "amount": "900 + 200 * r",
     "dir": "up",
     "target": "all"
    },
    {
     "act": "impulse",
     "amount": "(r - 0.5) * 360",
     "dir": "left",
     "target": "all"
    }
   ],
   "maxFires": 12,
   "when": "bar"
  },
  {
   "do": [
    {
     "act": "var",
     "id": "song",
     "value": -1
    },
    {
     "act": "sound",
     "voice": "merge"
    }
   ],
   "when": "bar"
  },
  {
   "do": [
    {
     "act": "sound",
     "pitch": 7
    }
   ],
   "when": "beat"
  },
  {
   "do": [
    {
     "act": "fx"
    }
   ],
   "when": "tileBroken"
  }
 ],
 "sound": {
  "scale": "pentatonic",
  "voices": {
   "ballHit": "none",
   "wallHit": "none"
  }
 },
 "spawners": [
  {
   "at": "low",
   "body": "red",
   "speed": 0
  },
  {
   "at": "low",
   "body": "blue",
   "speed": 0
  },
  {
   "at": "low",
   "body": "green",
   "speed": 0
  },
  {
   "at": "low",
   "body": "gold",
   "speed": 0
  }
 ],
 "tiles": {
  "area": {
   "h": 0.42,
   "w": 2,
   "x": -1,
   "y": -0.5
  },
  "pitchBy": "col",
  "rows": 6,
  "style": "neon"
 },
 "v": 1,
 "vars": [
  {
   "id": "jumps",
   "start": 12
  },
  {
   "id": "song",
   "start": 13
  }
 ]
}
```
