import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { IconArrowRight } from "@/components/ui/icons";
import { SITE_NAME } from "@/lib/site";
import { FAQ_KEYS } from "@/lib/faq";

/*
 * The FAQ (the JSON-LD stays on the landing page).
 * --- plate-redesign --- "Questions": the nine, open, as a list of question and answer in two columns from 768 px, beside
 * the side head. No accordion: nothing to open, so the answers are in the page for a reader and a search alike, and the
 * component is drawn on the server (the landing page's client messages no longer hold the FAQ namespace).
 * --- paywall-gate --- The side head says what is free and what Pro costs, with the way to the pricing page: the line that
 * stood under the hero's buttons (its price from the plans, as the first answer's).
 */
export default function FAQ({ monthly, yearly }: { monthly: string; yearly: string }) {
  const t = useTranslations("FAQ");
  const headings = useTranslations("Headings");
  const billing = useTranslations("Billing");
  const v = { siteName: SITE_NAME, monthly, yearly }; // --- legal-copy --- the prices come from the plans (lib/faqValues.ts), passed by the page
  return (
    <section id="faq" className="scroll-mt-20" aria-labelledby="faq-title">
      <div className="site-container home-section">
        <div className="home-side">
          <h2 id="faq-title" className="type-h2 text-ink">
            {headings("faq")}
          </h2>
          <p className="home-side-text" data-testid="home-pricing">
            {billing("landing.line", { price: monthly })}
          </p>
          <Link href="/pricing" className="home-side-link" data-track="cta_click" data-track-id="hero_pricing">
            {billing("landing.link")}
            <IconArrowRight size={16} />
          </Link>
        </div>
        <dl className="home-main grid gap-y-6 md:grid-cols-2 md:gap-x-12 md:gap-y-7">
          {FAQ_KEYS.map((k) => (
            <div key={k} className="min-w-0">
              <dt className="type-h3 text-ink">{t(`${k}.question`, v)}</dt>
              <dd className="mt-1.5 text-base leading-[1.5] text-ink-2">{t(`${k}.answer`, v)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
