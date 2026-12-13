import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { PENDING_ATTRIBUTE, clearPending, leadsAway, pendingClick, type PendingClick, type PendingEvents, type PendingHere, type PendingLink, type PendingPage } from "@/lib/linkPending";

/**
 * --- link-pending --- (round four S1.3) A tapped link answers at once (src/lib/linkPending.ts): its own click marks it
 * (data-pending, aria-busy) when the click loads another page here, and globals.css dims it from 100 ms on, a static state
 * (D10). A click that stays on this page (a new tab, a download, the page itself, a hash on it, the header's current link)
 * leaves no mark, which would stay for good; popstate (Back before the page arrived) and pageshow (a page shown again) take
 * every mark away. The site's ways to other pages carry it: PlayLink, StudioLink, the wall's card, the hero's live frame and
 * the header's destinations and Open the studio.
 * (S1 review) Only the link tapped last is marked, and any later click takes every mark away (a tap that replaces a
 * navigation left the first link dimmed for good); the marks are looked up on the page, so no left page is held.
 */

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

/** A document stand-in: the links made on it, and the ones a selector of one attribute (`[name]`) finds. */
const page: PendingPage & { links: PendingLink[] } = {
  links: [],
  querySelectorAll(selectors) {
    const name = /^\[([a-z-]+)\]$/.exec(selectors)?.[1];
    if (!name) throw new Error(`unexpected selector ${selectors}`);
    return page.links.filter((a) => a.hasAttribute(name));
  },
};
/** An <a> stand-in on the page: its absolute href (as the browser resolves it) and its attributes. */
function link(href: string, attributes: Record<string, string> = {}): PendingLink & { attributes: Map<string, string> } {
  const map = new Map(Object.entries(attributes));
  const a = {
    href: new URL(href, HERE.href).href,
    attributes: map,
    getAttribute: (name: string) => map.get(name) ?? null,
    hasAttribute: (name: string) => map.has(name),
    setAttribute: (name: string, value: string) => void map.set(name, value),
    removeAttribute: (name: string) => void map.delete(name),
  };
  page.links.push(a);
  return a;
}
/** The landing page of a site served under /smoke, as the export's addresses read (a closing slash). */
const HERE: PendingHere = { href: "https://example.test/smoke/en/?family=battle", origin: "https://example.test", pathname: "/smoke/en/", search: "?family=battle" };
/** A plain click of the main button on `target`. */
const click = (target: PendingLink, extra: Partial<PendingClick> = {}): PendingClick => ({ button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false, currentTarget: target, ...extra });
/** A window stand-in that keeps the listeners it is given (and whether each listens in the capture phase), on the page. */
function events(): PendingEvents & { heard: Map<string, (() => void)[]>; capture: Map<string, boolean> } {
  const heard = new Map<string, (() => void)[]>();
  const capture = new Map<string, boolean>();
  return {
    heard,
    capture,
    document: page,
    addEventListener: (type, listener, inCapture) => {
      heard.set(type, [...(heard.get(type) ?? []), listener]);
      capture.set(type, inCapture === true);
    },
  };
}
const marked = (a: PendingLink) => a.hasAttribute(PENDING_ATTRIBUTE) && a.getAttribute("aria-busy") === "true";

afterEach(() => {
  clearPending(page);
  page.links.length = 0;
});

