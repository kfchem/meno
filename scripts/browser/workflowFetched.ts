/**
 * What draws a workflow on an element's page, before it is there (src/ui/features/Workspace/parts/workflow; docs/ARCHITECTURE.md, *A part
 * fetched when it is needed*): a wire pulled out of a selection's port meanwhile is kept, said once by the page's mark where the part cannot
 * be had, and done once as it comes; and a file that holds a set is shown only once the part is there, its set drawn from the first frame seen.
 */
import type { Page } from "../figure/still/browser";
import { heldBack } from "./rowsPressed";
import { came, until } from "./served";

const el = 'document.getElementById("flow")';
const root = `${el}.shadowRoot`;
const SHOWN = `${root}?.querySelector(".page.shown")`;
/** The set of the file given, a table: its body on the page. */
const TABLE = `[...(${root}?.querySelectorAll("*") ?? [])].some((e) => e.childElementCount === 0 && e.textContent === "Yield")`;
/** Quick Add, open where a wire was let go on empty page. */
const QUICK_ADD = `!!${root}.querySelector("[data-place=quick-add]")`;

/** By folder, the page of a drawing edited, and that of a file with a set in it. */
export const workflowPages = (name: string): Record<string, string> =>
  Object.fromEntries(
    Object.entries({ flow: 'edit="on" smiles="CCO"', "flow-given": 'src="/files/whole.meno"' }).map(([folder, attributes]) => [
      folder,
      `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Workflow</title><link rel="icon" href="data:,"></head>
<body><${name} id="flow" ${attributes} style="width: 940px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`,
    ]),
  );

