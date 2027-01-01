/*
 * --- fight-open --- Which fighters "Surprise me" lets meet under the heavy rules (flDeal() in fightLeaguePanel.ts), without React.
 * The fighters are balanced over their whole division, so one pair of it can still be one-sided. What is listed here was measured
 * headless; it changes no rule and no damage factor, and any pair can still be picked by hand.
 *
 * - A duel (140 health, ball size 12): every pair of a division in the square and in the circle, both slot orders, 24 fights each
 *   and up to 260 for a pair near the line. 134 of 512 pairs gave one side more than 78 % in one of the two arenas.
 * - Two against two (170 health, ball size 10): how much a fighter adds to its team has little to do with its duels. It was fitted on
 *   800 fights of random teams a division and arena. The strong add and the weak take at least 0.3 (log-odds).
 */

/** The one-sided duels of each division, each pair once: a fighter and the foes it is not dealt with. */
const ONE_SIDED: Readonly<Record<string, string>> = {
  spiderman: "hulk deadpool thanos wolverine", hulk: "venom", ironman: "thanos",
  aquaman: "flash joker darkseid", wonderwoman: "joker darkseid flash", superman: "flash batman", darkseid: "joker",
  shadow: "captainfalcon sonic bowser link littlemac", sonic: "link littlemac kirby samus", samus: "link bowser", captainfalcon: "littlemac",
  lux: "garen leesin yuumi jinx yasuo", yuumi: "ahri jinx yasuo", garen: "leesin",
  ken: "akuma chunli kazuya ryu liukang raiden scorpion", kazuya: "subzero chunli", raiden: "ryu akuma", ryu: "subzero",
  arthurmorgan: "pacman laracroft cloud", zeus: "pacman doomslayer kratos", laracroft: "doomslayer kratos", cloud: "pacman",
  itachi: "luffy saitama zoro", luffy: "naruto",
  mandalorian: "vader obiwan",
  aragorn: "geralt voldemort harrypotter legolas", harrypotter: "gandalf dumbledore legolas", legolas: "geralt hermione", dumbledore: "gandalf",
  predator: "jaws kingkong godzilla", alien: "godzilla kingkong", jaws: "trex",
  jacksparrow: "robocop rambo johnwick", johnwick: "rambo neo", neo: "robocop",
  eleven: "zuko walterwhite daenerys aang nightking", nightking: "omniman aang jonsnow zuko", homelander: "jonsnow walterwhite aang",
  omniman: "walterwhite jonsnow", walterwhite: "zuko",
  pikachu: "charizard greninja snorlax lucario gengar", lucario: "snorlax charizard gengar", snorlax: "gengar charizard",
  tanjiro: "levi bakugo nezuko", gojo: "sukuna", levi: "nezuko",
  peely: "creeper enderman noob steve jonesy", crewmate: "enderman",
  leatherface: "ghostface pennywise", michaelmyers: "pennywise",
  buzz: "mrincredible shrek", pussinboots: "woody toothless",
  homer: "bugsbunny popeye jerry spongebob", spongebob: "jerry rick",
};
const CLOSED: ReadonlySet<string> = new Set(Object.entries(ONE_SIDED).flatMap(([a, foes]) => foes.split(" ").flatMap((b) => [`${a}|${b}`, `${b}|${a}`])));

/** Whether a heavy duel of these two is an open contest. */
export function flOpenDuel(a: string, b: string): boolean {
  return !CLOSED.has(`${a}|${b}`);
}

/** The fighters a team of two gains most by, and least. */
const STRONG: ReadonlySet<string> = new Set([
  "scorpion", "aang", "pikachu", "thor", "darkseid", "buzz", "godzilla", "zeus", "charizard", "pussinboots", "thanos", "kirby",
  "tanjiro", "tom", "eren", "captainfalcon", "spongebob", "dumbledore", "garen", "geralt", "jacksparrow", "zoro", "yasuo",
  "steve", "daenerys", "frieza", "jamesbond", "superman", "saitama", "yuumi", "neo", "aragorn", "jerry", "noob",
]);
const WEAK: ReadonlySet<string> = new Set([
  "mandalorian", "sonic", "omniman", "laracroft", "masterchief", "lucario", "predator", "luffy", "legolas", "snorlax", "subzero",
  "ahri", "venom", "flash", "jinx", "wonderwoman", "spiderman", "homer", "popeye", "nightking", "deku", "hermione", "voldemort",
  "goku", "harrypotter", "batman", "toothless", "wolverine", "liukang", "littlemac", "samus", "yoda", "rick",
]);
const leanOf = (id: string): number => (STRONG.has(id) ? 1 : WEAK.has(id) ? -1 : 0);

/** Four fighters as two teams (A and B against C and D) that are as even as they get: of the three ways to part them the first with the least between the two sides. */
export function flEvenTeams([a, b, c, d]: readonly string[]): string[] {
  const gap = ([w, x, y, z]: string[]) => Math.abs(leanOf(w) + leanOf(x) - leanOf(y) - leanOf(z));
  return [[a, b, c, d], [a, c, b, d], [a, d, b, c]].reduce((best, teams) => (gap(teams) < gap(best) ? teams : best));
}
