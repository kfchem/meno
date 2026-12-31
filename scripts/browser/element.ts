/**
 * The elements built for a page that is not Meno's (vite.web.config.ts), opened in such a page in a browser without a window
 * (README.md): a tall page with a field, a key handler and styles of its own. A picture made beforehand, a file and a SMILES are put in it
 * one after the other; each is held to the picture Node makes of it, to its size and to what was fetched for it, and the page to
 * scrolling and typing as it did. Then the element's files stand on a site of their own, and a page's policy lets no worker be made in it:
 * a SMILES is laid out all the same, to the byte. Last, what a page looked at or edited fetches is what its size is reckoned from, and each
 * worker is started and asked (pageFiles.ts). Ends with status 0 only where all of it held and the page's console had no error.
 *
 *   npm run browser-element
 *   npm run browser-element -- files        # what is held of files alone (./filesHere.ts); talk: of talks (./talkHere.ts); column: of texts and their column (./columnHere.ts); heard: of what a press in one is taken for (./heardHere.ts); steps: of a workflow that has been run (./stepsShown.ts); fetched: of the part they are of, as it comes (./textsFetched.ts); workflow: of what draws one, as it comes (./workflowFetched.ts); whole: of a page that comes with no easing waited for (./comesWhole.ts); slides: of what draws them and gives a talk, as it comes (./slidesFetched.ts); cleaning: of Clean-up, as it comes (./cleaningFetched.ts); dragged: of a drag that parts of the page come under (./draggedMeanwhile.ts); any: of it in any author's page (./anyPage.ts); left: of its page as a visitor finds and leaves it (./asItIsLeft.ts)
 *   npm run browser-element -- steps slow=8 rounds=5   # the page's own thread as much slower, and a part named gone through as often, each round told
 *   npm run browser-element -- steps column rests=0.2  # several parts, each set pause a fifth as long; gap=150: as many ms before each command to the page (./pace.ts)
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drawnText, type DrawnTextKind } from "../../src/ui/features/Workspace/chem/drawnText";
import { shownFrom, WORKSPACE_ELEMENT as NAME } from "../../src/web/workspace/element";
import { renderStructure, type StructureOptions } from "../../src/web/workspace/renderStructure";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import { builtModules } from "../web/built";
import { fetchedFor, PAGES, type Built } from "../web/parts";
import { asItIsLeft, ETHANE } from "./asItIsLeft";
import { partsFetched } from "./partsFetched";
import { IN_THE_PICTURE, picturePage, pictureRead } from "./pictureRead";
import { comesWhole, comesWholePage } from "./comesWhole";
import { slidesFetched, slidesPages } from "./slidesFetched";
import { stylesOpened, stylesPage } from "./stylesOpened";
import { textsFetched, textsPages } from "./textsFetched";
import { cleaningFetched, cleaningPages } from "./cleaningFetched";
import { exportingFetched, exportingPages } from "./exportingFetched";
import { pluginsFetched, pluginsPages } from "./pluginsFetched";
import { draggedMeanwhile, draggedPages } from "./draggedMeanwhile";
import { workflowFetched, workflowPages } from "./workflowFetched";
import { anyPages, inAnyPage } from "./anyPage";
import { columnHere } from "./columnHere";
import { clicked, draggedOn, handsOn } from "./hands";
import { heardHere } from "./heardHere";
import { filesHere, wholeFiles } from "./filesHere";
import { stepsShown } from "./stepsShown";
import { talkHere } from "./talkHere";
import { comesToRest, inkIn, pictureIn, type Ink } from "./ink";
import { sameAs } from "./read";
import { atPace, given, nothingFor, paced, rest, restIn } from "./pace";
import { came, errorsHeard, goneFrom, once, served, until } from "./served";
import { pageFilesHeld, readFetched } from "./pageFiles";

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
<body><p>A page of its own.</p><input id="field"><div><${NAME} id="made" parts="picture">${picture}</${NAME}></div><div id="more"></div>
<script>window.keys = 0; addEventListener("keydown", () => { window.keys += 1; });</script>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`;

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
  held(`it takes the element and one typeface, nothing else (${parts().join(", ")})`, parts().every((p) => ["meno-workspace", "element", "IBMPlexSans-Regular.woff2"].includes(p)) && parts().includes("IBMPlexSans-Regular.woff2"));

  const reaction = readFileSync(join(ROOT, "src/samples/diels-alder.rxn"), "utf8");
  const filed = await made(reaction);
  heldSame("a file's picture", await put("file", { src: "/files/a.rxn", parts: "picture" }), filed);
  await sized("file", filed);
  held("it is on its paper, its lines in the style's colour whatever the page's words are in", await page.evaluate<boolean>(`(() => { const svg = document.getElementById("file").shadowRoot.querySelector("svg"); return !!svg.querySelector("rect") && getComputedStyle(svg.querySelector("line")).stroke === "rgb(20, 20, 20)"; })()`));
  held("a file that gives places takes no layout", parts().includes("picture") && !parts().some((p) => /^layout/.test(p)));

  const aspirin = await made(ASPIRIN);
  const own = await put("smiles", { smiles: ASPIRIN, parts: "picture" });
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
  await inTheMiddle(page, box);
  await until("the picture before it to be gone", () => page.evaluate<boolean>(`document.getElementById("smiles").shadowRoot.querySelectorAll(".frame svg").length === 1`));

  await page.evaluate(`document.getElementById("field").focus()`);
  for (const key of ["a", "2"]) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key });
  }
  held("what is typed goes to the page's field and its own handler, and to no element", await page.evaluate<boolean>(`(async () => document.getElementById("field").value === "a2" && window.keys === 2 && (await document.getElementById("smiles").get("svg")) === ${JSON.stringify(await made("CCO"))})()`));

  const focused = await box("smiles");
  await clicked(page, { x: focused.x + focused.width / 2, y: focused.y + focused.height / 2 });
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

/** What is held of where a picture that is only looked at stands in a box of the site's: a larger one, one too small for it, and none. */
async function inTheMiddle(page: Page, box: (id: string) => Promise<{ x: number; y: number; width: number; height: number }>): Promise<void> {
  const natural = /width="([^"]+)" height="([^"]+)"/.exec(await made("OCC(N)C(=O)O"))!.slice(1).map(Number);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor: 2, mobile: false });
  await page.evaluate(`(async () => {
    const own = ${JSON.stringify(await made("OCC(N)C(=O)O"))};
    const held = Object.assign(document.createElement("div"), { id: "boxes" });
    document.body.prepend(held);
    for (const [id, size, inside] of [["roomy", "width: 420px; height: 260px", ""], ["roomy-made", "width: 420px; height: 260px", own], ["tight", "width: 40px; height: 200px", ""], ["low", "width: 200px; height: 20px", ""], ["bare", "", ""]]) {
      const el = Object.assign(document.createElement("${NAME}"), { id, innerHTML: inside });
      el.style.cssText = size;
      if (!inside) el.setAttribute("smiles", "OCC(N)C(=O)O");
      el.setAttribute("parts", "picture");
      held.append(el);
      await el.ready;
    }
    await new Promise((go) => setTimeout(go, ${paced(400)}));
  })()`);
  const pictured = (id: string) => page.evaluate<{ x: number; y: number; width: number; height: number }>(`((el) => (({ x, y, width, height }) => ({ x, y, width, height }))((el.shadowRoot.querySelector(".frame > svg") ?? el.querySelector("svg")).getBoundingClientRect()))(document.getElementById("${id}"))`);
  for (const id of ["roomy", "roomy-made"]) {
    const [at, ink] = [await box(id), await inkIn(page, await box(id))];
    // (its paper is a margin alike on every side of the ink)
    const [x, y] = [(ink.x0 + ink.x1) / 2 - at.width / 2, (ink.y0 + ink.y1) / 2 - at.height / 2];
    held(`in a larger box the drawing stands in the middle ("${id}": its ink's middle ${x.toFixed(2)}, ${y.toFixed(2)} px from the box's)`, Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
    const p = await pictured(id);
    held(`and as large as it is (${p.width.toFixed(1)} x ${p.height.toFixed(1)} px)`, Math.abs(p.width - natural[0]) < 0.1 && Math.abs(p.height - natural[1]) < 0.1);
  }
  for (const id of ["tight", "low"]) {
    const [at, p] = [await box(id), await pictured(id)];
    held(`in a box too small for it it is no larger than the box, in its middle ("${id}": ${p.width.toFixed(1)} x ${p.height.toFixed(1)} in ${at.width} x ${at.height} px)`, p.width < at.width + 0.1 && p.height < at.height + 0.1 && Math.abs(p.x + p.width / 2 - at.x - at.width / 2) < 0.1 && Math.abs(p.y + p.height / 2 - at.y - at.height / 2) < 0.1);
  }
  const bare = await box("bare");
  held(`with no size given it is as large as its drawing (${bare.width.toFixed(1)} x ${bare.height.toFixed(1)} px)`, Math.abs(bare.width - natural[0]) < 0.1 && Math.abs(bare.height - natural[1]) < 0.1);
  await page.evaluate(`document.getElementById("boxes").remove()`);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor: 1, mobile: false });
}

