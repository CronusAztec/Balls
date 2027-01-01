import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import ErrorWords from "@/components/simulator/ErrorWords";
import { errorWords } from "@/lib/publish/errorWords";
import { parsePublishState } from "@/lib/publish/store";

(globalThis as { React?: unknown }).React = React; // (vitest compiles .tsx with the classic JSX runtime)

/*
 * --- own-words-first --- An error of a publishing service in the Publish block: our own sentence in the page's language first,
 * the service's own words after it, in details the visitor opens.
 */

const LOCALES = { en, pl, es } as const;
const has = (key: string) => key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), en.Publish) !== undefined;
const RAW = "TikTok: unaudited_client_can_only_post_to_private_accounts";

describe("an error of a publishing service", () => {
  it("gets our sentence, and keeps the service's text as the detail", () => {
    // a code the page knows
    expect(errorWords(has, "relay.server", "The relay failed (HTTP 502).", "relay")).toEqual({ key: "errors.relay.server", detail: "The relay failed (HTTP 502)." });
    // the relay's job gives a platform's answer with no code of ours: it stood alone in red before
    expect(errorWords(has, null, RAW, "send")).toEqual({ key: "errors.send", detail: RAW });
    expect(errorWords(has, "relay.someNewCode", RAW, "relay")).toEqual({ key: "errors.relay.unknown", detail: RAW });
    expect(errorWords(has, "yt.someNewCode", RAW, "youtube")).toEqual({ key: "errors.yt.unknown", detail: RAW });
    // the page's own errors: the sentence says it all
    for (const code of ["page.clipGone", "page.otherProfile", "page.otherChannel", "page.accountGone"]) expect(errorWords(has, code, "English words", "send")).toEqual({ key: `errors.${code}`, detail: null });
    expect(errorWords(has, null, "  ", "send").detail).toBeNull();
  });

  it("has a sentence of ours for every code the relay's and YouTube's clients give, in every language", () => {
    const codes = (file: string, type: string) => [...new RegExp(`export type ${type} = ([^;]+);`).exec(fs.readFileSync(path.join(process.cwd(), file), "utf8"))![1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
    for (const [locale, messages] of Object.entries(LOCALES)) {
      const t = createTranslator({ locale, messages: messages as typeof en, namespace: "Publish" });
      for (const c of codes("src/lib/publish/relayClient.ts", "RelayErrorCode")) expect(t.has(`errors.relay.${c}` as never), `${locale} relay.${c}`).toBe(true);
      for (const c of codes("src/lib/publish/youtube.ts", "YouTubeErrorCode")) expect(t.has(`errors.yt.${c}` as never), `${locale} yt.${c}`).toBe(true);
      expect(t("errors.send" as never, { platform: "TikTok" } as never)).toContain("TikTok");
      expect(t("errors.send" as never, { platform: "TikTok" } as never)).not.toContain("Publish.");
    }
  });

  it("shows the sentence first and the detail closed after it, and no detail that says nothing new", () => {
    const html = renderToStaticMarkup(createElement(ErrorWords, { own: "TikTok did not publish this clip.", detail: RAW, label: en.Publish.errorDetails }));
    expect(html).toMatch(/<p>TikTok did not publish this clip\.<\/p><details[^>]*><summary[^>]*>Error details<\/summary><p[^>]*>TikTok: unaudited/);
    expect(html).not.toMatch(/<details[^>]* open/);
    for (const detail of ["Same words.", "  ", null, undefined]) expect(renderToStaticMarkup(createElement(ErrorWords, { own: "Same words.", detail, label: "x" }))).not.toContain("<details");
  });

  it("is the only way the Publish block shows an error, and a remembered send keeps its code", () => {
    const section = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/sections/PublishSection.tsx"), "utf8");
    expect(section.match(/<PublishError /g)).toHaveLength(5);
    expect(section).not.toMatch(/>\{(?:item|r|test|s\.\w+)\.error\}</);
    expect(section).not.toMatch(/title=\{(?:item|r|s\.\w+)\.error\}/);
    const entry = { id: "a", at: 1, clip: "c", platform: "tiktok", account: "x", via: "relay", status: "failed", link: null, error: RAW };
    const read = (code?: unknown) => parsePublishState({ version: 1, recent: [{ ...entry, ...(code === undefined ? {} : { code }) }] }).recent[0];
    expect(read("relay.server").code).toBe("relay.server");
    for (const bad of [undefined, 3, "<b>", "errors.relay.server"]) expect(read(bad)).not.toHaveProperty("code");
  });
});
