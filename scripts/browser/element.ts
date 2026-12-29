/**
 * The elements built for a page that is not Meno's (vite.web.config.ts), opened in such a page in a browser without a window
 * (README.md): a tall page with a field, a key handler and styles of its own. A picture made beforehand, a file and a SMILES are put in it
 * one after the other; each is held to the picture Node makes of it, to its size and to what was fetched for it, and the page to
 * scrolling and typing as it did. Then the element's files stand on a site of their own, and a page's policy lets no worker be made in it:
 * a SMILES is laid out all the same, to the byte. Ends with status 0 only where all of it held and the page's console had no error.
 *
 *   npm run browser-element
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drawnText, type DrawnTextKind } from "../../src/ui/features/Workspace/chem/drawnText";
import { shownFrom, STRUCTURE_ELEMENT as NAME } from "../../src/web/structure/element";
import { renderStructure, type StructureOptions } from "../../src/web/structure/renderStructure";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import { builtModules } from "../web/built";
import { fetchedFor, PAGES, type Built } from "../web/parts";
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

/** Every file may be kept, as a site lets a page's scripts be: the layout's worker takes the files the page has. */
const KEPT = { "cache-control": "max-age=3600" };

/** The files among `asked` that were asked for more than once. */
const twice = (asked: readonly string[]) => [...new Set(asked.filter((a, i) => asked.indexOf(a) !== i))];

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

/** All that is held of the element on the page at `url`; the picture it made there of the SMILES. */
async function checked(page: Page, url: string, asked: string[]): Promise<string> {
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
  const own = await put("smiles", { smiles: ASPIRIN });
  heldSame("a SMILES's picture", own, aspirin);
  await sized("smiles", aspirin);
  held("it is laid out off the page's thread", parts().includes("layoutWorker"));
  held(`the worker takes the engine the page has, each file being fetched once${twice(asked).map((t) => `, but ${t}`).join("")}`, parts().includes("engine") && twice(asked).length === 0);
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
  const called = async (): Promise<string[]> => {
    await page.send("Accessibility.enable");
    const { nodes } = (await page.send("Accessibility.getFullAXTree")) as { nodes: { role?: { value?: string }; name?: { value?: string } }[] };
    await page.send("Accessibility.disable");
    return nodes.flatMap((n) => (/^(img|image)$/.test(n.role?.value ?? "") ? [n.name?.value ?? ""] : []));
  };
  const names = await called();
  held(`each is a picture called by its formula (${names.join("; ")})`, ["Chemical structure", "C4H6, C4H2O3 and C8H8O3", "C9H8O4"].every((n) => names.includes(n)));

  const inNode = async (text: string) => {
    const shown = await shownFrom(text, {});
    if (shown.svg === null) throw new Error(shown.why);
    return (kind: DrawnTextKind) => drawnText(shown.drawn, kind);
  };
  const given = (id: string, kind: string) => page.evaluate<string>(`document.getElementById("${id}").get("${kind}").catch((e) => "refused: " + e.message)`);
  const [asAspirin, asReaction] = [await inNode(ASPIRIN), await inNode(reaction)];
  for (const kind of ["smiles", "molfile", "sdf"] as const) held(`the ${kind} it gives is Node's`, sameAs(await given("smiles", kind), asAspirin(kind)).same);
  held("a reaction's file gives it as an RXN file and as a reaction SMILES", sameAs(await given("file", "rxn"), asReaction("rxn")).same && (await given("file", "smiles")) === asReaction("smiles"));
  held("what is no reaction has no RXN file, and says so", (await given("smiles", "rxn")).startsWith("refused: An RXN file holds a reaction"));
  held("a picture alone has no structure to give, and says so", (await given("made", "smiles")).startsWith("refused: Only a picture is written here"));
  held("a new SMILES takes the place of the one shown", (await page.evaluate<string>(`(() => { const el = document.getElementById("smiles"); el.setAttribute("smiles", "CCO"); return el.get("svg"); })()`)) === (await made("CCO")));
  await until("the picture before it to be gone", () => page.evaluate<boolean>(`document.getElementById("smiles").shadowRoot.querySelectorAll(".frame svg").length === 1`));

  await page.evaluate(`document.getElementById("field").focus()`);
  for (const key of ["a", "2"]) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key });
  }
  held("what is typed goes to the page's field and its own handler, and to no element", await page.evaluate<boolean>(`(async () => document.getElementById("field").value === "a2" && window.keys === 2 && (await document.getElementById("smiles").get("svg")) === ${JSON.stringify(await made("CCO"))})()`));

  const focused = await box("smiles");
  const middle = { x: focused.x + focused.width / 2, y: focused.y + focused.height / 2, button: "left", clickCount: 1 };
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...middle });
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...middle });
  held("a click gives it the focus", await page.evaluate<boolean>(`document.activeElement.id === "smiles"`));
  await until("the hairline in the highlight's blue", () => page.evaluate<boolean>(`(({ outlineColor, outlineWidth }) => outlineColor === "rgb(30, 144, 255)" && outlineWidth === "1px")(getComputedStyle(document.activeElement))`));
  await page.evaluate(`addEventListener("keydown", (e) => { window.taken = e.defaultPrevented; })`);
  for (const key of ["a", "2"]) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key });
  }
  held("a key pressed while it has the focus is the page's still, and changes nothing", await page.evaluate<boolean>(`(async () => window.keys === 4 && window.taken === false && (await document.activeElement.get("smiles")) === "CCO")()`));
  held("the focus is given by script, and by autofocus", await page.evaluate<boolean>(`(() => {
    document.getElementById("file").focus();
    const byScript = document.activeElement.id === "file";
    document.activeElement.blur();
    const el = Object.assign(document.createElement("${NAME}"), { id: "auto", autofocus: true });
    document.getElementById("more").append(el);
    const byItself = document.activeElement === el;
    el.remove();
    return byScript && byItself;
  })()`));

  const at = await box("file");
  await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at.x + at.width / 2, y: at.y + at.height / 2, deltaX: 0, deltaY: 300 });
  await until("the wheel over an element to scroll the page", () => page.evaluate<boolean>("scrollY > 0"));
  held("the wheel over an element scrolls the page", true);
  const { origin } = new URL(url);
  const away = [...went.filter((w) => !w.startsWith(`${origin}/`) && !w.startsWith("data:")), ...asked.filter((a) => !/^\/(meno\/|files\/a\.rxn$|$)/.test(a))];
  held(`nothing but the element's own files and the file named was asked for${away.length ? `: ${away.join(", ")}` : ""}`, away.length === 0);
  return own ?? "";
}

