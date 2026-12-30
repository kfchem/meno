/**
 * The element in any author's page (docs/ARCHITECTURE.md, *An element in any author's page*): put there by a library that sets properties, given what it shows
 * before the element's script has come and while it is out of the page, scaled by what is round it, among a site's own styles, taken out
 * for good, and in a browser that gives no WebGL.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";
import type { Page } from "../figure/still/browser";
import { handsOn } from "./hands";
import { nothingFor, rest } from "./pace";
import { came, until } from "./served";

const HEAD = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Any page</title><link rel="icon" href="data:,">';
const SCRIPT = '<script type="module" src="/meno/meno-workspace.js"></script>';

/** What renders a page's parts by properties, with the element among them. */
const RENDERED = `import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
window.rendered = (at, name) => {
  window.failed = [];
  const root = createRoot(at, { onUncaughtError: (e) => window.failed.push(String(e)) });
  return (props) => flushSync(() => root.render(h("div", null, h("p", null, "The site's words"), h(name, { id: "of", ...props }))));
};`;

/** By folder, the pages; and the library's own file, built into `out`. */
export async function anyPages(root: string, out: string, name: string): Promise<Record<string, string>> {
  mkdirSync(join(out, "rendered"));
  // (inside the repository's folder by name alone: its packages are found from there)
  const entry = join(root, "scripts/browser/rendered-entry.js");
  await build({
    configFile: false,
    root,
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "entry", enforce: "pre", resolveId: (id) => (id === entry ? id : null), load: (id) => (id === entry ? RENDERED : null) }],
    build: { outDir: join(out, "rendered"), emptyOutDir: false, reportCompressedSize: false, rolldownOptions: { input: entry, output: { entryFileNames: "rendered.js" } } },
  });
  writeFileSync(join(out, "files/methane.xyz"), "5\n\nC 0 0 0\nH 0.63 0.63 0.63\nH -0.63 -0.63 0.63\nH -0.63 0.63 -0.63\nH 0.63 -0.63 -0.63\n");
  return {
    any: `${HEAD}<style>body { margin: 20px; }</style></head><body><div id="more"></div><script src="/rendered/rendered.js" type="module"></script>${SCRIPT}</body></html>`,
    // (set before the script is there, and the script asked for by the check)
    early: `${HEAD}</head><body><script>const el = document.createElement("${name}"); el.id = "early"; el.value = "CCO"; el.edit = "on"; el.label = "Ethanol"; document.body.append(el);</script></body></html>`,
    // (a browser that gives none: every canvas asked for one says so)
    nocanvas: `${HEAD}<script>window.none = true; const { getContext } = HTMLCanvasElement.prototype; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return window.none && /webgl/.test(kind) ? null : getContext.call(this, kind, ...more); };
window.told = []; addEventListener("error", (e) => e.detail?.said && window.told.push([e.target.id, e.detail.code, e.detail.said]), true);</script></head>
<body>${["solid src=/files/methane.xyz", 'edited edit="on" smiles="CCO"', 'empty edit="on"', 'looked smiles="CCO"'].map((of) => `<${name} style="width: 260px; height: 190px" id=${of}></${name}>`).join("")}${SCRIPT}</body></html>`,
  };
}

/** Every property that comes down from what is round an element, as this browser has them, each set to something of the site's. */
const SITES = `(() => {
  const [over, under] = [document.body.appendChild(document.createElement("div")), document.createElement("div")];
  over.append(under);
  const TRIED = ["rtl", "900", "italic", "small-caps", "0.9", "3px", "2px 2px red", "red", "40px", "uppercase", "vertical-rl", "end", "right", "middle", "none", "hidden", "bevel", "round", "4", "0.5", "1 2", "evenodd", "pre", "break-all", "break-word", "optimizeSpeed", "crispEdges", "pixelated", "stroke", "condensed", "75%", "dark", "linearRGB", "2", "central", "all-small-caps", "ruby", "under", "wait", "isolate", "sub", "monospace", "manual", "all", "square", "collapse", "bottom", '"a" "b"'];
  // (whether it is seen and what the pointer does there come in; a box's own sizes only follow what is round it)
  const LET_IN = /^(visibility|pointer-events|cursor|interactivity|speak|display|width|height|inline-size|block-size)$/;
  const come = {};
  for (const property of getComputedStyle(over)) {
    if (property.startsWith("--") || LET_IN.test(property)) continue;
    const before = getComputedStyle(under).getPropertyValue(property);
    for (const value of TRIED) {
      over.style.cssText = "";
      over.style.setProperty(property, value);
      if (getComputedStyle(under).getPropertyValue(property) === before) continue;
      come[property] = value;
      break;
    }
  }
  over.remove();
  return come;
})()`;

