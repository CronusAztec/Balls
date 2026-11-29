import type { ReactElement, ReactNode } from "react";
import { IconInfo, IconPlay, type IconProps } from "@/components/ui/icons";

/*
 * --- icon-mask --- (round two, Q6) The site pages' repeated icons as one element each. A page that shows the same icon on
 * every card (the modes wall's info button on 50 cards, the gallery's Try it on 54, the landing row's on 6) draws it as an
 * empty <span> painted in currentColor through a CSS mask, and the mask (the icon as a data: picture) is written once, in the
 * page's MaskIconStyle. An inline <svg> copy is two or three elements and 320 to 360 bytes, and on a server page its RSC
 * payload carries it again; a span is one element and about 70 bytes.
 * (An SVG sprite of <use> copies was measured first and dropped: the HTML shrank, but every <use> clones its symbol into a
 * shadow tree, so the pages had 150 to 170 more nodes, and style and layout took longer in a throttled run, not less.)
 * The picture is drawn from the icon in components/ui/icons.tsx (each icon there is `(p) => <Icon {...p}>shapes</Icon>`, and
 * the shapes are read from that element), so the drawing has one source. The span follows the colour of its link, hover
 * included. Every mask icon sits in a link: in forced colours it takes the system's link colour, LinkText, as an inline
 * <svg> does (forced-color-adjust: none on the span alone, where the forced background, Canvas, would hide it).
 * A page may render MaskIconStyle more than once (the landing page's looks row and its wall each do): (C-g2 review) every rule
 * is a React-hoisted <style> with its own href, so React writes each rule once, in the page's <head> (one
 * <style data-precedence="jbl-icon"> after the site's stylesheet, so the rules still come last in the cascade), and a rule
 * already there is not written again, on the server or in the browser. No hooks: a server page and a client component can
 * both render these.
 */

const MASK_ICONS = { info: IconInfo, play: IconPlay } as const;
export type MaskIconName = keyof typeof MASK_ICONS;

/** The icon as a standalone SVG picture: the shapes of its <Icon> element, with the Icon's stroke rules on the root. */
function svgOf(icon: (p: IconProps) => ReactElement): string {
  const shapes = (icon({}) as ReactElement<{ children?: ReactNode }>).props.children;
  const list = (Array.isArray(shapes) ? shapes : [shapes]) as ReactElement<Record<string, string | number>>[];
  const attrs = (props: Record<string, string | number>) => Object.entries(props).map(([key, value]) => `${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}='${value}'`).join(" ");
  const body = list.map((shape) => `<${String(shape.type)} ${attrs(shape.props)}/>`).join("");
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='black' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'>${body}</svg>`;
}

const BASE_RULES = ".jbl-icon{display:inline-block;flex-shrink:0;background-color:currentColor;-webkit-mask:var(--jbl-icon) center/100% 100% no-repeat;mask:var(--jbl-icon) center/100% 100% no-repeat}@media (forced-colors:active){.jbl-icon{forced-color-adjust:none;background-color:LinkText}}";
const iconRule = (name: MaskIconName) => `.jbl-icon-${name}{--jbl-icon:url("data:image/svg+xml,${encodeURIComponent(svgOf(MASK_ICONS[name]))}")}`;

/** The rules of the icons a page shows, once on the page (React hoists and dedupes them by href). */
export function MaskIconStyle({ icons }: { icons: readonly MaskIconName[] }) {
  return (
    <>
      <style href="jbl-icon" precedence="jbl-icon">
        {BASE_RULES}
      </style>
      {icons.map((name) => (
        <style key={name} href={`jbl-icon-${name}`} precedence="jbl-icon">
          {iconRule(name)}
        </style>
      ))}
    </>
  );
}

/** One icon: decorative (aria-hidden), as every interface icon is; the control around it carries the name. `className` sizes it. */
export function MaskIcon({ name, className }: { name: MaskIconName; className: string }) {
  return <span aria-hidden="true" className={`jbl-icon jbl-icon-${name} ${className}`} />;
}
