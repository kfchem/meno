/** What is held of each example of the manual's page on Meno in one's own web page (./examples.ts), by its section and its place there: an example none of these is of, or one of these with no example, is a fault. */
import type { Page } from "../figure/still/browser";
import { CTRL, handsOn, OF_TEXT } from "./hands";
import { rest } from "./pace";
import { came, until } from "./served";

export type Tried = { page: Page; id: string; held: (what: string, holds: boolean, said?: string) => void };

/** The example's element, as code of its page. */
const el = (id: string) => `document.getElementById("${id}")`;
const gives = ({ page, id }: Tried, kind: string) => page.evaluate<string | null>(`${el(id)}.get("${kind}")`);
const isShown = ({ page, id }: Tried) => page.evaluate<boolean>(`!!${el(id)}.shadowRoot.querySelector(".page.shown")`);
const boxOf = ({ page, id }: Tried) => page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x, y, width, height }))(${el(id)}.getBoundingClientRect())`);

/** The element as it is seen now, as a PNG in base64. */
export async function seen(t: Tried): Promise<string> {
  return ((await t.page.send("Page.captureScreenshot", { format: "png", clip: { ...(await boxOf(t)), scale: 1 } })) as { data: string }).data;
}

/** The colour of a pixel of a PNG, `x` and `y` from its corner. */
const colour = ({ page }: Tried, png: string, x: number, y: number) =>
  page.evaluate<string>(`(async () => {
    const img = Object.assign(new Image(), { src: "data:image/png;base64,${png}" });
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
    c.drawImage(img, 0, 0);
    return [...c.getImageData(${x}, ${y}, 1, 1).data.slice(0, 3)].join();
  })()`);

/** All of it chosen and taken away by the keys, and brought back by undo, its page told of both. */
async function edited(t: Tried): Promise<void> {
  const { enter, key } = handsOn(t.page);
  const before = await gives(t, "smiles");
  await t.page.evaluate(`(window.changes = [], ${el(t.id)}.addEventListener("change", (e) => window.changes.push(e.detail.empty)), 1)`);
  await enter(t.id);
  await key("a", OF_TEXT);
  await key("Backspace");
  t.held("what is drawn is taken away by the keys", await came(() => t.page.evaluate<boolean>(`${el(t.id)}.empty`), 5000));
  // (told a frame later: undone within it, nothing would have changed)
  await came(() => t.page.evaluate<boolean>("changes.length === 1"), 5000);
  await key("z", OF_TEXT);
  t.held("undo brings it back", await came(async () => (await gives(t, "smiles")) === before, 5000), String(before));
  t.held("`change` is told of both", await came(() => t.page.evaluate<boolean>(`changes.join() === "true,false"`), 5000), await t.page.evaluate<string>("changes.join()"));
}

/** The words `words` pressed among the example's own buttons. */
async function button({ page }: Tried, words: string): Promise<void> {
  const at = await page.evaluate<{ x: number; y: number }>(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))([...document.querySelectorAll("button")].find((b) => b.textContent === "${words}").getBoundingClientRect())`);
  await handsOn(page).press(at);
}

const picture = async (t: Tried) => t.held("its picture is drawn", await t.page.evaluate<boolean>(`!!${el(t.id)}.shadowRoot.querySelector(".frame > svg")`));
const turnsAndStops = async (t: Tried) => {
  await until("its page", () => isShown(t));
  const first = await seen(t);
  t.held("it turns by itself", await came(async () => (await seen(t)) !== first, 5000));
  const { x, y } = await boxOf(t);
  await handsOn(t.page).press({ x: x + 8, y: y + 8 });
  await rest(1500);
  const stood = await seen(t);
  await rest(700);
  t.held("it stands once it was pressed", (await seen(t)) === stood);
};

