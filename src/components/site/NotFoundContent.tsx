import { useTranslations } from "next-intl";
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import EscapedPlate from "@/components/site/EscapedPlate";
import { Link } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/Button";

/*
 * Shared body of the 404 page (used by app/[locale]/not-found.tsx and the static /404 page). --- site-redesign --- the
 * title and the ways back. --- site-nav --- Three of them: the home page, the studio and the modes wall.
 * --- plate-redesign --- The title in the page-title step, one sentence, one solid button, Open the studio, and the other
 * two ways back as text links. Beside them (under them on a phone) one square plate: a ball outside its last ring
 * (EscapedPlate.tsx). The code "404" is no longer written over the title: the title says it.
 */
const textLink = "text-link inline-flex items-center text-base font-medium [@media(pointer:coarse)]:min-h-11";

export default function NotFoundContent() {
  const t = useTranslations("NotFound");
  const site = useTranslations("SiteRedesign");
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <Navbar />
      <main id="content" className="site-container flex flex-1 items-center py-12 sm:py-16 lg:py-20">
        <div className="grid w-full items-center gap-x-6 gap-y-10 md:grid-cols-12">
          <div className="md:col-span-7">
            <h1 className="type-d2 text-ink">{t("title")}</h1>
            <p className="type-lede mt-5 max-w-[30em] text-ink-2">{t("description")}</p>
            <div className="mt-8 flex flex-col gap-x-8 gap-y-4 sm:flex-row sm:flex-wrap sm:items-center">
              <Link href="/simulator" className={buttonClass({ variant: "primary", size: "xl" })}>
                {t("simulator")}
              </Link>
              <Link href="/" className={textLink}>
                {t("home")}
              </Link>
              <Link href="/#modes" className={textLink}>
                {site("hero.seeModes")}
              </Link>
            </div>
          </div>
          <EscapedPlate className="max-w-[400px] md:col-span-5 md:justify-self-end" />
        </div>
      </main>
      <Footer />
    </div>
  );
}
