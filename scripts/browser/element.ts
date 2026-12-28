/**
 * The elements built for a page that is not Meno's (vite.web.config.ts), opened in such a page in a browser without a window
 * (README.md): a tall page with a field, a key handler and styles of its own. A picture made beforehand, a file and a SMILES are put in it
 * one after the other; each is held to the picture Node makes of it, to its size and to what was fetched for it, and the page to
 * scrolling and typing as it did. Ends with status 0 only where all of it held and the page's console had no error.
 *
 *   npm run browser-element
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { STRUCTURE_ELEMENT as NAME } from "../../src/web/structure/element";
import { renderStructure, type StructureOptions } from "../../src/web/structure/renderStructure";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import { sameAs } from "./read";
import { errorsHeard, served, until } from "./served";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O";
const ALANINE = "C[C@H](N)C(=O)O";

const made = async (text: string, options?: StructureOptions): Promise<string> => {
  const shown = await renderStructure(text, options);
  if (shown.svg === null) throw new Error(shown.why);
  return shown.svg;
};

const failed: string[] = [];

function held(what: string, holds: boolean): void {
  if (!holds) failed.push(`it does not hold that ${what}`);
  else console.log(`held: ${what}`);
}

/** Whether `svg`, a browser's, is the picture `own`, Node's: how, or where it first is not. */
function heldSame(what: string, svg: string | null, own: string): void {
  const how = sameAs(svg, own);
  held(`${what} is Node's: ${how.said}`, how.same);
}