/** What is held of an element only looked at: the app's page in it, moved, zoomed, selected and copied from, and what was given as it was. */
async function lookedOver(page: Page, asked: string[]): Promise<void> {
  const GIVEN = "OCC(N)C(=O)O";
  const there = () => asked.some((a) => a.startsWith("/meno/editing/"));
  held("elements that ask for the picture alone, pointed at and pressed, fetched nothing of the app's page", !there() && (await page.evaluate<boolean>(`![...document.querySelectorAll("${NAME}")].some((el) => el.shadowRoot.querySelector(".page.shown"))`)));
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2, button: "none" });
  await page.evaluate(`(async () => {
    document.activeElement.blur();
    const more = document.getElementById("more");
    more.replaceChildren();
    scrollTo(0, 0);
    window.told = [];
    for (const id of ["one", "two"]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      el.setAttribute("smiles", "${GIVEN}");
      el.style.cssText = "width: 300px; height: 200px; margin: 8px";
      for (const name of ["change", "error"]) el.addEventListener(name, () => window.told.push(name));
      more.append(el);
      await el.ready;
    }
    window.svg = await document.getElementById("one").get("svg");
  })()`);
  await until("the app's page to be fetched, an element being seen", async () => there());
  held("and it is drawn in none till one is reached into", await page.evaluate<boolean>(`![...document.querySelectorAll("${NAME}")].some((el) => el.shadowRoot.querySelector("canvas"))`));
  const boxOf = (id: string) => page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(document.getElementById("${id}").getBoundingClientRect())`);
  const rest = (ms: number) => restIn(page, ms);
  const mouse = async (type: string, at: { x: number; y: number }, more: object = {}) => {
    await page.send("Input.dispatchMouseEvent", { type, ...at, button: "none", ...more });
    await page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
  };
  const on = (id: string) => until(`the page of "${id}"`, () => page.evaluate<boolean>(`!!document.getElementById("${id}").shadowRoot.querySelector(".page.shown:not([inert])")`));
  const one = await boxOf("one");
  const two = await boxOf("two");
  const middle = (b: typeof one) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  // (the hairline of the focus, on its edge, left out)
  const within = (b: typeof one) => ({ x: b.x + 4, y: b.y + 4, width: b.width - 8, height: b.height - 8 });
  const near = (a: Ink, b: Ink, by: number) => Math.max(Math.abs(a.x0 - b.x0), Math.abs(a.y0 - b.y0), Math.abs(a.x1 - b.x1), Math.abs(a.y1 - b.y1)) <= by;
  /** What stands in the first of them, come to rest: what eases is seen otherwise from one frame to the next. */
  const atRest = () => comesToRest(page, () => pictureIn(page, within(one)));
  const picture = await inkIn(page, within(one));
  await mouse("mouseMoved", { x: one.x + 10, y: one.y + 10 });
  await on("one");
  await atRest();
  const seen = await inkIn(page, within(one));
  held(`the pointer over it brings the app's page, the drawing where the picture had it (middle ${picture.x.toFixed(2)} ${picture.y.toFixed(2)}, then ${seen.x.toFixed(2)} ${seen.y.toFixed(2)})`, near(picture, seen, 1));

  const from = middle(one);
  await draggedOn(page, from, [10, 20, 40].map((step) => ({ x: from.x + step, y: from.y + step / 2 })));
  // (held a moment: let go as it moves, it coasts)
  await nothingFor(200);
  await mouse("mouseReleased", { x: from.x + 40, y: from.y + 20 }, { button: "left", clickCount: 1 });
  await atRest();
  const moved = await inkIn(page, within(one));
  held(`a drag on it moves the page (by ${(moved.x - seen.x).toFixed(1)}, ${(moved.y - seen.y).toFixed(1)} px)`, Math.abs(moved.x - seen.x - 40) < 2 && Math.abs(moved.y - seen.y - 20) < 2);
  await mouse("mouseWheel", middle(one), { deltaX: 0, deltaY: -120 });
  await atRest();
  const larger = await inkIn(page, within(one));
  held(`pressed, the wheel zooms it (${(moved.x1 - moved.x0).toFixed(0)} px wide, then ${(larger.x1 - larger.x0).toFixed(0)})`, larger.x1 - larger.x0 > (moved.x1 - moved.x0) * 1.02 && (await page.evaluate<number>("scrollY")) === 0);
  const key = async (name: string, code: number, modifiers = 0) => {
    for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: name, modifiers, windowsVirtualKeyCode: code });
    await rest(80);
  };
  await page.send("Browser.setPermission", { permission: { name: "clipboard-read" }, setting: "granted" });
  const copies = () => asked.some((a) => /\/editing\/exporting-/.test(a));
  const before = copies();
  await key("c", 67, 2);
  const words = await page.evaluate<string>(`(async () => { for (let i = 0; i < 100; i++) { const text = await navigator.clipboard.readText().catch(() => ""); if (text) return text; await new Promise((go) => setTimeout(go, 50)); } return ""; })()`);
  held(`with nothing selected the Copy key copies the whole (${words})`, words === (await page.evaluate<string>(`document.getElementById("one").get("smiles")`)));
  held("what makes a copy's picture is asked for by that copy, and by nothing looked at before it", !before && copies());
  await page.send("Browser.resetPermissions");
  await key("a", 65, 2);
  const chosen = await inkIn(page, within(one));
  held("Select all selects, and shows it", chosen.sum > larger.sum * 1.05);
  for (const [name, code] of [["Delete", 46], ["n", 78], ["2", 50]] as const) await key(name, code);
  await key("x", 88, 2);
  held("no key changes what was given, no change is told, and its picture is the one it was", await page.evaluate<boolean>(`(async () => { const el = document.getElementById("one"); return el.smiles === (await el.get("smiles")) && (await el.get("svg")) === window.svg && window.told.length === 0; })()`));

  await page.evaluate(`document.activeElement.blur()`);
  await mouse("mouseMoved", { x: 2, y: 2 });
  await atRest();
  const left = await inkIn(page, within(one));
  await mouse("mouseMoved", { x: two.x + 10, y: two.y + 10 });
  await on("two");
  // (longer than the app keeps the picture of a tab left)
  await nothingFor(1500);
  const still = await inkIn(page, within(one));
  held(`another reached into, it shows what it showed: its last frame (ink ${left.sum.toFixed(0)}, then ${still.sum.toFixed(0)})`, near(left, still, 0) && Math.abs(still.sum - left.sum) < 0.001 * left.sum);
  held("one canvas of the graphics' for both", await page.evaluate<boolean>(`[...document.querySelectorAll("${NAME}")].flatMap((el) => [...el.shadowRoot.querySelectorAll("canvas")]).filter((c) => !c.getContext("2d")).length === 1`));
  await mouse("mouseMoved", { x: one.x + 10, y: one.y + 10 });
  await on("one");
  await atRest();
  held("come back to, it is as it was left", near(left, await inkIn(page, within(one)), 0));
}

/**
 * Hydrogen peroxide with places that give its torsion angle by hand: the bond O-O lies along x, from 0 to 1.45; one H stands from its O
 * along y, the other along z, both square to the bond. Seen along the bond the two are a right angle apart: 90 degrees.
 */
const PEROXIDE = "4\n\nH 0 0.96 0\nO 0 0 0\nO 1.45 0 0\nH 1.45 0 0.96\n";
/** Three frames of it, the O-O bond longer in each. */
const STEPS = [1.4, 1.5, 1.6].map((d) => `4\nframe\nH 0 0.96 0\nO 0 0 0\nO ${d} 0 0\nH ${d} 0 0.96\n`).join("");
/** An SD file of twelve molecules in 3D, water with its angle opened a little more in each. */
const twelve = () =>
  Array.from({ length: 12 }, (_, i) => {
    const at = ((100 + i) * Math.PI) / 180;
    const line = (el: string, x: number, y: number, z: number) => [x, y, z].map((v) => v.toFixed(4).padStart(10)).join("") + ` ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`;
    return [`water ${i + 1}`, "  made      3D", "", "  3  2  0  0  0  0  0  0  0  0999 V2000", line("O", 0, 0, 0), line("H", 0.96, 0, 0), line("H", 0.96 * Math.cos(at), 0.96 * Math.sin(at) * 0.8, 0.96 * Math.sin(at) * 0.6), "  1  2  1  0", "  1  3  1  0", "M  END", "$$$$", ""].join("\n");
  }).join("");

/** The torsion angle of four places, in degrees, without its sign: between what is square to the middle bond of each end. */
function torsionOf([a, b, c, d]: number[][]): number {
  const less = (p: number[], q: number[]) => p.map((v, i) => v - q[i]);
  const dot = (p: number[], q: number[]) => p.reduce((sum, v, i) => sum + v * q[i], 0);
  const along = less(c, b);
  const square = (p: number[]) => less(p, along.map((v) => (v * dot(p, along)) / dot(along, along)));
  const [p, q] = [square(less(a, b)), square(less(d, c))];
  return (Math.acos(dot(p, q) / Math.sqrt(dot(p, p) * dot(q, q))) * 180) / Math.PI;
}