describe("a tapped link's mark", () => {
  it("is set by a plain click on a link to another page: the studio, another page of the site, a section of another page", () => {
    for (const href of ["/smoke/en/simulator/?mode=race&seed=3", "/smoke/en/simulator", "/smoke/en/gallery/", "/smoke/en/modes/race/", "/smoke/en/#modes", "/smoke/en/"]) {
      const a = link(href);
      expect(pendingClick(click(a), HERE, events()), href).toBe(true);
      expect(marked(a), href).toBe(true);
      expect(a.getAttribute(PENDING_ATTRIBUTE)).toBe("");
    }
    // (the landing page itself without its shelf is another address: "/smoke/en/" against "/smoke/en/?family=battle")
    expect(leadsAway(link("/smoke/en/"), HERE)).toBe(true);
    expect(leadsAway(link("https://other.test/smoke/en/?family=battle"), HERE)).toBe(true);
  });

  it("is not set by a click that opens elsewhere or that something else took: ctrl, meta, shift, alt, the middle button, defaultPrevented", () => {
    const extras: Partial<PendingClick>[] = [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { button: 2 }, { defaultPrevented: true }];
    for (const extra of extras) {
      const a = link("/smoke/en/simulator/?mode=race");
      expect(pendingClick(click(a, extra), HERE, events()), JSON.stringify(extra)).toBe(false);
      expect(marked(a)).toBe(false);
      expect(a.hasAttribute(PENDING_ATTRIBUTE)).toBe(false);
      expect(a.hasAttribute("aria-busy")).toBe(false);
    }
  });

  it("is not set on a link with a target or a download, nor on one that stays on this page: the same address, a hash on it, the header's current link", () => {
    const stays = [
      link("/smoke/en/gallery/", { target: "_blank" }),
      link("/smoke/en/gallery/", { download: "" }),
      link("/smoke/en/?family=battle"),
      link("/smoke/en?family=battle"), // (without the closing slash)
      link("/smoke/en/?family=battle#modes"),
      link("#modes"),
      link("/smoke/en/gallery/", { "aria-current": "page" }),
    ];
    for (const a of stays) {
      expect(pendingClick(click(a), HERE, events()), a.href).toBe(false);
      expect(a.hasAttribute(PENDING_ATTRIBUTE), a.href).toBe(false);
      expect(a.hasAttribute("aria-busy"), a.href).toBe(false);
    }
    // the gallery's own Gallery link on the gallery (measured: it stayed dimmed for good before the rule)
    const gallery: PendingHere = { href: "https://example.test/smoke/en/gallery/", origin: "https://example.test", pathname: "/smoke/en/gallery/", search: "" };
    expect(leadsAway(link("/smoke/en/gallery"), gallery)).toBe(false);
    expect(leadsAway(link("/smoke/en/gallery/"), gallery)).toBe(false);
    expect(leadsAway(link("/smoke/en/pricing/"), gallery)).toBe(true);
    // a target of the page itself still loads the page here
    expect(leadsAway(link("/smoke/en/gallery/", { target: "_self" }), HERE)).toBe(true);
  });

  it("is not set without a link or without an address (on the server)", () => {
    expect(pendingClick({ ...click(link("/smoke/en/gallery/")), currentTarget: null }, HERE, events())).toBe(false);
    const a = link("/smoke/en/gallery/");
    expect(pendingClick(click(a), null, null)).toBe(false);
    expect(marked(a)).toBe(false);
  });

  it("is taken away from every marked link by popstate (Back before the page arrived) and by pageshow (a page shown again)", () => {
    const win = events();
    const card = link("/smoke/en/simulator/?mode=race");
    const nav = link("/smoke/en/gallery/");
    expect(pendingClick(click(card), HERE, win)).toBe(true);
    expect(pendingClick(click(nav), HERE, win)).toBe(true);
    // one listener each, however many links were marked
    expect(win.heard.get("popstate")).toHaveLength(1);
    expect(win.heard.get("pageshow")).toHaveLength(1);
    win.heard.get("popstate")?.[0]();
    expect(marked(card) || marked(nav)).toBe(false);
    expect(card.hasAttribute(PENDING_ATTRIBUTE) || card.hasAttribute("aria-busy") || nav.hasAttribute(PENDING_ATTRIBUTE) || nav.hasAttribute("aria-busy")).toBe(false);
    expect(pendingClick(click(card), HERE, win)).toBe(true);
    win.heard.get("pageshow")?.[0]();
    expect(card.hasAttribute(PENDING_ATTRIBUTE)).toBe(false);
    expect(card.hasAttribute("aria-busy")).toBe(false);
  });
});

