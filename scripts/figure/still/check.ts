/**
 * The check before drawing (README.md): what a run would find and meet,
 * said without drawing a picture. `checkReport` is the wording; `checked`
 * does the looking.
 */
import { existsSync } from "node:fs";
import { browserSearch, BROWSER_VARIABLE, NO_BROWSER, sandboxRefused, withBrowserPage } from "./browser";

/** What the browser did when it was started: it did not (`error`, as the run would say it), or it did and the page has this WebGL (none: null). */
export type Started = { error: string } | { webgl: string | null };

/** Everything the check found. `started` is none where no browser was found to start. */
export type Found = { named: string | null; looked: string[]; browser: string | null; started: Started | null };

/** The report, line by line, and whether a run can go ahead (`ok`). */
export function checkReport(f: Found): { lines: string[]; ok: boolean } {
  const lines: string[] = [];
  lines.push(f.named ? `looked: ${f.named} (named by ${BROWSER_VARIABLE}; nowhere else is looked at then)` : `looked: ${f.looked.length ? f.looked.join(", ") : "nowhere (this platform has no usual place)"}`);
  if (!f.browser) {
    lines.push(f.named ? `browser: none - ${BROWSER_VARIABLE} names ${f.named}, which is not there.` : `browser: none - ${NO_BROWSER}`);
    return { lines, ok: false };
  }
  lines.push(`browser: ${f.browser}`);
  if (!f.started) return { lines, ok: false };
  if ("error" in f.started) {
    lines.push("starts: no");
    lines.push(`sandbox: ${sandboxRefused(f.started.error) ? "could not be made (the sandbox is never turned off)" : "not known, as the browser did not start for another reason"}`);
    lines.push(`why: ${f.started.error}`);
    return { lines, ok: false };
  }
  lines.push("starts: yes", "sandbox: made (it is never turned off)");
  lines.push(f.started.webgl ? `WebGL: ${f.started.webgl}` : "WebGL: none - the browser gives a page no WebGL 2, which Meno draws molecules in 3D with");
  return { lines, ok: !!f.started.webgl };
}

/** The WebGL renderer a page has, read as the still's own page reads it (page/entry.ts); null where there is none. */
const WEBGL_RENDERER = `(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
})()`;

/** The check on this machine: the browser looked for, started once with the options a run uses, and asked for its WebGL. Draws nothing. */
export async function checked(env: Record<string, string | undefined> = process.env): Promise<{ report: ReturnType<typeof checkReport> }> {
  const { named, looked } = browserSearch(env);
  const browser = (named ? (existsSync(named) ? named : null) : looked.find(existsSync)) ?? null;
  if (!browser) return { report: checkReport({ named, looked, browser, started: null }) };
  let started: Started;
  try {
    started = { webgl: await withBrowserPage(browser, "about:blank", "true", (p) => p.evaluate<string | null>(WEBGL_RENDERER)) };
  } catch (e) {
    started = { error: e instanceof Error ? e.message : String(e) };
  }
  return { report: checkReport({ named, looked, browser, started }) };
}
