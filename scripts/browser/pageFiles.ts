/**
 * What the app's page in an element fetches (vite.web.config.ts): for a structure and a molecule looked at and a drawing edited, the files
 * its size is reckoned from (scripts/web/parts.ts) and no other, each once, its workers among them; and every worker of the page started
 * from its built file, asked one question and right (workers.ts).
 */
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import type { Page } from "../figure/still/browser";
import { fetchedFor, PAGES, type Built } from "../web/parts";
import { OFFERED_BY_THE_PAGE } from "./partsFetched";
import { nothingFor } from "./pace";
import { came, served, until } from "./served";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
type Held = (what: string, holds: boolean) => void;

/** The element of each page, by the name its size goes by. */
const SHOWN: Readonly<Record<string, string>> = {
  "a structure looked at": 'smiles="CC(=O)Oc1ccccc1C(=O)O"',
  "a drawing edited": 'smiles="CC(=O)Oc1ccccc1C(=O)O" edit="on"',
  "a molecule looked at": 'src="/files/a.pdb"',
};
/** How long a page that has asked for all it is reckoned to is waited on for more, in ms. */
const NO_MORE_MS = 1500;

const pageWith = (name: string, attributes: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>A page</title><link rel="icon" href="data:,"></head>
<body><${name} id="el" ${attributes} style="display: block; width: 500px; height: 400px"></${name}><script type="module" src="/meno/meno-workspace.js"></script></body></html>`;

/** That each page fetches what it is reckoned to, once. */
async function fetchedOnce(page: Page, out: string, name: string, built: readonly Built[], headers: Readonly<Record<string, string>>, held: Held): Promise<void> {
  for (const [what, attributes] of Object.entries(SHOWN)) {
    const folder = join(out, what.replace(/ /g, "-"));
    mkdirSync(join(folder, "files"), { recursive: true });
    cpSync(join(out, "meno"), join(folder, "meno"), { recursive: true });
    cpSync(join(ROOT, "src/samples/cholesterol.pdb"), join(folder, "files/a.pdb"));
    writeFileSync(join(folder, "index.html"), pageWith(name, attributes));
    const asked: string[] = [];
    const { server, url }: { server: Server; url: string } = await served(folder, asked, headers);
    try {
      await page.send("Page.navigate", { url });
      const box = () => page.evaluate<{ x: number; y: number }>(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.getElementById("el").getBoundingClientRect())`);
      await until(`the element of ${what}`, () => page.evaluate<boolean>(`location.origin + "/" === "${url}" && !!document.getElementById("el")?.shadowRoot && document.getElementById("el").ready.then(() => true)`));
      const { x, y } = await box();
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none" });
      await until(`the page of ${what}`, () => page.evaluate<boolean>(`!!document.getElementById("el").shadowRoot.querySelector(".page.shown:not([inert])")`));
      if (attributes.includes("edit")) {
        // (a bond drawn on empty page)
        await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x + 160, y: y + 140, button: "left", buttons: 1, clickCount: 1 });
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + 200, y: y + 150, button: "left", buttons: 1 });
        await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x + 200, y: y + 150, button: "left", clickCount: 1 });
      }
      const scripts = () => asked.filter((a) => a.endsWith(".js")).map((a) => a.replace("/meno/", ""));
      const reckoned = fetchedFor(PAGES[what], built);
      await came(async () => reckoned.every((file) => scripts().includes(file)), 30_000);
      await nothingFor(NO_MORE_MS);
      const [more, fewer] = [scripts().filter((file, i, all) => !reckoned.includes(file) || all.indexOf(file) !== i), reckoned.filter((file) => !scripts().includes(file))];
      held(`${what} fetches the ${reckoned.length} files its size is reckoned from, each once${more.length ? `; more: ${more.join(", ")}` : ""}${fewer.length ? `; not: ${fewer.join(", ")}` : ""}`, !more.length && !fewer.length);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }
}