/** What is held of an element that may be edited: the app's page in it, worked by the pointer and the keys as a visitor works it. */
async function edited(page: Page, asked: string[]): Promise<void> {
  const el = 'document.getElementById("edited")';
  await page.evaluate(`(async () => {
    document.getElementById("more").replaceChildren();
    scrollTo(0, 0);
    const el = Object.assign(document.createElement("${NAME}"), { id: "edited" });
    el.setAttribute("smiles", "CC");
    el.setAttribute("edit", "on");
    el.style.cssText = "width: 480px; height: 320px";
    window.told = [];
    for (const name of ["change", "editchange", "error"]) el.addEventListener(name, (e) => window.told.push([name, e.detail]));
    document.getElementById("more").append(el);
    await el.ready;
  })()`);
  const editing = () => asked.some((a) => a.startsWith("/meno/editing/"));
  held("an element that may be edited fetches nothing of what edits till it is reached into", !editing());
  const box = await page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(${el}.getBoundingClientRect())`);
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // (each move given a frame to be seen in, as a hand gives it)
  const mouse = async (type: string, at: { x: number; y: number }, more: object = {}) => {
    await page.send("Input.dispatchMouseEvent", { type, ...at, button: "none", ...more });
    await page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
  };
  await mouse("mouseMoved", { x: 2, y: 2 });
  await mouse("mouseMoved", middle);
  await until("the app's page to be drawn in the element", () => page.evaluate<boolean>(`!!${el}.shadowRoot.querySelector(".page.shown canvas") && ${el}.smiles === "CC"`));
  held("the pointer over it brings the app's page, and the structure is had at once", editing() && (await page.evaluate<boolean>(`${el}.molfile.includes("M  END")`)));

  const click = async (at: { x: number; y: number }) => {
    await mouse("mouseMoved", at);
    await mouse("mousePressed", at, { button: "left", clickCount: 1 });
    await mouse("mouseReleased", at, { button: "left", clickCount: 1 });
  };
  const key = async (name: string, modifiers = 0) => {
    const code = { key: name, modifiers, windowsVirtualKeyCode: name.toUpperCase().charCodeAt(0) };
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...code, ...(modifiers ? {} : { text: name }) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...code });
  };
  // (ethane lies level in the middle, as the picture had it, its right end half a bond, 9.6 px, from there: a double-click on an atom draws a bond out of it)
  const end = { x: middle.x + 9.6, y: middle.y };
  await mouse("mouseMoved", end);
  for (const clickCount of [1, 2]) {
    await mouse("mousePressed", end, { button: "left", clickCount });
    await mouse("mouseReleased", end, { button: "left", clickCount });
  }
  const drawn = await page.evaluate<boolean>(`(async () => { for (let i = 0; i < 100 && ${el}.smiles !== "CCC"; i++) await new Promise((go) => setTimeout(go, 20)); return ${el}.smiles === "CCC"; })()`);
  held("a bond is drawn out of an atom by the pointer", drawn);
  await until("the change to be told", () => page.evaluate<boolean>(`window.told.some(([name, detail]) => name === "change" && detail.structures === 1 && !detail.empty)`));
  await page.evaluate(`${el}.undo()`);
  held("undo takes the bond back, and redo draws it again", await page.evaluate<boolean>(`(() => { const back = ${el}.smiles; ${el}.redo(); return back === "CC" && ${el}.smiles === "CCC"; })()`));
  await click({ x: box.x + 12, y: box.y + 12 });
  await key("z", 2);
  held("the undo key pressed in it takes the bond back", await page.evaluate<boolean>(`${el}.smiles === "CC"`));
  await page.evaluate(`${el}.redo()`);

  await page.evaluate(`${el}.edit = "off"`);
  await until("the picture of what was drawn", () => page.evaluate<boolean>(`${el}.shadowRoot.querySelectorAll(".frame > svg").length === 1 && !${el}.shadowRoot.querySelector(".page.shown")`));
  held("switched off it shows the picture of what was drawn, and gives it", (await page.evaluate<string>(`${el}.get("smiles")`)) === "CCC" && (await page.evaluate<number>(`${el}.shadowRoot.querySelectorAll(".frame > svg line").length`)) === 2);
  await page.evaluate(`${el}.edit = "on"`);
  await mouse("mouseMoved", { x: 2, y: 2 });
  await mouse("mouseMoved", middle);
  await until("the page again", () => page.evaluate<boolean>(`!!${el}.shadowRoot.querySelector(".page.shown")`));
  held("switched on again it has the drawing and its undo", await page.evaluate<boolean>(`(() => { const now = ${el}.smiles; ${el}.undo(); return now === "CCC" && ${el}.smiles === "CC"; })()`));
  held("each switch is told, and no error", await page.evaluate<boolean>(`JSON.stringify(window.told.filter(([name]) => name !== "change")) === '[["editchange",{"edit":"off"}],["editchange",{"edit":"on"}]]'`));
  await page.evaluate(`${el}.clear()`);
  held("cleared it is empty, one step to undo", await page.evaluate<boolean>(`(() => { const none = ${el}.smiles; ${el}.undo(); return !none && ${el}.smiles === "CC"; })()`));
}

/** Where the ink of what is on the screen in `box` lies: its box and its middle in CSS px, and how much of it there is, darkness added up. */
async function inkIn(page: Page, box: { x: number; y: number; width: number; height: number }): Promise<Ink> {
  const { data } = (await page.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })) as { data: string };
  return page.evaluate<Ink>(`(async () => {
    const img = Object.assign(new Image(), { src: "data:image/png;base64,${data}" });
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
    c.drawImage(img, 0, 0);
    const { data } = c.getImageData(0, 0, img.width, img.height);
    let [x0, y0, x1, y1, sum, sx, sy] = [1e9, 1e9, -1, -1, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const dark = 255 - (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (dark < 6) continue;
      const [x, y] = [(i / 4) % img.width, Math.floor(i / 4 / img.width)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      [sum, sx, sy] = [sum + dark, sx + dark * x, sy + dark * y];
    }
    const k = img.width / ${box.width};
    return { x0: x0 / k, y0: y0 / k, x1: x1 / k, y1: y1 / k, sum, x: sx / sum / k, y: sy / sum / k };
  })()`);
}
type Ink = { x0: number; y0: number; x1: number; y1: number; sum: number; x: number; y: number };

/** What is held of the switch between the picture and the page: `edit="ask"`, its mark, and the frames at the moment each takes the other's place. */
async function switched(page: Page): Promise<void> {
  const el = 'document.getElementById("asked")';
  // (two device pixels to one, so that half a pixel is told)
  const metrics = (deviceScaleFactor: number) => page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor, mobile: false });
  await metrics(2);
  await page.evaluate(`(async () => {
    document.getElementById("more").replaceChildren();
    scrollTo(0, 0);
    document.activeElement.blur();
    const el = Object.assign(document.createElement("${NAME}"), { id: "asked" });
    el.setAttribute("smiles", "OCC(N)C(=O)O");
    el.setAttribute("edit", "ask");
    window.turns = [];
    el.addEventListener("editchange", (e) => window.turns.push(e.detail.edit));
    document.getElementById("more").append(el);
    await el.ready;
    // the frame at the switch: the page as strong as it will be, at once as it is shown
    const root = el.shadowRoot;
    const over = new CSSStyleSheet();
    over.replaceSync(".page { transition: none !important } .switch { visibility: hidden }");
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, over];
  })()`);
  const frames = (n: number) => page.evaluate(`new Promise((go) => { let n = ${n}; const on = () => (n-- ? requestAnimationFrame(on) : go()); on(); })`);
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2, button: "none" });
  await new Promise((go) => setTimeout(go, 400));
  const box = await page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(${el}.getBoundingClientRect())`);
  const picture = await inkIn(page, box);
  held("an element that asks shows its picture, and one mark for editing, a button a screen reader names", await page.evaluate<boolean>(`(() => { const b = ${el}.shadowRoot.querySelector("button"); return !b.hidden && b.ariaLabel === "Edit the structure" && !${el}.shadowRoot.querySelector(".page.shown"); })()`));
  // (by the keys: the mark given the focus, and Enter)
  const press = async (key: string, code: number) => {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: code, ...(key === "Enter" ? { text: "\r" } : {}) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code });
  };
  await page.evaluate(`(() => {
    const [root, page] = [${el}.shadowRoot, ${el}.shadowRoot.querySelector(".page")];
    root.adoptedStyleSheets.at(-1).replaceSync(".page { transition: none !important } .switch { opacity: 0 }");
    window.atSwitch = null;
    // (the moment it is shown: the frame then on the canvas, read before anything is drawn after it)
    new MutationObserver(() => {
      if (!page.classList.contains("shown") || window.atSwitch) return;
      const from = [...page.querySelectorAll("canvas")].find((c) => c.width > 1 && c.getContext("webgl2"));
      const to = Object.assign(document.createElement("canvas"), { width: from.width, height: from.height });
      const c = to.getContext("2d");
      c.drawImage(from, 0, 0);
      let sum = 0;
      const { data } = c.getImageData(0, 0, to.width, to.height);
      for (let i = 0; i < data.length; i += 4) { const dark = 255 - (data[i] + data[i + 1] + data[i + 2]) / 3; if (data[i + 3] > 0 && dark >= 6) sum += dark; }
      window.atSwitch = { sum };
    }).observe(page, { attributes: true, attributeFilter: ["class"] });
    root.querySelector("button").focus();
  })()`);
  await press("Enter", 13);
  await until("the page at the switch", () => page.evaluate<boolean>("!!window.atSwitch"));
  await frames(3);
  const shown = await inkIn(page, box);
  const now = await page.evaluate<{ width: number; height: number }>(`(({ width, height }) => ({ width, height }))(${el}.getBoundingClientRect())`);
  const off = (a: Ink, b: Ink) => Math.max(Math.abs(a.x0 - b.x0), Math.abs(a.y0 - b.y0), Math.abs(a.x1 - b.x1), Math.abs(a.y1 - b.y1));
  const said = (a: Ink) => `${[a.x0, a.y0, a.x1, a.y1].join(" ")}, middle ${a.x.toFixed(2)} ${a.y.toFixed(2)}, ink ${a.sum.toFixed(0)}`;
  held(`the page has the drawing where the picture had it (picture ${said(picture)}; page ${said(shown)})`, off(picture, shown) <= 1 && Math.hypot(picture.x - shown.x, picture.y - shown.y) < 0.5);
  const { sum } = await page.evaluate<{ sum: number }>("window.atSwitch");
  held(`the frame at the switch has all its letters: ${((100 * sum) / shown.sum).toFixed(1)} % of the ink there after it`, sum > 0.98 * shown.sum && sum < 1.02 * shown.sum);
  held("the element is as large as it was", Math.abs(now.width - box.width) < 0.1 && Math.abs(now.height - box.height) < 0.1);
  held("the page has the keys, and the mark says what a press of it does now", await page.evaluate<boolean>(`${el}.shadowRoot.activeElement?.className.includes("page") && ${el}.shadowRoot.querySelector("button").ariaLabel === "Done editing"`));
  await page.evaluate(`${el}.shadowRoot.querySelector("button").focus()`);
  await press("Enter", 13);
  await until("the picture again", () => page.evaluate<boolean>(`!${el}.shadowRoot.querySelector(".page.shown")`));
  await frames(3);
  const back = await inkIn(page, box);
  held(`the picture given back lies where the page had it (${said(back)})`, off(back, shown) <= 1 && Math.hypot(back.x - shown.x, back.y - shown.y) < 0.5);
  const told = await page.evaluate<string>("window.turns.join()");
  held(`each press is told (${told})`, told === "on,off");
  await metrics(1);
}

