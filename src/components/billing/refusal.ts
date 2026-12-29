/*
 * --- plate-redesign --- Why the payment server said no, in the page's own words. The server (billing/) answers a refusal with a
 * code and an English sentence, and that sentence stood inside the Polish and the Spanish message. This maps the refusals the
 * page can meet to a message of `Billing.refused`, and everything else to one plain sentence. A checkout's and the portal's
 * answer reaches the page without its code (lib/billing/api.ts), so those are known by the server's sentence:
 * tests/billingRefusal.test.ts reads both lists off the server's own source.
 */
import type { BillingResult, ClaimAnswer } from "@/lib/billing/api";

export type Refusal = "network" | "limited" | "unavailable" | "provider" | "notFound" | "notFoundRef" | "notPaid" | "notActive" | "other";

/** The server's codes. A code that is not here is a fault no visitor can mend: "other". */
const BY_CODE: Readonly<Record<string, Refusal>> = {
  rate_limited: "limited",
  provider_unavailable: "unavailable",
  provider_misconfigured: "unavailable",
  stripe_terms_url_missing: "unavailable",
  stripe_error: "provider",
  paypal_error: "provider",
  crypto_error: "provider",
  unknown_reference: "notFound",
  not_found: "notFound",
  not_paid: "notPaid",
  not_active: "notActive",
};

/** The same for an answer that kept its sentence alone (a checkout, the portal). */
const BY_SENTENCE: Readonly<Record<string, Refusal>> = {
  "Too many requests from this connection. Please wait a minute and try again.": "limited",
  "Card payments are not configured.": "unavailable",
  "PayPal is not configured.": "unavailable",
  "Crypto payments are not configured.": "unavailable",
  "Payments are switched off while the server's test and live settings disagree. Please tell the site owner.": "unavailable",
  "Stripe needs the Terms of Service URL in Settings → Business → Public details before the checkout can ask for consent.": "unavailable",
  "Could not reach the payment provider.": "provider",
  "The payment provider did not return a checkout URL.": "provider",
  "The payment provider did not return an approval URL.": "provider",
  "The payment provider did not return a portal URL.": "provider",
  "No card subscription matches that e-mail and reference.": "notFound",
};

const own = (table: Readonly<Record<string, Refusal>>, key: string): Refusal => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : "other");

/** The message (`Billing.refused.<key>`) for a call that failed or an answer that refuses. */
export function refusalOf(answer: Extract<BillingResult<unknown>, { ok: false }> | Exclude<ClaimAnswer, { kind: "token" }>): Refusal {
  if (answer.kind === "network") return "network";
  if (answer.kind === "error") return own(BY_CODE, answer.error);
  return answer.kind === "server" ? own(BY_SENTENCE, answer.message) : "other";
}

/** A claim is asked for with the receipt's reference alone, so its "not found" names no email. */
export const claimRefusalOf = (answer: Parameters<typeof refusalOf>[0]): Refusal => {
  const refusal = refusalOf(answer);
  return refusal === "notFound" ? "notFoundRef" : refusal;
};