/** What is held of molecules in 3D in an element: each on the app's page, seen by itself with no press, turned, gone through, measured; and with `edit` its values set. */
/** `beforeEdit`: called before the first of them is edited, and a menu of one that offers more than looking opened. */
async function inSpace(page: Page, beforeEdit: () => void): Promise<void> {
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2, button: "none" });
  await page.evaluate(`(async () => {
    document.activeElement.blur();
    const more = document.getElementById("more");
    more.replaceChildren();
    scrollTo(0, 0);
    window.told = [];
    for (const [id, src, inside] of [["twelve", "twelve.sdf", ""], ["steps", "steps.xyz", ""], ["peroxide", "peroxide.xyz", ""], ["own", "peroxide.xyz", "<img alt='' width='240' height='180' src='data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA='>"]]) {
      const el = Object.assign(document.createElement("${NAME}"), { id, innerHTML: inside });
      el.setAttribute("src", "/files/" + src);
      el.style.cssText = "width: 400px; height: 260px; margin: 8px";
      for (const name of ["change", "error"]) el.addEventListener(name, (e) => window.told.push([id, name, e.detail]));
      more.append(el);
      await el.ready;
    }
  })()`);
  const has = (id: string, code: string) => page.evaluate<boolean>(`((el, root) => ${code})(document.getElementById("${id}"), document.getElementById("${id}").shadowRoot)`);
  held("before the page is there, a file of molecules in 3D is a quiet empty box, or its author's own picture", await has("twelve", `!root.querySelector(".frame > svg") && root.querySelector(".mark").hidden && !el.empty`));
  for (const id of ["twelve", "steps", "peroxide"]) await until(`"${id}" to be shown in its turn`, () => has(id, `!!root.querySelector(".page.shown")`));
  const boxOf = (id: string) => page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x: x + 4, y: y + 4, width: width - 8, height: height - 8 }))(document.getElementById("${id}").getBoundingClientRect())`);
  const rest = (ms: number) => restIn(page, ms);
  for (const id of ["twelve", "steps", "peroxide"]) {
    const { sum } = await once(async () => inkIn(page, await boxOf(id)), ({ sum }) => sum > 1000);
    held(`"${id}" is seen with no press (ink ${sum.toFixed(0)})`, sum > 1000);
  }
  held("its author's own picture stays till a visitor reaches into it", await has("own", `!root.querySelector(".page.shown") && !!el.querySelector("img")`));
  const mouse = async (type: string, at: { x: number; y: number }, more: object = {}) => {
    await page.send("Input.dispatchMouseEvent", { type, ...at, button: "none", ...more });
    await page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
  };
  const press = async (at: { x: number; y: number }, button = "left", modifiers = 0) => {
    await mouse("mouseMoved", at);
    await clicked(page, at, { button, modifiers });
    await page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
    await rest(350);
  };
  const reach = async (id: string) => {
    const b = await boxOf(id);
    await mouse("mouseMoved", { x: b.x + 6, y: b.y + 6 });
    await until(`the page of "${id}"`, () => has(id, `!!root.querySelector(".page.shown:not([inert])")`));
    await rest(300);
    return b;
  };
  const menu = (id: string) => page.evaluate<string[]>(`[...document.getElementById("${id}").shadowRoot.querySelectorAll(".page [role=menu] button, .page [role=menuitem]")].map((b) => (b.ariaLabel || b.textContent).trim())`);

  const b = await reach("peroxide");
  // (its four atoms as they lie on the screen, H-O-O-H)
  for (const [x, y] of [[165, 114], [176, 136], [216, 136], [227, 114]]) await press({ x: b.x + x, y: b.y + y });
  await press({ x: b.x + 227, y: b.y + 114 }, "right");
  const choose = async (id: string, named: string) => {
    await handsOn(page).pressOn(id, `"${named}"`, `[...root.querySelectorAll(".page [role=menu] button, .page [role=menuitem]")].find((b) => (b.ariaLabel || b.textContent).trim() === "${named}")`);
    await rest(350);
  };
  const offered = await once(() => menu("peroxide"), (rows) => rows.length > 0);
  held(`four atoms pressed in turn, the menu offers what they measure, and nothing to set (${offered.join(" | ")})`, offered.join() === "Measure torsion angle");
  await choose("peroxide", "Measure torsion angle");
  const words = (id: string) => page.evaluate<string>(`document.getElementById("${id}").shadowRoot.querySelector(".page").innerText.replace(/\\n+/g, " | ")`);
  const measured = await once(() => words("peroxide"), (said) => said.includes("90.0°"));
  held(`the torsion angle measured is the one its places give by hand, a right angle (${measured})`, measured.includes("90.0°"));
  const places = async () => (await page.evaluate<string>(`document.getElementById("peroxide").get("sdf")`)).split("\n").slice(4, 8).map((l) => l.trim().split(/ +/).slice(0, 3).map(Number));
  held("nothing given was changed by it, and no change is told", torsionOf(await places()).toFixed(1) === "90.0" && (await page.evaluate<number>("window.told.length")) === 0);
  beforeEdit();
  await page.evaluate(`document.getElementById("peroxide").edit = "on"`);
  await mouse("mouseMoved", { x: 2, y: 2 });
  await reach("peroxide");
  // (its page comes anew to be edited: the atoms are pressed where they then stand)
  await comesToRest(page, async () => pictureIn(page, await boxOf("peroxide")));
  for (const [x, y] of [[165, 114], [176, 136], [216, 136], [227, 114]]) await press({ x: b.x + x, y: b.y + y });
  await press({ x: b.x + 227, y: b.y + 114 }, "right");
  await choose("peroxide", "Set torsion angle…");
  await page.send("Input.insertText", { text: "120" });
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Enter", windowsVirtualKeyCode: 13 });
  const set = await once(places, (now) => Math.abs(torsionOf(now) - 120) < 0.05);
  const apart = (p: number[], q: number[]) => Math.hypot(...p.map((v, i) => v - q[i]));
  held(`with edit it is set, and its atoms go there: ${torsionOf(set).toFixed(2)} degrees, each bond as long as it was (${[apart(set[0], set[1]), apart(set[1], set[2]), apart(set[2], set[3])].map((d) => d.toFixed(3)).join(", ")})`, Math.abs(torsionOf(set) - 120) < 0.05 && [0.96, 1.45, 0.96].every((d, i) => Math.abs(apart(set[i], set[i + 1]) - d) < 0.001));
  held("and that is a change told", await came(() => page.evaluate<boolean>(`window.told.some(([id, name]) => id === "peroxide" && name === "change")`), 10_000));
  await page.evaluate("document.activeElement.blur()");

  const s = await reach("twelve");
  const ink = async (id: string) => inkIn(page, await boxOf(id));
  const same = (p: Ink, q: Ink) => Math.abs(p.sum - q.sum) < 0.002 * q.sum && Math.hypot(p.x - q.x, p.y - q.y) < 0.2;
  /** Its ink with the pointer away from it. */
  const alone = async (id: string) => {
    await mouse("mouseMoved", { x: 2, y: 2 });
    await rest(700);
    return ink(id);
  };
  /** The same once it stays as it is and `is` so, six seconds at the most: on a busy machine a molecule come to is drawn a while after. */
  const settled = async (id: string, is: (seen: Ink) => boolean = () => true) => {
    let [was, seen] = [await alone(id), await ink(id)];
    for (let i = 0; i < 12 && !(same(was, seen) && is(seen)); i++) {
      await rest(500);
      [was, seen] = [seen, await ink(id)];
    }
    return seen;
  };
  const slide = async (from: number, to: number) => {
    await mouse("mouseMoved", { x: s.x + from, y: s.y + 169 });
    await draggedOn(page, { x: s.x + from, y: s.y + 169 }, [1, 2, 3, 4].map((i) => ({ x: s.x + from + ((to - from) * i) / 8, y: s.y + 169 })));
    // (held still a while, it is open yet and goes on with the pointer)
    await nothingFor(700);
    await mouse("mouseMoved", { x: s.x + to, y: s.y + 169 }, { button: "left", buttons: 1 });
    await mouse("mouseReleased", { x: s.x + to, y: s.y + 169 }, { button: "left", clickCount: 1 });
  };
  // (its chip pressed opens as a slider, and stays open; as it is given it shows its first)
  await press({ x: s.x + 170, y: s.y + 168 });
  const first = await settled("twelve");
  await slide(110, 292);
  const last = await settled("twelve", (seen) => !same(first, seen));
  await slide(290, 100);
  const again = await settled("twelve", (seen) => same(first, seen));
  held(`a file of twelve molecules is one stack, gone through on its slider to the last and back (ink ${[first, last, again].map((n) => n.sum.toFixed(0)).join(", ")})`, !same(first, last) && same(first, again));
  await slide(110, 292);
  await page.evaluate("document.activeElement.blur()");
  const left = await settled("twelve", (seen) => same(last, seen));
  await reach("steps");
  await nothingFor(1500);
  const still = await ink("twelve");
  await reach("twelve");
  await mouse("mouseMoved", { x: 2, y: 2 });
  const come = await settled("twelve", (seen) => same(left, seen));
  held(`left for another it shows what it showed, and come back to it is there still (ink ${[left, still, come].map((n) => n.sum.toFixed(0)).join(", ")})`, same(left, still) && same(left, come) && !same(left, first));
  held("a molecule in 3D is given as an SD file, and as no SMILES", await page.evaluate<boolean>(`(async () => { const el = document.getElementById("steps"); const none = await el.get("smiles").catch((e) => e.message); return /SD file/.test(none) && (await el.get("sdf")).includes("$$$$"); })()`));

  // A phone's finger: the site's until a tap, then the page's
  const finger = async (from: number, to: number) => {
    const p = await boxOf("steps");
    const x = p.x + p.width / 2 + 90;
    const touch = (type: string, y?: number) => page.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x, y: p.y + y }] });
    // (as one, or it is a finger held: a tap, and a drag till it is one)
    if (from === to) await Promise.all([touch("touchStart", from), touch("touchEnd")]);
    else {
      const on = Array.from({ length: 8 }, (_, i) => from + ((to - from) * (i + 1)) / 8);
      await Promise.all([touch("touchStart", from), ...on.slice(0, 2).map((y) => touch("touchMove", y))]);
      for (const y of on.slice(2)) await touch("touchMove", y);
      await rest(60);
      await touch("touchEnd");
    }
    await rest(700);
  };
  await page.evaluate(`document.getElementById("steps").scrollIntoView({ block: "center" })`);
  const scroll = () => page.evaluate<number>("scrollY");
  const began = await scroll();
  await finger(200, 100);
  const by = (await once(scroll, (now) => now - began > 20)) - began;
  await finger(220, 220);
  await until("the page of the one tapped", () => has("steps", `!!root.querySelector(".page.shown:not([inert])") && !!root.activeElement`));
  await comesToRest(page, async () => pictureIn(page, await boxOf("steps")));
  const [before, at] = [await scroll(), await ink("steps")];
  await finger(200, 100);
  // (as long as a site scrolled by it took to go: it does not)
  const moved = await once(() => ink("steps"), (moved) => !same(at, moved));
  await nothingFor(700);
  const then = await scroll();
  held(`a finger on it scrolls the site (${by} px); after a tap the site stays (${before}, ${then}) and the page's own view moves (its middle ${at.y.toFixed(1)}, then ${moved.y.toFixed(1)})`, by > 20 && then === before && !same(at, moved));

  await page.evaluate(`(async () => {
    const more = document.getElementById("more");
    more.replaceChildren();
    scrollTo(0, 0);
    for (let i = 0; i < 10; i++) {
      const el = document.createElement("${NAME}");
      el.setAttribute("src", "/files/peroxide.xyz");
      more.append(el);
    }
  })()`);
  await until("ten to be shown, one after the other", () => page.evaluate<boolean>(`[...document.querySelectorAll("#more > ${NAME}")].every((el) => el.shadowRoot.querySelector(".page.shown"))`));
  await rest(300);
  held("ten elements, one canvas of the graphics' among them", await page.evaluate<boolean>(`[...document.querySelectorAll("${NAME}")].flatMap((el) => [...el.shadowRoot.querySelectorAll("canvas")]).filter((c) => !c.getContext("2d")).length === 1`));

  await page.evaluate(`(async () => {
    window.warned = [];
    const { warn } = console;
    console.warn = (...said) => (window.warned.push(said.join(" ")), warn(...said));
    const more = document.getElementById("more");
    more.replaceChildren();
    for (const parts of ["molecules, calculations", "molecules calculations reagents", "drawing"]) {
      const el = document.createElement("${NAME}");
      el.setAttribute("src", "/files/peroxide.xyz");
      el.setAttribute("parts", parts);
      more.append(el);
      await el.ready;
      if (parts !== "drawing") await el.get("sdf");
    }
  })()`);
  const warned = await page.evaluate<string[]>("window.warned");
  held(`a part that is not here is said once, to the console, whatever elements name it (${warned.join(" ")})`, warned.length === 2 && /"calculations" is not here\. It needs a program/.test(warned[0]) && /"reagents" is not here\. There are: drawing, /.test(warned[1]));
  held("where its author leaves molecules out, a file of them is not shown, and that is said", await page.evaluate<boolean>(`document.querySelector("#more > :last-child").shadowRoot.querySelector(".mark").textContent.includes("Supported formats: SMILES, MOL, RXN.")`));
}

