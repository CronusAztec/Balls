import { buttonClass } from "@/components/ui/Button";
import type { ReactNode } from "react";
import { IconPlay } from "@/components/ui/icons";
import { LICENSE_STORAGE_KEY } from "@/lib/billing/config"; // --- transport-words --- (round two Z1d) a stored licence: no tags

/*
 * --- studio-first-open --- What the studio page shows while its script loads (the Suspense fallback of the simulator page, a
 * server component, so it is in the page's HTML): the studio's own boxes – the strip with the mode's name, the stage frame
 * with the mode's poster, the transport bar with a disabled Start and a thin bar that fills while the studio loads – laid out
 * by the studio's CSS (globals.css), so the real studio takes the same places when it takes over. The desk's columns are
 * there, empty, so the stage has the width it will have.
 * A small inline script, run as the page is parsed (before the first paint), puts in the poster and the name of the mode the
 * address names (?mode=, else Classic; none for a share code or the daily challenge, whose mode is inside them), and watches
 * the load: when a script under /_next/static fails (its error event; for one that failed before the script ran, an error
 * status in its resource timing – or a network failure's, see load-watcher below –, or, while one still has none after 15 s,
 * a HEAD request for it that fails), the page reloads once (sessionStorage, in try/catch), and a second failure, or nothing
 * that has taken over 15 s after the page's scripts have all arrived (a minute at most), turns the skeleton into "The studio did not load" with a Reload button. (The button's click is taken on the window, in the capture phase: React, once its root is
 * up, holds back clicks inside a boundary it has not hydrated yet, and a boundary whose script failed never is.) With
 * scripts off a noscript line says what is missing. Nothing here is recorded, and
 * nothing is kept but the one reload's flag, which goes once the studio has taken over.
 * --- review fix (studio-first-open) --- Only a script or a stylesheet under /_next/static counts as the studio failing to
 * load: a font the page preloads from there (a <link rel=preload>) that a filter or an extension blocks reloaded the page,
 * then said the studio did not load while it was loading fine. The watch for the take-over goes on after the message (the
 * studio may still come), so the reload's flag goes whenever the studio takes over and a later failure in the tab reloads
 * once again. Drawn by React in the browser (the simulator layout's skeleton, shown on a client-side navigation into the
 * studio), the skeleton has no inline script, which would not run: the layout hands it `fill`, the client part that puts in
 * the mode instead (StudioLoading.tsx; imported there and not here, so the page's scripts are not what it waits for).
 * --- load-watcher --- (round four S1.2) A page chunk that failed on the network (an aborted request, a dropped connection)
 * was missed in most runs (2 of 3 and 3 of 3 measured on 1.19.0): it is an async script in the head, so it can fail before
 * this script, in the body, listens for its error event, and the resource timing it leaves has no HTTP status
 * (responseStatus 0, decodedBodySize 0), which the error-status test (400 or more) never saw; and the script still loading
 * was always the nomodule polyfills, which a modern browser never fetches, so the 15 s check asked for it, the request
 * itself made its timing entry, and the page ended on the card after 18-20 s with no reload. Now a same-origin entry with
 * status 0 and no body counts as failed (a browser without responseStatus, or a cross-origin entry, which has status 0 by
 * rule, never does), a nomodule script is never waited for, and one check runs when the window's load event fires, when
 * every script has arrived or failed: the one reload comes at once, and the card within a second if the chunk fails again.
 * --- load-watcher --- (the redesign's pages review) Two things answered one failed script, and which card stood depended on
 * a few milliseconds. The page's scripts are tags in the head. When the page's own runtime asks for one that is still on its
 * way, webpack's loader takes that very tag and puts its onerror handler on it. If the script then fails, this watcher hears
 * the error (the window's capture phase) and so does the loader, which hands React a ChunkLoadError: the locale's error page
 * (app/[locale]/error.tsx) took the whole page, skeleton and card included, and showed its own card instead. If the script
 * had failed first, the loader's handler came too late to hear anything and the studio's card stood. Measured on the
 * reloaded page (a 404 at a card tap, 24 visits a build): the script failed about 50 ms after the page started and the
 * loader asked at about 75 ms, 15 ms apart in the middle run (29 ms before the redesign, with three fonts preloaded ahead
 * of the scripts and not one), and a 404 held back 60 ms ended on the error page's card every time, on both builds. So
 * while the skeleton stands, the watcher stops the error event of a studio script or stylesheet where it hears it
 * (stopImmediatePropagation in the capture phase, before the tag's own handler): the loader never learns of it, React keeps
 * waiting on the skeleton, and the one reload and the studio's card are this watcher's alone. Once the studio has taken
 * over (the skeleton is gone), nothing is stopped: a chunk the studio asks for later fails in the studio's own hands, as
 * before. The loader gives up by itself after 120 s: the layout's boundary (StudioLoadGuard.tsx) keeps the studio's card
 * then, where the error page's took its place.
 * --- transport-words --- (round two Z1d) The transport bar holds the studio's right-hand buttons unseen (Find, Record Video
 * with its word, Fast export and Copy share link, as icons, each video button with the free watermark's tag), so it wraps
 * onto a second row exactly where the studio's does before a run: a phone (390 px), a phone held sideways (844 × 390) and
 * an 800 × 600 window, where the bar was 71 px (59 px with a mouse) and the studio's 117 px (93 px), and the notes under it
 * moved down when the studio took over. (--- sideways-phone --- round four S3.3: held sideways from 844 px, 500 px tall or
 * less, both bars keep to one line that scrolls sideways under a fade, by the classes they share, globals.css; from 768 px to
 * 843 px both wrap, S3 review.) The fitter gives the studio's bar no word where the icons wrap
 * (transportWords.ts), so the icons are what it draws there, and the studio holds Find's room unseen in a mode or a look
 * without Find (Simulator.tsx), so the bar wraps at the same width for every mode. The boxes are plain spans with what sizes
 * the buttons and nothing that draws (16 px for an icon, Record Video's word): no button, no word read out. The tags go
 * where the browser holds a licence (a small script at the skeleton's start, or the layout's fill, marks it data-licensed):
 * the studio shows none then, while it checks the licence and for Pro. The bar's first group is as tall as the speeds' row
 * (globals.css), so a run that starts keeps the bar's height too.
 */

