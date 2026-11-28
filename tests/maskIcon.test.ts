import { describe, expect, it } from "vitest";

/**
 * --- icon-mask --- (round two, Q6) The site pages' repeated icons painted through one CSS mask a page
 * (src/components/site/MaskIcon.tsx): the mask is drawn from the icon of components/ui/icons.tsx itself, read from the element
 * the icon's function returns. These keep that reading true: an icon redrawn in icons.tsx redraws its mask, and an icon whose
 * shapes the reader cannot take (a fragment, a condition) fails here instead of painting an empty square on the wall.
 */

const load = async () => {
  const React = await import("react");
  (globalThis as { React?: unknown }).React = React; // (vitest compiles .tsx with the classic JSX runtime)
  const { renderToStaticMarkup } = await import("react-dom/server");
  const icons = await import("@/components/ui/icons");
  const mask = await import("@/components/site/MaskIcon");
  return { createElement: React.createElement, renderToStaticMarkup, icons, mask };
};

/** Each drawing element of an SVG as "tag attr=value …", attributes sorted (quotes and closing style aside). */
const shapes = (svg: string) =>
  [...svg.matchAll(/<(circle|ellipse|line|path|polygon|polyline|rect)\b([^>]*?)\/?>/g)].map((m) => `${m[1]} ${[...m[2].matchAll(/([a-z-]+)=['"]([^'"]*)['"]/g)].map((a) => `${a[1]}=${a[2]}`).sort().join(" ")}`);

describe("mask icons", () => {
  it("draws each mask from its icon's own shapes, with the icon's stroke rules", async () => {
    const { createElement, renderToStaticMarkup, icons, mask } = await load();
    const pairs = [
      ["info", icons.IconInfo],
      ["play", icons.IconPlay],
    ] as const;
    for (const [name, Icon] of pairs) {
      const css = renderToStaticMarkup(createElement(mask.MaskIconStyle, { icons: [name] }));
      const url = new RegExp(`\\.jbl-icon-${name}\\{--jbl-icon:url\\("data:image/svg\\+xml,([^"]+)"\\)\\}`).exec(css)?.[1];
      expect(url, `${name}: no mask rule in ${css.slice(0, 200)}`).toBeTruthy();
      const picture = decodeURIComponent(url ?? "");
      const inline = renderToStaticMarkup(createElement(Icon));
      expect(shapes(picture).length, name).toBeGreaterThan(0);
      expect(shapes(picture), name).toEqual(shapes(inline));
      expect(picture).toMatch(/^<svg xmlns='http:\/\/www\.w3\.org\/2000\/svg' viewBox='0 0 20 20' fill='none' stroke='black' stroke-width='1\.5' stroke-linecap='round' stroke-linejoin='round'>/);
      expect(inline).toContain('viewBox="0 0 20 20"');
    }
  });

  it("writes the base rule once a style, keeps a forced-colours link colour, and draws an icon as one empty, hidden span", async () => {
    const { createElement, renderToStaticMarkup, mask } = await load();
    const css = renderToStaticMarkup(createElement(mask.MaskIconStyle, { icons: ["info", "play"] }));
    expect(css.match(/\.jbl-icon\{display:/g)).toHaveLength(1);
    expect(css).toContain("background-color:currentColor");
    expect(css).toMatch(/@media \(forced-colors:active\)\{\.jbl-icon\{forced-color-adjust:none;background-color:LinkText\}\}/);
    expect(css).toContain(".jbl-icon-info{");
    expect(css).toContain(".jbl-icon-play{");
    expect(renderToStaticMarkup(createElement(mask.MaskIcon, { name: "info", className: "h-4 w-4" }))).toBe('<span aria-hidden="true" class="jbl-icon jbl-icon-info h-4 w-4"></span>');
  });

  // (C-g2 review) the landing page renders two MaskIconStyle, its looks row's and its wall's
  it("writes every rule once a page, in the head after the stylesheet, however many parts of the page ask for it", async () => {
    const { createElement, renderToStaticMarkup, mask } = await load();
    const h = createElement;
    const page = renderToStaticMarkup(
      h("html", null, h("head", null, h("link", { rel: "stylesheet", href: "/site.css", precedence: "next" })), h("body", null, h(mask.MaskIconStyle, { icons: ["play"] }), h("main", null, "wall"), h(mask.MaskIconStyle, { icons: ["info"] }), h(mask.MaskIconStyle, { icons: ["play"] }))),
    );
    const [head, body] = page.split("<body>");
    expect(body).not.toContain("<style");
    expect(head.match(/<style\b/g)).toHaveLength(1);
    expect(head.indexOf("<style")).toBeGreaterThan(head.indexOf("/site.css"));
    expect(head.match(/\.jbl-icon\{display:/g)).toHaveLength(1);
    expect(head.match(/\.jbl-icon-play\{/g)).toHaveLength(1);
    expect(head.match(/\.jbl-icon-info\{/g)).toHaveLength(1);
    expect(head.match(/forced-colors:active/g)).toHaveLength(1);
  });
});