/** That a page of one element its author keeps a picture and one that goes on to the page fetches what both show by once, and that the first goes on as well once it may. */
async function sharedByBoth(page: Page, out: string, name: string, headers: Readonly<Record<string, string>>, held: Held): Promise<void> {
  const folder = join(out, "kept-and-not");
  mkdirSync(folder, { recursive: true });
  cpSync(join(out, "meno"), join(folder, "meno"), { recursive: true });
  const structure = 'smiles="CC(=O)Oc1ccccc1C(=O)O" style="display: block; width: 500px; height: 300px"';
  writeFileSync(join(folder, "index.html"), pageWith(name, structure).replace("<body>", `<body><${name} id="kept" parts="picture" ${structure}></${name}>`));
  const asked: string[] = [];
  const { server, url }: { server: Server; url: string } = await served(folder, asked, headers);
  try {
    await page.send("Page.navigate", { url });
    await until("a picture kept and one that is not", () => page.evaluate<boolean>(`location.origin + "/" === "${url}" && !!document.getElementById("el")?.shadowRoot && Promise.all(["kept", "el"].map((id) => document.getElementById(id).ready)).then(() => true)`));
    const over = async (id: string) => {
      const { x, y } = await page.evaluate<{ x: number; y: number }>(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.getElementById("${id}").getBoundingClientRect())`);
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none" });
    };
    const shown = (id: string) => page.evaluate<boolean>(`!!document.getElementById("${id}").shadowRoot.querySelector(".page.shown:not([inert])")`);
    const picture = (id: string) => page.evaluate<string>(`document.getElementById("${id}").shadowRoot.querySelector(".frame > svg").outerHTML`);
    const alike = (await picture("kept")) === (await picture("el"));
    await over("el");
    await until("the page of the one that may have it", () => shown("el"));
    await over("kept");
    held("beside an element that goes on to its page, one with parts=\"picture\" stays the same picture", alike && !(await came(() => shown("kept"), 800)));
    await page.evaluate('document.getElementById("kept").removeAttribute("parts"); document.getElementById("kept").ready');
    await over("el");
    await over("kept");
    held("and goes on to its own page once its author lets it", await came(() => shown("kept"), 20_000));
    const scripts = asked.filter((a) => a.endsWith(".js"));
    const again = scripts.filter((file, i) => scripts.indexOf(file) !== i);
    held(`the two fetch each of their ${scripts.length} files once${again.length ? `; again: ${again.join(", ")}` : ""}`, scripts.some((file) => file.includes("/editing/editor-")) && !again.length);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

/** That a structure read out of a picture brings the worker that reads it and nothing its size is not reckoned from, but for what the page's menu may ask for ahead meanwhile. `asked`: what was asked for meanwhile, the page's own files being had from the pages before. */
export function readFetched(asked: readonly string[], built: readonly Built[], held: Held): void {
  const reckoned = fetchedFor(PAGES["a structure read out of a picture"], built);
  const fetched = asked.filter((a) => a.endsWith(".js")).map((a) => a.replace("/meno/", ""));
  // (a way to start the layout's worker is looked for as Clean-up's part is fetched)
  const ahead = fetchedFor([...OFFERED_BY_THE_PAGE, "editing/layOut", "layoutWorker"], built);
  const more = fetched.filter((file) => !reckoned.includes(file) && !ahead.includes(file));
  held(`a structure read out of a picture fetches its worker, and nothing but the ${reckoned.length} files its size is reckoned from${more.length ? `; more: ${more.join(", ")}` : ""}`, fetched.some((file) => file.startsWith("editing/pictureWorker-")) && !more.length);
}

/** That every worker built starts and answers right, on the site at `url`. */
async function eachWorkerAsked(page: Page, out: string, url: string, built: readonly Built[], held: Held): Promise<void> {
  // (their questions are the app's own modules, some of which hold files as a build puts them in: loaded as a build loads them)
  const { WORKERS, askedInPage, answeredRight } = (await runnerImport<typeof import("./workers")>(join(ROOT, "scripts/browser/workers.ts"), { configFile: false, root: ROOT, logLevel: "error" })).module;
  const files = new Map(built.flatMap(({ fileName }) => [...fileName.matchAll(/^(?:editing|parts)\/(\w+)Worker-[\w-]{8}\.js$/g)].map(([file, name]) => [name, file] as const)));
  held(`the ${files.size} workers built are those with a question here`, [...files.keys()].sort().join() === Object.keys(WORKERS).sort().join());
  mkdirSync(join(out, "workers"), { recursive: true });
  writeFileSync(join(out, "workers/index.html"), '<!doctype html><title>A page with no element</title><link rel="icon" href="data:,">');
  await page.send("Page.navigate", { url: `${url}workers/` });
  await until("a page with no element", () => page.evaluate<boolean>(`location.href === "${url}workers/" && document.readyState === "complete"`));
  for (const [name, file] of files) {
    const asked = WORKERS[name]?.();
    if (!asked) continue;
    const { same, said } = answeredRight(await page.evaluate<string>(askedInPage(`${url}meno/${file}`, asked)), asked);
    held(`${name}Worker, as built, answers right: ${said}`, same);
  }
}

export async function pageFilesHeld(page: Page, { out, url, name, built, headers, held }: { out: string; url: string; name: string; built: readonly Built[]; headers: Readonly<Record<string, string>>; held: Held }): Promise<void> {
  await eachWorkerAsked(page, out, url, built, held);
  await fetchedOnce(page, out, name, built, headers, held);
  await sharedByBoth(page, out, name, headers, held);
}