export const HELD: Record<string, (t: Tried) => Promise<void>> = {
  "least/1": async (t) => {
    await picture(t);
    t.held("it is aspirin", (await gives(t, "molfile"))?.includes(" 13 13 ") ?? false);
  },
  "given/1": async (t) => {
    await picture(t);
    t.held("it is ethanol", ["CCO", "OCC"].includes((await gives(t, "smiles")) ?? ""), String(await gives(t, "smiles")));
  },
  "given/2": async (t) => {
    await until("the workspace's page", () => isShown(t));
    const smiles = (await gives(t, "smiles")) ?? "";
    t.held("its structures are there: the acid, methanol and the ester", /^[^.>]+\.[^.>]+>>[^.>]+$/.test(smiles), smiles);
    t.held("it is as high as asked", (await boxOf(t)).height === 360);
  },
  "edit/1": edited,
  "look/1": async (t) => {
    await picture(t);
    const ground = await colour(t, await seen(t), 1, 1);
    t.held("the page's colour is seen through it", ground === "220,239,233", ground);
  },
  "molecules/1": turnsAndStops,
  "form/1": async (t) => {
    const sent = () => t.page.evaluate<string>(`JSON.stringify([...new FormData(document.querySelector("form"))])`);
    t.held("a form sends an empty value where nothing is drawn", (await sent()) === '[["product",""]]', await sent());
    await t.page.evaluate(`(async () => { const e = ${el(t.id)}; e.value = "CC(O)c1ccccc1"; await e.ready; })()`);
    const smiles = await gives(t, "smiles");
    t.held("and what is drawn as SMILES", !!smiles && (await sent()) === JSON.stringify([["product", smiles]]), await sent());
    await button(t, "Begin again");
    t.held("its reset takes it away", await came(async () => (await sent()) === '[["product",""]]', 5000));
  },
  "buttons/1": async (t) => {
    await edited(t);
    const { catchFiles, written } = handsOn(t.page);
    await button(t, "Undo");
    t.held("the button undoes nothing more than was done", (await gives(t, "smiles")) !== "");
    await button(t, "Clean up");
    await catchFiles();
    await button(t, "Save");
    t.held("the button saves a workspace's file", await came(() => t.page.evaluate<boolean>("window.wrote.length === 1"), 10_000));
    const [file] = await written();
    t.held("by the name of one", file?.name.endsWith(".meno") ?? false, file?.name);
    await t.page.send("Page.setInterceptFileChooserDialog", { enabled: true });
    let asked = false;
    t.page.on("Page.fileChooserOpened", () => (asked = true));
    await button(t, "Open");
    t.held("the button asks for a file", await came(async () => asked, 5000));
    await t.page.send("Page.setInterceptFileChooserDialog", { enabled: false });
  },
  "buttons/2": async (t) => {
    const { enter, key } = handsOn(t.page);
    const said = () => t.page.evaluate<string>(`document.getElementById("smiles").textContent`);
    const first = await gives(t, "smiles");
    t.held("the SMILES stands beside it", !!first && (await came(async () => (await said()) === first, 5000)), await said());
    await enter(t.id);
    await key("a", OF_TEXT);
    await key("Backspace");
    t.held("the SMILES beside it goes with what is drawn", await came(async () => !(await said()), 5000), await said());
    await key("z", OF_TEXT);
    t.held("and comes back with it", await came(async () => (await said()) === first, 5000), await said());
  },
  "parts/1": async (t) => {
    await edited(t);
    const { catchFiles, key } = handsOn(t.page);
    await catchFiles();
    await key("s", CTRL);
    await rest(1000);
    t.held("without the part `files` its save key saves nothing", await t.page.evaluate<boolean>("window.wrote.length === 0"));
  },
  "beforehand/1": async (t) => {
    await rest(2500);
    t.held("the picture stands till it is pointed at", !(await isShown(t)) && (await t.page.evaluate<boolean>(`document.querySelector("img").naturalWidth > 0`)));
    const { x, y } = await boxOf(t);
    await handsOn(t.page).mouse("mouseMoved", { x: x + 20, y: y + 20 });
    t.held("and then the molecule is there", await came(() => isShown(t), 20_000));
  },
};
