import { PLATE } from "@/lib/site";
import { cx } from "@/components/ui/cx";

/*
 * --- plate-redesign --- The site's mark, drawn inline: a black tile (a plate), an open bone ring and the vermilion ball
 * just outside its gap. It is the only pigment in the chrome, and its three colours are the clip's own, the same on paper
 * and on the plate, so they are written here and not read from the ground's tokens. On the plate the tile is the ground's
 * colour, so it gets the 1 px hairline a plate gets there. Decorative: the wordmark beside it is the link's name.
 */

/** The clip's bone: everything a ball can touch. */
const BONE = "#e9e7e0";
/** The clip's vermilion: the one thing to watch. */
const VERMILION = "#ff5a36";

export default function BrandMark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 22 22" aria-hidden="true" focusable="false" data-brand-mark="" className={cx("shrink-0 in-data-[ground=plate]:outline in-data-[ground=plate]:outline-1 in-data-[ground=plate]:outline-line", className)}>
      <rect width="22" height="22" fill={PLATE} />
      <path d="M15.6 6.6A6.2 6.2 0 1 0 17 10.4" fill="none" stroke={BONE} strokeWidth="1.6" />
      <circle cx="16.9" cy="5.2" r="2" fill={VERMILION} />
    </svg>
  );
}