export async function inAnyPage(page: Page, url: string, name: string, errors: string[], held: (what: string, is: boolean) => void): Promise<void> {
  const { mouse, press, key, type, has } = handsOn(page);
  const ev = <V>(code: string) => page.evaluate<V>(code);
  const go = async (folder: string, defined = true) => {
    await mouse("mouseMoved", { x: 999, y: 799 });
    await ev("window.gone = true");
    await page.send("Page.navigate", { url: `${url}${folder}/` });
    await until(`the page ${folder}`, () => ev<boolean>(`!window.gone && location.pathname === "/${folder}/" && document.readyState === "complete" && (!${defined} || !!customElements.get("${name}"))`));
  };
  const el = (id: string) => `document.getElementById("${id}")`;
  /** An element made in `where` (a parent's tag and what is written in it), by id. */
  const make = (id: string, attributes: Record<string, string>, parent = "", css = "display: block; width: 360px; height: 270px") =>
    ev(`(async () => {
      const more = document.getElementById("more");
      more.innerHTML = ${JSON.stringify(parent ? `<div id="round" style="${parent}"></div>` : "")};
      const el = Object.assign(document.createElement("${name}"), { id: "${id}" });
      for (const [name, value] of Object.entries(${JSON.stringify(attributes)})) el.setAttribute(name, value);
      el.style.cssText = ${JSON.stringify(css)};
      (more.firstElementChild ?? more).append(el);
      await el.ready;
    })()`);
  const gives = (id: string) => ev<string | null>(`${el(id)}.get("smiles").catch((e) => "refused: " + e.message)`);
  const shown = (id: string) => until(`the page of "${id}"`, () => has(id, '!!root.querySelector(".page.shown")'));
  const box = (id: string) => ev<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(${el(id)}.getBoundingClientRect())`);
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor: 1, mobile: false });

  /** One part of what is held: one that does not come to its end is said, and the next is begun. */
  const part = (what: string, run: () => Promise<void>) => run().catch((e: unknown) => held(`${what} is gone through to its end: ${String(e).slice(0, 300)}`, false));
  let at: Awaited<ReturnType<typeof box>>;

  await part("a page put together by a library", async () => {
    await go("any");
    const rendered = await ev<{ failed: string[]; words: boolean; gave: (string | null)[] }>(`(async () => {
    const render = window.rendered(document.getElementById("more"), "${name}");
    const gave = [];
    for (const props of [{ smiles: "CCO" }, { smiles: "CCN", label: "An amine", zoom: 2, disabled: true }, { smiles: "", src: "/files/a.rxn" }, { value: "CCCl", name: "of", "form-value": "molfile", formValue: "smiles", drawingStyle: "meno", parts: "picture", ground: "white", turning: "off", edit: "off" }, {}]) {
      render(props);
      await document.getElementById("of")?.ready;
      gave.push(await document.getElementById("of")?.get("smiles").catch((e) => "refused: " + e.message));
    }
    return { failed: window.failed, words: document.getElementById("more").textContent.includes("The site's words"), gave };
  })()`);
    held(`a library that sets properties shows it, changes it and takes away what it gave, the site's own words beside it (${rendered.failed[0] ?? JSON.stringify(rendered.gave)})`, rendered.words && !rendered.failed.length && rendered.gave[0] === "CCO" && rendered.gave[1] === "CCN" && !!rendered.gave[2]?.includes(">>") && rendered.gave[3] === "CCCl" && !rendered.gave[4]);
    const alike = await ev<string[]>(`(() => {
    const el = document.createElement("${name}");
    const all = { smiles: "smiles", src: "src", zoom: "zoom", drawingStyle: "drawing-style", parts: "parts", label: "label", edit: "edit", ground: "ground", turning: "turning", name: "name", formValue: "form-value", disabled: "disabled" };
    return Object.entries(all).filter(([property, attribute]) => {
      el[property] = property === "disabled" ? true : "on";
      const written = el.getAttribute(attribute);
      el[property] = undefined;
      return written !== (property === "disabled" ? "" : "on") || el.hasAttribute(attribute);
    }).map(([property]) => property).concat(el.constructor.observedAttributes.filter((a) => !Object.values(all).includes(a)));
  })()`);
    held(`every attribute is a property too, written and taken away${alike.length ? `, but ${alike.join(", ")}` : ""}`, !alike.length);
    await make("both", { smiles: " ", src: "/files/a.rxn" });
    held("an empty smiles beside a file's address is none given", !!(await gives("both"))?.includes(">>"));
  });

  await part("what is given early, or meanwhile", async () => {
    await go("early", false);
    await ev('import("/meno/meno-workspace.js").then(() => document.getElementById("early").ready)');
    held("what was set as properties before the script was there is taken, and goes on being heard", (await gives("early")) === "CCO" && (await ev<boolean>('(({ edit, label, value }) => edit === "on" && label === "Ethanol" && value === "CCO")(document.getElementById("early")) && document.getElementById("early").getAttribute("edit") === "on"')) && (await ev<string>('(() => { const el = document.getElementById("early"); el.value = "CCN"; return el.get("smiles"); })()')) === "CCN");
    await go("any");
    await make("out", { smiles: "CCO" });
    held("a structure given while it is out of the page is shown once it is back", (await ev<string>(`(async () => { const el = ${el("out")}, at = el.parentNode; el.remove(); el.value = "CCCl"; await new Promise((go) => setTimeout(go, 50)); at.append(el); await el.ready; return el.get("smiles"); })()`)) === "CCCl");
    held("one taken out of the page gives what it holds, a molecule in 3D too", await ev<boolean>(`(async () => {
      const el = Object.assign(document.createElement("${name}"), { src: "/files/methane.xyz", edit: "on" });
      document.getElementById("more").append(el);
      await el.ready;
      el.remove();
      return Promise.race([el.get("sdf").then((sdf) => /M {2}END/.test(sdf)), new Promise((go) => setTimeout(() => go(false), 20000))]);
    })()`));
    const moved: string[] = [];
    for (const [wait, given] of [[-1, "CCCCN"], [0, "CCCCO"], [1, "CCCCF"], [5, "CCCCS"], [20, "CCCCCl"]] as const) {
      const gave = await ev<string>(`(async () => { const el = ${el("out")}, at = el.parentNode; el.value = null; el.setAttribute("smiles", "${given}"); if (${wait} >= 0) await new Promise((go) => setTimeout(go, ${wait})); at.append(el); await el.ready; return el.get("smiles"); })()`);
      if (gave !== given) moved.push(`${given} after ${wait} ms: ${gave}`);
    }
    held(`a structure given just before it is moved is shown where it goes${moved.length ? `, but ${moved.join("; ")}` : ""}`, !moved.length);
    await make("late", { smiles: "CCO", edit: "on" });
    await ev(`${el("late")}.parentNode.append(${el("late")})`);
    await rest(100);
    at = await box("late");
    await press({ x: at.x + 10, y: at.y + 10 });
    await shown("late");
    await ev(`${el("late")}.clear()`);
    await rest(300);
    // (the pointer off it first: moved under it, it is reached into again, which it is to be)
    await mouse("mouseMoved", { x: 999, y: 799 });
    await ev(`${el("late")}.parentNode.append(${el("late")})`);
    const left = () => has("late", 'el.empty && !root.querySelector(".page.shown") && !root.querySelector(".frame > svg :is(text, line)")');
    held("one moved before a visitor reached into it is worked in after, and cleared then and moved, its picture is what it holds", await came(left, 10_000));
    await ev(`${el("late")}.undo()`);
    held("a step taken back after the move is in its picture", await came(async () => (await gives("late")) === "CCO" && (await has("late", '!!root.querySelector(".frame > svg text")')), 10_000));
  });

  // (as one is that nothing scales, and that is as large by itself)
  await part("an element scaled by what is round it", async () => {
    type As = { canvas: number[]; typed: string | null; menu: number[]; letters: string };
    const worked = async (parent: string, css: string): Promise<As> => {
      await mouse("mouseMoved", { x: 999, y: 799 });
      await make("scaled", { smiles: "CCO", edit: "on" }, parent, css);
      const of = await box("scaled");
      await press({ x: of.x + of.width - 8, y: of.y + 8 });
      await shown("scaled");
      await rest(600);
      const canvas = await ev<number[]>(`((of) => [of.x, of.y, of.width, of.height])(${el("scaled")}.shadowRoot.querySelector(".page canvas").getBoundingClientRect())`);
      const oxygen = await ev<{ x: number; y: number }>(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(${el("scaled")}.shadowRoot.querySelector(".frame > svg text").getBoundingClientRect())`);
      await mouse("mouseMoved", oxygen);
      await rest(500);
      await type("N");
      await rest(200);
      // (it is the atom's once the pointer has left that)
      await mouse("mouseMoved", { x: of.x + of.width - 8, y: of.y + 8 });
      await came(async () => (await gives("scaled")) !== "CCO", 3000);
      const typed = await gives("scaled");
      const empty = { x: of.x + 30, y: of.y + 24 };
      await press(empty, "right");
      await until("the menu", () => has("scaled", '!!root.querySelector("[role=menu]")'));
      await rest(600);
      const [x, y, letters] = await ev<[number, number, string]>(`((menu) => { const { x, y, width } = menu.getBoundingClientRect(); return [x, y, ((width / menu.offsetWidth) * parseFloat(getComputedStyle(menu.querySelector("[role=menuitem]")).fontSize)).toFixed(1)]; })(${el("scaled")}.shadowRoot.querySelector("[role=menu]"))`);
      await key("Escape");
      return { canvas: canvas.map((n, i) => n - [of.x, of.y, of.width, of.height][i]), typed, menu: [x - empty.x, y - empty.y], letters };
    };
    for (const [how, parent, by] of [["a transform", "transform: scale(1.5); transform-origin: 0 0", 1.5], ["zoom", "zoom: 1.5", 1.5], ["a transform to less", "transform: scale(0.8); transform-origin: 0 0", 0.8]] as const) {
      // (its picture as large as the other's, too)
      const own = await worked("color: black", `display: block; width: ${360 * by}px; height: ${270 * by}px`);
      const is = await worked(parent, "display: block; width: 360px; height: 270px");
      held(`under ${how} its canvas lies on it, off by ${is.canvas.map((d) => d.toFixed(1)).join(", ")}`, is.canvas.every((d) => Math.abs(d) < 1));
      held(`under ${how} a letter typed goes to the atom the picture has there: ${is.typed}, as unscaled ${own.typed}`, is.typed === "CCN" && own.typed === "CCN");
      held(`under ${how} its menu opens ${is.menu.map((d) => d.toFixed(1)).join(", ")} from the pointer in letters of ${is.letters} px, as unscaled ${own.menu.map((d) => d.toFixed(1)).join(", ")}, ${own.letters} px`, is.menu.every((d, i) => Math.abs(d - own.menu[i]) < 2) && is.letters === own.letters);
    }
    await ev('document.getElementById("round").style.transform = "scale(1.2)"');
    await rest(200);
    const wide = await box("scaled");
    await mouse("mouseMoved", { x: wide.x + 12, y: wide.y + 12 });
    await rest(500);
    held("scaled otherwise while it is worked in, its canvas goes on lying on it", await ev<boolean>(`((el) => { const [a, b] = [el, el.shadowRoot.querySelector(".page canvas")].map((e) => e.getBoundingClientRect()); return Math.abs(a.width - b.width) < 1 && Math.abs(a.x - b.x) < 1; })(${el("scaled")})`));
  });

  await part("an element among a site's styles", async () => {
    const come = await ev<Record<string, string>>(SITES);
    const LOOKED = (id: string, at: string) => `((of) => Object.fromEntries([...getComputedStyle(of)].filter((p) => !p.startsWith("--")).map((p) => [p, getComputedStyle(of).getPropertyValue(p)])))(${el(id)}.${at})`;
    const SIZES = /^(width|height|inline-size|block-size|perspective-origin|transform-origin|(min|max)-.*|inset.*|top|left|right|bottom)$/;
    const PLACES = { "a picture's letters": 'shadowRoot.querySelector(".frame > svg text")', "a picture's lines": 'shadowRoot.querySelector(".frame > svg line")', "the mark": 'shadowRoot.querySelector(".mark")', "the page": 'shadowRoot.querySelector(".page > *")' };
    const css = Object.entries(come).map(([p, v]) => `${p}: ${v}`).join("; ");
    const looks: Record<string, Record<string, string>>[] = [];
    for (const parent of ["color: black", css]) {
      await mouse("mouseMoved", { x: 999, y: 799 });
      await make("styled", { smiles: "C1CC", src: "" }, parent.replace(/"/g, "'"));
      // (its mark told of a fault, then a picture)
      await ev(`(async () => { const el = ${el("styled")}; el.setAttribute("smiles", "CCO"); await el.ready; })()`);
      await rest(400);
      const pictured = Object.entries(PLACES).slice(0, 3);
      const page = Object.entries(PLACES).slice(3);
      const read = async (places: [string, string][]) => Object.fromEntries(await Promise.all(places.map(async ([what, where]) => [what, await ev<Record<string, string>>(LOOKED("styled", where))])));
      const before = await read(pictured);
      await ev(`${el("styled")}.scrollIntoView()`);
      const of = await box("styled");
      await press({ x: of.x + 10, y: of.y + 10 });
      await shown("styled");
      looks.push({ ...before, ...(await read(page)) });
    }
    held(`the browser has ${Object.keys(come).length} properties that come down, the direction and the weight among them`, Object.keys(come).length > 40 && "direction" in come && "font-weight" in come);
    for (const what of Object.keys(PLACES)) {
      const other = Object.keys(looks[0][what]).filter((p) => !SIZES.test(p) && looks[0][what][p] !== looks[1][what][p]);
      held(`none of them comes down to ${what}${other.length ? `, but ${other.slice(0, 8).map((p) => `${p} (${looks[1][what][p]})`).join(", ")}` : ""}`, !other.length && Object.keys(looks[0][what]).length > 0);
    }
    await make("styled", { smiles: "CCO" }, "visibility: hidden; cursor: wait");
    held("a picture's own paint stays its own", await has("styled", 'getComputedStyle(root.querySelector(".frame > svg")).fill === "none" && getComputedStyle(root.querySelector(".frame > svg line")).stroke === "rgb(20, 20, 20)"'));
    held("one in what the site hides is hidden, and has the site's pointer", await has("styled", '((css) => css.visibility === "hidden" && css.cursor === "wait")(getComputedStyle(root.querySelector(".frame > svg text")))'));
  });

  await part("elements taken out for good", async () => {
    await ev(`document.getElementById("more").replaceChildren(); window.refs = []`);
    const made = async (attributes: Record<string, string>, work: () => Promise<unknown>) => {
      await make("kept", attributes);
      if (attributes.src || attributes.edit) {
        const { x, y } = await box("kept");
        await press({ x: x + 10, y: y + 10 });
        await shown("kept");
      }
      await work();
      await mouse("mouseMoved", { x: 999, y: 799 });
      await ev(`(() => { const el = ${el("kept")}; window.refs.push([${JSON.stringify(Object.keys(attributes).join(" and "))}, new WeakRef(el)]); el.remove(); })()`);
      await rest(400);
    };
    const nothing = async () => undefined;
    await made({ smiles: "CCO" }, nothing);
    await made({ smiles: "CCO" }, async () => {
      const { x, y } = await box("kept");
      await press({ x: x + 10, y: y + 10 });
      await shown("kept");
  });
  await made({ smiles: "CCO", edit: "on" }, async () => {
    await key("a", 2);
    await key("Delete");
    await rest(300);
  });
  await made({ src: "/files/methane.xyz" }, nothing);
  // (an element of its own is in front since: the last one drawn is no longer)
  await make("other", { smiles: "CCN", edit: "on" });
  at = await box("other");
  await press({ x: at.x + 10, y: at.y + 10 });
  await shown("other");
  await rest(1500);
  const still = async () => {
    await page.send("HeapProfiler.collectGarbage");
    await rest(200);
    return ev<string[]>("window.refs.flatMap(([what, ref]) => (ref.deref() ? [what] : []))");
  };
  let kept = await still();
  await came(async () => !(kept = await still()).length, 8000);
  held(`elements taken out of the page are freed, looked at, edited and in 3D${kept.length ? `, but those with ${kept.join("; ")}` : ""}`, !kept.length);
  });

  await part("elements put back after a while", async () => {
    await make("back", { smiles: "CCO", edit: "on" });
    at = await box("back");
    await press({ x: at.x + 10, y: at.y + 10 });
    await shown("back");
    await ev(`${el("back")}.clear()`);
    await rest(200);
    await ev(`(() => { window.back = ${el("back")}; window.back.remove(); })()`);
    await nothingFor(1500);
    await ev('document.getElementById("more").append(window.back)');
    await rest(200);
    await press({ x: at.x + 10, y: at.y + 10 });
    await shown("back");
    await key("z", 2);
    await until("its last step taken back by the key", async () => (await gives("back")) === "CCO");
    held("put back after a while it has its drawing and its undo, and is worked in as before", true);
    await make("space", { src: "/files/methane.xyz" });
    await shown("space");
    at = await box("space");
    const middle = { x: at.x + at.width / 2, y: at.y + at.height / 2 };
    const seen = async () => (await page.send<{ data: string }>("Page.captureScreenshot", { format: "png", clip: { ...at, scale: 1 } })).data;
    // (the same twice, further apart than a frame of it is kept while its canvas comes or goes: that one's edges are a little otherwise)
    const settled = async () => {
      let now = await seen();
      for (let i = 0; i < 8; i++) {
        await nothingFor(1500);
        const next = await seen();
        if (next === now) break;
        now = next;
      }
      return now;
    };
    const come = await settled();
    await mouse("mouseMoved", { x: at.x + 6, y: at.y + 6 });
    await press({ x: at.x + 6, y: at.y + 6 });
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", ...middle, deltaX: 0, deltaY: -240 });
    await mouse("mouseMoved", { x: 999, y: 799 });
    await ev("document.activeElement.blur()");
    const before = await settled();
    await ev(`(() => { window.space = ${el("space")}; window.space.remove(); })()`);
    await nothingFor(1500);
    await ev('document.getElementById("more").append(window.space)');
    await shown("space");
    held("a molecule in 3D put back is seen as it was left", before !== come && (await settled()) === before);
  });

  await part("a browser that gives no WebGL", async () => {
    const heard = errors.length;
    await go("nocanvas");
    await ev(`Promise.all([...document.querySelectorAll("${name}")].map((e) => e.ready))`);
    const mark = (id: string) => has(id, '((mark) => !mark.hidden && !!mark.textContent.slice(1) && mark.getAttribute("aria-label") === mark.textContent.slice(1))(root.querySelector(".mark"))');
    const told = (id: string) => ev<number>(`window.told.filter(([of, code, said]) => of === "${id}" && code === "part" && said).length`);
    held("with no WebGL a molecule in 3D is said not to be shown, by the mark and by an error", (await came(() => mark("solid"), 15_000)) && (await told("solid")) === 1);
    for (const id of ["edited", "empty"]) {
      const { x, y } = await box(id);
      await press({ x: x + 100, y: y + 100 });
      held(`and so is that the one "${id}" cannot be edited`, (await came(() => mark(id), 15_000)) && (await told(id)) >= 1);
    }
    at = await box("looked");
    await mouse("mouseMoved", { x: at.x + 100, y: at.y + 90 });
    await nothingFor(1500);
    held("a structure only looked at stays its picture, and nothing is said", !(await mark("looked")) && !(await told("looked")) && (await has("looked", '!!root.querySelector(".frame > svg")')) && (await has("edited", '!!root.querySelector(".frame > svg")')));
    await ev("window.none = false");
    at = await box("edited");
    await press({ x: at.x + 100, y: at.y + 100 });
    held("pressed again once there is a canvas it is edited, and the mark is gone", (await came(() => has("edited", '!!root.querySelector(".page.shown")'), 20_000)) && !(await mark("edited")));
    // (what failed is said to the console too: what was tried here, and no error of the element's)
    errors.push(...errors.splice(heard).filter((e) => !/WebGL|canvas stopped working/i.test(e)));
  });
}
