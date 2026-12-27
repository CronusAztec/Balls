import { CLIP } from "@/lib/clipLook";
import { cx } from "@/components/ui/cx";

/*
 * --- plate-redesign --- The picture of a page that is not there (the 404 page) or did not arrive (the locale error page):
 * one square plate, a ball outside its last ring. It is drawn as a clip's last frame is: the ground, the rings the ball
 * broke as ghosts, the last ring in bone with its gap, the ball's last seconds as one thin line and the ball itself, flat,
 * with its flat tail. An inline SVG in the clip's own colours (lib/clipLook.ts), so it is the same on paper and on the
 * plate, loads nothing and needs no script. Decorative: the page's title says what happened.
 */
export default function EscapedPlate({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" aria-hidden="true" focusable="false" data-escaped-plate="" className={cx("block aspect-square h-auto w-full", className)}>
      <rect width="400" height="400" fill={CLIP.ground} />
      <g fill="none" stroke={CLIP.ghost} strokeWidth="1.5">
        <circle cx="185" cy="220" r="50" strokeDasharray="288 26.2" transform="rotate(200 185 220)" />
        <circle cx="185" cy="220" r="84" strokeDasharray="483.8 44" transform="rotate(75 185 220)" />
        <circle cx="185" cy="220" r="117" strokeDasharray="673.9 61.3" transform="rotate(-140 185 220)" />
      </g>
      <path d="M266.7 94.2A150 150 0 1 0 318.7 151.9" fill="none" stroke={CLIP.bone} strokeWidth="3" />
      <path d="M200 250 44 271.3 172 70.6 260 349.9 306 62" fill="none" stroke={CLIP.dim} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M313.9 63.3 298.1 60.7 293.4 141Z" fill={CLIP.vermilion} />
      <circle cx="306" cy="62" r="11" fill={CLIP.vermilion} />
    </svg>
  );
}