/** --- transport-words --- (round two Z1d) What sizes a transport button (Button sm, Button.tsx: its box, its gap, its type); a secondary one adds its border. */
export const SKELETON_BUTTON_CLASS = "inline-flex h-8 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap [@media(pointer:coarse)]:min-h-11";
/** --- transport-words --- (round two Z1d) What sizes the free watermark's tag on a video button (WatermarkBadge compact: its border and padding around an 11 px drop; a client module, so not imported here, see above). */
export const SKELETON_TAG_CLASS = "inline-flex shrink-0 border px-1";

/** The sessionStorage flag of the one automatic reload. */
export const STUDIO_RELOAD_KEY = "jumpingballslive_studio_reload";
/** How long the studio may take to take over once the page's scripts have all arrived. */
export const STUDIO_LOAD_TIMEOUT_MS = 15000;

/** --- review fix (studio-first-open) --- The mode whose poster and name the skeleton shows for the query `search`: ?mode= when it names one, Classic otherwise, none for a share code or the daily challenge (their mode is inside them). The skeleton React draws in the browser picks it with this (StudioLoading.tsx), the inline script the same way. */
export function skeletonModeOf(search: string, names: Readonly<Record<string, string>>): string | null {
  const query = new URLSearchParams(search);
  const id = query.get("mode");
  if (id && Object.prototype.hasOwnProperty.call(names, id)) return id;
  return query.get("c") || query.get("daily") ? null : "classic";
}

