/**
 * Meno in a browser page, without the desktop shell (README.md): the app's
 * page built with Vite, served on the loopback and opened in a browser
 * without a window, where aspirin and ethane are drawn, a bond changed, the
 * change undone and an SVG written - by keys and the pointer, as a person
 * does it. Ends with status 0 only where all of it happened and the page's
 * console had no error.
 *
 *   npm run browser-page                      # the SVG into a temporary folder
 *   npm run browser-page -- path/to/out.svg
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import { consoleError, molfileCounts } from "./read";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O";

/** The page built into `out`, as the app is built (vite.config.ts), with the check's entry in place of the app's. */
async function builtPage(out: string): Promise<void> {
  await build({
    configFile: join(ROOT, "vite.config.ts"),
    root: ROOT,
    logLevel: "error",
    build: { outDir: out, emptyOutDir: true, reportCompressedSize: false, chunkSizeWarningLimit: 100_000, rollupOptions: { input: join(ROOT, "scripts/browser/page/index.html") } },
  });
}

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf" };

/** The folder `dir` served on the loopback, at a port of its own. */
async function served(dir: string): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const file = normalize(join(dir, decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname)));
    try {
      if (!file.startsWith(dir + sep)) throw new Error("outside");
      const body = readFileSync(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const at = server.address();
  return { server, url: `http://127.0.0.1:${typeof at === "object" && at ? at.port : 0}/scripts/browser/page/index.html` };
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** `ask` tried till it gives true, for 20 s; then an error that says what was awaited. */
async function until(what: string, ask: () => Promise<boolean>): Promise<void> {
  const end = Date.now() + 20_000;
  let last: unknown;
  for (;;) {
    try {
      if (await ask()) return;
    } catch (e) {
      last = e;
    }
    if (Date.now() > end) throw new Error(`waited for ${what}, which did not happen${last ? ` (${last instanceof Error ? last.message : String(last)})` : ""}`);
    await pause(100);
  }
}

/** Keys and the pointer, sent to the page as a person's are. */
function hands(page: Page, mac: boolean) {
  const key = async (name: string, code: string, vk: number, more: { text?: string; command?: boolean } = {}) => {
    const modifiers = more.command ? (mac ? 4 : 2) : 0;
    const base = { key: name, code, windowsVirtualKeyCode: vk, modifiers };
    await page.send("Input.dispatchKeyEvent", { type: more.text ? "keyDown" : "rawKeyDown", ...base, ...(more.text ? { text: more.text } : {}) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  };
  return {
    space: () => key(" ", "Space", 32, { text: " " }),
    enter: () => key("Enter", "Enter", 13, { text: "\r" }),
    escape: () => key("Escape", "Escape", 27),
    digit: (n: 1 | 2 | 3) => key(String(n), `Digit${n}`, 48 + n, { text: String(n) }),
    command: (letter: "a" | "c" | "z") => key(letter, `Key${letter.toUpperCase()}`, letter.toUpperCase().charCodeAt(0), { command: true }),
    del: () => key("Delete", "Delete", 46),
    type: (text: string) => page.send("Input.insertText", { text }),
    pointerTo: (x: number, y: number) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }),
  };
}

/** The check itself, on a page not yet opened at `url`; what was written as SVG. */
async function drawn(page: Page, url: string, errors: string[]): Promise<string> {
  page.on("Runtime.exceptionThrown", (p) => errors.push(consoleError("exception", p)));
  page.on("Runtime.consoleAPICalled", (p) => {
    const said = consoleError("console", p);
    if (said) errors.push(said);
  });
  page.on("Log.entryAdded", (p) => {
    const said = consoleError("log", p);
    if (said) errors.push(said);
  });
  await page.send("Runtime.enable");
  await page.send("Log.enable");
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.send("Page.navigate", { url });
  await until("the page to draw its canvas", () => page.evaluate<boolean>("!!window.menoCheck && !!document.querySelector('canvas')"));
  if (await page.evaluate<boolean>("'__TAURI_INTERNALS__' in window")) throw new Error("the page has the desktop shell: this check is of a page without it");

  const hand = hands(page, await page.evaluate<boolean>("navigator.platform.startsWith('Mac')"));
  const middle = await page.evaluate<{ x: number; y: number }>("(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");

  /** What is on the page, by a copy of all of it: its atoms and its bonds by order. */
  const onPage = async () => {
    await page.evaluate("window.menoCheck.forget()");
    await hand.command("a");
    await hand.command("c");
    await pause(150);
    return molfileCounts(await page.evaluate<string | null>("window.menoCheck.molfile()"));
  };
  const holds = (what: string, atoms: number, orders: number[]) =>
    until(what, async () => {
      const now = await onPage();
      return now.atoms === atoms && now.orders.join() === orders.join();
    });
  /** A SMILES typed in the field Space pressed twice opens, and drawn. */
  const put = async (smiles: string) => {
    await until("the field Space pressed twice opens", async () => {
      await hand.space();
      await hand.space();
      await pause(200);
      return page.evaluate<boolean>("document.activeElement?.tagName === 'INPUT'");
    });
    await hand.type(smiles);
    await pause(200);
    await hand.enter();
  };

  // (the pointer off the page: what is typed goes to the middle of the view)
  await hand.pointerTo(1, 1);
  await put(ASPIRIN);
  // 13 atoms; 13 bonds, 8 single and 5 double (the ring written with its double bonds)
  await holds("aspirin to be drawn", 13, [8, 5]);
  const svg = await page.evaluate<string | null>("window.menoCheck.svg()");
  if (!svg?.startsWith("<svg") || !svg.includes("</svg>")) throw new Error(`no SVG was written: ${String(svg).slice(0, 80)}`);

  // (all of it selected by the copy: deleted, and back by one undo)
  await hand.del();
  await holds("aspirin to be deleted", 0, []);
  await hand.command("z");
  await holds("undo to bring aspirin back", 13, [8, 5]);
  await hand.del();
  await holds("aspirin to be deleted again", 0, []);

  // ethane in the middle of the view: its one bond is under a pointer there, and 2 makes it double
  await put("CC");
  await holds("ethane to be drawn", 2, [1]);
  await hand.escape();
  await hand.pointerTo(middle.x, middle.y);
  await pause(200);
  await hand.digit(2);
  await holds("the bond under the pointer to become double", 2, [0, 1]);
  await hand.command("z");
  await holds("undo to make the bond single again", 2, [1]);
  return svg;
}

async function main(): Promise<number> {
  const browser = foundBrowser();
  if (!browser) {
    console.error(NO_BROWSER);
    return 1;
  }
  const out = mkdtempSync(join(tmpdir(), "meno-browser-page-"));
  const errors: string[] = [];
  const began = Date.now();
  let server: Server | undefined;
  let failed: string | null = null;
  try {
    await builtPage(out);
    const at = await served(out);
    server = at.server;
    const svg = await withBrowserPage(browser, "about:blank", "true", (page) => drawn(page, at.url, errors), browserOptions());
    const to = process.argv[2] ? resolve(process.env.INIT_CWD ?? process.cwd(), process.argv[2]) : join(mkdtempSync(join(tmpdir(), "meno-browser-svg-")), "aspirin.svg");
    writeFileSync(to, svg);
    console.log(`SVG written: ${to} (${svg.length} characters)`);
  } catch (e) {
    failed = e instanceof Error ? e.message : String(e);
  } finally {
    server?.closeAllConnections();
    server?.close();
    rmSync(out, { recursive: true, force: true });
  }
  if (errors.length) console.error(`Errors in the page's console (${errors.length}):\n${errors.slice(0, 20).join("\n")}`);
  if (failed) console.error(`Failed: ${failed}`);
  const ok = !failed && !errors.length;
  console.log(`${ok ? "Passed" : "Not passed"}: Meno in a browser page, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  return ok ? 0 : 1;
}

process.exit(await main());
