import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { pageClientNamespaces, pickMessages } from "@/i18n/clientMessages"; // --- review fix (performance) ---
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import Hero, { HeroShelves } from "@/components/site/Hero"; // --- hero-shelves ---
import ModesOverview from "@/components/site/ModesOverview";
import HowItWorks from "@/components/site/HowItWorks";
import FAQ from "@/components/site/FAQ";
import { FAQ_KEYS } from "@/lib/faq";
import { faqPrices } from "@/lib/faqValues"; // --- legal-copy ---
import JsonLd from "@/components/site/JsonLd";
import DailyChallengeCard from "@/components/site/DailyChallengeCard"; // --- daily-gallery ---
import HomeGallery from "@/components/site/HomeGallery"; // --- home-looks ---
import { SITE_NAME } from "@/lib/site";
import { organizationJsonLd, webApplicationJsonLd, webSiteJsonLd } from "@/lib/seo"; // --- seo ---
import { MODE_CARD_ORDER } from "@/lib/modes"; // --- review fix (ui-i18n) --- the mode count comes from the code
import { labGalleryLooks, labGameNames, labGamesOf } from "@/lib/modeSearch"; // --- mode-search --- (round three S2.3) Mode Lab's games, found by name; --- lab-game-search --- (round four S3.1) and opened by it
import { GALLERY } from "@/content/gallery"; // --- lab-game-search --- each game's gallery look and picture (read on the server)
import enMessages from "../../../messages/en.json"; // --- lab-game-search --- the games' English names, on a Polish or Spanish page

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const faq = await getTranslations({ locale, namespace: "FAQ" });
  const layout = await getTranslations({ locale, namespace: "Layout" });
  const prices = faqPrices(locale); // --- legal-copy --- FAQ q1 names the Pro prices: they come from the plans
  const v = { siteName: SITE_NAME, ...prices };
  const messages = await getMessages();
  const clientMessages = pickMessages(messages, pageClientNamespaces("")); // --- review fix (performance) --- (the hero, modes, FAQ, daily card)
  // --- mode-search --- (round three S2.3) the wall's search finds Mode Lab by its games' names in this language: read here, on
  // the server, as the page's client messages do not hold the Blueprints namespace (a new game of the catalog comes along);
  // (round three, fix) and by their English names on a Polish or Spanish page
  const labWords = labGameNames(messages.Blueprints, locale);
  // --- lab-game-search --- (round four S3.1) ... and a game's own name opens that game, first on the wall (lib/modeSearch.ts
  // findLabGame): its name in this language and in English, on its gallery look with its picture where it has one
  const labGames = labGamesOf(messages.Blueprints, locale === "en" ? undefined : enMessages.Blueprints, labGalleryLooks(GALLERY));
  // --- lab-stage-name --- (round four follow-ups) ... and the hero's Continue names a remembered game by its name in this language
  const labNames = Object.fromEntries(labGames.map((game) => [game.id, game.name]));

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_KEYS.map((k) => ({
      "@type": "Question",
      name: faq(`${k}.question`, v),
      acceptedAnswer: { "@type": "Answer", text: faq(`${k}.answer`, v) },
    })),
  };
  // --- seo --- (builders in lib/seo.ts) the web application with its language and picture; the organisation and the site, at this language's entry page
  const appJsonLd = webApplicationJsonLd({
    locale,
    description: layout("metaDescription", { count: MODE_CARD_ORDER.length }),
    browserRequirements: layout("browserRequirements"),
    featureList: [layout("featuresModes", { count: MODE_CARD_ORDER.length }), ...(layout.raw("features") as string[])],
  });

  // --- site-redesign --- hero (with the live preview), --- hero-shelves --- the wall's shelves below 1024 px, --- home-looks --- the gallery's row, today's challenge, the modes wall, how it works, the FAQ
  return (
    <NextIntlClientProvider messages={clientMessages}>
      <div className="min-h-screen bg-bg text-ink">
        <JsonLd data={webSiteJsonLd(locale)} />
        <JsonLd data={organizationJsonLd()} />
        <JsonLd data={appJsonLd} />
        <JsonLd data={faqJsonLd} />
        <Navbar />
        <main id="content">
          <Hero games={labNames} />
          {/* --- hero-shelves --- below 1024 px, the wall's shelves right under the hero (Round two, C10) */}
          <HeroShelves />
          {/* --- home-looks --- six finished looks of the gallery, right under the hero */}
          <HomeGallery />
          {/* --- daily-gallery --- today's challenge, below the hero */}
          <DailyChallengeCard />
          <ModesOverview searchWords={{ blueprint: labWords }} labGames={labGames} />
          <HowItWorks />
          <FAQ {...prices} />
        </main>
        <Footer />
      </div>
    </NextIntlClientProvider>
  );
}
