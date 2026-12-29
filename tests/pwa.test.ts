import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildWebAppManifest,
  canRegisterServiceWorker,
  PRECACHE_REST_DELAY_MS,
  PRECACHE_REST_MESSAGE,
  PWA_BACKGROUND_COLOR,
  PWA_ICON_FILES,
  PWA_THEME_COLOR,
  serviceWorkerScope,
  serviceWorkerUrl,
  shouldPrecacheRest,
} from "@/lib/pwa";
import {
  buildPwa,
  fileToUrlPath,
  hashExport,
  isLoaderChunk,
  isNotPrecached,
  listFiles,
  LOADER_CHUNK_PREFIXES,
  MAX_CRITICAL_PRECACHE_BYTES,
  MAX_PRECACHE_FILE_BYTES,
  NOT_PRECACHED,
  NOT_PRECACHED_PREFIXES,
  OBFUSCATED_PREFIX,
  OBFUSCATION_GROWTH,
  oversizedScripts,
  projectedScriptBytes,
  offlineFontFaces,
  OFFLINE_COLORS,
  siteFontUrls,
  renderOfflinePage,
  renderServiceWorker,
  selectPrecache,
  splitPrecache,
} from "../scripts/pwa/build.mjs";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/**
 * Installable offline app (feature pwa): the manifest, the registration rules, the build side (precache list and its
 * critical/deferred split, version hash, offline page, sw.js) and the service worker itself, run against fake Cache Storage
 * and network.
 */

const ROOT = path.resolve(__dirname, "..");
const TEMPLATE = fs.readFileSync(path.join(ROOT, "scripts", "pwa", "sw.template.js"), "utf8");
const tmpDirs: string[] = [];
const tmpDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pwa-"));
  tmpDirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("web app manifest", () => {
  it("starts on the default locale under the base path, standalone, with every icon", () => {
    const m = buildWebAppManifest({ basePath: "/Balls", name: "JumpingBallsLive", description: "d", locale: "en", simulatorLabel: "Simulator" });
    expect(m).toMatchObject({ id: "/Balls/", start_url: "/Balls/en/", scope: "/Balls/", display: "standalone", theme_color: PWA_THEME_COLOR, background_color: PWA_BACKGROUND_COLOR, name: "JumpingBallsLive", short_name: "JumpingBallsLive" });
    expect(m.icons.map((i) => [i.src, i.sizes, i.purpose])).toEqual([
      ["/Balls/icon.svg", "any", "any"],
      ["/Balls/icons/icon-192.png", "192x192", "any"],
      ["/Balls/icons/icon-512.png", "512x512", "any"],
      ["/Balls/icons/icon-maskable-512.png", "512x512", "maskable"],
    ]);
    expect(m.shortcuts[0].url).toBe("/Balls/en/simulator/");
    const root = buildWebAppManifest({ basePath: "", name: "X", shortName: "Y", description: "d", locale: "pl", simulatorLabel: "S" });
    expect(root).toMatchObject({ id: "/", start_url: "/pl/", scope: "/", short_name: "Y" });
  });

  it("ships the committed PNG icons at their declared sizes", () => {
    for (const [file, size] of [[PWA_ICON_FILES.icon192, 192], [PWA_ICON_FILES.icon512, 512], [PWA_ICON_FILES.maskable512, 512], [PWA_ICON_FILES.appleTouch, 180]] as const) {
      const png = fs.readFileSync(path.join(ROOT, "public", file));
      expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    }
  });
});

describe("service worker registration", () => {
  it("registers only in production builds, over HTTPS or on localhost", () => {
    const env = { production: true, protocol: "https:", hostname: "cronusaztec.github.io", supported: true };
    expect(canRegisterServiceWorker(env)).toBe(true);
    expect(canRegisterServiceWorker({ ...env, production: false })).toBe(false);
    expect(canRegisterServiceWorker({ ...env, supported: false })).toBe(false);
    expect(canRegisterServiceWorker({ ...env, protocol: "http:" })).toBe(false);
    for (const hostname of ["localhost", "127.0.0.1", "[::1]", "app.localhost"]) expect(canRegisterServiceWorker({ ...env, protocol: "http:", hostname })).toBe(true);
    expect(canRegisterServiceWorker({ ...env, protocol: "file:", hostname: "" })).toBe(false);
  });

  it("puts the worker and its scope under the base path", () => {
    expect(serviceWorkerUrl("/Balls")).toBe("/Balls/sw.js");
    expect(serviceWorkerScope("/Balls")).toBe("/Balls/");
    expect(serviceWorkerUrl("")).toBe("/sw.js");
    expect(serviceWorkerScope("")).toBe("/");
  });
});

const EXPORT_FILES = [
  "404.html",
  "404/index.html",
  "_headers",
  "_next/static/BUILD/_buildManifest.js",
  "_next/static/chunks/app-123.js",
  "_next/static/css/abc.css",
  "_next/static/media/font-latin.woff2",
  "_redirects",
  "build.txt",
  "en/about/index.html",
  "en/about/index.txt",
  "en/index.html",
  "en/index.txt",
  "en/simulator/index.html",
  "en/simulator/index.txt",
  "favicon.ico",
  "icon.svg",
  "icons/icon-192.png",
  "index.html",
  "index.txt",
  "manifest.webmanifest",
  "modes/classic.webp",
  "notes/fur-elise.mid",
  "offline.html",
  "og.png",
  "og/en/home.png",
  "og/pl/pricing.png",
  "pl/index.html",
  "pl/index.txt",
  "pl/simulator/index.html",
  "pl/simulator/index.txt",
  "press/fact-sheet.pdf",
  "press/logo.svg",
  "robots.txt",
  "samples/huge.wav",
  "sitemap.xml",
  "sw.js",
  "version.json",
  "wallBreak/pop.wav",
];

