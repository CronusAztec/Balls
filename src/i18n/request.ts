import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { polishMessages } from "./polishSpacing"; // --- polish-spacing ---
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const messages = (await import(`../../messages/${locale}.json`)).default;
  return {
    locale,
    messages: locale === "pl" ? polishMessages(messages) : messages, // --- polish-spacing ---
  };
});
