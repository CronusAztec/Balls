import { useLocale, useTranslations } from "next-intl";
import { pageLine } from "@/i18n/oneLetterWords"; // --- polish-spacing ---
import { Link } from "@/i18n/navigation";
import { GALLERY_COUNT, HOME_START_MODES, startLookHref } from "@/content/gallery";
import { assetPath } from "@/lib/site";
import { IconArrowRight } from "@/components/ui/icons";
import PlayLink from "./PlayLink"; // --- play-on-arrival ---

/*
 * --- home-looks --- The landing page's looks under the hero: six start looks of the gallery (HOME_START_MODES in
 * src/content/gallery.ts), each opening the studio on the run in its picture, and the way to the whole gallery. The
 * pictures load lazily, after the page's other requests (`fetchPriority="low"`), and sit in squares of a fixed shape, so
 * nothing moves while they come in.
 * --- plate-redesign --- "Six to start from": the side head (the title, one sentence, the link to the gallery) beside six
 * square plates, three across and two on a phone, each with its caption under it: the mode's name in 600 and its one
 * sentence. The plates are modes in the house look, their card pictures (they were six saved looks in six palettes). The plate and its caption are one link (no Try it button, no card): the name is underlined under the pointer.
 * The row no longer scrolls sideways, so it keeps no position for Back (HomeGalleryRow.tsx is gone).
 * --- play-on-arrival --- (round two C2) a plate plays its run as the studio opens (PlayLink, lib/playOnArrival.ts).
 * The TikTok guide ends with this section too (--- guide-looks ---).
 */
export default function HomeGallery({ more }: { more?: React.ReactNode }) {
  const t = useTranslations("Gallery");
  const modes = useTranslations("Modes");
  const locale = useLocale();
  return (
    <section className="border-b border-line" aria-labelledby="home-gallery-title" data-testid="home-gallery">
      <div className="site-container home-section">
        <div className="home-side">
          <h2 id="home-gallery-title" className="type-h2 text-ink">
            {t("homeTitle")}
          </h2>
          <p className="home-side-text">{t("homeText", { count: GALLERY_COUNT })}</p>
          <Link href="/gallery" className="home-side-link" data-testid="home-gallery-all">
            {t("homeAll")}
            <IconArrowRight size={16} />
          </Link>
          {/* (a second way on, on a line of its own: the TikTok guide's link to the modes) */}
          {more && <div>{more}</div>}
        </div>
        <ul className="home-main grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9" data-testid="home-gallery-row">
          {HOME_START_MODES.map((mode) => (
            <li key={mode} className="min-w-0" data-home-look={mode}>
              <PlayLink href={startLookHref(mode)} className="group block" data-testid="home-gallery-try">
                <span className="block aspect-square bg-plate">
                  {/* (the caption names the mode: the picture adds no words to the link's name) */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetPath(`/modes/${mode}.webp`)} alt="" loading="lazy" fetchPriority="low" decoding="async" width={480} height={480} className="h-full w-full object-cover" />
                </span>
                <span className="type-caption mt-2.5 block text-ink-2">
                  <b className="font-semibold text-ink decoration-2 underline-offset-4 group-hover:underline">{modes(`${mode}.name`)}.</b> {pageLine(locale, modes(`${mode}.description`))}
                </span>
              </PlayLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
