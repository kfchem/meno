/**
 * The package for web pages (docs/RELEASING.md, *The package for web pages*) tried as a stranger to Meno has it: built, packed by
 * `npm pack`, which sends nothing, unpacked, and the README's own examples opened in a browser without a window - with the package's folder
 * beside the page, with it on another site than the page's, and in a site built by Vite that has the package installed from the file
 * and imports it in a script of its own, as the README says: built, and as it is being written. In
 * each a structure is drawn, edited and laid out anew, a molecule in 3D is turned and a workspace opened; in the site built, every worker
 * there is (workers.ts) is asked besides, from the file the site's build made of it. Ends with status 0 only where all of it held and no
 * console had an error.
 *
 *   npm run browser-package                # in a folder of its own, deleted afterwards
 *   npm run browser-package -- <folder>    # in this one, which is kept: new, or empty
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer, runnerImport, type InlineConfig } from "vite";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import { ENTRY } from "../web/packaged";
import { wholeFiles } from "./filesHere";
import { handsOn, OF_TEXT } from "./hands";
import { came, errorsHeard, served } from "./served";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const METHANE = "5\nmethane\nC 0 0 0\nH 0.63 0.63 0.63\nH -0.63 -0.63 0.63\nH -0.63 0.63 -0.63\nH 0.63 -0.63 -0.63\n";

type Asked = typeof import("./workers");

let failed = 0;
const held = (what: string, is: boolean) => {
  console.log(`${is ? "held" : "NOT HELD"}: ${what}`);
  if (!is) failed += 1;
};

/** The README's examples as one page, its element's file asked for as `script`, and a molecule in 3D under them. */
function pageOf(readme: string, script: string): string {
  const examples = [...readme.matchAll(/^```html\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  if (examples.length !== 2 || !examples[0].includes(`src="meno/${ENTRY}"`)) throw new Error("the README's examples are others than this check knows");
  const [least, edited] = [examples[0].replace(`<script type="module" src="meno/${ENTRY}"></script>`, script), examples[1]];
  const told = `<script>window.faults = []; addEventListener("error", (e) => e.detail?.said && faults.push(e.detail.said), true);</script>`;
  return `${least.replace("<title>", `<link rel="icon" href="data:,">${told}\n<title>`).replace("<meno-workspace ", '<meno-workspace id="least" ')}\n${edited}\n<meno-workspace id="solid" src="files/methane.xyz" style="width: 300px; height: 240px"></meno-workspace>\n<meno-workspace id="kept" src="files/steps.meno" style="width: 480px; height: 320px"></meno-workspace>\n`;
}

/** What is held of the examples, opened at `url`; and of the workers a site's build put in `built`, asked there. */
async function worked(browser: string, where: string, url: string, built?: { dir: string; asked: Asked }): Promise<void> {
  console.log(`\n${where}: ${url}`);
  const errors: string[] = [];
  await withBrowserPage(browser, "about:blank", "true", async (page: Page) => {
    const { enter, key } = handsOn(page);
    await errorsHeard(page, errors);
    await page.send("Emulation.setDeviceMetricsOverride", { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.send("Page.navigate", { url });
    const is = (what: string, code: string, ms = 20_000) => came(() => page.evaluate<boolean>(`(async () => { try { return !!(${code}); } catch { return false; } })()`), ms).then((was) => held(`${where}: ${what}`, was));
    const seen = (id: string) => page.evaluate<object>(`(({ x, y, width, height }) => ({ x: x + 2, y: y + 2, width: width - 4, height: height - 4, scale: 1 }))(document.getElementById("${id}").getBoundingClientRect())`).then((clip) => page.send<{ data: string }>("Page.captureScreenshot", { clip })).then(({ data }) => data);
    await is("the least to write draws its SMILES", `/<path|<line|<text/.test(await document.getElementById("least").get("svg"))`);
    await is("the structure is given as text", `/^[A-Za-z0-9()=]+$/.test(await document.getElementById("least").get("smiles"))`);
    await is("its page is there to work in", `drawn.shadowRoot.querySelector(".page")`, 60_000);
    try {
      await enter("drawn");
      await key("a", OF_TEXT, "selectAll");
      await key("Delete");
      await is("a visitor's Delete empties the drawing, and the page is told", `drawn.empty && document.getElementById("written").textContent === ""`);
      await page.evaluate(`drawn.undo()`);
      await is("undone, it is there again, its SMILES written by the page", `!drawn.empty && document.getElementById("written").textContent === "CCO"`);
      await page.evaluate(`void (window.cleaned = false, drawn.value = "CC(=O)Oc1ccccc1C(=O)O", drawn.ready.then(() => drawn.cleanUp()).then(() => { window.cleaned = true; }))`);
      await is("another structure is set and cleaned up", `window.cleaned && !drawn.empty`);
      await enter("solid");
      let before = await seen("solid");
      await came(async () => before === (before = await seen("solid")), 5_000);
      const at = await page.evaluate<{ x: number; y: number }>(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(solid.getBoundingClientRect())`);
      const mouse = (type: string, dx: number, buttons: number) => page.send("Input.dispatchMouseEvent", { type, x: at.x + dx, y: at.y + dx / 2, button: type === "mouseMoved" ? "none" : "left", buttons, clickCount: 1 });
      await mouse("mouseMoved", 0, 0);
      await mouse("mousePressed", 0, 1);
      for (let dx = 5; dx <= 60; dx += 5) await mouse("mouseMoved", dx, 1);
      await mouse("mouseReleased", 60, 0);
      held(`${where}: a molecule in 3D is turned by a drag`, await came(async () => (await seen("solid")) !== before, 5_000));
      await is("it has its atoms still", `((await solid.get("sdf")).match(/ [CH] /g) ?? []).length === 5`);
    } catch (e) {
      held(`${where}: a visitor can work in it (${e instanceof Error ? e.message : String(e)})`, false);
    }
    await is("a workspace is opened", `await kept.ready, !kept.empty`);
    const made = built ? (readdirSync(built.dir, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, "/")) : [];
    for (const [name, ask] of Object.entries(built?.asked.WORKERS ?? {})) {
      const file = made.find((f) => f.split("/").pop()!.startsWith(`${name}Worker`) && f.endsWith(".js"));
      const asked = ask();
      const { same, said } = file && built ? built.asked.answeredRight(await page.evaluate<string>(built.asked.askedInPage(new URL(file, url).href, asked)), asked) : { same: false, said: "no file" };
      held(`${where}: the worker ${name} answers${same ? "" : `: ${said.slice(0, 300)}`}`, same);
    }
    const faults = await page.evaluate<string[]>("window.faults");
    held(`${where}: no element says a fault${faults.length ? `: ${faults.join(" ")}` : ""}`, faults.length === 0);
    const ways = await page.evaluate<string[]>(`[...new Set(performance.getEntriesByType("resource").map((r) => new URL(r.name).origin))]`);
    console.log(`files from: ${ways.join(", ")}`);
  }, browserOptions());
  held(`${where}: no error in the console${errors.length ? `:\n  ${[...new Set(errors)].slice(0, 6).join("\n  ").slice(0, 1_500)}` : ""}`, errors.length === 0);
}