describe("a tapped link's mark, when another click follows (S1 review)", () => {
  it("is taken away by any later click, heard once on the window in its capture phase (before React's handlers on the document)", () => {
    const win = events();
    const card = link("/smoke/en/simulator/?mode=race");
    expect(pendingClick(click(card), HERE, win)).toBe(true);
    expect(win.heard.get("click")).toHaveLength(1);
    expect(win.capture.get("click")).toBe(true);
    // a later click anywhere: a shelf chip, the header's link to the page shown, the wordmark
    win.heard.get("click")?.[0]();
    expect(marked(card)).toBe(false);
    expect(card.hasAttribute(PENDING_ATTRIBUTE)).toBe(false);
    expect(card.hasAttribute("aria-busy")).toBe(false);
    // and the link that later click marks is marked after the old marks went
    const nav = link("/smoke/en/pricing/");
    expect(pendingClick(click(nav), HERE, win)).toBe(true);
    expect(marked(nav)).toBe(true);
    expect(win.heard.get("click")).toHaveLength(1);
  });

  it("is moved by a second mark: only the link tapped last is marked, and a click that marks nothing leaves the mark", () => {
    const win = events();
    const first = link("/smoke/en/simulator/?mode=race");
    const second = link("/smoke/en/simulator/?mode=classic");
    expect(pendingClick(click(first), HERE, win)).toBe(true);
    expect(pendingClick(click(second), HERE, win)).toBe(true);
    expect(marked(first)).toBe(false);
    expect(first.hasAttribute("aria-busy")).toBe(false);
    expect(marked(second)).toBe(true);
    expect(page.links.filter((a) => a.hasAttribute(PENDING_ATTRIBUTE))).toEqual([second]);
    // a click that marks nothing itself (a new tab) takes nothing away: the window's click listener does, before it
    expect(pendingClick(click(link("/smoke/en/gallery/"), { ctrlKey: true }), HERE, win)).toBe(false);
    expect(marked(second)).toBe(true);
  });

  it("is looked up on the page each time: the module keeps no link, so a page that was left is not held by its marked link", () => {
    const a = link("/smoke/en/gallery/");
    a.setAttribute(PENDING_ATTRIBUTE, "");
    a.setAttribute("aria-busy", "true");
    clearPending(page);
    expect(a.hasAttribute(PENDING_ATTRIBUTE)).toBe(false);
    expect(a.hasAttribute("aria-busy")).toBe(false);
    expect(() => clearPending(null)).not.toThrow();
    const lib = read("src/lib/linkPending.ts");
    expect(lib).not.toMatch(/new (Set|Map|Array)\b|: PendingLink\[\]/);
    expect(lib).toContain("page.querySelectorAll(`[${PENDING_ATTRIBUTE}]`)");
  });
});

describe("the links that carry the mark, and its look", () => {
  it("is set by the site's ways to other pages: PlayLink, StudioLink, the wall's card, the hero's live frame, the header's destinations and Open the studio", () => {
    expect(read("src/components/site/PlayLink.tsx")).toMatch(/playOnArrivalClick\(e, href\);\s*pendingClick\(e\);/);
    expect(read("src/components/site/StudioLink.tsx")).toMatch(/playOnArrivalClick\(e, "\/simulator"\);\s*pendingClick\(e\);/);
    expect(read("src/components/site/ModesOverview.tsx")).toMatch(/playOnArrivalClick\(e, cardHref\(id\)\);[^\n]*\n\s*pendingClick\(e\);/);
    expect(read("src/components/site/LivePreview.tsx")).toContain("onClick={(e) => playOnArrivalClick(e, cardHref(mode))} onClickCapture={pendingClick}");
    const navbar = read("src/components/site/Navbar.tsx");
    // the destinations, in the bar and in the phone's sheet, and Open the studio in both
    expect(navbar.match(/<Link key=\{link\.href\} href=\{link\.href\} aria-current=[^\n]*onClickCapture=\{pendingClick\}/g) ?? []).toHaveLength(2);
    const studioLinks = navbar.split("\n").filter((line) => line.includes('<Link href="/simulator"'));
    expect(studioLinks).toHaveLength(2);
    for (const line of studioLinks) expect(line).toContain("onClickCapture={pendingClick}");
    // the module reaches nothing but the play-on-arrival click test (the site's pages stay light)
    const lib = read("src/lib/linkPending.ts");
    expect(lib.match(/^import .* from "([^"]+)";$/gm)).toEqual(['import { opensHere, type ArrivalClick } from "./playOnArrival";']);
  });

  it("dims the link and its card from 100 ms on, with a bar of its own colour drawn as a background, never with ::before or ::after", () => {
    const css = read("src/app/globals.css");
    const block = css.slice(css.indexOf("/* --- link-pending ---"));
    expect(block.length).toBeGreaterThan(200);
    expect(block).toMatch(/\[data-pending\] \{[^}]*opacity: 0\.6;[^}]*transition: opacity 0s linear 100ms;[^}]*background-image: linear-gradient\(currentColor, currentColor\);/);
    expect(block).toMatch(/\.group:has\(\[data-pending\]\) \{[^}]*opacity: 0\.6;/);
    expect(block).not.toMatch(/\[data-pending\][^{]*::?(before|after)/);
    // a static state (D10): nothing in it moves
    expect(block).not.toMatch(/animation|@keyframes/);
    // (S1 review) the header answers for a link of its closed (inert) sheet, out of sight on a phone: a bar along its foot
    expect(block).toMatch(/header:has\(\[inert\] \[data-pending\]\) \{[^}]*box-shadow: inset 0 -2px 0 var\(--color-accent\);/);
    expect(read("src/components/site/Navbar.tsx")).toContain("inert={!menuOpen}");
  });
});
