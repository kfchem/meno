/**
 * What is held of files in an element (docs/ARCHITECTURE.md, *Files in any page*): a workspace's file stands whole on its page, come by its
 * address, by the browser's chooser or by a drop; looked at it is as it was given; edited, it is saved by the browser's own means and reads
 * again as what was on the page; and of two elements only the one with the keys answers them. The file is made by the app's own code
 * (./page/whole.ts), and read back by it here.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";
import { WORKSPACE_ELEMENT as NAME } from "../../src/web/workspace/element";
import type { Page } from "../figure/still/browser";
import { CTRL, differs, draggedOn, handsOn, SHIFT } from "./hands";
import { nothingFor, rest } from "./pace";
import { came, until } from "./served";

type Made = { whole(pdf: boolean): Promise<Uint8Array>; read(bytes: Uint8Array): Record<string, unknown> };

/** The app's own code that makes and reads the files, run here, and the files written into `dir`. */
export async function wholeFiles(root: string, dir: string): Promise<Made["read"]> {
  const vite = await createServer({ root, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
  try {
    const { whole, read } = (await vite.ssrLoadModule("/scripts/browser/page/whole.ts")) as Made;
    await vite.ssrLoadModule("/src/test/pluginsInPlace.ts");
    const { withSteps } = (await vite.ssrLoadModule("/scripts/browser/page/steps.ts")) as { withSteps(): Promise<Uint8Array> };
    writeFileSync(join(dir, "steps.meno"), await withSteps());
    writeFileSync(join(dir, "whole.meno"), await whole(false));
    writeFileSync(join(dir, "with-pdf.meno"), await whole(true));
    // (one of an address that does not say what it is)
    writeFileSync(join(dir, "whole"), await whole(false));
    return read;
  } finally {
    await vite.close();
  }
}

export async function filesHere(page: Page, dir: string, read: Made["read"], held: (what: string, holds: boolean) => void): Promise<void> {
  const { has, mouse, press, key, corner, enter, said, pressed, put, catchFiles, written, saved } = handsOn(page);
  const shown = (id: string) => until(`the page of "${id}"`, () => has(id, `!!root.querySelector(".page.shown:not([inert])")`));
  const save = async (id: string, modifiers = CTRL) => {
    await enter(id);
    return saved(id, read, modifiers);
  };
  const given = read(await page.evaluate<string>(`fetch("/files/whole.meno").then((r) => r.arrayBuffer()).then((b) => btoa([...new Uint8Array(b)].map((x) => String.fromCharCode(x)).join("")))`).then((b) => Buffer.from(b, "base64")));
  const told = (what: Record<string, unknown>) => JSON.stringify(what);
  await mouse("mouseMoved", { x: 2, y: 2 });
  await catchFiles();
  await page.evaluate(`(() => {
    window.keysHeard = [];
    addEventListener("keydown", (e) => window.keysHeard.push([e.key, e.defaultPrevented]));
  })()`);

  // ---- by its address
  // (once before: its parts are here then, and its page comes at once; and on a slowed machine: so a first frame drawn at another width is seen)
  await put({ before: { src: "/files/whole.meno" } });
  await until("the first page", () => has("before", `!!root.querySelector(".page.shown")`));
  await page.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  // (where the column of its text stands in each frame its page is seen in)
  await page.evaluate(`(() => {
    const places = (window.columnSeen = new Set());
    const look = () => {
      const root = document.getElementById("looked")?.shadowRoot;
      const column = root?.querySelector(".page.shown") && root.querySelector("[data-column-text]");
      if (!window.columnSeen) return;
      if (column) places.add(Math.round(column.getBoundingClientRect().x - root.host.getBoundingClientRect().x));
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  })()`);
  await put({ looked: { src: "/files/whole.meno" }, unnamed: { src: "/files/whole" } });
  for (const id of ["looked", "unnamed"]) await until(`"${id}" to be shown`, () => has(id, `!!root.querySelector(".page.shown")`));
  held(`a workspace's file given by its address stands on its page, whatever the address is called (${await said("looked")}; ${await said("unnamed")})`, await page.evaluate<boolean>(`[...document.querySelectorAll("#more > ${NAME}")].every((el) => !el.empty && el.shadowRoot.querySelector(".mark").hidden)`));
  await page.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await enter("looked");
  const at = await corner("looked");
  // (over the page, beside the column its text is open in)
  await draggedOn(page, { x: at.x + 4, y: at.y + 110 }, [1, 2, 3, 4, 5, 6].map((i) => ({ x: at.x + 4 + 5 * i, y: at.y + 110 })));
  await mouse("mouseReleased", { x: at.x + 34, y: at.y + 110 }, { button: "left", clickCount: 1 });
  for (const [name, more] of [["a", CTRL], ["Delete", 0], ["Escape", 0]] as const) await key(name, more);
  await enter("looked");
  await page.evaluate("void window.keysHeard.splice(0)");
  await key("s", CTRL);
  await key("o", CTRL);
  await nothingFor(300);
  held("looked at, its save and open keys are the site's, and nothing is written", await page.evaluate<boolean>(`window.wrote.length === 0 && window.keysHeard.filter(([key, taken]) => "so".includes(key) && !taken).length === 2`));
  await page.evaluate(`document.getElementById("looked").setAttribute("edit", "on")`);
  const places = await page.evaluate<number[]>("((seen) => ((window.columnSeen = null), seen))([...window.columnSeen])");
  held(`the column of its text stands from the first frame its page is seen in where it stays (${places.join(", ")} px in)`, places.length === 1);
  const after = await save("looked");
  held(`looked at, dragged over and its keys pressed, it is what was given (differs: ${differs(given, after.holds)}; its text ${given.textShown}, now ${after.holds.textShown})`, told(after.holds) === told(given));
  held(`saved, it is a workspace's file of the name it came by, downloaded where the browser asks nowhere (${after.name}, ${after.by})`, after.name === "whole.meno" && after.by === "download");

  // ---- exported, by the menu of what is selected, written the same way
  await put({ plain: { smiles: "CC", edit: "on" } });
  const plain = await corner("plain");
  await enter("plain");
  await key("a", CTRL);
  await rest(200);
  await press({ x: plain.x + 171.6, y: plain.y + 112 }, "right");
  await pressed("plain", "Export…");
  // (then the card's own button, of the same words)
  await pressed("plain", "Export…", "[aria-labelledby=export-title]");
  await until("the export", () => page.evaluate<boolean>("window.wrote.length > 0"));
  const [exported] = await written();
  held(`a drawing is exported by its menu, as the app writes it (${exported.name}, ${Buffer.from(exported.bytes, "base64").length} bytes), and is what it was`, exported.by === "download" && /\.(mol|sdf|svg|png|pdf)$/.test(exported.name) && Buffer.from(exported.bytes, "base64").length > 100 && (await page.evaluate<boolean>(`document.getElementById("plain").get("smiles").then((s) => s === "CC")`)));

  // ---- by the chooser, and by a drop on one whose page was never there; one of the two has the keys
  await put({ chosen: { smiles: "CC", edit: "on" }, dropped: { smiles: "CO", edit: "on" }, bare: { smiles: "CN", edit: "on", parts: "drawing" } });
  await mouse("mouseMoved", { x: 2, y: 2 });
  await page.send("Page.enable");
  await page.send("Page.setInterceptFileChooserDialog", { enabled: true });
  const choosers: { backendNodeId?: number; mode: string }[] = [];
  page.on("Page.fileChooserOpened", (p) => void choosers.push(p as never));
  await key("o", CTRL);
  await key("s", CTRL);
  await nothingFor(300);
  held("with the keys in no element, none opens or saves", choosers.length === 0 && (await page.evaluate<boolean>("window.wrote.length === 0")));
  await enter("bare");
  await key("o", CTRL);
  await key("s", CTRL);
  await nothingFor(300);
  held("nor does one without the part", choosers.length === 0 && (await page.evaluate<boolean>("window.wrote.length === 0")));
  await enter("chosen");
  await key("o", CTRL);
  await until("the browser's chooser", async () => choosers.length > 0);
  held(`the open key opens the browser's own chooser, once, for several files (${choosers.map((c) => c.mode).join()})`, choosers.length === 1 && choosers[0].mode === "selectMultiple");
  await page.send("DOM.setFileInputFiles", { files: [join(dir, "whole.meno")], backendNodeId: choosers[0].backendNodeId });
  // (its text, its table and its molecule in 3D)
  const stands = async (id: string) => {
    if (await came(() => has(id, `el.get("sdf").then((t) => /notes\\.txt/.test(root.querySelector(".page").textContent) && /Yield/.test(root.querySelector(".page").textContent) && t.includes("$$$$"), () => false)`), 15_000)) return;
    throw new Error(`the file is not on the page of "${id}": ${await said(id)}; ${await page.evaluate<string>(`document.getElementById("${id}").get("sdf").catch(String)`)}`);
  };
  await stands("chosen");
  const chosen = await save("chosen");
  held(`opened by the chooser it stands whole, in place of what was there (${chosen.name}; differs: ${differs(given, chosen.holds)})`, told({ ...chosen.holds, nextId: 0 }) === told({ ...given, nextId: 0 }) && chosen.name === "whole.meno");
  held("and only in the one with the keys", await page.evaluate<boolean>(`(async () => (await document.getElementById("dropped").get("smiles")) === "CO")()`));
  await enter("chosen");
  await key("z", CTRL);
  await until("what was there before it", () => page.evaluate<boolean>(`document.getElementById("chosen").smiles === "CC"`));
  held("the undo key brings back what was there before it", true);
  await key("z", CTRL | SHIFT);
  await stands("chosen");

  const over = await corner("dropped");
  const data = { items: [], files: [join(dir, "whole.meno")], dragOperationsMask: 1 };
  // (as one: a hand that drags goes on telling where it is, and without that a browser drops nothing on what has changed since)
  await Promise.all(["dragEnter", "dragOver", "drop"].map((type) => page.send("Input.dispatchDragEvent", { type, x: over.x + 100, y: over.y + 100, data })));
  await shown("dropped");
  await stands("dropped");
  held("a file dropped on one is not opened by the browser in the site's place", await page.evaluate<boolean>(`document.querySelectorAll("#more > ${NAME}").length === 3`));

  // ---- saved where the browser asks: again to the same file, without asking
  await page.evaluate(`window.showSaveFilePicker = async ({ suggestedName }) => {
    window.asks = (window.asks ?? 0) + 1;
    const parts = [];
    return { name: "mine.meno", getFile: async () => new File(parts, "mine.meno"), createWritable: async () => ({ write: async (b) => void parts.push(b.slice()), close: async () => void window.wrote.push({ name: suggestedName, by: "picker", blob: new Blob(parts.splice(0)) }) }) };
  }`);
  const dropped = await save("dropped");
  held(`dropped, it stands whole (differs: ${differs(given, dropped.holds)})`, told({ ...dropped.holds, nextId: 0 }) === told({ ...given, nextId: 0 }));
  await press({ x: over.x + 20, y: over.y + 20 });
  await page.evaluate(`document.getElementById("dropped").undo()`);
  await page.evaluate(`document.getElementById("dropped").redo()`);
  const again = await save("dropped");
  held(`saved again it is written to the same file, which is asked for once (${await page.evaluate<number>("window.asks")})`, (await page.evaluate<boolean>("window.asks === 1")) && again.by === "picker" && told(again.holds) === told(dropped.holds));

  // ---- by buttons of the site's own, which a visitor with no keyboard has
  await put({ own: { smiles: "CC", edit: "on" }, looking: { smiles: "CN" }, drawn: { smiles: "CO", edit: "on", parts: "drawing" } });
  await mouse("mouseMoved", { x: 2, y: 2 });
  const refused = (code: string) => page.evaluate<string>(`document.getElementById(${code}.then((did) => "did: " + did, (e) => e.message)`);
  held(`one only looked at opens nothing for the site's script, saying so, and saves nothing, as by the key (${await refused('"looking").open()')})`, /only looked at/.test(await refused('"looking").open()')) && (await refused('"looking").save()')) === "did: false" && (await page.evaluate<boolean>("window.wrote.length === 0")));
  await until("a press to be long ago", () => page.evaluate<boolean>("!navigator.userActivation.isActive"));
  held(`asked for with no press, or without the part, it is refused in a sentence and nothing hangs (${await refused('"own").open()')} | ${await refused('"drawn").open()')})`, /presses/.test(await refused('"own").open()')) && /"files"/.test(await refused('"drawn").open()')));
  await page.evaluate(`(() => {
    for (const what of ["open", "save"]) {
      const b = Object.assign(document.createElement("button"), { id: "own-" + what, textContent: what, onclick: () => { window.did = null; void document.getElementById("own")[what]().then((did) => (window.did = did)); } });
      document.getElementById("more").append(b);
    }
  })()`);
  const button = async (what: "open" | "save") => press(await page.evaluate<{ x: number; y: number }>(`(({ x, y }) => ({ x: x + 6, y: y + 6 }))(document.getElementById("own-${what}").getBoundingClientRect())`));
  const did = async (what: boolean) => came(() => page.evaluate<boolean>(`window.did === ${what}`), 15_000);
  /** What the browser's chooser was asked through, once more than before. */
  const asked = async () => {
    const before = choosers.length;
    await button("open");
    await until("the browser's chooser, by the site's button", async () => choosers.length > before);
    // (a person takes their time over it, and the browser meanwhile lets go of what nothing holds: the field the answer comes to stays)
    await page.send("HeapProfiler.collectGarbage");
    return choosers[choosers.length - 1].backendNodeId;
  };
  const { object } = await page.send<{ object: { objectId: string } }>("DOM.resolveNode", { backendNodeId: await asked() });
  await page.send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: 'function () { this.dispatchEvent(new Event("cancel")); }' });
  held("the site's button brings the same chooser; called off, nothing was opened", (await did(false)) && (await page.evaluate<boolean>(`document.getElementById("own").get("smiles").then((s) => s === "CC")`)));
  await page.send("DOM.setFileInputFiles", { files: [join(dir, "whole.meno")], backendNodeId: await asked() });
  await stands("own");
  held("a file chosen, it is told once it is on the page", await did(true));
  await button("save");
  held("and its other button saves it, told once it is written", await did(true));
  const [bySite] = await written();
  const kept = read(Buffer.from(bySite.bytes, "base64"));
  held(`whole, as the key does (${bySite.name}, ${bySite.by}; differs: ${differs(given, kept)})`, told({ ...kept, nextId: 0 }) === told({ ...given, nextId: 0 }));
  held("nothing is kept in the browser's storage", await page.evaluate<boolean>("localStorage.length === 0 && sessionStorage.length === 0"));
  await page.send("Page.setInterceptFileChooserDialog", { enabled: false });
}
