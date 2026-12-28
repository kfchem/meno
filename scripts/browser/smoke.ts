/**
 * Meno in a browser page, without the desktop shell (README.md): the app's
 * page built with Vite, served on the loopback and opened in a browser
 * without a window, where aspirin and ethane are drawn, a bond changed, the
 * change undone and an SVG written - by keys and the pointer, as a person
 * does it, each step waiting for its sign on the page and never for a time.
 * Then a few of Meno's parts are put into that page and into one that is not
 * Meno's, in a root of their own: they look the same there, and the page they
 * are in still scrolls.
 * Ends with status 0 only where all of it happened and the page's console had
 * no error; where a step did not happen, what the page holds and a picture of
 * it are left in .cache/browser-page.
 *
 *   npm run browser-page                      # the SVG into a temporary folder
 *   npm run browser-page -- path/to/out.svg
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import type { Door } from "./page/entry";
import type { Values } from "./page/parts";
import { consoleError, differing } from "./read";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O";
/** Where a failure is explained: the repository's checks keep this folder of a failed run. */
const REPORT = join(ROOT, ".cache", "browser-page");

/** The check's pages: the app's with a door for it, and one that is not Meno's. */
const PAGES = ["index.html", "site.html"];

/** The pages built into `out`, as the app is built (vite.config.ts), with the check's entries in place of the app's. */
async function builtPages(out: string): Promise<void> {
  await build({
    configFile: join(ROOT, "vite.config.ts"),
    root: ROOT,
    logLevel: "error",
    build: { outDir: out, emptyOutDir: true, reportCompressedSize: false, chunkSizeWarningLimit: 100_000, rollupOptions: { input: PAGES.map((name) => join(ROOT, "scripts/browser/page", name)) } },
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

/** `ask` tried till it gives true, for `ms`; false where it never did. */
async function came(ask: () => Promise<boolean>, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  for (;;) {
    if (await ask().catch(() => false)) return true;
    if (Date.now() > end) return false;
    await pause(50);
  }
}

/** The sign `what` waited for on the page; an error that names it where it does not come. */
async function until(what: string, ask: () => Promise<boolean>): Promise<void> {
  if (!(await came(ask, 60_000))) throw new Error(`waited for ${what}, which did not happen`);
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

/** What the page holds and a picture of it, written to REPORT and said: what the next failure is explained by. */
async function explained(page: Page, pointer: { x: number; y: number }, failure: string): Promise<void> {
  mkdirSync(REPORT, { recursive: true });
  try {
    const report = JSON.stringify(await page.evaluate(`window.menoCheck?.report(${pointer.x}, ${pointer.y})`), null, 2);
    writeFileSync(join(REPORT, "failure.txt"), `${failure}\n${report}\n`);
    console.error(report);
  } catch (e) {
    console.error(`The page could not be asked: ${e instanceof Error ? e.message : String(e)}`);
  }
  try {
    const { data } = await page.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(REPORT, "failure.png"), Buffer.from(data, "base64"));
    console.error(`A picture of the page: ${join(REPORT, "failure.png")}`);
  } catch (e) {
    console.error(`No picture of the page: ${e instanceof Error ? e.message : String(e)}`);
  }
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

  const pointer = { x: 1, y: 1 };
  try {
    const svg = await worked(page, pointer);
    await alike(page, new URL("site.html", url).href, pointer);
    return svg;
  } catch (e) {
    await explained(page, pointer, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/** What is done on the page, and waited for; `pointer` is kept where the pointer is. */
async function worked(page: Page, pointer: { x: number; y: number }): Promise<string> {
  const look = () => page.evaluate<ReturnType<Door["look"]>>("window.menoCheck?.look() ?? null");
  await until("the page to draw its canvas", async () => !!(await look()));
  if (await page.evaluate<boolean>("'__TAURI_INTERNALS__' in window")) throw new Error("the page has the desktop shell: this check is of a page without it");

  const hand = hands(page, await page.evaluate<boolean>("navigator.platform.startsWith('Mac')"));
  const pointerTo = async (x: number, y: number) => {
    Object.assign(pointer, { x, y });
    await hand.pointerTo(x, y);
  };
  const holds = (what: string, atoms: number, orders: number[]) =>
    until(what, async () => {
      const now = await look();
      return now?.atoms === atoms && now.orders.join() === orders.join();
    });
  const selectAll = async () => {
    await hand.command("a");
    await until("all of it to be selected", async () => !!(await look())?.selected);
  };
  /** A SMILES typed in the field Space pressed twice opens, and entered; then the field waited gone. */
  const put = async (smiles: string) => {
    const open = () => page.evaluate<boolean>("window.menoCheck.look().field && document.activeElement?.tagName === 'INPUT'");
    await until("the field Space pressed twice opens", async () => {
      if (await open()) return true;
      await hand.space();
      await hand.space();
      // (given time to open before Space is pressed again)
      return came(open, 3_000);
    });
    await hand.type(smiles);
    await until("the field to hold what was typed", () => page.evaluate<boolean>(`document.activeElement?.value === ${JSON.stringify(smiles)}`));
    await hand.enter();
    // (the field stays a moment as it goes, the keys still its own: Delete or a digit sent then would be typed into it)
    await until("the field to be gone, and the keys the page's again", () => page.evaluate<boolean>("!window.menoCheck.look().field && document.activeElement?.tagName !== 'INPUT'"));
  };

  // (the pointer off the page: what is typed goes to the middle of the view)
  await pointerTo(1, 1);
  await put(ASPIRIN);
  // 13 atoms; 13 bonds, 8 single and 5 double (the ring written with its double bonds)
  await holds("aspirin to be drawn", 13, [8, 5]);
  const svg = await page.evaluate<string | null>("window.menoCheck.svg()");
  if (!svg?.startsWith("<svg") || !svg.includes("</svg>")) throw new Error(`no SVG was written: ${String(svg).slice(0, 80)}`);

  await selectAll();
  await hand.del();
  await holds("aspirin to be deleted", 0, []);
  await hand.command("z");
  await holds("undo to bring aspirin back", 13, [8, 5]);
  await selectAll();
  await hand.del();
  await holds("aspirin to be deleted again", 0, []);

  // ethane: the pointer put on its one bond, and 2 makes it double
  await put("CC");
  await holds("ethane to be drawn", 2, [1]);
  await hand.escape();
  await until("nothing to be selected and the field to be shut", async () => {
    const now = await look();
    return !!now && !now.selected && !now.field;
  });
  // (the pointer moved again at each try, a pixel to and fro: a page takes what it is on only as it moves)
  let moved = 0;
  await until("the pointer to be taken as on the bond", async () => {
    const bond = await page.evaluate<ReturnType<Door["bond"]>>("window.menoCheck.bond()");
    if (!bond) return false;
    await pointerTo(bond.x + (moved++ % 2), bond.y);
    const now = await look();
    return now?.hovered.bond === bond.id && now.hovered.atom === null;
  });
  await hand.digit(2);
  await holds("the bond under the pointer to become double", 2, [0, 1]);
  await hand.command("z");
  await holds("undo to make the bond single again", 2, [1]);
  return svg;
}

/** Meno's parts in the app's page, and in the page at `site`, which is not Meno's: the same to look at; and that page, scrolled by the wheel over them. */
async function alike(page: Page, site: string, pointer: { x: number; y: number }): Promise<void> {
  const app = await page.evaluate<Values[]>("window.menoCheck.parts()");
  await page.send("Page.navigate", { url: site });
  await until("the page that is not Meno's", () => page.evaluate<boolean>("!!window.menoSite"));
  const there = await page.evaluate<Values[]>("window.menoSite.parts()");
  const differ = differing(app, there);
  if (differ.length) throw new Error(`Meno's parts do not look in a root of their own as they do in the app's page (${differ.length} values):\n${differ.slice(0, 20).join("\n")}`);

  const over = await page.evaluate<{ x: number; y: number }>("(({ left, top }) => ({ x: left + 60, y: top + 60 }))(document.getElementById('meno').getBoundingClientRect())");
  Object.assign(pointer, over);
  await until("the page around Meno's parts to scroll, the wheel turned over them", async () => {
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", ...over, deltaX: 0, deltaY: 120 });
    return page.evaluate<boolean>("window.scrollY > 0");
  });
  console.log(`Meno's parts look the same in a page that is not Meno's: ${app.length} elements, ${app.reduce((n, e) => n + Object.keys(e.values).length, 0)} values`);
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
    rmSync(REPORT, { recursive: true, force: true });
    await builtPages(out);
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