/** What is held of an element that may be edited: the app's page in it, worked by the pointer and the keys as a visitor works it. */
async function edited(page: Page): Promise<void> {
  // (the pointer off where it was last pressed: the element would come under it, and be reached into)
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2, button: "none" });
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
  held("any word of `edit` but \"on\" is looking only", await page.evaluate<boolean>(`(() => { const el = document.createElement("${NAME}"); return ["", "off", "yes"].every((word) => { el.setAttribute("edit", word); return el.edit === "off"; }); })()`));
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
  held("the pointer over it brings the app's page, and the structure is had at once", (await page.evaluate<boolean>(`${el}.molfile.includes("M  END")`)));

  const click = async (at: { x: number; y: number }) => {
    await mouse("mouseMoved", at);
    await clicked(page, at);
    await page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
  };
  const key = async (name: string, modifiers = 0) => {
    const code = { key: name, modifiers, windowsVirtualKeyCode: name.toUpperCase().charCodeAt(0) };
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...code, ...(modifiers ? {} : { text: name }) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...code });
  };
  // (ethane lies level in the middle, as the picture had it, its right end half a bond, 9.6 px, from there: a double-click on an atom draws a bond out of it)
  const end = { x: middle.x + 9.6, y: middle.y };
  await mouse("mouseMoved", end);
  // (no frame waited for between them: where one takes long the button would be held, which is no click)
  await clicked(page, end, {}, 2);
  held("a bond is drawn out of an atom by the pointer", await came(() => page.evaluate<boolean>(`${el}.smiles === "CCC"`), 10_000));
  await until("the change to be told", () => page.evaluate<boolean>(`window.told.some(([name, detail]) => name === "change" && detail.structures === 1 && !detail.empty)`));
  await page.evaluate(`${el}.undo()`);
  held("undo takes the bond back, and redo draws it again", await page.evaluate<boolean>(`(() => { const back = ${el}.smiles; ${el}.redo(); return back === "CC" && ${el}.smiles === "CCC"; })()`));
  await click({ x: box.x + 12, y: box.y + 12 });
  await key("z", 2);
  held("the undo key pressed in it takes the bond back", await page.evaluate<boolean>(`${el}.smiles === "CC"`));

  // (at once after a change, which is told a frame later, once the picture is there: on a slow machine any switch comes so; the undo told first, as the two in one frame are no change)
  await page.evaluate(`(async () => {
    await new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)));
    const el = ${el}, root = el.shadowRoot, told = window.told.length;
    window.picturesSeen = [];
    let after = 0;
    const look = () => {
      if (!root.querySelector(".page.shown")) window.picturesSeen.push(root.querySelectorAll(".frame > svg").length);
      if (window.told.slice(told).some(([name]) => name === "change")) after++;
      window.switchedOff = after > 3 && !root.querySelector(".page.shown");
      if (!window.switchedOff) requestAnimationFrame(look);
    };
    window.switchedOff = false;
    el.redo();
    el.edit = "off";
    requestAnimationFrame(look);
  })()`);
  await until("the picture of what was drawn, and the change told", () => page.evaluate<boolean>("window.switchedOff"));
  const seen = await page.evaluate<number[]>("window.picturesSeen");
  held(`switched off as it was changed, one picture is seen in every frame from the page's last on, and none fades into itself (${seen.join(" ")})`, seen.length > 0 && seen.every((n) => n === 1));
  held("switched off it shows the picture of what was drawn, and gives it", (await page.evaluate<string>(`${el}.get("smiles")`)) === "CCC" && (await page.evaluate<number>(`${el}.shadowRoot.querySelectorAll(".frame > svg line").length`)) === 2);
  await page.evaluate(`${el}.edit = "on"`);
  await mouse("mouseMoved", { x: 2, y: 2 });
  await mouse("mouseMoved", middle);
  await until("the page again", () => page.evaluate<boolean>(`!!${el}.shadowRoot.querySelector(".page.shown")`));
  held("switched on again it has the drawing and its undo", await page.evaluate<boolean>(`(() => { const now = ${el}.smiles; ${el}.undo(); return now === "CCC" && ${el}.smiles === "CC"; })()`));
  held("each switch is told, and no error", await page.evaluate<boolean>(`JSON.stringify(window.told.filter(([name]) => name !== "change")) === '[["editchange",{"edit":"off"}],["editchange",{"edit":"on"}]]'`));
  await page.evaluate(`${el}.clear()`);
  held("cleared it is empty, one step to undo", await page.evaluate<boolean>(`(() => { const none = ${el}.smiles; ${el}.undo(); return !none && ${el}.smiles === "CC"; })()`));

  // (changed while the picture waits for its letters, held back here till the change is told)
  await mouse("mouseMoved", { x: 2, y: 2 });
  await page.evaluate(`(async () => {
    const el = Object.assign(document.createElement("${NAME}"), { id: "edited" });
    el.setAttribute("smiles", "CCO");
    el.setAttribute("edit", "on");
    document.getElementById("more").replaceChildren(el);
    await el.ready;
    el.focus();
  })()`);
  await until("the page of a drawing with a letter", () => page.evaluate<boolean>(`!!${el}.shadowRoot.querySelector(".page.shown") && ${el}.smiles === "CCO"`));
  await page.evaluate(`(() => {
    const el = ${el}, fonts = document.fonts, load = fonts.load;
    const told = new Promise((go) => el.addEventListener("change", () => requestAnimationFrame(go), { once: true }));
    fonts.load = async (...of) => { await told; return load.apply(fonts, of); };
    void told.then(() => { delete fonts.load; });
    el.edit = "off";
    el.clear();
  })()`);
  await until("the page put by", () => page.evaluate<boolean>(`!${el}.shadowRoot.querySelector(".page.shown")`));
  held("changed while its picture is yet to come, the picture follows", await came(() => page.evaluate<boolean>(`${el}.empty && !${el}.shadowRoot.querySelector(".frame > svg line")`), 3000));
}