/**
 * --- transport-words --- (round two Z1d) Whether this browser holds a licence (the studio's transport buttons then carry no
 * watermark tag at first: none while it is checked, none for Pro). The storage comes as a getter (`() => window.localStorage`)
 * that runs inside the try (Z-g3 review): where a browser blocks site data, reading the localStorage property itself throws,
 * and read as an argument, outside the try, it crashed a card click into the studio.
 */
export function storedLicence(storage: () => Pick<Storage, "getItem"> | null | undefined): boolean {
  try {
    return !!storage()?.getItem(LICENSE_STORAGE_KEY);
  } catch {
    return false;
  }
}

/**
 * --- transport-words --- (round two Z1d) The skeleton's first child, an inline script: it marks the skeleton data-licensed
 * where the browser holds a licence, before the transport bar is parsed, so no frame draws the tags the studio will not
 * show. In the layout's skeleton too, which a visit by address draws first: the script at the page skeleton's end runs only
 * once the page's own has taken its place.
 */
export function skeletonLicenceScript(): string {
  return `try{if(localStorage.getItem(${JSON.stringify(LICENSE_STORAGE_KEY)}))document.currentScript.parentNode.setAttribute("data-licensed","");}catch(e){}`;
}

/** The inline script: the mode's poster and name, then the watch over the load (see above). */
export function skeletonScript(names: Readonly<Record<string, string>>, base: string): string {
  const data = JSON.stringify({ names, base, key: STUDIO_RELOAD_KEY, wait: STUDIO_LOAD_TIMEOUT_MS }).replace(/</g, "\\u003c");
  return `(function(){var root=document.currentScript&&document.currentScript.parentNode;if(!root||!root.hasAttribute||!root.hasAttribute("data-studio-skeleton"))return;var d=${data};
var q=new URLSearchParams(location.search),id=q.get("mode");if(!(id&&Object.prototype.hasOwnProperty.call(d.names,id)))id=q.get("c")||q.get("daily")?null:"classic";
var img=root.querySelector("[data-skeleton-poster]"),name=root.querySelector("[data-skeleton-name]");if(id){img.setAttribute("fetchpriority","high");img.src=d.base+"/modes/"+id+".webp";name.textContent=d.names[id];}
var res=/^(\\d+)x(\\d+)$/.exec(q.get("res")||"");if(res&&+res[2]&&root.style)root.style.setProperty("--frame-ratio",String(res[1]/res[2]));
var over=false,timer=0,watch=0;function stop(){over=true;clearTimeout(timer);}
function fail(){if(over||!root.isConnected)return;stop();root.setAttribute("data-failed","");root.setAttribute("aria-busy","false");}
function chunkFailed(){if(over||!root.isConnected)return;var again=false;try{if(!sessionStorage.getItem(d.key)){sessionStorage.setItem(d.key,"1");again=true;}}catch(e){}if(again){stop();location.reload();}else fail();}
addEventListener("error",function(e){var t=e.target,src=!t?"":t.tagName==="SCRIPT"?t.src:t.tagName==="LINK"&&t.rel==="stylesheet"?t.href:"";if(typeof src==="string"&&src.indexOf("/_next/static/")>=0){if(root.isConnected)e.stopImmediatePropagation();chunkFailed();}},true);
addEventListener("unhandledrejection",function(e){if(e.reason&&e.reason.name==="ChunkLoadError")chunkFailed();});
function scripts(test){var s=document.querySelectorAll('script[src*="/_next/static/"]');for(var i=0;i<s.length;i++)if(!s[i].noModule&&test(performance.getEntriesByName(s[i].src),s[i].src))return s[i].src;return "";}
function pending(){return scripts(function(e){return !e.length;});}
function broken(){return scripts(function(e,src){var l=e[e.length-1];return !!l&&(l.responseStatus>=400||l.responseStatus===0&&l.decodedBodySize===0&&src.indexOf(location.origin+"/")===0);});}
var probing=false;function probe(src){if(probing||typeof fetch!=="function")return;probing=true;fetch(src,{method:"HEAD",cache:"no-store"}).then(function(r){probing=false;if(r.status>=400)chunkFailed();},function(){probing=false;chunkFailed();});}
function check(){if(over||!root.isConnected)return;if(broken())return chunkFailed();var s=pending();if(s&&performance.now()<60000){probe(s);timer=setTimeout(check,3000);return;}fail();}
var button=root.querySelector("[data-skeleton-reload]");addEventListener("click",function(e){if(root.isConnected&&e.target instanceof Node&&button.contains(e.target))location.reload();},true);
addEventListener("load",function(){if(over||!root.isConnected)return;if(broken())return chunkFailed();var s=pending();if(s)probe(s);});
timer=setTimeout(check,d.wait);watch=setInterval(function(){if(!root.isConnected){stop();clearInterval(watch);try{sessionStorage.removeItem(d.key);}catch(e){}}},500);
if(broken())chunkFailed();})();`;
}

