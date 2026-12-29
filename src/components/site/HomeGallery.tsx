import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { GALLERY, galleryHref, homeGallery } from "@/content/gallery";
import { assetPath } from "@/lib/site";
import { IconArrowRight } from "@/components/ui/icons";
import PlayLink from "./PlayLink"; // --- play-on-arrival ---

/*
 * --- home-looks --- The landing page's looks under the hero: six presets of the gallery (HOME_GALLERY_IDS in
 * src/content/gallery.ts), each opening the studio with its settings and its seed, and the way to the whole gallery. The
 * pictures load lazily, after the page's other requests (`fetchPriority="low"`), and sit in squares of a fixed shape, so
 * nothing moves while they come in.
 * --- plate-redesign --- "Six to start from": the side head (the title, one sentence, the link to the gallery) beside six
 * square plates, three across and two on a phone, each with its caption under it: the look's name in 600 and its one
 * sentence. The plate and its caption are one link (no Try it button, no card): the name is underlined under the pointer.
 * The row no longer scrolls sideways, so it keeps no position for Back (HomeGalleryRow.tsx is gone).
 * --- play-on-arrival --- (round two C2) a plate plays its run as the studio opens (PlayLink, lib/playOnArrival.ts).
 * The TikTok guide ends with this section too (--- guide-looks ---).
 */
export default function HomeGallery({ more }: { more?: React.ReactNode }) {
  const t = useTranslations("Gallery");
  const locale = useLocale();
  const lang = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const presets = homeGallery();
  return (
    <section className="border-b border-line" aria-labelledby="home-gallery-title" data-testid="home-gallery">
      <div className="site-container home-section">
        <div className="home-side">
          <h2 id="home-gallery-title" className="type-h2 text-ink">
            {t("homeTitle")}
          </h2>
          <p className="home-side-text">{t("homeText", { count: GALLERY.length })}</p>
          <Link href="/gallery" className="home-side-link" data-testid="home-gallery-all">
            {t("homeAll")}
            <IconArrowRight size={16} />
          </Link>
          {/* (a second way on, on a line of its own: the TikTok guide's link to the modes) */}
          {more && <div>{more}</div>}
        </div>
        <ul className="home-main grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9" data-testid="home-gallery-row">
          {presets.map((preset) => (
            <li key={preset.id} className="min-w-0" data-home-look={preset.id}>
              <PlayLink href={galleryHref(preset)} className="group block" data-testid="home-gallery-try">
                <span className="block aspect-square bg-plate">
                  {/* (the caption names the look: the picture adds no words to the link's name) */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetPath(`/gallery/${preset.id}.webp`)} alt="" loading="lazy" fetchPriority="low" decoding="async" width={360} height={360} className="h-full w-full object-cover" />
                </span>
                <span className="type-caption mt-2.5 block text-ink-2">
                  <b className="font-semibold text-ink decoration-2 underline-offset-4 group-hover:underline">{preset.name[lang]}.</b> {preset.description[lang]}
                </span>
              </PlayLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
