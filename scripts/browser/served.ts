/** What the checks of a browser page share: a folder served on the loopback, a sign waited for, and the errors a page's console says. */
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import type { Page } from "../figure/still/browser";
import { consoleError } from "./read";

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf" };

/** The folder `dir` served on the loopback, at a port of its own, which is a site of its own to a browser; each path asked for noted in `asked`, each answer with `headers`. */
export async function served(dir: string, asked: string[] = [], headers: Readonly<Record<string, string>> = {}): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    asked.push(req.url ?? "/");
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname);
    const file = normalize(join(dir, path.endsWith("/") ? `${path}index.html` : path));
    try {
      if (!file.startsWith(dir + sep)) throw new Error("outside");
      const body = readFileSync(file);
      res.writeHead(200, { ...headers, "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404, headers).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const at = server.address();
  return { server, url: `http://127.0.0.1:${typeof at === "object" && at ? at.port : 0}/` };
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** `ask` tried till it gives true, for `ms`; false where it never did. */
export async function came(ask: () => Promise<boolean>, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  for (;;) {
    if (await ask().catch(() => false)) return true;
    if (Date.now() > end) return false;
    await pause(50);
  }
}

/** What `ask` gives once `is` holds of it, for ten seconds; else what it gives then, for the line that does not hold to say. */
export async function once<T>(ask: () => Promise<T>, is: (gave: T) => boolean): Promise<T> {
  const end = Date.now() + 10_000;
  for (;;) {
    const gave = await ask();
    if (is(gave) || Date.now() > end) return gave;
    await pause(50);
  }
}

/** The sign `what` waited for on the page; an error that names it where it does not come. */
export async function until(what: string, ask: () => Promise<boolean>): Promise<void> {
  if (!(await came(ask, 60_000))) throw new Error(`waited for ${what}, which did not happen`);
}

let leavings = 0;

/** `by`, which takes the page to another address, run on it, and the page waited for to be left. It runs only once this is answered: a page left while it still answers gives an error in place of its answer. */
export async function goneFrom(page: Page, by: string): Promise<void> {
  const mark = (leavings += 1);
  await page.evaluate(`window.leaving = ${mark}; void setTimeout(() => { ${by}; })`);
  await until("the page to be left", () => page.evaluate<boolean>(`window.leaving !== ${mark}`));
}

/** Every error the console of `page` says from now on, added to `errors`. */
export async function errorsHeard(page: Page, errors: string[]): Promise<void> {
  page.on("Runtime.exceptionThrown", (p) => errors.push(consoleError("exception", p)));
  page.on("Runtime.consoleAPICalled", (p) => {
    const said = consoleError("console", p);
    if (said) errors.push(said);
    // (a warning alone, but a fault here: a part that brought a second 3D engine to the page)
    else if (JSON.stringify(p).includes("Multiple instances of")) errors.push(`console: ${JSON.stringify(p).slice(0, 300)}`);
  });
  page.on("Log.entryAdded", (p) => {
    const said = consoleError("log", p);
    if (said) errors.push(said);
  });
  await page.send("Runtime.enable");
  await page.send("Log.enable");
}