export default function StudioSkeleton({ names, base, labels, fill }: { names: Readonly<Record<string, string>>; base: string; labels: { mode: string; start: string; record: string; failed: string; reload: string; noScript: string }; fill?: ReactNode }) {
  // --- transport-words --- (round two Z1d) a transport button's box (secondary: with its border), a 16 px icon's, the tag's
  const secondary = `${SKELETON_BUTTON_CLASS} border`;
  const icon = <span className="size-4" />;
  const tag = (
    <span className={`${SKELETON_TAG_CLASS} group-data-[licensed]:hidden`}>
      <span className="size-[11px]" />
    </span>
  );
  return (
    <div className="studio-main group min-h-[calc(100svh-56px)]" data-studio-skeleton="" aria-busy="true">
      {/* --- transport-words --- (round two Z1d) in the page's HTML and in the layout's (which a visit by address draws first,
          before the page's own takes over); drawn by React on a client-side navigation it does not run, and the fill marks it */}
      <script dangerouslySetInnerHTML={{ __html: skeletonLicenceScript() }} />
      <div className="studio">
        <div className="studio-stage">
          <div className="studio-stage-column">
            {/* --- plate-redesign --- from 1024 px the studio's stage is the frame in the export format's shape (9:16 unless
                the address names another: the script sets --frame-ratio) with the notes column beside it (globals.css:
                stage-work), and the strip below is that column's head: the clock's place, then the mode's name */}
            <div className="stage-work">
            {/* the stage strip: the mode's name (the script fills it in), the load bar along its foot. (--- strip-names --- round
                two C6) the eyebrow and the name as the studio's strip draws them (StageStrip.tsx), so the name keeps its size and
                its place when the studio takes over: no eyebrow below 46rem, where the name may take two lines of small text
                (--- strip-fit --- C-g4 review: below 42.5rem with a mouse)
                --- plate-redesign --- below 1024 px it is the studio's 44 px row (globals.css: stage-row; over the panel's zone
                on the sideways layout), the name in the row's own type and no eyebrow */}
            <div className="stage-row shrink-0 gap-2 px-3 lg:relative lg:order-2 lg:flex lg:h-auto lg:max-w-[288px] lg:flex-1 lg:shrink lg:flex-col lg:items-start lg:justify-start lg:gap-3 lg:self-start lg:border-b-0 lg:px-0 lg:pb-3" data-skeleton-row="">
              <span aria-hidden="true" className="stage-clock hidden lg:flex">0.0s</span>
              <span className="line-clamp-2 min-w-0 break-words text-md leading-[1.15] font-semibold text-ink lg:text-xs lg:leading-tight lg:font-medium lg:@[46rem]:line-clamp-1 lg:@[46rem]:text-sm lg:@[46rem]:leading-5 lg:[@media(pointer:fine)]:@[42.5rem]:line-clamp-1 lg:[@media(pointer:fine)]:@[42.5rem]:text-sm lg:[@media(pointer:fine)]:@[42.5rem]:leading-5" data-skeleton-name="" />
              <span aria-hidden="true" className="studio-skeleton-bar absolute inset-x-0 -bottom-px h-0.5 bg-accent group-data-[failed]:hidden" />
            </div>
            {/* the stage frame at the studio's size, at the top of the column, where the studio puts it (globals.css) */}
            <div className="studio-stage-area stage-vignette relative">
              <div className="stage-frame relative overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element -- the poster the script names, in the frame's centred square (none: no picture, not a broken one's outline) */}
                <img data-skeleton-poster="" alt="" width={360} height={360} decoding="async" className="absolute inset-0 h-full w-full object-contain [&:not([src])]:hidden" />
                <noscript>
                  <div className="absolute inset-0 flex items-center justify-center bg-bg/85 p-4 text-center">
                    <p className="max-w-xs text-sm text-ink-2">{labels.noScript}</p>
                  </div>
                  <style>{"[data-studio-skeleton] .studio-skeleton-bar{display:none}"}</style>
                </noscript>
                <div role="alert" className="absolute inset-0 hidden flex-col items-center justify-center gap-3 bg-bg/85 p-4 text-center group-data-[failed]:flex">
                  <p className="text-base font-semibold text-ink">{labels.failed}</p>
                  <button type="button" className={buttonClass({ variant: "primary", size: "md" }) /* --- plate-redesign --- the one thing left to do is the solid button (Start is off, without a fill) */} data-skeleton-reload="">
                    {labels.reload}
                  </button>
                </div>
              </div>
            </div>
            </div>
            <div className="studio-transport">
              {/* (in a group of its own, as the studio's Start: the bar's first group is as tall as the speeds' row, globals.css) */}
              <div className="flex items-center">
                <button type="button" disabled className={buttonClass({ variant: "primary", size: "sm", className: "lg:h-10 lg:px-4 lg:text-md" /* --- plate-redesign --- (the bar's buttons are 40 px high from 1024 px) */ })}>
                  <IconPlay size={16} />
                  {labels.start}
                </button>
              </div>
              {/* --- transport-words --- (round two Z1d) the studio's right-hand buttons, unseen (Simulator.tsx: Find, Record Video,
                  FastExportButton, Copy share link), so the bar takes the rows the studio's takes */}
              <div aria-hidden="true" className="invisible ml-auto flex items-center gap-1.5" data-skeleton-buttons="">
                <span className={secondary}>{icon}</span>
                <span className={secondary}>
                  {icon}
                  <span>{labels.record}</span>
                  {tag}
                </span>
                <span className={secondary}>
                  {icon}
                  {tag}
                </span>
                <span className={SKELETON_BUTTON_CLASS}>{icon}</span>
              </div>
            </div>
            {/* --- plate-redesign --- (the foot line's room under the bar, from 1024 px) */}
            <div aria-hidden="true" className="studio-footline hidden lg:flex" />
          </div>
        </div>
        {/* the desk's places, empty: the rail (the phone's tab strip, the desk column's, the column from 1280 px; --- tablet-sheet ---
            C-g4 review: 768-899 px held sideways has the desk column too) and the panel (none where it is the closed sheet: under
            768 px, and --- tablet-sheet --- round two C7 768-899 px held upright; --- plate-redesign --- the sheet layout below
            1024 px, by globals.css, and the sideways layout's rail at the left with the panel in the rest of the width) */}
        <div className="studio-desk" aria-hidden="true">
          <div className="studio-rail" />
          <div className="studio-panel" />
        </div>
      </div>
      {fill ?? <script dangerouslySetInnerHTML={{ __html: skeletonScript(names, base) }} />}
    </div>
  );
}