/** What is held of the switch between the picture and the page: the frames at the moment each takes the other's place, with nothing of the element's own drawn over either. */
async function switched(page: Page): Promise<void> {
  const el = 'document.getElementById("reached")';
  // (two device pixels to one, so that half a pixel is told)
  const metrics = (deviceScaleFactor: number) => page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor, mobile: false });
  await metrics(2);
  // (the pointer away before they are there: one put under it is reached into)
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2, button: "none" });
  await page.evaluate(`(async () => {
    document.getElementById("more").replaceChildren();
    scrollTo(0, 0);
    document.activeElement.blur();
    for (const [id, smiles] of [["reached", "OCC(N)C(=O)O"], ["elsewhere", "CC"]]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      el.setAttribute("smiles", smiles);
      el.setAttribute("edit", "on");
      // (apart, so that the hairline of the one with the focus is not in the other's box)
      el.style.margin = "8px";
      document.getElementById("more").append(el);
      await el.ready;
    }
    // the frame at the switch: the page as strong as it will be, at once as it is shown
    const root = ${el}.shadowRoot;
    const over = new CSSStyleSheet();
    over.replaceSync(".page { transition: none !important }");
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, over];
  })()`);
  const frames = (n: number) => page.evaluate(`new Promise((go) => { let n = ${n}; const on = () => (n-- ? requestAnimationFrame(on) : go()); on(); })`);
  await rest(400);
  const box = await page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(${el}.getBoundingClientRect())`);
  const picture = await inkIn(page, box);
  held("an element that may be edited shows its picture alone, with no button on it", await page.evaluate<boolean>(`((root) => !root.querySelector("button, [role=button]") && root.querySelector(".mark").hidden && !root.querySelector(".page.shown") && root.querySelectorAll("svg").length === 1)(${el}.shadowRoot)`));
  await page.evaluate(`(() => {
    const page = ${el}.shadowRoot.querySelector(".page");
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
    ${el}.focus();
  })()`);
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
  held("given the focus by the site, the page has the keys", await page.evaluate<boolean>(`!!${el}.shadowRoot.activeElement?.className.includes("page")`));
  await page.evaluate(`document.getElementById("elsewhere").focus()`);
  await until("the picture again", () => page.evaluate<boolean>(`!${el}.shadowRoot.querySelector(".page.shown")`));
  await frames(3);
  const back = await inkIn(page, box);
  held(`another reached into, the picture given back lies where the page had it (${said(back)})`, off(back, shown) <= 1 && Math.hypot(back.x - shown.x, back.y - shown.y) < 0.5);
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

/** Whose the keys, the wheel and the fingers are: the site's page's, but for the element pressed, tapped or entered, till they are given back. */
async function keysAndFingers(page: Page): Promise<void> {
  await page.evaluate(`(async () => {
    const more = document.getElementById("more");
    more.replaceChildren();
    scrollTo(0, 0);
    for (const [id, smiles] of [["left", "CCO"], ["right", "CCN"]]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      el.setAttribute("parts", "drawing");
      el.setAttribute("smiles", smiles);
      el.setAttribute("edit", "on");
      more.append(el);
      await el.ready;
    }
    more.append(Object.assign(document.createElement("input"), { id: "after" }), Object.assign(document.createElement("p"), { id: "words", textContent: "Words of the site's." }));
    window.stopped = [];
    for (const type of ["keydown", "wheel"]) addEventListener(type, (e) => window.stopped.push([type, e.key ?? "", e.defaultPrevented]));
  })()`);
  const has = (code: string) => page.evaluate<boolean>(`((left, right) => ${code})(document.getElementById("left"), document.getElementById("right"))`);
  const boxOf = (id: string) => page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(document.getElementById("${id}").getBoundingClientRect())`);
  const frames = () => page.evaluate(`new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, ${paced(30)}))))`);
  const corner = async (id: string) => {
    const b = await boxOf(id);
    return { x: b.x + 14, y: b.y + b.height - 14 };
  };
  const mouse = async (type: string, at: { x: number; y: number }, more: object = {}) => {
    await page.send("Input.dispatchMouseEvent", { type, ...at, button: "none", ...more });
    await frames();
  };
  const click = async (at: { x: number; y: number }) => {
    await mouse("mouseMoved", at);
    await clicked(page, at);
    await frames();
  };
  const [CTRL, SHIFT] = [2, 8];
  const VK: Record<string, number> = { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowDown: 40 };
  const key = async (name: string, modifiers = 0) => {
    const code = { key: name, code: name === " " ? "Space" : name, modifiers, windowsVirtualKeyCode: VK[name] ?? name.toUpperCase().charCodeAt(0) };
    const text = name === "Enter" ? "\r" : name.length === 1 && modifiers < 2 ? name : undefined;
    // (what the browser itself does of the key, where nothing on the page keeps it from it: told by name, as keys sent this way have no menu behind them)
    const commands = modifiers === CTRL ? ({ a: ["selectAll"], c: ["copy"] } as Record<string, string[]>)[name] : undefined;
    await Promise.all([page.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...code, ...(text ? { text } : {}), ...(commands ? { commands } : {}) }), page.send("Input.dispatchKeyEvent", { type: "keyUp", ...code })]);
    await frames();
  };
  /** `scrolls`: that the site is to be scrolled by it, which comes a while after; else so long is waited for nothing to come. */
  const wheel = async (at: { x: number; y: number }, modifiers = 0, scrolls = false) => {
    await page.evaluate("window.stopped = []");
    const scrolled = await page.evaluate<number>("scrollY");
    await mouse("mouseWheel", at, { deltaX: 0, deltaY: 60, modifiers });
    if (scrolls) await came(() => page.evaluate<boolean>(`scrollY !== ${scrolled}`), 10_000);
    else await nothingFor(400);
    const now = await page.evaluate<number>("scrollY");
    await page.evaluate("scrollTo(0, 0)");
    await frames();
    return { site: now !== scrolled, taken: await page.evaluate<boolean>(`window.stopped.some(([type, , kept]) => type === "wheel" && kept)`) };
  };
  const shown = (id: string) => until(`the page of "${id}"`, () => has(`!!${id}.shadowRoot.querySelector(".page.shown canvas") && !!${id}.smiles`));
  const keyed = (id: string) => `!!${id}.shadowRoot.querySelector(".page").contains(${id}.shadowRoot.activeElement)`;

  // The wheel and a finger, over an element whose page is drawn and has not the keys
  await mouse("mouseMoved", await corner("left"));
  await shown("left");
  const over = await wheel(await corner("left"), 0, true);
  const pinchOver = await wheel(await corner("left"), CTRL);
  held("the wheel over an element that has not the keys scrolls the site, and Ctrl with it stays the browser's", over.site && !over.taken && !pinchOver.taken);
  const finger = async (type: string, points: { x: number; y: number }[]) => {
    await page.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    await frames();
  };
  const swipe = async (from: { x: number; y: number }, scrolls = false) => {
    // (as one till it is a drag: a finger that stays is one held)
    await Promise.all([finger("touchStart", [from]), ...[1, 2].map((i) => finger("touchMove", [{ x: from.x, y: from.y - 15 * i }]))]);
    for (let i = 3; i <= 8; i++) await finger("touchMove", [{ x: from.x, y: from.y - 15 * i }]);
    await finger("touchEnd", []);
    if (scrolls) await came(() => page.evaluate<boolean>("scrollY > 20"), 10_000);
    else await nothingFor(300);
    const scrolled = (await page.evaluate<number>("scrollY")) > 20;
    await page.evaluate("scrollTo(0, 0)");
    await frames();
    return scrolled;
  };
  const middle = async (id: string) => {
    const b = await boxOf(id);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const before = await page.evaluate<string>(`document.getElementById("left").molfile`);
  held("a finger's drag over it scrolls the site, and leaves the drawing and the keys alone", (await swipe(await middle("left"), true)) && (await has(`!(${keyed("left")})`)) && (await page.evaluate<string>(`document.getElementById("left").molfile`)) === before);
  held("a finger's drag over a picture scrolls the site, and fetches no page for it", (await swipe(await middle("right"), true)) && (await has(`!right.shadowRoot.querySelector(".page.shown")`)));
  const tapped = await corner("left");
  await Promise.all([finger("touchStart", [tapped]), finger("touchEnd", [])]);
  await until("a tap to give it the keys", () => has(keyed("left")));
  held("a tap on it gives it the keys, and a finger's drag is then the page's", !(await swipe(await corner("left"))));

  // Two fingers, and the wheel, with the keys
  const width = () => page.evaluate<number>(`document.getElementById("left").getBoundingClientRect().width * visualViewport.scale`);
  const wide = await width();
  const m = await middle("left");
  await finger("touchStart", [{ x: m.x - 20, y: m.y + 40 }, { x: m.x + 20, y: m.y + 40 }]);
  for (let i = 1; i <= 5; i++) await finger("touchMove", [{ x: m.x - 20 - 6 * i, y: m.y + 40 }, { x: m.x + 20 + 6 * i, y: m.y + 40 }]);
  await finger("touchEnd", []);
  held("two fingers on it leave the site's page as large as it is", (await width()) === wide);
  const inside = await wheel(await corner("left"));
  const pinchIn = await wheel(await corner("left"), CTRL);
  held("the wheel over the element that has the keys is its page's, with Ctrl too", !inside.site && inside.taken && pinchIn.taken);
  const beside = await wheel({ x: 300, y: 600 }, 0);
  const pinchBeside = await wheel({ x: 300, y: 600 }, CTRL);
  held("beside it the wheel is the site's still, with Ctrl too", beside.site && !beside.taken && !pinchBeside.taken);

  // The keys: the element's own, one element's alone, and given back
  await mouse("mouseMoved", await corner("right"));
  await frames();
  held("the pointer over another element leaves the one being worked in its page and its keys", await has(`${keyed("left")} && !right.shadowRoot.querySelector(".page.shown")`));
  await mouse("mouseMoved", await corner("left"));
  await page.evaluate("window.stopped = []");
  await key("a", CTRL);
  await key("Delete");
  held("Select all and Delete are the drawing's: no words of the site's are selected, and the other element keeps its structure", await has(`!left.smiles && getSelection().isCollapsed && (right.smiles ?? "CCN") === "CCN" && !window.stopped.some(([, , kept]) => !kept)`));
  await key("z", CTRL);
  held("undo by the keys is the element's", await has(`left.smiles === "CCO"`));
  await page.evaluate("window.stopped = []");
  await key("s", CTRL);
  held("the save key is left to the site's page", await has(`window.stopped.some(([type, k, kept]) => type === "keydown" && k === "s" && !kept)`));
  await key("a", CTRL);
  await key("Escape");
  held("Escape with something selected lets that go, and the keys stay", await has(`${keyed("left")}`));
  // (as one: so far apart as a slow machine may take them they are two, not one twice)
  await Promise.all([key(" "), key(" ")]);
  await until("Space twice to open the field", () => has(`!!left.shadowRoot.activeElement?.matches("input, textarea")`));
  await key("Escape");
  await until("the keys back on the page as the field is gone", () => has(`left.shadowRoot.activeElement === left.shadowRoot.querySelector(".page")`));
  held("Space twice opens Quick Add's field and scrolls nothing; Escape shuts it, and the keys stay the page's", await has("scrollY === 0"));
  await page.evaluate("window.stopped = []");
  await key("Escape");
  held("Escape with nothing under way gives the keys back, and is not the site's as well", await has(`document.activeElement === left && !left.shadowRoot.activeElement && window.stopped.length === 0`));
  await key("Escape");
  await key("a");
  held("and then every key is the site's", await has(`window.stopped.filter(([type, , kept]) => type === "keydown" && !kept).length === 2 && left.smiles === "CCO"`));

  // What the menus offer there: nothing that is written to a file, made in 3D, put on a slide, run or talked of
  // (a menu may move the view to have room, and it stays there: each on ethane given anew, level in the middle, its right end half a bond from there)
  const anew = async () => {
    await page.evaluate(`(async (left) => { left.value = "CC"; await left.ready; })(document.getElementById("left"))`);
    await mouse("mouseMoved", { x: 2, y: 2 });
    await click(await corner("left"));
    await until("the keys for the menus", () => has(`${keyed("left")} && left.smiles === "CC"`));
  };
  await anew();
  const ethane = await page.evaluate<string>(`document.getElementById("left").molfile`);
  const layerMenu = 'left.shadowRoot.querySelector("[role=menu]")';
  const offered = async (what: string, at: { x: number; y: number }, keys?: () => Promise<void>) => {
    await anew();
    await keys?.();
    await mouse("mouseMoved", at);
    await clicked(page, at, { button: "right" });
    await until(`the menu of ${what}`, () => has(`!!${layerMenu}`));
    const items = await page.evaluate<string[]>(`((left) => [...${layerMenu}.querySelectorAll("button")].map((b) => (b.ariaLabel || b.textContent).trim()))(document.getElementById("left"))`);
    console.log(`the menu of ${what}: ${items.join(" | ")}`);
    held(`the menu of ${what} offers nothing the page has not`, items.length > 0 && !items.some((i) => /3D|Render|Export|Save|Open|Print|Slide|Step|Use as|table|PDF|Run|text column|New text|Conversation/i.test(i)));
    await key("Escape");
    await until("the menu to shut", () => has(`!${layerMenu}`));
    held(`Escape shuts the menu of ${what}, and the keys stay`, await has(keyed("left")));
  };
  await offered("the empty page", await corner("left"));
  const bond = await middle("left");
  const atom = { x: bond.x + 9.6, y: bond.y };
  await offered("a bond", bond);
  await offered("an atom", atom);
  await offered("the selection", atom, () => key("a", CTRL));
  // An Escape in the middle of a gesture ends that alone
  const dragged = async (escape: boolean) => {
    await anew();
    await mouse("mouseMoved", atom);
    await draggedOn(page, atom, [1, 2, 3, 4, 5, 6].map((i) => ({ x: atom.x + 4 * i, y: atom.y + 5 * i })));
    await frames();
    if (escape) await key("Escape");
    await mouse("mouseReleased", { x: atom.x + 24, y: atom.y + 30 }, { button: "left", clickCount: 1 });
    return page.evaluate<string>(`document.getElementById("left").molfile`);
  };
  held("an atom dragged is moved, and Escape in the middle of the drag takes it back, the keys staying", (await dragged(false)) !== ethane && (await dragged(true)) === ethane && (await has(keyed("left"))));
  // (not where the drawing was begun anew by a press a moment ago: on nothing twice in one place, words are to be typed there)
  const empty = await corner("left");
  await click({ x: empty.x + 60, y: empty.y });
  await key("Escape");
  await until("the keys given back", () => has(`document.activeElement === left && !left.shadowRoot.activeElement`));

  // By the keys alone
  await key("Enter");
  await until("Enter to give it the keys", () => has(keyed("left")));
  await key("Tab");
  held("entered by Enter, Tab leaves it for what is after", await has(`document.activeElement === right && !right.shadowRoot.activeElement`));
  held("reached by Tab it says what it is", await page.evaluate<boolean>(`document.getElementById("right").shadowRoot.querySelector(".page").ariaLabel === "C2H7N"`));
  await key("Tab");
  held("Tab goes on past one not entered", await has(`document.activeElement.id === "after"`));
  await key("Tab", SHIFT);
  await key("Enter");
  await shown("right");
  await until("the other to have the keys", () => has(keyed("right")));
  await key("a", CTRL);
  await key("Delete");
  held("the keys in the second are the second's alone", await has(`!right.smiles && left.smiles === "CC"`));
  await key("z", CTRL);
  await key("Escape");
  await key("Escape");
  held("left again by Escape, on the element itself", await has(`document.activeElement === right && !right.shadowRoot.activeElement`));

  // A press outside
  await click(await corner("right"));
  await until("a press to give it the keys", () => has(keyed("right")));
  const words = await boxOf("words");
  await click({ x: words.x + 30, y: words.y + 8 });
  held("a click outside gives the keys back", await has(`document.activeElement === document.body && !right.shadowRoot.activeElement`));
  await page.evaluate("window.stopped = []");
  await key("a", CTRL);
  held("the site's page can be selected still, and the drawing hears nothing of it", (await has(`getSelection().toString().includes("Words of the site's.") && right.smiles === "CCN"`)) && (await has(`!window.stopped.some(([, , kept]) => kept)`)));
  await key("c", CTRL);
  held("nor is its Copy taken", await has(`!window.stopped.some(([, , kept]) => kept) && !getSelection().isCollapsed`));
  await page.evaluate("getSelection().removeAllRanges()");

  // A press on a picture that goes before the button comes up, as one given anew does while it fades: the browser tells of no click then
  await page.evaluate(`document.getElementById("left").shadowRoot.addEventListener("pointerdown", (e) => (window.pressedOn = e.target), { capture: true, once: true })`);
  const on = await middle("left");
  await Promise.all([page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...on, button: "none" }), page.send("Input.dispatchMouseEvent", { type: "mousePressed", ...on, button: "left", clickCount: 1 })]);
  const gone = await page.evaluate<boolean>(`!!pressedOn.closest(".frame > *") && (pressedOn.closest(".frame > *").remove(), true)`);
  await shown("left");
  await mouse("mouseReleased", on, { button: "left", clickCount: 1 });
  held("a press on a picture that is gone before the button comes up gives it the keys all the same", gone && (await came(() => has(keyed("left")), 2000)));
}