/** What is held of two elements side by side: the one left shows a picture of what it holds now, the one gone to its page, and neither loses anything. */
async function besideEachOther(page: Page): Promise<void> {
  await page.evaluate(`(async () => {
    const more = document.getElementById("more");
    more.replaceChildren();
    for (const [id, smiles] of [["one", "CCO"], ["two", "CCN"]]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      el.setAttribute("smiles", smiles);
      el.setAttribute("edit", "on");
      more.append(el);
      await el.ready;
    }
  })()`);
  const of = (id: string, code: string) => page.evaluate<boolean>(`((el, page, lines) => ${code})(document.getElementById("${id}"), document.getElementById("${id}").shadowRoot.querySelector(".page.shown"), document.getElementById("${id}").shadowRoot.querySelectorAll(".frame > svg:not(.leaving) line").length)`);
  const goTo = async (id: string) => {
    const b = await page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(document.getElementById("${id}").getBoundingClientRect())`);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x + b.width / 2, y: b.y + b.height - 6, button: "none" });
    await until(`the page of "${id}"`, () => of(id, "!!page && !!el.smiles"));
  };
  await goTo("one");
  await page.evaluate(`document.getElementById("one").clear()`);
  await goTo("two");
  await until("the picture of the one left", () => of("one", "!page && lines === 0"));
  held("of two elements the one gone to has its page, and the one left a picture of what it holds now: nothing", await of("two", "!!page && el.smiles === 'CCN'"));
  await page.evaluate(`document.getElementById("one").undo()`);
  await until("the picture anew", () => of("one", "!page && lines === 2"));
  held("changed by the site while it is left, its picture follows", await of("one", "el.smiles === 'CCO'"));
  await goTo("one");
  await until("the picture of the other", () => of("two", "!page && lines === 2"));
  await page.evaluate(`document.getElementById("one").redo()`);
  held("gone back to, it has its steps still, and the other its structure", (await of("one", "!!page && !el.smiles")) && (await of("two", "el.smiles === 'CCN'")));
}

/** A page with one SMILES in it, which takes the element from the site `files`. */
const smallPage = (files: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>A page</title><link rel="icon" href="data:,"></head>
<body><${NAME} id="smiles" smiles="${ASPIRIN}"></${NAME}><script type="module" src="${files}meno/meno-structure.js"></script></body></html>`;

/** The pages that do not let the layout's worker start as the app's does: the same drawing in each, and a fault said only where the layout itself is not to be had. */
async function laidOutAnyway(page: Page, out: string, own: string, errors: string[], built: readonly Built[]): Promise<void> {
  const servers: Server[] = [];
  const at = async (dir: string, asked: string[], headers?: Record<string, string>) => {
    const s = await served(dir, asked, headers);
    servers.push(s.server);
    return s.url;
  };
  /** What the element gives on a page of `files`' that is served with `policy`, and what was fetched of its files. */
  const shown = async (name: string, dir: string, policy: (files: string) => string | null) => {
    const asked: string[] = [];
    const files = await at(dir, asked, { ...KEPT, "access-control-allow-origin": "*" });
    const folder = join(out, name);
    mkdirSync(folder);
    writeFileSync(join(folder, "index.html"), smallPage(files));
    const says = policy(files);
    const before = errors.length;
    await page.send("Page.navigate", { url: await at(folder, [], says ? { "content-security-policy": says } : {}) });
    await until(`the element on the page "${name}"`, () => page.evaluate<boolean>(`location.pathname === "/" && !!customElements.get("${NAME}") && !!document.getElementById("smiles").shadowRoot`));
    const is = await page.evaluate<{ svg: string | null; said: string }>(`(async (el) => ({ svg: await el.get("svg"), said: el.shadowRoot.querySelector(".mark > .tip").textContent }))(document.getElementById("smiles"))`);
    // (a browser says in its console what a policy refused and what was not there: that is what is tried here, and no error of the element's)
    errors.push(...errors.splice(before).filter((e) => !/Content Security Policy|status of 404/.test(e)));
    return { ...is, worker: asked.some((a) => a.includes("/layoutWorker-")), once: twice(asked).length === 0, scripts: asked.filter((a) => a.endsWith(".js")).map((a) => a.replace("/meno/", "")).sort() };
  };
  /** That a page fetched the files its size is reckoned from (scripts/web/sizes.ts). */
  const heldFetched = (what: string, scripts: readonly string[]) => {
    const reckoned = fetchedFor(PAGES[what], built);
    held(`a page of ${what} fetches the ${reckoned.length} files its size is reckoned from`, scripts.join() === reckoned.join());
  };
  try {
    const site = await shown("files-elsewhere", out, () => null);
    held("with its files on another site a SMILES is laid out, to the byte, by a worker the page makes, each file fetched once", site.svg === own && site.worker && site.once);
    heldFetched("a SMILES", site.scripts);
    const strict = await shown("no-worker-of-the-page's", out, (files) => `script-src ${files}; worker-src 'self'`);
    held("where the page's policy forbids that worker too it is laid out, to the byte, on the page's own thread", strict.svg === own && !strict.worker);
    heldFetched("a SMILES, no worker let start", strict.scripts);
    const lacking = join(out, "lacking");
    cpSync(join(out, "meno"), join(lacking, "meno"), { recursive: true, filter: (file) => !/layout-[\w-]+\.js$/.test(file) });
    const none = await shown("no-layout", lacking, () => null);
    held("only where the layout is not to be had at all is it said, and nothing drawn", none.svg === null && none.said.startsWith("A part of Meno could not be loaded"));
  } finally {
    for (const s of servers) {
      s.closeAllConnections();
      s.close();
    }
  }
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
    const built = await builtModules(ROOT, join(out, "meno"));
    mkdirSync(join(out, "files"));
    cpSync(join(ROOT, "src/samples/diels-alder.rxn"), join(out, "files/a.rxn"));
    writeFileSync(join(out, "index.html"), pageOf(await made(ALANINE)));
    const asked: string[] = [];
    const at = await served(out, asked, KEPT);
    server = at.server;
    await withBrowserPage(
      browser,
      "about:blank",
      "true",
      async (page) => {
        await errorsHeard(page, errors);
        const own = await checked(page, at.url, asked);
        await edited(page, asked);
        await switched(page);
        await besideEachOther(page);
        await laidOutAnyway(page, out, own, errors, built);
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