describe("precache list and version", () => {
  it("maps index.html files to their folder URLs", () => {
    expect(fileToUrlPath("index.html")).toBe("");
    expect(fileToUrlPath("en/simulator/index.html")).toBe("en/simulator/");
    expect(fileToUrlPath("en/simulator/index.txt")).toBe("en/simulator/index.txt");
    expect(fileToUrlPath("_next/static/chunks/a.js")).toBe("_next/static/chunks/a.js");
  });

  it("precaches the shell pages of every locale and the app's assets, nothing else", () => {
    const list = selectPrecache(EXPORT_FILES, { locales: ["en", "pl"], sizes: { "samples/huge.wav": MAX_PRECACHE_FILE_BYTES + 1 } });
    expect(list.slice(0, 10)).toEqual(["", "offline.html", "en/", "en/index.txt", "en/simulator/", "en/simulator/index.txt", "pl/", "pl/index.txt", "pl/simulator/", "pl/simulator/index.txt"]);
    for (const url of ["_next/static/BUILD/_buildManifest.js", "_next/static/chunks/app-123.js", "_next/static/css/abc.css", "icon.svg", "icons/icon-192.png", "manifest.webmanifest", "modes/classic.webp", "notes/fur-elise.mid", "wallBreak/pop.wav"]) {
      expect(list).toContain(url);
    }
    for (const url of ["en/about/", "en/about/index.txt", "404.html", "404/", "og.png", "robots.txt", "sitemap.xml", "sw.js", "index.txt", "samples/huge.wav"]) {
      expect(list).not.toContain(url);
    }
    expect(new Set(list).size).toBe(list.length);
  });

  it("never lists a file the host does not serve or a build stamp: _headers, _redirects, version.json, build.txt, og/…, press/…", () => {
    const list = selectPrecache(EXPORT_FILES, { locales: ["en", "pl"], sizes: {} });
    for (const url of ["_headers", "_redirects", "version.json", "build.txt", "og/en/home.png", "og/pl/pricing.png", "press/logo.svg", "press/fact-sheet.pdf"]) {
      expect(list).not.toContain(url);
    }
    // ... while the neighbours with similar names stay (the rules are exact names and folder prefixes, not substrings)
    expect(list).toContain("favicon.ico");
    expect(selectPrecache(["og.png", "og-card.png", "ogre/x.png", "pressed/x.png", "icons/_headers.png", "sub/_headers", "sub/version.json"], { locales: [], sizes: {} })).toEqual(["og-card.png", "ogre/x.png", "pressed/x.png", "icons/_headers.png", "sub/_headers", "sub/version.json"]);
    expect([...NOT_PRECACHED].sort()).toEqual(["404.html", "_headers", "_redirects", "build.txt", "og.png", "robots.txt", "sitemap.xml", "sw.js", "version.json"]);
    expect(NOT_PRECACHED_PREFIXES).toEqual(["og/", "press/", "modes/tall/", "modes/large/"]);
    expect(["_headers", "_redirects", "version.json", "build.txt", "og/a.png", "og/en/b.png", "press/c.pdf", "modes/tall/pl/classic.webp", "modes/large/classic.webp"].every(isNotPrecached)).toBe(true);
    expect(["og-card.png", "ogre/x.png", "modes/classic.webp"].some(isNotPrecached)).toBe(false);
  });

  it("splits the list into what the install downloads and the rest: the landing pair of every locale, the offline page, icons, CSS and fonts first", () => {
    const list = selectPrecache(EXPORT_FILES, { locales: ["en", "pl"], sizes: { "samples/huge.wav": MAX_PRECACHE_FILE_BYTES + 1 } });
    const { critical, deferred } = splitPrecache(list, { locales: ["en", "pl"] });
    expect(critical).toEqual(["", "offline.html", "en/", "en/index.txt", "pl/", "pl/index.txt", "_next/static/css/abc.css", "_next/static/media/font-latin.woff2", "icon.svg", "icons/icon-192.png", "manifest.webmanifest"]);
    for (const url of ["en/simulator/", "en/simulator/index.txt", "pl/simulator/", "_next/static/chunks/app-123.js", "_next/static/BUILD/_buildManifest.js", "modes/classic.webp", "notes/fur-elise.mid", "wallBreak/pop.wav", "favicon.ico"]) {
      expect(deferred).toContain(url);
      expect(critical).not.toContain(url);
    }
    // a partition: every url in exactly one part, each part in the list's order
    expect([...critical, ...deferred].sort()).toEqual([...list].sort());
    expect(critical.filter((u) => deferred.includes(u))).toEqual([]);
    expect(list.filter((u) => critical.includes(u))).toEqual(critical);
    expect(list.filter((u) => deferred.includes(u))).toEqual(deferred);
    // a locale that is not built has no landing pair to be critical
    expect(splitPrecache(["", "offline.html", "en/", "en/index.txt", "xx/", "xx/index.txt"], { locales: ["en"] })).toEqual({ critical: ["", "offline.html", "en/", "en/index.txt"], deferred: ["xx/", "xx/index.txt"] });
  });

  it("hashes every exported file but the worker itself into the version", () => {
    const dir = tmpDir();
    const write = (file: string, body: string) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), body);
    };
    write("en/index.html", "<h1>v1</h1>");
    write("_next/static/chunks/a.js", "a");
    write(".nojekyll", "");
    const files = listFiles(dir);
    expect(files).toEqual(["_next/static/chunks/a.js", "en/index.html"]);
    const v1 = hashExport(dir, files, "template");
    expect(v1).toMatch(/^[0-9a-f]{16}$/);
    write("sw.js", "anything");
    expect(hashExport(dir, listFiles(dir), "template")).toBe(v1);
    expect(hashExport(dir, files, "template 2")).not.toBe(v1);
    write("en/index.html", "<h1>v2</h1>");
    expect(hashExport(dir, files, "template")).not.toBe(v1);
  });
});