const browser = foundBrowser();
if (!browser) throw new Error(NO_BROWSER);
const kept = process.argv[2];
const out = kept ? resolve(kept) : mkdtempSync(join(tmpdir(), "meno-package-"));
if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
const servers: Server[] = [];
const npm = (args: string[], cwd: string) => execFileSync("npm", args, { cwd, encoding: "utf8", shell: process.platform === "win32" });
try {
  const [built, packed, made, beside, apart, site] = ["built", "packed", "made", "beside", "apart", "site"].map((name) => join(out, name));
  for (const dir of [packed, made, beside, apart, site]) mkdirSync(dir, { recursive: true });
  await build({ configFile: join(ROOT, "vite.web.config.ts"), root: ROOT, logLevel: "error", build: { outDir: built } });
  const [{ filename, size, unpackedSize, entryCount }] = JSON.parse(npm(["pack", "--json", "--ignore-scripts", "--pack-destination", packed], built)) as { filename: string; size: number; unpackedSize: number; entryCount: number }[];
  const file = join(packed, filename);
  console.log(`${filename}: ${entryCount} files, ${size} bytes packed, ${unpackedSize} unpacked`);
  execFileSync("tar", ["-xzf", file, "-C", packed]);
  const unpacked = join(packed, "package");
  const files = (readdirSync(unpacked, { recursive: true }) as string[]).filter((f) => statSync(join(unpacked, f)).isFile());
  held("the package has every file built, and no other", files.length === entryCount && files.length === (readdirSync(built, { recursive: true }) as string[]).filter((f) => statSync(join(built, f)).isFile()).length);
  const odd = files.filter((f) => /\.map$|test/i.test(f) || /(\/Users\/|\/home\/|[A-Z]:\\\\?Users)/.test(readFileSync(join(unpacked, f), "latin1")));
  held(`no source map, nothing of the tests and no path of a computer is in it${odd.length ? `: ${odd.join(", ")}` : ""}`, odd.length === 0);

  const readme = readFileSync(join(unpacked, "README.md"), "utf8");
  // (each by Vite as it serves, which says that this is development: not so of what is built after them)
  const { NODE_ENV } = process.env;
  await wholeFiles(ROOT, made);
  const asked = (await runnerImport<Asked>(join(ROOT, "scripts/browser/workers.ts"), { configFile: false, root: ROOT, logLevel: "error" })).module;
  if (NODE_ENV === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = NODE_ENV;
  const steps = readFileSync(join(made, "steps.meno"));
  const filesIn = (dir: string) => {
    mkdirSync(join(dir, "files"), { recursive: true });
    writeFileSync(join(dir, "files/steps.meno"), steps);
    writeFileSync(join(dir, "files/methane.xyz"), METHANE);
  };
  const serve = async (dir: string, headers: Record<string, string> = {}) => {
    const { server, url } = await served(dir, [], headers);
    servers.push(server);
    return url;
  };

  cpSync(unpacked, join(beside, "meno"), { recursive: true });
  filesIn(beside);
  writeFileSync(join(beside, "index.html"), pageOf(readme, `<script type="module" src="meno/${ENTRY}"></script>`));
  await worked(browser, "beside the page", await serve(beside));

  const elsewhere = await serve(packed, { "access-control-allow-origin": "*" });
  filesIn(apart);
  writeFileSync(join(apart, "index.html"), pageOf(readme, `<script type="module" src="${elsewhere}package/${ENTRY}"></script>`));
  await worked(browser, "on another site", await serve(apart));

  writeFileSync(join(site, "package.json"), `${JSON.stringify({ name: "a-site", private: true, type: "module" })}\n`);
  npm(["install", file, "--ignore-scripts", "--no-audit", "--no-fund", "--offline"], site);
  filesIn(join(site, "public"));
  const imported = /^```js\n(import "@kfchem\/meno";\n)```$/m.exec(readme)?.[1];
  if (!imported) throw new Error("the README no longer says how the package is imported");
  writeFileSync(join(site, "main.js"), imported);
  writeFileSync(join(site, "index.html"), pageOf(readme, `<script type="module" src="/main.js"></script>`));
  const config: InlineConfig = { configFile: false, root: site, logLevel: "error" };
  await build({ ...config, build: { outDir: "dist" } });
  await worked(browser, "in a site built", await serve(join(site, "dist")), { dir: join(site, "dist"), asked });

  const dev = await createServer({ ...config, server: { host: "127.0.0.1", port: 0 } });
  try {
    await dev.listen();
    await worked(browser, "in a site being written", dev.resolvedUrls!.local[0]);
  } finally {
    await dev.close();
  }
} finally {
  for (const server of servers) server.close();
  if (!kept) rmSync(out, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} did not hold` : "\nall held");
process.exit(failed ? 1 : 0);
