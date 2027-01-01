/**
 * Texts and their column on an element's page before their part is there (src/ui/features/Workspace/parts/column; docs/ARCHITECTURE.md,
 * *A part fetched when it is needed*): a new text asked for is kept, said once by the page's mark where the part cannot be had, and made
 * once as it comes, the column put in shut and opening on it; and a file that holds a text is shown only once the part is there, its column open and
 * as wide as it stays from the first frame seen.
 */
import type { Page } from "../figure/still/browser";
import { heldBack, rowsPressed } from "./rowsPressed";
import { came, until } from "./served";

const ROW = "New text file";
const el = 'document.getElementById("texts")';
const root = `${el}.shadowRoot`;
const COLUMN = `${root}?.querySelector("aside[aria-label=Texts]")`;
const SHOWN = `${root}?.querySelector(".page.shown")`;

/** By folder, the page of a drawing edited, and that of a file with a text in it. */
export const textsPages = (name: string): Record<string, string> =>
  Object.fromEntries(
    Object.entries({ texts: 'edit="on" smiles="CCO"', "texts-given": 'src="/files/whole.meno"' }).map(([folder, attributes]) => [
      folder,
      `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Texts</title><link rel="icon" href="data:,"></head>
<body><${name} id="texts" ${attributes} style="width: 940px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`,
    ]),
  );

export async function textsFetched(page: Page, url: string, name: string, errors: string[], held: (what: string, is: boolean) => void): Promise<void> {
  const { asked, end } = await heldBack(page, "column");
  const go = async (folder: string, from = url) => {
    await page.send("Page.navigate", { url: `${from}${folder}/` });
    await until(`the page "${folder}"`, () => page.evaluate<boolean>(`location.pathname === "/${folder}/" && document.readyState === "complete" && !!customElements.get("${name}")`));
    // (how wide the column stands at each frame drawn, and whether the page is seen)
    await page.evaluate(`(() => { const seen = (window.seen = []); (function look() { seen.push([!!${SHOWN}, ${COLUMN}?.parentElement.getBoundingClientRect().width ?? 0]); requestAnimationFrame(look); })(); })()`);
  };
  const seen = () => page.evaluate<[boolean, number][]>("window.seen");
  const wide = () => page.evaluate<number>(`${COLUMN}?.parentElement.getBoundingClientRect().width ?? 0`);
  const stood = async () => {
    let was = -1;
    return came(async () => {
      const now = await wide();
      const still = now > 0 && now === was;
      was = now;
      return still;
    }, 20_000);
  };
  const said = () => page.evaluate<string>(`${root}.textContent`).then((words) => words.split("could not be loaded").length - 1);

  await go("texts");
  await page.evaluate(`${el}.ready`);
  // (how wide the column is as it is put in, before a frame of it)
  await page.evaluate(`(() => { window.putIn = null; new MutationObserver(() => { window.putIn ??= ${COLUMN}?.parentElement.style.width ?? null; }).observe(${root}, { childList: true, subtree: true }); })()`);
  const { click, menu, press } = rowsPressed(page, root);
  const free = await page.evaluate<{ x: number; y: number }>(`((b) => ({ x: b.x + 90, y: b.y + 70 }))(${el}.getBoundingClientRect())`);
  await click(free);
  await until("the keys on the page", () => page.evaluate<boolean>(`!!${root}.activeElement?.className.includes("shown")`));
  const before = asked.length;
  await menu(free, ROW);
  held(`nothing asked for the texts' part before the menu that offers one opened, and the menu asks once (${before}, ${asked.length})`, before === 0 && asked.length === 1);
  await press(ROW);
  await page.send("Fetch.fulfillRequest", { requestId: asked[0], responseCode: 404 });
  held("the texts' part refused is said by the page's mark, once, and no column opens", (await came(async () => (await said()) === 1, 10_000)) && (await wide()) === 0);
  await menu(free, ROW);
  await press(ROW);
  held("the next press asks for it anew, and waits", (await came(async () => asked.length === 2, 10_000)) && !(await came(async () => (await wide()) > 0, 500)));
  await page.send("Fetch.continueRequest", { requestId: asked[1] });
  held("the text is made once it has come, the press not made again", await stood());
  const tabs = await page.evaluate<number>(`${COLUMN}.querySelectorAll("[role=tab]").length`);
  held(`once: one text in the column (${tabs})`, tabs === 1);
  const widths = (await seen()).map(([, w]) => w).filter((w) => w > 0);
  const full = await wide();
  const putIn = await page.evaluate<string | null>("window.putIn");
  // (how many frames of it are seen is not held: the first text drawn in a column holds the page a while, whenever its part came)
  held(`the column is put in shut, and opens from there (put in ${putIn} wide; seen ${[...new Set(widths.map((w) => w.toFixed(0)))].join(", ")} px)`, putIn === "0px" && full > 100 && widths.every((w, i) => i === 0 || w >= widths[i - 1]));

  const had = asked.length;
  // (by the same server's other name: a browser may keep the files of a page it was just on, and ask for none again)
  await go("texts-given", url.replace("127.0.0.1", "localhost"));
  await page.evaluate(`${el}.scrollIntoView()`);
  held("a file that holds a text asks for the part", await came(async () => asked.length === had + 1, 20_000));
  held("and is not shown till it is there", !(await came(() => page.evaluate<boolean>(`!!${SHOWN}`), 1_500)));
  await page.send("Fetch.continueRequest", { requestId: asked[had] });
  await until("the file shown", () => page.evaluate<boolean>(`!!${SHOWN}`));
  await stood();
  const from = (await seen()).filter(([is]) => is).map(([, w]) => w);
  held(`it is shown with its column, as wide from the first frame as it stays (${[...new Set(from.map((w) => w.toFixed(1)))].join(", ")} px)`, from.length > 0 && from[0] > 100 && from.every((w) => w === from[0]));
  await end();
  // (the browser says in its console what was not there: that is what is tried here)
  errors.splice(0, errors.length, ...errors.filter((e) => !/404|column-/.test(e)));
}