/** The clipboard by the keys: what is copied in one element pasted into another as it was drawn, what other programs have of it, and what is brought from elsewhere. */
async function copiedAndPasted(page: Page): Promise<void> {
  // (leave to look at the clipboard for the check alone: the element is tried with it and without)
  const leave = (setting: "granted" | "denied") => page.send("Browser.setPermission", { permission: { name: "clipboard-read" }, setting });
  await leave("denied");
  await page.evaluate(`(async () => {
    const more = document.getElementById("more");
    more.replaceChildren();
    scrollTo(0, 0);
    for (const [id, smiles] of [["from", "OCC"], ["to", ""]]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      el.setAttribute("parts", "drawing");
      el.setAttribute("smiles", smiles);
      el.setAttribute("edit", "on");
      el.setAttribute("parts", "drawing");
      el.style.cssText = "width: 300px; height: 240px";
      more.append(el);
      await el.ready;
    }
  })()`);
  const has = (code: string) => page.evaluate<boolean>(`((from, to) => ${code})(document.getElementById("from"), document.getElementById("to"))`);
  const key = async (name: string, command?: string) => {
    const code = { key: name, code: `Key${name.toUpperCase()}`, modifiers: command ? 2 : 0, windowsVirtualKeyCode: name === "Delete" ? 46 : name.toUpperCase().charCodeAt(0) };
    await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...code, ...(command ? { commands: [command] } : {}) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...code });
  };
  const enter = async (id: string) => {
    const b = await page.evaluate<{ x: number; y: number; height: number }>(`(({ x, y, height }) => ({ x, y, height }))(document.getElementById("${id}").getBoundingClientRect())`);
    const at = { x: b.x + 14, y: b.y + b.height - 14 };
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at, button: "none" });
    await clicked(page, at);
    await until(`the keys in "${id}"`, () => has(`${id}.shadowRoot.activeElement?.className.includes("shown")`));
  };
  // (turned on its side: laid out anew from the SMILES it would lie as every ethanol does)
  const turned = "\n  a drawing\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 O   0  0\n    0.0000    1.5000    0.0000 C   0  0\n    0.0000    3.0000    0.0000 C   0  0\n  1  2  1  0\n  2  3  1  0\nM  END\n";
  // (given as it is reached into, while its page to draw on is still being made: the page holds what was given last)
  await page.evaluate(`(async (el) => { el.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" })); el.value = ${JSON.stringify(turned)}; await el.ready; })(document.getElementById("from"))`);
  await enter("from");
  await key("a", "selectAll");
  // (what the page is told from here on, should the paste not come)
  await page.evaluate(`window.told = []; for (const type of ["copy", "paste", "keydown", "focusin", "blur"]) addEventListener(type, (e) => told.push(type + (e.key ? " " + e.key : "") + (type === "paste" ? " of " + [...e.clipboardData.types].join(", ") + ' "' + e.clipboardData.getData("text/plain").slice(0, 40) + '"' : "") + " at " + Math.round(performance.now())), true)`);
  await key("c", "copy");
  // (its height over its width: a line that stands)
  const stands = (id: string) => page.evaluate<number>(`((lines) => { const at = lines.map((l) => l.trim().split(/ +/)).filter((w) => /^[A-Z][a-z]?$/.test(w[3] ?? "")).map((w) => [+w[0], +w[1]]); const wide = (i) => Math.max(...at.map((a) => a[i])) - Math.min(...at.map((a) => a[i])); return wide(1) / Math.max(wide(0), 1e-3); })((document.getElementById("${id}").molfile ?? "").split("\\n"))`);
  const given = await stands("from");
  held(`what is given while the page to draw on is being made is what it holds (${given.toFixed(1)} times as high as wide)`, given > 100);
  await enter("to");
  await key("v", "paste");
  if (!(await came(() => has(`!!to.smiles`), 60_000)))
    throw new Error(`waited for the paste, which did not happen; the page was told: ${await page.evaluate<string>(`told.join("; ") + (document.hasFocus() ? "" : "; it has not the keys")`)}`);
  const how = await stands("to");
  held(`what is copied in one element is pasted into another as it was drawn, with no leave to read the clipboard (${how.toFixed(1)} times as high as wide)`, how > 100 && (await has(`to.smiles === from.smiles`)));
  await key("z", "undo");
  held("the paste is one step to undo", await has(`!to.smiles`));

  await leave("granted");
  const there = await page.evaluate<{ types: string[]; text: string; record: boolean; own: string }>(`(async () => {
    const [item] = await navigator.clipboard.read();
    const own = item.types.includes("text/html");
    const png = item.types.includes("image/png") ? await (await item.getType("image/png")).text() : "";
    return { types: item.types, text: await (await item.getType("text/plain")).text(), record: png.includes("meno-structure"), own: own ? atob(/base64,([\\w+/=]*)/.exec(await (await item.getType("text/html")).text())?.[1] ?? "") : "" };
  })()`);
  console.log(`on the browser's clipboard: ${there.types.join(", ")}; Meno's record in the PNG as the browser keeps it: ${there.record ? "yes" : "no"}`);
  held(`other programs have its SMILES (${there.text}) and a PNG, and Meno its record`, there.text === (await page.evaluate<string>(`document.getElementById("from").smiles`)) && there.types.includes("image/png") && there.own.includes('"atoms"'));

  // On a page of its own, which knows nothing of the copy but what the browser hands it: the first page's element left, the site opened anew
  const away = await stands("from");
  await leave("denied");
  await goneFrom(page, "location.reload()");
  await until("the page anew", () => page.evaluate<boolean>(`document.readyState === "complete" && !!customElements.get("${NAME}") && !document.getElementById("to")`));
  await page.evaluate(`(async () => {
    const more = document.getElementById("more");
    for (const id of ["from", "to"]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      el.setAttribute("edit", "on");
      el.setAttribute("parts", "drawing");
      el.style.cssText = "width: 300px; height: 240px";
      more.append(el);
      await el.ready;
    }
  })()`);
  await enter("to");
  await key("v", "paste");
  await until("the paste on another page", () => has(`!!to.smiles`));
  held(`pasted on another page it is as it was drawn (${(await stands("to")).toFixed(1)}, ${away.toFixed(1)} times as high as wide)`, (await stands("to")) > 100);
  await key("z", "undo");
  await leave("granted");

  // From elsewhere: a SMILES in words, and a record that holds a picture alone
  await page.evaluate(`navigator.clipboard.writeText("CCCl")`);
  await key("v", "paste");
  await until("a SMILES from elsewhere to be pasted", () => has(`to.smiles === "CCCl" || to.smiles === "ClCC"`));
  held("a SMILES copied elsewhere is pasted as its structure", true);
  await enter("to");
  await key("a", "selectAll");
  await key("x", "cut");
  await until("the cut", () => has(`!to.smiles`));
  await until("what is cut on the clipboard", () => page.evaluate<boolean>(`navigator.clipboard.readText().then((t) => /^(CCCl|ClCC)$/.test(t))`));
  held("Cut takes it off the page and puts it on the clipboard", true);
  await page.evaluate(`navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([JSON.stringify({ format: "meno-structure", version: 1, atoms: [], bonds: [], sheets: [{ name: "a", text: "words", at: { x: 0, y: 0, w: 100, h: 100 } }] })], { type: "text/plain" }) })])`);
  await key("v", "paste");
  const said = await once(() => page.evaluate<string>(`document.getElementById("to").shadowRoot.querySelector(".page").textContent + [...document.getElementById("to").shadowRoot.children].map((c) => c.textContent).join(" ")`), (said) => said.includes("nothing on the clipboard that reads as a drawing"));
  held("what is no drawing is not put on the page, and that is said", (await has(`!to.smiles`)) && said.includes("nothing on the clipboard that reads as a drawing"));

  // Only looked at, on a page that has fetched nothing yet: the key after a click, and the page's own button
  await goneFrom(page, "location.reload()");
  await until("the page anew, to look at", () => page.evaluate<boolean>(`document.readyState === "complete" && !!customElements.get("${NAME}") && !document.getElementById("to")`));
  await page.evaluate(`(async () => {
    const more = document.getElementById("more");
    const button = Object.assign(document.createElement("button"), { id: "press", textContent: "Copy", onclick: () => { window.copied = undefined; void document.getElementById(window.copies).copy().then((v) => (window.copied = v)); } });
    button.style.cssText = "display: block; width: 80px; height: 40px";
    window.copies = "from";
    more.append(button);
    for (const id of ["from", "to"]) {
      const el = Object.assign(document.createElement("${NAME}"), { id });
      if (id === "to") el.setAttribute("edit", "on");
      el.style.cssText = "width: 300px; height: 240px";
      if (id === "from") el.value = ${JSON.stringify(turned)};
      more.append(el);
      await el.ready;
    }
    await navigator.clipboard.writeText("before");
  })()`);
  const click = async (id: string) => {
    const at = await page.evaluate<{ x: number; y: number }>(`((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))(document.getElementById("${id}").getBoundingClientRect())`);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at, button: "none" });
    await clicked(page, at);
  };
  /** What is on the browser's clipboard: its words, how large its picture is, and whether the HTML has Meno's record. */
  const onIt = () =>
    page.evaluate<{ text: string; size: string; record: boolean }>(`(async () => {
      const [item] = await navigator.clipboard.read();
      const of = async (kind) => (item.types.includes(kind) ? item.getType(kind) : new Blob());
      const png = new Uint8Array(await (await of("image/png")).arrayBuffer());
      const html = await (await of("text/html")).text();
      return { text: await (await of("text/plain")).text(), size: String(png.slice(16, 24)), record: atob(/base64,([\\w+/=]*)/.exec(html)?.[1] ?? "").includes('"atoms"') };
    })()`);
  const whole = (c: { text: string; size: string; record: boolean }, smiles: string) => c.text === smiles && c.size !== "" && c.record;
  const fetched = (folder: string) => page.evaluate<number>(`performance.getEntriesByType("resource").filter((r) => r.name.includes("/meno/${folder}/")).length`);
  const smiles = await page.evaluate<string>(`document.getElementById("from").get("smiles")`);
  held("nothing of what copies is fetched before the first copy", (await fetched("copying")) === 0);
  await click("from");
  await key("c", "copy");
  await until("what is only looked at on the clipboard", async () => (await onIt()).text !== "before");
  const looked = await onIt();
  held(`a structure only looked at is copied by the key after a click: its SMILES (${looked.text}), a PNG, and HTML with Meno's record`, whole(looked, smiles));
  held("and nothing is said", await has(`from.shadowRoot.querySelector(".mark").hidden`));
  await page.evaluate(`navigator.clipboard.writeText("before")`);
  await click("press");
  await until("the button's copy", () => page.evaluate<boolean>("window.copied !== undefined"));
  const pressed = await onIt();
  held("copy() from a button's press puts the same there, and says so", (await page.evaluate<boolean>("window.copied === true")) && JSON.stringify(pressed) === JSON.stringify(looked));
  await leave("denied");
  await enter("to");
  await key("v", "paste");
  await until("the paste of what was looked at", () => has(`!!to.smiles`));
  held(`pasted into an element it stands as it was drawn (${(await stands("to")).toFixed(1)} times as high as wide)`, (await stands("to")) > 100);
  await toldNoPaste(page, key);
  await leave("granted");
  await key("a", "selectAll");
  await page.evaluate(`(window.copies = "to", navigator.clipboard.writeText("before"))`);
  await click("press");
  await until("the button's copy of what is worked on", () => page.evaluate<boolean>("window.copied !== undefined"));
  const worked = await onIt();
  held(`copy() of an element being worked in copies what is selected there, its picture as large as the one looked at (${worked.size})`, (await page.evaluate<boolean>("window.copied === true")) && whole(worked, smiles) && worked.size === looked.size);
  console.log(`copy() called by no press, where the browser forbids nothing: ${await page.evaluate<boolean>(`document.getElementById("from").copy()`)}`);
  await page.evaluate(`Object.defineProperty(navigator.clipboard, "write", { value: () => Promise.reject(new DOMException("no press", "NotAllowedError")), configurable: true }), document.execCommand = () => false, 0`);
  held("where the browser lets nothing be put there copy() says false, and is not refused", (await page.evaluate<string>(`document.getElementById("from").copy().then(String, () => "refused")`)) === "false");
  await page.send("Browser.resetPermissions");
}