const pageOf = (picture: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>A page</title><link rel="icon" href="data:,">
<style>body { height: 5000px; margin: 20px; font: 18px Georgia, serif; color: rgb(200, 30, 30); }</style></head>
<body><p>A page of its own.</p><input id="field"><div><${NAME} id="made">${picture}</${NAME}></div><div id="more"></div>
<script>window.keys = 0; addEventListener("keydown", () => { window.keys += 1; });</script>
<script type="module" src="/meno/meno-structure.js"></script></body></html>`;

async function checked(page: Page, url: string, asked: string[]): Promise<void> {
  const went: string[] = [];
  page.on("Network.requestWillBeSent", (p) => went.push((p as { request: { url: string } }).request.url));
  await page.send("Network.enable");
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.send("Page.navigate", { url });
  await until("the element to be known to the page", () => page.evaluate<boolean>(`!!customElements.get("${NAME}") && document.readyState === "complete"`));

  const parts = () => asked.filter((a) => a.startsWith("/meno/")).map((a) => a.replace(/^.*\/|-[\w-]{8}\.js$|\.js$/g, ""));
  /** An element put in the page with `attributes`; its picture, once ready. */
  const put = (id: string, attributes: Record<string, string>) =>
    page.evaluate<string | null>(`(async () => {
      const el = Object.assign(document.createElement("${NAME}"), { id: "${id}" });
      for (const [name, value] of Object.entries(${JSON.stringify(attributes)})) el.setAttribute(name, value);
      document.getElementById("more").append(el);
      return el.get("svg");
    })()`);
  const box = (id: string) => page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(document.getElementById("${id}").getBoundingClientRect())`);
  const sized = async (id: string, svg: string) => {
    const [width, height] = /width="([^"]+)" height="([^"]+)"/.exec(svg)!.slice(1).map(Number);
    const at = await box(id);
    held(`"${id}" is as large as the style draws it, ${width.toFixed(1)} x ${height.toFixed(1)} px`, Math.abs(at.width - width) < 0.1 && Math.abs(at.height - height) < 0.1);
  };

  const alanine = await made(ALANINE);
  held("a picture made beforehand is kept", await page.evaluate<boolean>(`document.getElementById("made").get("svg").then((s) => s.includes("<text") && !!document.querySelector("#made > svg"))`));
  await sized("made", alanine);
  held(`it takes the element and one typeface, nothing else (${parts().join(", ")})`, parts().every((p) => ["meno-structure", "element", "IBMPlexSans-Regular.woff2"].includes(p)) && parts().includes("IBMPlexSans-Regular.woff2"));

  const reaction = readFileSync(join(ROOT, "src/samples/diels-alder.rxn"), "utf8");
  const inInk = await made(reaction, { ink: "page" });
  heldSame("a file's picture, in the page's ink,", await put("file", { src: "/files/a.rxn", ink: "page" }), inInk);
  await sized("file", inInk);
  held("no paper is drawn in the page's ink, and the lines are of its colour", await page.evaluate<boolean>(`(() => { const svg = document.getElementById("file").shadowRoot.querySelector("svg"); return !svg.querySelector("rect") && getComputedStyle(svg.querySelector("line")).stroke === "rgb(200, 30, 30)"; })()`));
  held("a file that gives places takes no layout", parts().includes("picture") && !parts().some((p) => /^layout/.test(p)));

  const aspirin = await made(ASPIRIN);
  heldSame("a SMILES's picture", await put("smiles", { smiles: ASPIRIN }), aspirin);
  await sized("smiles", aspirin);
  held("it is laid out off the page's thread", parts().includes("layoutWorker"));
  held("its letters are in Meno's typeface, there before it is shown", await page.evaluate<boolean>(`[...document.fonts].some((f) => /IBM Plex Sans"?$/.test(f.family) && f.weight === "400" && f.style === "normal" && f.status === "loaded")`));
  held("the italic and the Japanese faces were not fetched", !parts().some((p) => /Italic|JP/.test(p)));

  held("a SMILES that does not read is said, and nothing drawn", await page.evaluate<boolean>(`(async () => {
    const el = document.createElement("${NAME}");
    const said = new Promise((go) => el.addEventListener("error", (e) => go(e.detail), { once: true }));
    el.setAttribute("smiles", "C1CC");
    document.getElementById("more").append(el);
    const { code, said: words } = await said;
    const mark = el.shadowRoot.querySelector(".mark");
    const ok = code === "structure" && words.startsWith("This SMILES could not be read: ") && el.empty && !mark.hidden && mark.textContent.includes(words);
    el.remove();
    return ok;
  })()`));
  held("a new SMILES takes the place of the one shown", (await page.evaluate<string>(`(() => { const el = document.getElementById("smiles"); el.setAttribute("smiles", "CCO"); return el.get("svg"); })()`)) === (await made("CCO")));
  await until("the picture before it to be gone", () => page.evaluate<boolean>(`document.getElementById("smiles").shadowRoot.querySelectorAll("svg").length === 1`));

  await page.evaluate(`document.getElementById("field").focus()`);
  for (const key of ["a", "2"]) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key });
  }
  held("what is typed goes to the page's field and its own handler, and to no element", await page.evaluate<boolean>(`(async () => document.getElementById("field").value === "a2" && window.keys === 2 && (await document.getElementById("smiles").get("svg")) === ${JSON.stringify(await made("CCO"))})()`));

  const at = await box("file");
  await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at.x + at.width / 2, y: at.y + at.height / 2, deltaX: 0, deltaY: 300 });
  await until("the wheel over an element to scroll the page", () => page.evaluate<boolean>("scrollY > 0"));
  held("the wheel over an element scrolls the page", true);
  const { origin } = new URL(url);
  const away = [...went.filter((w) => !w.startsWith(`${origin}/`) && !w.startsWith("data:")), ...asked.filter((a) => !/^\/(meno\/|files\/a\.rxn$|$)/.test(a))];
  held(`nothing but the element's own files and the file named was asked for${away.length ? `: ${away.join(", ")}` : ""}`, away.length === 0);
}

async function main(): Promise<number> {
  const browser = foundBrowser();
  if (!browser) {
    console.error(NO_BROWSER);
    return 1;
  }
  const out = mkdtempSync(join(tmpdir(), "meno-element-"));
  const errors: string[] = [];
  let server: Server | undefined;
  try {
    await build({ configFile: join(ROOT, "vite.web.config.ts"), root: ROOT, logLevel: "error", build: { outDir: join(out, "meno") } });
    mkdirSync(join(out, "files"));
    cpSync(join(ROOT, "src/samples/diels-alder.rxn"), join(out, "files/a.rxn"));
    writeFileSync(join(out, "index.html"), pageOf(await made(ALANINE)));
    const asked: string[] = [];
    const at = await served(out, asked);
    server = at.server;
    await withBrowserPage(
      browser,
      "about:blank",
      "true",
      async (page) => {
        await errorsHeard(page, errors);
        await checked(page, at.url, asked);
      },
      browserOptions(),
    );
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    server?.closeAllConnections();
    server?.close();
    rmSync(out, { recursive: true, force: true });
  }
  errors.push(...failed);
  if (errors.length) console.error(errors.slice(0, 20).join("\n"));
  console.log(`${errors.length ? "Not passed" : "Passed"}: the elements in a page that is not Meno's`);
  return errors.length ? 1 : 0;
}

process.exit(await main());