describe("offline page and sw.js rendering", () => {
  it("renders an offline page in every language that follows the URL", () => {
    const html = renderOfflinePage({
      basePath: "/Balls",
      siteName: "JumpingBallsLive",
      defaultLocale: "en",
      messages: { en, pl, es },
      iconSvg: "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>",
    });
    expect(html).toContain(`<title>${en.Pwa.offlinePageTitle.replace("{siteName}", "JumpingBallsLive")}</title>`);
    expect(html).toContain('href="/Balls/en/simulator/"');
    expect(html).toContain("data-pwa-offline");
    expect(html).toContain('<svg aria-hidden="true" class="icon"');
    expect(html).toContain('id="pwa-offline-home" class="brand" href="/Balls/en/"');
    // --- plate-redesign --- paper and ink, one solid button, no lime, no pill, no shadow
    expect(html).toContain(`<meta name="theme-color" content="${PWA_THEME_COLOR}">`);
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toMatch(/#93d119|#b0f02a|gradient|box-shadow|uppercase|border-radius: (?!4px)/i);
    for (const m of [en, pl, es]) expect(html).toContain(JSON.stringify(m.Pwa.offlineTitle));
    expect(html).not.toContain("{siteName}");
    // The page's own script is valid JavaScript.
    const script = html.slice(html.indexOf("<script>") + 8, html.indexOf("</script>"));
    expect(() => new Function(script)).not.toThrow();
    expect(() => renderOfflinePage({ basePath: "", siteName: "X", defaultLocale: "en", messages: { en: {} }, iconSvg: "<svg ></svg>" })).toThrow(/Pwa/);
  });

  it("keeps the Pwa messages in step in every language", () => {
    expect(Object.keys(pl.Pwa)).toEqual(Object.keys(en.Pwa));
    expect(Object.keys(es.Pwa)).toEqual(Object.keys(en.Pwa));
    for (const m of [en, pl, es]) for (const value of Object.values(m.Pwa)) expect(value.trim().length).toBeGreaterThan(0);
  });

  it("draws the offline page in the paper ground of globals.css and the site's own type, and embeds the configuration into the template once", () => {
    const css = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    const theme = css.slice(css.indexOf("@theme {"));
    const paper = (name: string) => theme.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))?.[1];
    expect(OFFLINE_COLORS).toEqual({ bg: paper("bg"), line: paper("line"), lineStrong: paper("line-strong"), ink: paper("ink"), ink2: paper("ink-2") });
    expect(OFFLINE_COLORS.bg).toBe(PWA_THEME_COLOR);
    const urls = siteFontUrls(["_next/static/media/ampersand-hanken.1.woff2", "_next/static/media/archivo-latin-ext-wdth-normal.2.woff2", "_next/static/media/archivo-latin-wdth-normal.3.woff2", "icon.svg"]);
    expect(urls).toEqual(["_next/static/media/archivo-latin-wdth-normal.3.woff2", "_next/static/media/archivo-latin-ext-wdth-normal.2.woff2", "_next/static/media/ampersand-hanken.1.woff2"]);
    const faces = offlineFontFaces(css, urls, "/Balls").trim().split("\n");
    expect(faces.map((f: string) => [f.match(/url\("([^"]+)"\)/)?.[1], f.slice(f.indexOf("unicode-range")).slice(0, 21)])).toEqual([
      ["/Balls/_next/static/media/archivo-latin-wdth-normal.3.woff2", "unicode-range: U+000D"],
      ["/Balls/_next/static/media/archivo-latin-ext-wdth-normal.2.woff2", "unicode-range: U+0100"],
      ["/Balls/_next/static/media/ampersand-hanken.1.woff2", "unicode-range: U+0026"],
    ]);
    expect(offlineFontFaces(css, siteFontUrls(["icon.svg"]), "")).toBe("");
    const js = renderServiceWorker(TEMPLATE, { version: "v1", cachePrefix: "app", offlinePage: "offline.html", concurrency: 2, critical: [""], deferred: ["a</script>.js"] });
    expect(js).toContain('"version": "v1"');
    expect(js).not.toContain("__PWA_CONFIG__");
    expect(js).not.toContain("</script>");
    expect(() => new Function(js)).not.toThrow();
    expect(() => renderServiceWorker("no marker", {})).toThrow();
  });

  it("builds out/offline.html and out/sw.js from an export", () => {
    const out = tmpDir();
    const write = (file: string, body: string) => {
      fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
      fs.writeFileSync(path.join(out, file), body);
    };
    write("manifest.webmanifest", JSON.stringify(buildWebAppManifest({ basePath: "/Balls", name: "JumpingBallsLive", description: "d", locale: "en", simulatorLabel: "Simulator" })));
    for (const file of ["index.html", "en/index.html", "en/index.txt", "en/simulator/index.html", "pl/index.html", "es/index.html", "en/about/index.html"]) write(file, `<p>${file}</p>`);
    write("_next/static/chunks/main.js", "console.log(1)");
    write("og.png", "png");
    const result = buildPwa(out, { root: ROOT });
    expect(result.basePath).toBe("/Balls");
    expect(result.locales).toEqual(["en", "es", "pl"]);
    expect(result.precache).toEqual(expect.arrayContaining(["", "offline.html", "en/", "en/index.txt", "en/simulator/", "pl/", "es/", "_next/static/chunks/main.js", "manifest.webmanifest"]));
    expect(result.precache).not.toContain("en/about/");
    expect(result.precache).not.toContain("og.png");
    // the split: the landing pages, the offline page and the manifest at install; the studio and the chunks when asked
    expect(result.critical).toEqual(["", "offline.html", "en/", "en/index.txt", "es/", "pl/", "manifest.webmanifest"]);
    expect(result.deferred).toEqual(expect.arrayContaining(["en/simulator/", "_next/static/chunks/main.js"]));
    expect([...result.critical, ...result.deferred].sort()).toEqual([...result.precache].sort());
    expect(result.criticalBytes + result.deferredBytes).toBe(result.bytes);
    expect(result.criticalBytes).toBeGreaterThan(0);
    const sw = fs.readFileSync(path.join(out, "sw.js"), "utf8");
    expect(sw).toContain(`"version": "${result.version}"`);
    expect(sw).toContain('"cachePrefix": "jumpingballslive"');
    expect(sw).toContain('"critical": [');
    expect(sw).toContain('"deferred": [');
    expect(fs.readFileSync(path.join(out, "offline.html"), "utf8")).toContain("JumpingBallsLive");
    // A new export (one page changed) is a new version.
    write("en/about/index.html", "<p>changed</p>");
    expect(buildPwa(out, { root: ROOT }).version).not.toBe(result.version);
  });

  it("keeps the host's files and the build stamps out of the worker, whose install then succeeds against a host that 404s for them", async () => {
    const out = tmpDir();
    const write = (file: string, body: string) => {
      fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
      fs.writeFileSync(path.join(out, file), body);
    };
    write("manifest.webmanifest", JSON.stringify(buildWebAppManifest({ basePath: "", name: "JumpingBallsLive", description: "d", locale: "en", simulatorLabel: "Simulator" })));
    for (const file of ["index.html", "en/index.html", "en/index.txt", "en/simulator/index.html", "en/simulator/index.txt"]) write(file, `<p>${file}</p>`);
    write("_next/static/chunks/main.js", "console.log(1)");
    write("icons/icon-192.png", "png");
    const stamps = ["_headers", "_redirects", "version.json", "build.txt", "og/en/home.png", "og/es/pricing.png", "press/logo.svg", "press/fact-sheet.pdf"];
    for (const file of stamps) write(file, "x");
    const result = buildPwa(out, { root: ROOT });
    for (const file of stamps) expect(result.precache).not.toContain(file);
    const sw = fs.readFileSync(path.join(out, "sw.js"), "utf8");
    for (const file of stamps) expect(sw).not.toContain(`"${file}"`);

    // The worker generated from it installs and fills the rest although the host answers 404 for _headers and _redirects.
    const net = makeNet();
    const served = listFiles(out).filter((f) => f !== "_headers" && f !== "_redirects");
    for (const file of served) net.pages.set(`https://example.com/${fileToUrlPath(file)}`, { body: fs.readFileSync(path.join(out, file), "utf8"), type: file.endsWith(".txt") ? "text/plain" : "text/html" });
    const storage = new FakeCacheStorage();
    const sw1 = loadWorker({ version: result.version, critical: result.critical, deferred: result.deferred, net, storage, scope: "https://example.com/" });
    await expect(sw1.lifecycle("install")).resolves.toBeUndefined();
    await sw1.message({ type: PRECACHE_REST_MESSAGE });
    const cached = [...(await storage.open(`jbl:/:${result.version}`)).store.keys()].map((k) => k.replace("https://example.com/", "")).sort();
    expect(cached).toEqual([...result.precache].sort());
    expect(net.calls.some((c) => /_headers|_redirects|version\.json|build\.txt|\/og\/|\/press\//.test(c.url))).toBe(false);
  });

  it("stops the build when the files the install downloads outgrow their budget", () => {
    const out = tmpDir();
    const write = (file: string, body: string | Buffer) => {
      fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
      fs.writeFileSync(path.join(out, file), body);
    };
    write("manifest.webmanifest", JSON.stringify(buildWebAppManifest({ basePath: "", name: "JumpingBallsLive", description: "d", locale: "en", simulatorLabel: "Simulator" })));
    for (const file of ["index.html", "en/index.html"]) write(file, "<p>x</p>");
    write("icons/icon-512.png", Buffer.alloc(MAX_CRITICAL_PRECACHE_BYTES - 64 * 1024));
    expect(buildPwa(out, { root: ROOT }).criticalBytes).toBeLessThanOrEqual(MAX_CRITICAL_PRECACHE_BYTES);
    // a hero picture in the icons folder (critical) breaks the build and the message names it; the same file elsewhere is only deferred
    write("icons/hero.png", Buffer.alloc(128 * 1024));
    expect(() => buildPwa(out, { root: ROOT })).toThrow(/install would download.*icons\/icon-512\.png/s);
    fs.rmSync(path.join(out, "icons"), { recursive: true });
    write("modes/big.webp", Buffer.alloc(MAX_CRITICAL_PRECACHE_BYTES * 2));
    const ok = buildPwa(out, { root: ROOT });
    expect(ok.deferred).toContain("modes/big.webp");
    expect(ok.critical).not.toContain("modes/big.webp");
  });
});

// --- studio-chunk-split --- (finding g3-7) a script over MAX_PRECACHE_FILE_BYTES is left out of the precache, and the studio
// then does not load offline ("Loading chunk … failed"); an OBFUSCATE=0 export is measured as it would ship
describe("oversizedScripts: the scripts the offline studio would lose to the precache cap (studio-chunk-split)", () => {
  const MIB = 1024 * 1024;
  const page = "_next/static/chunks/app/[locale]/simulator/page-a.js";
  const engine = "_next/static/chunks/7992-b.js";

  it("flags an obfuscated script over the cap as it is, and one at the cap not", () => {
    const sizes = { [page]: 4 * MIB + 1, [engine]: 4 * MIB };
    expect(oversizedScripts([page, engine], { sizes })).toEqual([{ file: page, bytes: 4 * MIB + 1, projected: 4 * MIB + 1 }]);
    expect(oversizedScripts([page, engine], { sizes, obfuscated: true })).toEqual([{ file: page, bytes: 4 * MIB + 1, projected: 4 * MIB + 1 }]);
  });

  it("projects an unobfuscated script by OBFUSCATION_GROWTH", () => {
    // --- growth-projection --- 1 KB either side of the size that projects to the cap, whatever the factor (2 and 1.9 MiB
    // straddled it only at x2.1)
    const edge = Math.floor(MAX_PRECACHE_FILE_BYTES / OBFUSCATION_GROWTH);
    const sizes = { [page]: edge + 1024, [engine]: edge - 1024 };
    expect(oversizedScripts([page, engine], { sizes, obfuscated: false })).toEqual([{ file: page, bytes: edge + 1024, projected: Math.ceil((edge + 1024) * OBFUSCATION_GROWTH) }]);
    expect(projectedScriptBytes(1000, { obfuscated: false })).toBe(Math.ceil(1000 * OBFUSCATION_GROWTH));
    expect(projectedScriptBytes(1000, { obfuscated: true })).toBe(1000);
  });

  it("never projects a loader chunk the obfuscator skips", () => {
    const framework = "_next/static/chunks/framework-c.js";
    const sizes = { [framework]: 3 * MIB };
    expect(oversizedScripts([framework], { sizes, obfuscated: false, isLoader: (b: string) => b.startsWith("framework-") })).toEqual([]);
    expect(oversizedScripts([framework], { sizes, obfuscated: false }).map((s) => s.file)).toEqual([framework]);
  });

  it("counts a script that already carries the obfuscator's banner as it is, even when the export says it is not obfuscated", () => {
    const sizes = { [page]: 3 * MIB, [engine]: 3 * MIB };
    const isObfuscated = (file: string) => file === engine;
    expect(oversizedScripts([page, engine], { sizes, obfuscated: false, isObfuscated })).toEqual([{ file: page, bytes: 3 * MIB, projected: Math.ceil(3 * MIB * OBFUSCATION_GROWTH) }]);
    expect(oversizedScripts([page, engine], { sizes, obfuscated: false }).map((s) => s.file)).toEqual([page, engine].sort());
  });

  it("knows the obfuscator's loader chunks without loading the obfuscator, in step with scripts/obfuscate.mjs", async () => {
    const { EXCLUDED_CHUNK_PREFIXES, isExcludedChunk } = await import("../scripts/obfuscate.mjs");
    expect(LOADER_CHUNK_PREFIXES).toEqual(EXCLUDED_CHUNK_PREFIXES);
    for (const name of ["webpack-1.js", "framework-2.js", "main-3.js", "main-app-4.js", "polyfills-5.js", "7992-6.js", "page-7.js", "live-preview.8.js"]) {
      expect(isLoaderChunk(name), name).toBe(isExcludedChunk(name));
    }
    expect(isLoaderChunk("framework-2.js")).toBe(true);
    expect(isLoaderChunk("1796-d0862c0bc7c47a05.js")).toBe(false);
  });

  it("looks only at /_next/static scripts", () => {
    const sizes = { "wallBreak/huge.wav": 9 * MIB, "press/kit.js": 9 * MIB };
    expect(oversizedScripts(Object.keys(sizes), { sizes })).toEqual([]);
    expect(oversizedScripts(Object.keys(sizes), { sizes, obfuscated: false })).toEqual([]);
  });

  it("lists the largest first", () => {
    const a = "_next/static/chunks/1-a.js";
    const b = "_next/static/chunks/2-b.js";
    const c = "_next/static/chunks/3-c.js";
    const sizes = { [a]: 4.5 * MIB, [b]: 6 * MIB, [c]: 5 * MIB };
    expect(oversizedScripts([a, b, c], { sizes }).map((s) => s.file)).toEqual([b, c, a]);
  });

  it("projects at least the largest growth measured, and knows the obfuscator's banner", () => {
    expect(OBFUSCATION_GROWTH).toBeGreaterThanOrEqual(1.4); // --- growth-projection --- mangled names on f8e6840f: the engine's chunk 1,744,271 B to 2,251,637 B, x1.291 (drawing x1.282, studio page x1.259), plus at least 0.10
    expect(fs.readFileSync(path.join(ROOT, "scripts", "obfuscate.mjs"), "utf8")).toContain(`"${OBFUSCATED_PREFIX}`);
  });

  it("is wired into scripts/postexport.mjs: after the obfuscator ran, before the build stamps, projected for OBFUSCATE=0, loader chunks as they are", () => {
    const post = fs.readFileSync(path.join(ROOT, "scripts", "postexport.mjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/.*$/gm, "");
    expect(post).toMatch(/import \{[^}]*\boversizedScripts\b[^}]*\} from "\.\/pwa\/build\.mjs"/);
    expect(post).toMatch(/const obfuscated = process\.env\.OBFUSCATE !== "0";/);
    expect(post).toMatch(/oversizedScripts\(scripts, \{ sizes, obfuscated, isLoader: isExcludedChunk, isObfuscated: bannered \}\)/);
    expect(post).toMatch(/const bannered = \(f\) => fs\.readFileSync\(path\.join\(out, f\), "utf8"\)\.startsWith\(OBFUSCATED_PREFIX\);/);
    const order = ["obfuscateExport(out)", "buildPwa(out)", "oversizedScripts(scripts", "buildInfo.writeBuildFiles(out"].map((s) => post.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe("when the page asks for the deferred part of the precache", () => {
  const phone = { saveData: false, effectiveType: "4g", type: "cellular" };
  it("asks on a good, unmetered connection – and not on Save-Data, a cellular link or 3g and slower", () => {
    expect(shouldPrecacheRest({ saveData: false, effectiveType: "4g" }, { returning: false })).toBe(true);
    expect(shouldPrecacheRest({ saveData: false, effectiveType: "4g", type: "wifi" }, { returning: false })).toBe(true);
    expect(shouldPrecacheRest({}, { returning: false })).toBe(true);
    expect(shouldPrecacheRest({ saveData: true, effectiveType: "4g", type: "wifi" }, { returning: true })).toBe(false);
    expect(shouldPrecacheRest(phone, { returning: true })).toBe(false);
    for (const effectiveType of ["3g", "2g", "slow-2g"]) expect(shouldPrecacheRest({ saveData: false, effectiveType, type: "wifi" }, { returning: true })).toBe(false);
  });

  it("without the Network Information API (Safari, Firefox) only a returning visitor gets the full precache", () => {
    expect(shouldPrecacheRest(undefined, { returning: false })).toBe(false);
    expect(shouldPrecacheRest(null, { returning: false })).toBe(false);
    expect(shouldPrecacheRest(undefined, { returning: true })).toBe(true);
  });

  it("uses the message the worker listens for, and waits for the page to settle first", () => {
    expect(PRECACHE_REST_MESSAGE).toBe("precache-rest");
    expect(TEMPLATE).toContain(`data.type === "${PRECACHE_REST_MESSAGE}"`);
    expect(PRECACHE_REST_DELAY_MS).toBeGreaterThanOrEqual(5000);
    const register = fs.readFileSync(path.join(ROOT, "src", "components", "site", "PwaRegister.tsx"), "utf8");
    expect(register).toContain("shouldPrecacheRest(connection, { returning })");
    expect(register).toContain("postMessage({ type: PRECACHE_REST_MESSAGE })");
    expect(register).toContain('addEventListener("controllerchange", scheduleRest)');
  });
});

// ---------------------------------------------------------------------------------------------------------
// The service worker itself, in a fake worker scope: Cache Storage, the network and the lifecycle events.
// ---------------------------------------------------------------------------------------------------------

const ORIGIN = "https://example.github.io";
const SCOPE = `${ORIGIN}/Balls/`;

class FakeCache {
  store = new Map<string, Response>();
  private key(req: string | { url: string }) {
    const u = new URL(typeof req === "string" ? req : req.url);
    u.hash = "";
    return u.href;
  }
  async match(req: string | { url: string }) {
    return this.store.get(this.key(req))?.clone();
  }
  async put(req: string | { url: string }, res: Response) {
    this.store.set(this.key(req), res);
  }
}

class FakeCacheStorage {
  map = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.map.has(name)) this.map.set(name, new FakeCache());
    return this.map.get(name)!;
  }
  async keys() {
    return [...this.map.keys()];
  }
  async delete(name: string) {
    return this.map.delete(name);
  }
}

interface Net {
  offline: boolean;
  pages: Map<string, { status?: number; body: string; type?: string; redirected?: boolean }>;
  calls: { url: string; cache: string }[];
  /** Called after every request is recorded (a test can change the world mid-run). */
  onCall?: (count: number) => void;
}

type FakeRequest = { url: string; method: string; mode: string; destination: string; headers: Headers; cache: string };

function makeNet(): Net {
  return { offline: false, pages: new Map(), calls: [] };
}

function fakeFetch(net: Net) {
  return async (input: string | FakeRequest | Request) => {
    const url = typeof input === "string" ? input : input.url;
    net.calls.push({ url, cache: typeof input === "string" ? "default" : input.cache });
    net.onCall?.(net.calls.length);
    if (net.offline) throw new TypeError("Failed to fetch");
    const u = new URL(url);
    const page = net.pages.get(u.origin + u.pathname);
    if (!page) return typedResponse(new Response("not found", { status: 404 }), "basic");
    return typedResponse(new Response(page.body, { status: page.status ?? 200, headers: { "content-type": page.type ?? "text/html" } }), "basic", !!page.redirected);
  };
}

/** Node's Response has type "default" and never redirects; a same-origin fetch in a browser answers "basic", and "redirected" when the host redirected it. */
function typedResponse(res: Response, type: string, redirected = false) {
  Object.defineProperty(res, "type", { value: type });
  Object.defineProperty(res, "redirected", { value: redirected });
  const clone = res.clone.bind(res);
  res.clone = () => typedResponse(clone(), type, redirected);
  return res;
}

function loadWorker(opts: { version: string; critical: string[]; deferred?: string[]; net: Net; storage: FakeCacheStorage; scope?: string }) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const state = { skipWaiting: 0, claimed: 0, preloadEnabled: 0 };
  const self = {
    registration: { scope: opts.scope ?? SCOPE, navigationPreload: { enable: async () => void state.preloadEnabled++ } },
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      listeners[type] = fn;
    },
    skipWaiting: async () => void state.skipWaiting++,
    clients: { claim: async () => void state.claimed++ },
  };
  const js = renderServiceWorker(TEMPLATE, { version: opts.version, cachePrefix: "jbl", offlinePage: "offline.html", concurrency: 3, restConcurrency: 2, critical: opts.critical, deferred: opts.deferred ?? [] });
  new Function("self", "caches", "fetch", js)(self, opts.storage, fakeFetch(opts.net));

  const lifecycle = async (type: "install" | "activate") => {
    const waits: Promise<unknown>[] = [];
    listeners[type]({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  };
  /** A message from the page (the worker answers `precache-rest` with a background run it keeps alive with waitUntil). */
  const message = async (data: unknown) => {
    const waits: Promise<unknown>[] = [];
    listeners.message({ data, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  };
  const request = (url: string, init: Partial<FakeRequest> = {}): FakeRequest => ({ url, method: "GET", mode: "cors", destination: "", headers: new Headers(), cache: "default", ...init });
  const navigate = (url: string) => request(url, { mode: "navigate", destination: "document" });
  const fetchEvent = async (req: FakeRequest, preload?: Response) => {
    let responded: Promise<Response> | null = null;
    const waits: Promise<unknown>[] = [];
    listeners.fetch({ request: req, preloadResponse: Promise.resolve(preload), respondWith: (p: Promise<Response>) => (responded = p), waitUntil: (p: Promise<unknown>) => waits.push(p) });
    if (!responded) return null;
    const res = await (responded as Promise<Response>);
    await Promise.all(waits);
    return res;
  };
  /** The page's whole first visit: install, activate, and the deferred files after the page has asked. */
  const settle = async () => {
    await lifecycle("install");
    await lifecycle("activate");
    await message({ type: "precache-rest" });
  };
  return { state, lifecycle, message, request, navigate, fetchEvent, settle };
}

const bodyOf = async (res: Response | null) => (res ? await res.text() : null);

function sitePages(net: Net, tag: string) {
  for (const p of ["", "offline.html", "en/", "en/simulator/", "en/simulator/index.txt", "_next/static/chunks/app.js", "modes/classic.webp", "en/about/"]) {
    net.pages.set(`${ORIGIN}/Balls/${p}`, { body: `${p || "root"} ${tag}`, type: p.endsWith(".txt") ? "text/plain" : "text/html" });
  }
}

/** What the install downloads, and what the page asks for later. */
const CRITICAL = ["", "offline.html", "en/"];
const DEFERRED = ["en/simulator/", "en/simulator/index.txt", "_next/static/chunks/app.js", "modes/classic.webp"];

describe("service worker", () => {
  it("installs the critical files only, past the HTTP cache, takes over at once and clears this scope's old versions only", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    await storage.open("jbl:/Balls/:old");
    await storage.open("jbl:/Other/:old");
    await storage.open("someone-else");
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await sw.lifecycle("install");
    expect(net.calls.map((c) => c.url)).toEqual(CRITICAL.map((p) => `${SCOPE}${p}`));
    expect(net.calls.map((c) => c.cache)).toEqual(CRITICAL.map(() => "reload"));
    const cache = await storage.open("jbl:/Balls/:v1");
    expect([...cache.store.keys()].sort()).toEqual(CRITICAL.map((p) => `${SCOPE}${p}`).sort());
    expect(sw.state.skipWaiting).toBe(1);
    await sw.lifecycle("activate");
    expect((await storage.keys()).sort()).toEqual(["jbl:/Balls/:v1", "jbl:/Other/:old", "someone-else"]);
    expect(sw.state.claimed).toBe(1);
    expect(sw.state.preloadEnabled).toBe(1);
  });

  it("fetches the deferred files only when the page asks, once, skipping what is cached: hashed build files from the HTTP cache, the rest past it", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await sw.lifecycle("install");
    await sw.lifecycle("activate");
    // other messages are none of its business
    net.calls.length = 0;
    for (const data of [undefined, null, "precache-rest", 7, {}, { type: "other" }]) await sw.message(data);
    expect(net.calls).toHaveLength(0);

    await sw.message({ type: "precache-rest" });
    expect(net.calls.map((c) => c.url).sort()).toEqual(DEFERRED.map((p) => `${SCOPE}${p}`).sort());
    expect(Object.fromEntries(net.calls.map((c) => [c.url.slice(SCOPE.length), c.cache]))).toEqual({
      "en/simulator/": "reload",
      "en/simulator/index.txt": "reload",
      "_next/static/chunks/app.js": "default",
      "modes/classic.webp": "reload",
    });
    const cache = await storage.open("jbl:/Balls/:v1");
    expect([...cache.store.keys()].sort()).toEqual([...CRITICAL, ...DEFERRED].map((p) => `${SCOPE}${p}`).sort());

    // everything is cached: another request (a second tab, the next visit) costs nothing
    net.calls.length = 0;
    await sw.message({ type: "precache-rest" });
    expect(net.calls).toHaveLength(0);
  });

  it("joins two requests that arrive together into one run, and fetches only what is still missing", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await sw.lifecycle("install");
    await sw.lifecycle("activate");
    net.calls.length = 0;
    await Promise.all([sw.message({ type: "precache-rest" }), sw.message({ type: "precache-rest" })]);
    expect(net.calls).toHaveLength(DEFERRED.length);
    // one file is gone from the cache (storage pressure): only that one is fetched again
    const cache = await storage.open("jbl:/Balls/:v1");
    cache.store.delete(`${SCOPE}modes/classic.webp`);
    net.calls.length = 0;
    await sw.message({ type: "precache-rest" });
    expect(net.calls.map((c) => c.url)).toEqual([`${SCOPE}modes/classic.webp`]);
  });

  it("does not fail the install for a deferred file, skips one that fails and still caches the others", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred: ["missing.png", ...DEFERRED], net, storage });
    await sw.lifecycle("install");
    await sw.lifecycle("activate");
    await expect(sw.message({ type: "precache-rest" })).resolves.toBeUndefined();
    const keys = [...(await storage.open("jbl:/Balls/:v1")).store.keys()].map((k) => k.slice(SCOPE.length)).sort();
    expect(keys).toEqual([...CRITICAL, ...DEFERRED].sort());
    expect(net.calls.some((c) => c.url.endsWith("missing.png"))).toBe(true);
    // the connection drops mid-way: nothing throws, what was cached stays, and the next request tries the rest again
    const storage2 = new FakeCacheStorage();
    const sw2 = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage: storage2 });
    await sw2.lifecycle("install");
    net.offline = true;
    await expect(sw2.message({ type: "precache-rest" })).resolves.toBeUndefined();
    expect((await storage2.open("jbl:/Balls/:v1")).store.size).toBe(CRITICAL.length);
    net.offline = false;
    await sw2.message({ type: "precache-rest" });
    expect((await storage2.open("jbl:/Balls/:v1")).store.size).toBe(CRITICAL.length + DEFERRED.length);
  });

  it("ends the run when a newer worker has taken this version's cache away", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    const deferred = ["a.png", "b.png", "c.png", "d.png", "e.png", "f.png"];
    for (const p of deferred) net.pages.set(`${SCOPE}${p}`, { body: p, type: "image/png" });
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred, net, storage });
    await sw.lifecycle("install");
    await sw.lifecycle("activate");
    net.calls.length = 0;
    net.onCall = (count) => {
      if (count === 1) void storage.delete("jbl:/Balls/:v1");
    };
    await sw.message({ type: "precache-rest" });
    expect(net.calls.length).toBeGreaterThan(0);
    expect(net.calls.length).toBeLessThanOrEqual(2); // the two fetches in flight; nothing is started after the cache is gone
  });

  it("fails the install and drops its cache when a critical file is missing", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    const sw = loadWorker({ version: "v1", critical: [...CRITICAL, "missing.png"], deferred: DEFERRED, net, storage });
    await expect(sw.lifecycle("install")).rejects.toThrow(/missing\.png/);
    expect(await storage.keys()).toEqual([]);
    expect(sw.state.skipWaiting).toBe(0);
  });

  it("serves pages network first – fresh when online, cached (query ignored) or the offline page when not", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await sw.settle();

    // Online: the network's page, even though a cached copy exists – and the cache follows it.
    sitePages(net, "v1-hotfix");
    net.calls.length = 0;
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}en/simulator/?mode=classic&seed=4`)))).toBe("en/simulator/ v1-hotfix");
    expect(net.calls).toHaveLength(1);
    expect(await bodyOf((await (await storage.open("jbl:/Balls/:v1")).match(`${SCOPE}en/simulator/`)) ?? null)).toBe("en/simulator/ v1-hotfix");
    // A navigation preload response is used instead of a second request.
    net.calls.length = 0;
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}en/`), new Response("preloaded")))).toBe("preloaded");
    expect(net.calls).toHaveLength(0);
    // A 404 passes through untouched and is not cached.
    const missing = await sw.fetchEvent(sw.navigate(`${SCOPE}pl/nope/`));
    expect(missing?.status).toBe(404);
    expect(await (await storage.open("jbl:/Balls/:v1")).match(`${SCOPE}pl/nope/`)).toBeUndefined();

    // Offline.
    net.offline = true;
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}en/simulator/?mode=drop`)))).toBe("en/simulator/ v1-hotfix");
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}en/simulator`)))).toBe("en/simulator/ v1-hotfix");
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}pl/about/`)))).toBe("offline.html v1");
    // Client-side navigation payloads: cached ones answer, others fail (Next then falls back to a page load).
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}en/simulator/index.txt?_rsc=abc`)))).toBe("en/simulator/index.txt v1");
    const rsc = await sw.fetchEvent(sw.request(`${SCOPE}en/about/index.txt?_rsc=abc`));
    expect(rsc?.type).toBe("error");
  });

  it("answers a navigation with a response that did not redirect, whatever the host did to /offline.html (the offline page on Cloudflare)", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    // Workers static assets drop the .html: /offline.html answers 307 → /offline, and the fetch the worker makes ends up redirected.
    net.pages.set(`${SCOPE}offline.html`, { body: "offline.html v1", type: "text/html; charset=utf-8", redirected: true });
    const storage = new FakeCacheStorage();
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await sw.settle();
    const cache = await storage.open("jbl:/Balls/:v1");
    const stored = await cache.match(`${SCOPE}offline.html`);
    expect(stored?.redirected).toBe(false);
    expect(stored?.status).toBe(200);
    expect(stored?.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(await stored?.text()).toBe("offline.html v1");

    // A page that was never visited, offline: the offline page, as a response a navigation may use.
    net.offline = true;
    const offline = await sw.fetchEvent(sw.navigate(`${SCOPE}en/pricing/`));
    expect(offline?.redirected).toBe(false);
    expect(offline?.status).toBe(200);
    expect(await offline?.text()).toBe("offline.html v1");

    // Copies an older worker stored with the flag (the cache survives a worker update until the new one activates) are rebuilt when served.
    await cache.put(`${SCOPE}offline.html`, typedResponse(new Response("old offline page", { headers: { "content-type": "text/html" } }), "basic", true));
    await cache.put(`${SCOPE}en/`, typedResponse(new Response("old landing", { headers: { "content-type": "text/html" } }), "basic", true));
    const oldOffline = await sw.fetchEvent(sw.navigate(`${SCOPE}en/gallery/`));
    expect(oldOffline?.redirected).toBe(false);
    expect(await oldOffline?.text()).toBe("old offline page");
    const oldLanding = await sw.fetchEvent(sw.navigate(`${SCOPE}en/`));
    expect(oldLanding?.redirected).toBe(false);
    expect(await oldLanding?.text()).toBe("old landing");

    // Online, a redirected answer passes through and is not cached (the browser follows redirects for a navigation itself).
    net.offline = false;
    net.pages.set(`${SCOPE}en/moved/`, { body: "moved", redirected: true });
    const moved = await sw.fetchEvent(sw.navigate(`${SCOPE}en/moved/`));
    expect(await moved?.text()).toBe("moved");
    expect(await cache.match(`${SCOPE}en/moved/`)).toBeUndefined();
  });

  it("serves build files and assets cache first", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    net.pages.set(`${SCOPE}_next/static/chunks/app/[locale]/page-1.js`, { body: "locale page v1" });
    net.pages.set(`${SCOPE}_next/static/chunks/app/(static)/layout-1.js`, { body: "static layout v1" });
    const sw = loadWorker({
      version: "v1",
      critical: CRITICAL,
      deferred: [...DEFERRED, "_next/static/chunks/app/[locale]/page-1.js", "_next/static/chunks/app/(static)/layout-1.js"],
      net,
      storage,
    });
    await sw.settle();
    net.calls.length = 0;
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}_next/static/chunks/app.js`, { destination: "script" })))).toBe("_next/static/chunks/app.js v1");
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}modes/classic.webp`, { destination: "image" })))).toBe("modes/classic.webp v1");
    expect(net.calls).toHaveLength(0);
    // Pages ask for chunks/app/%5Blocale%5D/…, the precache list names chunks/app/[locale]/…: one cache entry.
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}_next/static/chunks/app/%5Blocale%5D/page-1.js`)))).toBe("locale page v1");
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}_next/static/chunks/app/(static)/layout-1.js`)))).toBe("static layout v1");
    expect(net.calls).toHaveLength(0);
    // Not cached yet: fetched once, then served from the cache.
    net.pages.set(`${SCOPE}_next/static/chunks/lazy.js`, { body: "lazy" });
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}_next/static/chunks/lazy.js`)))).toBe("lazy");
    net.offline = true;
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}_next/static/chunks/lazy.js`)))).toBe("lazy");
  });

  it("caches a deferred file the first time it is used when the page never asked for the rest (a metered connection)", async () => {
    const net = makeNet();
    sitePages(net, "v1");
    const storage = new FakeCacheStorage();
    const sw = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await sw.lifecycle("install");
    await sw.lifecycle("activate");
    // The studio's chunk and picture are used: fetched once, then offline too.
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}_next/static/chunks/app.js`, { destination: "script" })))).toBe("_next/static/chunks/app.js v1");
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}modes/classic.webp`, { destination: "image" })))).toBe("modes/classic.webp v1");
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}en/simulator/`)))).toBe("en/simulator/ v1");
    net.offline = true;
    expect(await bodyOf(await sw.fetchEvent(sw.request(`${SCOPE}_next/static/chunks/app.js`)))).toBe("_next/static/chunks/app.js v1");
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}en/simulator/`)))).toBe("en/simulator/ v1");
    // ... and what was not used is not there: the offline page, not an error
    expect(await bodyOf(await sw.fetchEvent(sw.navigate(`${SCOPE}en/about/`)))).toBe("offline.html v1");
  });

  it("leaves other requests to the network", async () => {
    const net = makeNet();
    const sw = loadWorker({ version: "v1", critical: [], net, storage: new FakeCacheStorage() });
    expect(await sw.fetchEvent(sw.request(`${SCOPE}en/`, { method: "POST" }))).toBeNull();
    expect(await sw.fetchEvent(sw.request("https://fonts.googleapis.com/css2?family=x"))).toBeNull();
    expect(await sw.fetchEvent(sw.navigate(`${ORIGIN}/Other/en/`))).toBeNull();
    expect(await sw.fetchEvent(sw.request(`${SCOPE}sw.js`))).toBeNull();
    expect(await sw.fetchEvent(sw.request(`${SCOPE}wallBreak/pop.wav`, { headers: new Headers({ range: "bytes=0-" }) }))).toBeNull();
  });

  it("never serves an old deploy's page: the new version replaces the cache, carries unchanged build files over and pages come from the network", async () => {
    const net = makeNet();
    sitePages(net, "deploy-1");
    const storage = new FakeCacheStorage();
    const v1 = loadWorker({ version: "v1", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await v1.settle();

    // Deploy 2 is live; the old worker still controls the page but asks the network first.
    sitePages(net, "deploy-2");
    expect(await bodyOf(await v1.fetchEvent(v1.navigate(`${SCOPE}en/`)))).toBe("en/ deploy-2");

    // The browser finds the new sw.js: it installs (the critical files from the network, the unchanged hashed build file from the old cache), activates, drops v1.
    net.calls.length = 0;
    const v2 = loadWorker({ version: "v2", critical: CRITICAL, deferred: DEFERRED, net, storage });
    await v2.lifecycle("install");
    expect(net.calls.map((c) => c.url)).toEqual(CRITICAL.map((p) => `${SCOPE}${p}`));
    const cache2 = await storage.open("jbl:/Balls/:v2");
    expect(await bodyOf((await cache2.match(`${SCOPE}_next/static/chunks/app.js`)) ?? null)).toBe("_next/static/chunks/app.js deploy-1");
    expect(cache2.store.has(`${SCOPE}en/simulator/`)).toBe(false); // an unhashed file is not carried over: it may have changed
    await v2.lifecycle("activate");
    expect(await storage.keys()).toEqual(["jbl:/Balls/:v2"]);

    // Until the page asks, the studio page is not cached: offline shows the offline page – never deploy 1's page.
    net.offline = true;
    expect(await bodyOf(await v2.fetchEvent(v2.navigate(`${SCOPE}en/simulator/`)))).toBe("offline.html deploy-2");
    net.offline = false;
    net.calls.length = 0;
    await v2.message({ type: "precache-rest" });
    expect(net.calls.map((c) => c.url).sort()).toEqual(["en/simulator/", "en/simulator/index.txt", "modes/classic.webp"].map((p) => `${SCOPE}${p}`).sort());
    net.offline = true;
    expect(await bodyOf(await v2.fetchEvent(v2.navigate(`${SCOPE}en/simulator/`)))).toBe("en/simulator/ deploy-2");
    expect(await bodyOf(await v2.fetchEvent(v2.navigate(`${SCOPE}`)))).toBe("root deploy-2");
  });
});