/** The Paste key where the browser tells of no paste and its clipboard is not to be read, in the element "to" being worked in: what the page's own last copy holds, at the first press; with none, nothing, then or later. */
async function toldNoPaste(page: Page, key: (name: string, command?: string) => Promise<void>): Promise<void> {
  const drawn = () => page.evaluate<string>(`document.getElementById("to").smiles`);
  /** The key pressed, and what is drawn then, once `is` holds of it. */
  const press = async (is: (smiles: string) => boolean) => {
    await key("v", "none");
    return once(drawn, is);
  };
  /** The same where nothing is to come of it. */
  const pressedForNothing = async () => {
    await key("v", "none");
    await nothingFor(800);
    return drawn();
  };
  const emptied = async () => {
    await key("a", "selectAll");
    await key("Delete");
    await until("the page of drawings empty", async () => !(await drawn()));
  };
  const was = await drawn();
  await page.evaluate(`(window.untold = (e) => (e.preventDefault(), e.stopImmediatePropagation()), addEventListener("paste", window.untold, true))`);
  await emptied();
  const first = await press((d) => d === was);
  console.log(`told of no paste, a copy made on the page: ${JSON.stringify([first, await press((d) => !!d && d !== first)])}`);
  held("where the browser tells of no paste, the first press of the key pastes the page's own last copy", first === was);
  await emptied();
  await page.evaluate(`(window.kept = window[Symbol.for("meno.copied")], delete window[Symbol.for("meno.copied")])`);
  const none = [await pressedForNothing(), await pressedForNothing()];
  await page.evaluate(`(window[Symbol.for("meno.copied")] = window.kept, 0)`);
  const after = await press((d) => d === was);
  console.log(`told of no paste, no copy made on the page: ${JSON.stringify(none)}; once there is one: ${after}`);
  held("with no copy made on the page nothing is pasted, and the next press after a copy pastes it", none.every((n) => !n) && after === was);
  await page.evaluate(`removeEventListener("paste", window.untold, true)`);
  await emptied();
  await key("v", "paste");
  await until("the paste told again", async () => (await drawn()) === was);
}

