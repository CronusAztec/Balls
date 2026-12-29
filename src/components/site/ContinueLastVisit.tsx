"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, useWarmUp } from "@/i18n/navigation";
import { readLastStudio, studioQueryGame, studioQueryMode } from "@/lib/lastStudio";
import { pendingClick } from "@/lib/linkPending"; // --- link-pending ---

/*
 * --- last-studio --- (round four S3.2) The landing hero's way back: a returning visitor sees "Continue where you left off ·
 * <mode>" over the hero's title, and is back in their last studio in one tap. The studio's last address is kept in this
 * browser only (lib/lastStudio.ts, the studio's own key: no new stored value), so the page's HTML shows the row empty
 * (`children`) and the link takes its place only after mount, and only for a mode this page can name (Modes.<id>.name).
 * The row is 18 px high and one line: the mode's name is cut with an ellipsis where the line is too short for it ("Continue
 * where you left off · Metronomes & Polyrhythms" on a 360 px phone), and the link's title and name carry the whole text. On
 * a touch screen its target is 44 px high (18 + 2 × 13): the padding is taken back by the margin, so the row keeps its 18 px.
 * --- plate-redesign --- The row hangs over the hero's text block (absolute, as its empty stand-in does), so it takes no
 * room and the title does not move when it arrives. A text link in the caption size: one phrase under one underline, no picture
 * (16 px showed nothing of the mode). It stands clear of the title by 22 px where the text is centred beside the plate, by
 * 14 px from 640 px, and by 10 px on a phone, whose hero has no more room over its title.
 * A plain link: it warms the studio up on intent and dims at the tap, but it does not play on arrival (D16, the owner's) –
 * the studio opens the run paused, as its own Continue does.
 * --- lab-stage-name --- (round four follow-ups) A remembered Mode Lab game is named by its own name, as the studio's strip
 * names it ("Continue where you left off · Bar Jump", where it said "· Mode Lab"); a Blueprint of a link keeps "Mode Lab".
 * `games`: the games' names in the page's language by id, read on the server (Hero.tsx; the page's client messages hold no
 * Blueprints namespace, and this module imports no catalog).
 */
export default function ContinueLastVisit({ children, games = {} }: { children: ReactNode; games?: Readonly<Record<string, string>> }) {
  const site = useTranslations("SiteRedesign");
  const modes = useTranslations("Modes");
  const warm = useWarmUp("/simulator");
  const [query, setQuery] = useState<string | null>(null);
  useEffect(() => setQuery(readLastStudio()), []);
  const mode = query ? studioQueryMode(query) : null;
  if (!query || !mode || !modes.has(`${mode}.name`)) return <>{children}</>;
  const named = (id: string) => Object.prototype.hasOwnProperty.call(games, id) && !!games[id]; // --- lab-stage-name ---
  const game = studioQueryGame(query, named);
  const name = game !== null && named(game) ? games[game] : modes(`${mode}.name`);
  const words = site("studio.continueLast");
  const label = `${words} · ${name}`;
  return (
    <div className="absolute inset-x-0 bottom-full mb-2.5 flex h-[18px] min-w-0 text-md leading-[18px] sm:mb-3.5 lg:mb-5.5">
      <Link
        {...warm}
        href={`/simulator${query}`}
        onClick={pendingClick}
        title={label}
        aria-label={label}
        className="block min-w-0 max-w-full font-medium [@media(pointer:coarse)]:-my-[13px] [@media(pointer:coarse)]:py-[13px]"
        data-testid="landing-continue"
        data-mode={mode}
      >
        <span className="text-link block truncate">{label}</span>
      </Link>
    </div>
  );
}
// --- end last-studio ---