export async function workflowFetched(page: Page, url: string, name: string, errors: string[], read: (file: Uint8Array) => Record<string, unknown>, held: (what: string, is: boolean) => void): Promise<void> {
  const { asked, end } = await heldBack(page, "workflow");
  const go = async (folder: string, from = url) => {
    await page.send("Page.navigate", { url: `${from}${folder}/` });
    await until(`the page "${folder}"`, () => page.evaluate<boolean>(`location.pathname === "/${folder}/" && document.readyState === "complete" && !!customElements.get("${name}")`));
    // (at each frame drawn, whether the page is seen, and its set with it)
    await page.evaluate(`(() => { const seen = (window.seen = []); (function look() { seen.push([!!${SHOWN}, ${TABLE}]); requestAnimationFrame(look); })(); })()`);
  };
  const said = () => page.evaluate<string>(`${root}.textContent`).then((words) => words.split("could not be loaded").length - 1);
  const mouse = (type: string, x: number, y: number, held = false) => page.send("Input.dispatchMouseEvent", { type, x, y, button: held ? "left" : "none", buttons: held ? 1 : 0, clickCount: type === "mouseMoved" ? 0 : 1 });
  const key = async (key: string, modifiers: number) => {
    for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key, code: `Key${key.toUpperCase()}`, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), modifiers });
  };

  const enter = async (key: string) => {
    for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: 27 });
  };
  /** The frames of the page's sets, as the file the element saves has them. */
  const sets = async () => {
    const bytes = await page.evaluate<string>(`(async () => {
      let whole = new Blob([]);
      window.showSaveFilePicker = async () => ({ name: "mine.meno", getFile: async () => new File([whole], "mine.meno"), createWritable: async () => { const parts = []; return { write: async (b) => void parts.push(b.slice()), close: async () => void (window.written = new Blob(parts)) }; } });
      await ${el}.save();
      return btoa([...new Uint8Array(await window.written.arrayBuffer())].map((b) => String.fromCharCode(b)).join(""));
    })()`);
    return ((read(Buffer.from(bytes, "base64")).sets ?? []) as { x0: number; y0: number; x1: number; y1: number }[]).map((b) => [b.x0, b.y0, b.x1, b.y1].map((v) => v.toFixed(2)).join(","));
  };

  await go("flow");
  await page.evaluate(`${el}.ready`);
  const box = await page.evaluate<{ x: number; y: number; w: number; h: number }>(`((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height }))(${el}.getBoundingClientRect())`);
  await mouse("mouseMoved", box.x + 90, box.y + 70);
  await mouse("mousePressed", box.x + 90, box.y + 70, true);
  await mouse("mouseReleased", box.x + 90, box.y + 70, true);
  await until("the keys on the page", () => page.evaluate<boolean>(`!!${root}.activeElement?.className.includes("shown")`));
  await key("a", process.platform === "darwin" ? 4 : 2);
  const before = asked.length;
  // (the port, found as a hand finds it: by the pointer over it, from the page's right edge inwards along the drawing's middle)
  const cursor = () => page.evaluate<string>(`((c) => (c.dataset.cursor ?? "") + c.style.cursor)(${root}.querySelector("canvas"))`);
  const y = box.y + box.h / 2;
  let port: { x: number; y: number } | null = null;
  await came(async () => {
    for (const dy of [0, -8, 8, -16, 16]) {
      await mouse("mouseMoved", box.x + box.w - 30, y + dy);
      const rest = await cursor();
      for (let x = box.x + box.w - 30; !port && x > box.x + box.w / 2; x -= 5) {
        await mouse("mouseMoved", x, y + dy);
        if ((await cursor()) !== rest) port = { x, y: y + dy };
      }
      if (port) break;
    }
    return !!port;
  }, 20_000);
  const at = port as { x: number; y: number } | null;
  held(`a page with no workflow asks for nothing that draws one (${before}), and has the port that makes a selection an input (${at ? `${Math.round(at.x - box.x - box.w / 2)} px right of its middle` : "not found"})`, !!at && before === 0);
  if (!at) return end();
  await came(async () => asked.length > 0, 5_000);
  held(`the pointer on it asks for what draws a workflow, once (${asked.length})`, asked.length === 1);
  const pull = async () => {
    await mouse("mouseMoved", at.x, at.y);
    await mouse("mousePressed", at.x, at.y, true);
    for (const by of [20, 60, 120]) await mouse("mouseMoved", at.x + by, at.y + 90, true);
    await mouse("mouseReleased", at.x + 120, at.y + 90, true);
  };
  await pull();
  await page.send("Fetch.fulfillRequest", { requestId: asked[0], responseCode: 404 });
  held("the part refused is said by the page's mark, once, and no wire is drawn", (await came(async () => (await said()) === 1, 10_000)) && !(await page.evaluate<boolean>(QUICK_ADD)));
  await pull();
  held("the next pull asks for it anew, and waits", (await came(async () => asked.length === 2, 10_000)) && !(await came(() => page.evaluate<boolean>(QUICK_ADD), 500)));
  // (pressed once more, as nothing was seen of the first)
  await pull();
  await page.send("Fetch.continueRequest", { requestId: asked[1] });
  held("the wire is let go where it was as the part comes, the pull not made again: Quick Add is there", await came(() => page.evaluate<boolean>(QUICK_ADD), 20_000));
  await enter("Escape");
  await until("Quick Add shut", async () => !(await page.evaluate<boolean>(QUICK_ADD)));
  const made = await sets();
  // (what a press let go fits, it finds fitted)
  await mouse("mousePressed", box.x + 60, box.y + 50, true);
  await mouse("mouseReleased", box.x + 60, box.y + 50, true);
  await page.evaluate("new Promise((r) => setTimeout(r, 300))");
  const after = await sets();
  held(`the port pressed twice while the part was awaited made one set (${made.length}), its frame fitted already (${after.join(" ")})`, made.length === 1 && String(after) === String(made));
  await page.evaluate(`${el}.undo()`);
  const [none, still] = [await sets(), await page.evaluate<string | null>(`${el}.smiles`)];
  held(`one undo takes it away, and nothing else (${none.length} sets, ${still})`, none.length === 0 && still === "CCO");

  const had = asked.length;
  // (by the same server's other name: a browser may keep the files of a page it was just on, and ask for none again)
  await go("flow-given", url.replace("127.0.0.1", "localhost"));
  await page.evaluate(`${el}.scrollIntoView()`);
  held("a file that holds a set asks for the part", await came(async () => asked.length === had + 1, 20_000));
  held("and is not shown till it is there", !(await came(() => page.evaluate<boolean>(`!!${SHOWN}`), 1_500)));
  await page.send("Fetch.continueRequest", { requestId: asked[had] });
  await until("the file shown", () => page.evaluate<boolean>(`!!${SHOWN}`));
  await page.evaluate("new Promise((r) => setTimeout(r, 500))");
  const seen = (await page.evaluate<[boolean, boolean][]>("window.seen")).filter(([is]) => is);
  held(`it is shown with its set from the first frame (${seen.filter(([, set]) => !set).length} of ${seen.length} frames without)`, seen.length > 0 && seen.every(([, set]) => set));
  await end();
  // (the browser says in its console what was not there: that is what is tried here)
  errors.splice(0, errors.length, ...errors.filter((e) => !/404|workflow-/.test(e)));
}