/** A page whose form has elements for fields, and one that is none. */
const FORM_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>A form</title><link rel="icon" href="data:,"></head>
<body><form id="form" action="/form/"><fieldset id="set">
<${NAME} id="drawn" name="compound" smiles="CC" edit="on" style="width: 480px; height: 320px"></${NAME}>
<${NAME} id="untouched" name="untouched" smiles="CCO" edit="on"></${NAME}></fieldset>
<${NAME} id="file" name="file" src="/files/a.rxn" form-value="molfile"></${NAME}>
<${NAME} id="nameless" smiles="CCO"></${NAME}>
<${NAME} id="unread" name="unread" smiles="C1CC"></${NAME}>
<${NAME} id="nothing" name="nothing"></${NAME}></form>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`;

/** The element as a form's field, as a visitor and the site's script work a form: what is sent, reset, disabled, and filled in again by the browser. */
async function inAForm(page: Page, url: string, asked: string[]): Promise<void> {
  const el = 'document.getElementById("drawn")';
  const opened = async () => {
    await until("the form's page", () => page.evaluate<boolean>(`location.pathname === "/form/" && document.readyState === "complete" && !!customElements.get("${NAME}")`));
    // (what the browser fills in again comes once the page is read)
    await page.evaluate(`(async () => {
      await new Promise((go) => setTimeout(go, ${paced(100)}));
      await Promise.all([...document.querySelectorAll("${NAME}")].map((el) => el.ready));
      window.sent = () => Object.fromEntries(new FormData(document.getElementById("form")));
      window.atChange = [];
      document.getElementById("form").addEventListener("change", (e) => window.atChange.push([e.target.id, window.sent().compound]));
    })()`);
  };
  const sent = () => page.evaluate<Record<string, string>>("window.sent()");
  const mouse = async (type: string, at: { x: number; y: number }, more: object = {}) => {
    await page.send("Input.dispatchMouseEvent", { type, ...at, button: "none", ...more });
    await page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
  };
  const over = async (dx = 0) => {
    const at = await page.evaluate<{ x: number; y: number }>(`(({ x, y, width, height }) => ({ x: x + width / 2 + ${dx}, y: y + height / 2 }))(${el}.getBoundingClientRect())`);
    await mouse("mouseMoved", { x: 2, y: 2 });
    await mouse("mouseMoved", at);
    return at;
  };
  const pageShown = () => page.evaluate<boolean>(`!!${el}.shadowRoot.querySelector(".page.shown canvas")`);
  /** A bond drawn out of the right end of the ethane in it. */
  const drawn = async () => {
    await over();
    await until("the app's page in the form", pageShown);
    const end = await over(9.6);
    // (no frame waited for between them: where one takes long the button would be held, which is no click)
    await clicked(page, end, {}, 2);
    await until("the bond, and its form told", () => page.evaluate<boolean>(`window.sent().compound === "CCC" && window.atChange.length > 0`));
  };

  await page.send("Page.navigate", { url: `${url}form/` });
  await opened();
  const first = await sent();
  const file = await shownFrom(readFileSync(join(ROOT, "src/samples/diels-alder.rxn"), "utf8"), {});
  if (file.svg === null) throw new Error(file.why);
  held(`a form is sent the SMILES of each element with a name (${first.compound}, ${first.untouched}), or the molfile where that is asked for`, first.compound === "CC" && first.untouched === (await page.evaluate<string>(`document.getElementById("untouched").get("smiles")`)) && sameAs(first.file.replace(/\r\n/g, "\n"), drawnText(file.drawn, "molfile")).same);
  held(`one with no name is no field, one whose structure was not read sends nothing, one given nothing an empty value (${Object.keys(first).join(", ")})`, Object.keys(first).join() === "compound,untouched,file,nothing" && first.nothing === "");
  await page.evaluate(`${el}.setAttribute("form-value", "molfile")`);
  await until("the molfile as the field's value", async () => (await sent()).compound.includes("M  END"));
  await page.evaluate(`${el}.removeAttribute("form-value")`);
  await until("the SMILES again", async () => (await sent()).compound === "CC");

  await drawn();
  const told = await page.evaluate<string>("JSON.stringify(window.atChange)");
  held(`what is drawn is the field's value by the time the change is told (${told})`, told === '[["drawn","CCC"]]');
  held("a change by the site's script is its value at once", await page.evaluate<boolean>(`(() => { ${el}.clear(); const none = window.sent().compound; const empty = ${el}.empty; ${el}.undo(); return none === "" && empty && window.sent().compound === "CCC" && !${el}.empty; })()`));

  held("a form reset has the value it was given at once", await page.evaluate<boolean>(`(() => { document.getElementById("form").reset(); return window.sent().compound === "CC"; })()`));
  held("and the element shows it again, its picture in the page's place", await page.evaluate<boolean>(`(async () => { await ${el}.ready; return (await ${el}.get("smiles")) === "CC" && !${el}.shadowRoot.querySelector(".page.shown") && ${el}.shadowRoot.querySelectorAll(".frame > svg:not(.leaving) line").length === 1; })()`));
  await drawn();

  await page.evaluate(`document.getElementById("set").disabled = true`);
  await until("the picture in the page's place", async () => !(await pageShown()));
  held("disabled, by its fieldset, it is not sent and shows what was drawn", await page.evaluate<boolean>(`(async () => !("compound" in window.sent()) && !("untouched" in window.sent()) && (await ${el}.get("smiles")) === "CCC")()`));
  const at = await over();
  await clicked(page, at);
  await rest(400);
  for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Delete", windowsVirtualKeyCode: 46 });
  held("reached into, it is looked at alone: a click and the Delete key leave it as it was", await page.evaluate<boolean>(`${el}.get("smiles").then((s) => s === "CCC")`));
  await page.evaluate(`document.getElementById("set").disabled = false`);
  held("enabled again it is sent as it was drawn", (await sent()).compound === "CCC");

  /** Its atoms' places, from the first of them: a file read is put in the middle of the page. */
  const lies = () => page.evaluate<string>(`${el}.get("molfile").then((text) => { const at = text.split("\\n").map((l) => l.trim().split(/ +/)).filter((w) => /^[A-Z][a-z]?$/.test(w[3] ?? "")); return at.map((w) => [0, 1].map((i) => (w[i] - at[0][i]).toFixed(3)).join(" ")).join(", "); })`);
  const before = await lies();
  await goneFrom(page, `location.href = "/"`);
  await until("another page", () => page.evaluate<boolean>(`location.pathname === "/" && document.readyState === "complete"`));
  await goneFrom(page, "history.back()");
  await opened();
  const [again, after] = [(await sent()).compound, await lies()];
  held(`gone back to, the form is filled in again: it has what was drawn (${again}), as it lay (${after})`, again === "CCC" && after === before && after.split(", ").length === 3);
  held("what was not changed is as the page gives it", await page.evaluate<boolean>(`document.getElementById("file").value === "" && window.sent().untouched === "CCO"`));
  await page.evaluate(`document.getElementById("form").reset()`);
  await until("what the page gives", async () => (await sent()).compound === "CC");
  await page.evaluate(`${el}.ready`);
  await page.evaluate(`(() => { ${el}.value = "CCN"; return ${el}.ready; })()`);
  await goneFrom(page, `document.getElementById("form").requestSubmit()`);
  const wanted = () => asked.find((a) => a.startsWith("/form/?"));
  await until("the form to be sent", async () => !!wanted());
  const got = new URL(wanted()!, url).searchParams;
  held(`the site is sent it (compound=${got.get("compound")})`, got.get("compound") === "CCN" || got.get("compound") === "NCC");
  await until("the page the form went to", () => page.evaluate<boolean>(`location.search !== ""`));
  held("of all that was done on this site nothing is kept in the browser's storage", await page.evaluate<boolean>("localStorage.length === 0 && sessionStorage.length === 0"));
}

/** A page with one SMILES in it, which takes the element from the site `files`. */
const smallPage = (files: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>A page</title><link rel="icon" href="data:,"></head>
<body><${NAME} id="smiles" parts="picture" smiles="${ASPIRIN}"></${NAME}><script type="module" src="${files}meno/meno-workspace.js"></script></body></html>`;

/** The picture an element of the page makes of a SMILES, as it is asked for it. */
const pictureMade = (page: Page, smiles: string) => page.evaluate<string>(`(() => { const el = document.createElement("${NAME}"); el.setAttribute("smiles", "${smiles}"); el.setAttribute("parts", "picture"); document.body.append(el); return el.get("svg"); })()`);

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
    mkdirSync(folder, { recursive: true });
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
    writeFileSync(join(out, "files/twelve.sdf"), twelve());
    writeFileSync(join(out, "files/steps.xyz"), STEPS);
    writeFileSync(join(out, "files/peroxide.xyz"), PEROXIDE);
    writeFileSync(join(out, "files/ethane.xyz"), ETHANE);
    const read = await wholeFiles(ROOT, join(out, "files"));
    mkdirSync(join(out, "form"));
    writeFileSync(join(out, "form/index.html"), FORM_PAGE);
    mkdirSync(join(out, "pictures"));
    writeFileSync(join(out, "pictures/index.html"), picturePage(NAME));
    mkdirSync(join(out, "whole"));
    writeFileSync(join(out, "whole/index.html"), comesWholePage(NAME));
    mkdirSync(join(out, "styles"));
    writeFileSync(join(out, "styles/index.html"), stylesPage(NAME));
    for (const [folder, html] of Object.entries({ ...textsPages(NAME), ...workflowPages(NAME), ...slidesPages(NAME), ...cleaningPages(NAME), ...exportingPages(NAME), ...pluginsPages(NAME), ...draggedPages(NAME), ...(await anyPages(ROOT, out, NAME)) })) {
      mkdirSync(join(out, folder));
      writeFileSync(join(out, folder, "index.html"), html);
    }
    const asked: string[] = [];
    const at = await served(out, asked, KEPT);
    server = at.server;
    await withBrowserPage(
      browser,
      "about:blank",
      "true",
      async (opened) => {
        const page = atPace(opened);
        await errorsHeard(page, errors);
        await page.send("Emulation.setCPUThrottlingRate", { rate: given("slow", 1) });
        await page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor: 1, mobile: false });
        // (what goes before one in the whole run, and it asks for: what was fetched before a page was edited, and the picture of a SMILES the page made)
        let looked: readonly string[] = [];
        let own: string | undefined;
        /** Each part by its name, in the order the whole run goes through them on one page and those after it. */
        const parts: Readonly<Record<string, () => Promise<unknown>>> = {
          first: async () => (own = await checked(page, at.url, asked)),
          looked: () => lookedOver(page, asked),
          space: () => inSpace(page, () => (looked = [...asked])),
          left: () => asItIsLeft(page, held),
          files: () => filesHere(page, join(out, "files"), read, held),
          talk: () => talkHere(page, read, asked, held),
          column: () => columnHere(page, read, held),
          steps: () => stepsShown(page, readFileSync(join(out, "files/steps.meno")), read, held),
          edited: () => edited(page),
          switched: () => switched(page),
          beside: () => besideEachOther(page),
          keys: () => keysAndFingers(page),
          pasted: () => copiedAndPasted(page),
          form: () => inAForm(page, at.url, asked),
          parts: () => partsFetched(page, { looked, asked: looked.length ? asked : [] }, built, held),
          picture: async () => {
            const before = asked.length;
            await pictureRead(page, `${at.url}pictures/`, NAME, await made(IN_THE_PICTURE), errors, held);
            readFetched(asked.slice(before), built, held);
          },
          styles: () => stylesOpened(page, `${at.url}styles/`, NAME, held),
          whole: () => comesWhole(page, `${at.url}whole/`, NAME, held),
          fetched: () => textsFetched(page, at.url, NAME, errors, held),
          workflow: () => workflowFetched(page, at.url, NAME, errors, read, held),
          slides: () => slidesFetched(page, at.url, NAME, errors, held),
          cleaning: () => cleaningFetched(page, at.url, NAME, errors, held),
          copied: () => exportingFetched(page, at.url, NAME, errors, held),
          plugins: () => pluginsFetched(page, at.url, NAME, errors, held),
          dragged: () => draggedMeanwhile(page, at.url, NAME, readFileSync(join(out, "files/steps.meno")), read, held),
          any: () => inAnyPage(page, at.url, NAME, errors, held),
          heard: () => heardHere(page, at.url, read, held),
          policy: async () => laidOutAnyway(page, out, own ?? (await pictureMade(page, ASPIRIN)), errors, built),
          built: () => pageFilesHeld(page, { out, url: at.url, name: NAME, built, headers: KEPT, held }),
        };
        const alone = Object.keys(parts).filter((name) => process.argv.slice(2).includes(name));
        if (!alone.length) {
          for (const part of Object.values(parts)) await part();
          return;
        }
        for (const name of alone)
          for (let round = 1, fallen = 0; round <= given("rounds", 1); round++) {
            const before = [failed.length, errors.length];
            // (a page of its own to each, whatever the last left on it, and its files fetched anew)
            await page.send("Network.clearBrowserCache");
            asked.length = 0;
            // (the first opens the page itself, and counts what that asks for)
            if (name !== "first") await page.send("Page.navigate", { url: `${at.url}?${name}-${round}` });
            try {
              if (name !== "first") await until("the page and its elements", () => page.evaluate<boolean>(`location.search === "?${name}-${round}" && document.readyState === "complete" && !!customElements.get("${NAME}")`));
              await parts[name]();
            } catch (e) {
              errors.push(e instanceof Error ? e.message : String(e));
            }
            const said = [...failed.slice(before[0]), ...errors.slice(before[1])];
            if (said.length) fallen++;
            if (alone.length > 1 || given("rounds", 1) > 1) console.log([`${name}, round ${round}: ${said.length ? "fell" : "held"} (${fallen} fallen of ${round})`, ...said].join("\n  "));
          }
      },
      // (a page gone back to is opened again, not kept as it was: the browser then fills its form in)
      [...browserOptions(), "--disable-features=BackForwardCache"],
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
