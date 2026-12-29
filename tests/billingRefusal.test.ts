import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { claimRefusalOf, refusalOf, type Refusal } from "@/components/billing/refusal";
import { BillingClient } from "@/lib/billing/api";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";

/*
 * --- plate-redesign --- The payment server's refusals in the page's own words (src/components/billing/refusal.ts): every refusal
 * a visitor can meet has a message in en, pl and es, read off the server's own source, and no English sentence of the server's
 * reaches the page.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
/** The refusals a visitor cannot cause or mend (a request the page builds itself, a server without its signing key): the plain sentence. */
const PLAIN = new Set(["invalid_request", "invalid_plan", "invalid_return_url", "invalid_json", "body_too_large", "not_configured"]);
const REACHED = ["handlers/checkout.ts", "handlers/portal.ts", "handlers/license.ts", "handlers/common.ts", "http.ts", "providers/stripe.ts", "providers/paypal.ts", "providers/nowpayments.ts"];
/** Every refusal of the server's routes the page calls: its code and its sentence, a named sentence looked up in its file. */
const thrown = REACHED.flatMap((file) => {
  const source = read(`billing/src/${file}`);
  const calls = [...source.matchAll(/new ApiError\("(\w+)",\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|`([^`]*)`|(\w+)),/g)].map((m) => {
    const named = m[5] ? (source.match(new RegExp(`const ${m[5]} =\\s*"([^"]*)"`))?.[1] ?? null) : null;
    return { file, code: m[1], message: m[2] ?? m[3] ?? m[4] ?? named, name: m[5] ?? null };
  });
  // the sentences checkout.ts hands to requireProvider()
  const asked = [...source.matchAll(/requireProvider\(ctx\.env, "\w+", "([^"]+)"\)/g)].map((m) => ({ file, code: "provider_unavailable", message: m[1], name: null }));
  return [...calls, ...asked];
});
const refused = (message: string) => refusalOf({ ok: false, kind: "server", message });

describe("the payment server's refusals", () => {
  it("each have words of the page's own, by the code and by the sentence", () => {
    expect(thrown.length).toBeGreaterThan(25);
    for (const { file, code, message, name } of thrown) {
      const byCode = refusalOf({ kind: "error", error: code, message: message ?? "" });
      expect(byCode === "other", `${file} ${code}`).toBe(PLAIN.has(code));
      if (message === null) expect(name, `${file} ${code}`).toBe("unavailable"); // (requireProvider's argument: its callers' sentences are read above)
      // a checkout's and the portal's answer keeps the sentence alone, and says the same with it
      else if (file !== "handlers/license.ts") expect(refused(message), `${file} ${message}`).toBe(byCode);
    }
    const limit = read("billing/src/app.ts").match(/error: "rate_limited", message: "([^"]+)"/)![1];
    expect(refused(limit)).toBe("limited");
    expect(refusalOf({ kind: "error", error: "rate_limited", message: limit })).toBe("limited");
  });

  it("fall back to a plain sentence for anything unknown", () => {
    expect(refused("Something went wrong.")).toBe("other");
    expect(refused("constructor")).toBe("other");
    expect(refusalOf({ kind: "error", error: "toString", message: "" })).toBe("other");
    expect(refusalOf({ kind: "pending" })).toBe("other");
    expect(refusalOf({ ok: false, kind: "http", status: 502, message: "HTTP 502" })).toBe("other");
    expect(refusalOf({ ok: false, kind: "shape", message: "No portal address" })).toBe("other");
    expect(refusalOf({ ok: false, kind: "network", message: "Failed to fetch" })).toBe("network");
    // a claim asks with the reference alone: it names no email
    expect(claimRefusalOf({ kind: "error", error: "unknown_reference", message: "No such order." })).toBe("notFoundRef");
    expect(claimRefusalOf({ kind: "error", error: "not_paid", message: "" })).toBe("notPaid");
  });

  it("come through the page's own client as they are read here", async () => {
    const answers = (status: number, body: unknown) => new BillingClient("https://billing.test", async () => new Response(JSON.stringify(body), { status }));
    const checkout = await answers(503, { error: "provider_unavailable", message: "Card payments are not configured." }).checkout("stripe", { plan: "monthly", locale: "pl", returnUrl: "r" });
    expect(!checkout.ok && refusalOf(checkout)).toBe("unavailable");
    const portal = await answers(404, { error: "unknown_reference", message: "No card subscription matches that e-mail and reference." }).portal("a@b.co", "cs_1");
    expect(!portal.ok && refusalOf(portal)).toBe("notFound");
    const restore = await answers(402, { error: "not_active", message: "This subscription is no longer active." }).restore("a@b.co", "cs_1");
    expect(restore.ok && restore.value.kind !== "token" && refusalOf(restore.value)).toBe("notActive");
  });

  it("have a message in every language, as a sentence after what failed, and the page passes on none of the server's", () => {
    const keys: Refusal[] = ["network", "limited", "unavailable", "provider", "notFound", "notFoundRef", "notPaid", "notActive", "other"];
    for (const [locale, m] of [["en", en], ["pl", pl], ["es", es]] as const) {
      expect(Object.keys(m.Billing.refused).sort(), locale).toEqual([...keys].sort());
      for (const text of Object.values(m.Billing.refused)) expect(text, locale).toMatch(/^\p{Lu}.*\.$/u);
      for (const failed of [m.Billing.pay.failed, m.Billing.claim.failed, m.Billing.restore.failed, m.Billing.manage.failed]) expect(failed, locale).toMatch(/\. \{message\}$/);
    }
    expect(Object.values(pl.Billing.refused).filter((text) => (Object.values(en.Billing.refused) as string[]).includes(text))).toEqual([]);
    for (const file of ["PricingClient.tsx", "PlanCards.tsx"]) {
      const source = read(`src/components/billing/${file}`);
      expect(source, file).not.toMatch(/\b(?:r|answer|r\.value)\.message\b/);
      expect(source.match(/t\("(?:pay|claim|restore|manage)\.failed"/g)!.length, file).toBe(source.match(/\.failed", \{ message: t\(`refused\.\$\{(?:claimRefusalOf|refusalOf)\(/g)!.length);
    }
  });
});
