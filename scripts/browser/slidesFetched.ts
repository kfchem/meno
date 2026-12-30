/**
 * What draws slides and gives a talk on an element's page, before it is there (src/ui/features/Workspace/parts/presenting;
 * docs/ARCHITECTURE.md, *A part fetched when it is needed*): asked for as the pointer comes onto the icon that puts one down; a slide put
 * down meanwhile is kept, said once by the page's mark where the part cannot be had, and there once as it comes, a talk given from it; and a
 * file that holds slides is shown only once the part is there, with them from the first frame seen.
 */
import type { Page } from "../figure/still/browser";
import { CTRL, handsOn, SHIFT, type At } from "./hands";
import { heldBack } from "./rowsPressed";
import { rest } from "./pace";
import { came, until } from "./served";

const root = 'document.getElementById("slides").shadowRoot';
const SHOWN = `${root}?.querySelector(".page.shown")`;
/** What a talk is given on, there with what draws the slides. */
const LAYER = `!!${root}?.querySelector(".page [aria-live=polite]")`;

/** By folder, the page of a drawing edited, and that of a file with slides in it. */
export const slidesPages = (name: string): Record<string, string> =>
  Object.fromEntries(
    Object.entries({ slides: 'edit="on" smiles="CCO"', "slides-given": 'src="/files/whole.meno"' }).map(([folder, attributes]) => [
      folder,
      `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Slides</title><link rel="icon" href="data:,"></head>
<body><${name} id="slides" ${attributes} style="width: 940px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`,
    ]),
  );

export async function slidesFetched(page: Page, url: string, name: string, errors: string[], held: (what: string, is: boolean) => void): Promise<void> {
  const { asked, end } = await heldBack(page, "presenting");
  const { mouse, press, key, enter, pressOn, has, corner } = handsOn(page);
  const go = async (folder: string, from = url) => {
    await page.send("Page.navigate", { url: `${from}${folder}/` });
    await until(`the page "${folder}"`, () => page.evaluate<boolean>(`location.pathname === "/${folder}/" && document.readyState === "complete" && !!customElements.get("${name}")`));
    // (at each frame drawn, whether the page is seen, and what its slides are drawn and given by with it)
    await page.evaluate(`(() => { const seen = (window.seen = []); (function look() { seen.push([!!${SHOWN}, ${LAYER}]); requestAnimationFrame(look); })(); })()`);
  };
  const lost = () => page.evaluate<string>(`${root}.textContent`).then((words) => words.split("could not be loaded").length - 1);
  const icon = (label: string) => `[...root.querySelectorAll("[data-place=quick-add] button")].find((b) => b.getAttribute("aria-label") === "${label}")`;
  /** Quick Add opened on empty page, its row of a scheme with it, and the pointer on *Slide*: where that is. */
  const onSlide = async (): Promise<At> => {
    const at = await corner("slides");
    await press({ x: at.x + 250, y: at.y + 120 }, "left", 2);
    await pressOn("slides", "Scheme", icon("Scheme"));
    await rest(500);
    const slide = await page.evaluate<At>(`((root) => (({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(${icon("Slide")}.getBoundingClientRect()))(${root})`);
    await mouse("mouseMoved", slide);
    return slide;
  };

  await go("slides");
  await page.evaluate('document.getElementById("slides").ready');
  await enter("slides");
  held(`a page with no slide asks for nothing that draws one (${asked.length})`, asked.length === 0);
  const first = await onSlide();
  await came(async () => asked.length > 0, 5_000);
  held(`the pointer on Quick Add's *Slide* asks for what draws one, once (${asked.length})`, asked.length === 1);
  await press(first);
  await page.send("Fetch.fulfillRequest", { requestId: asked[0], responseCode: 404 });
  held("the part refused is said by the page's mark, once", await came(async () => (await lost()) === 1, 10_000));
  await key("Enter", CTRL | SHIFT);
  await rest(300);
  held("and no slide is there to give a talk from", asked.length === 1 && !(await page.evaluate<boolean>(LAYER)));
  await press(await onSlide());
  held("the next asks for it anew, and waits", (await came(async () => asked.length === 2, 10_000)) && !(await came(() => page.evaluate<boolean>(LAYER), 500)));
  await page.send("Fetch.continueRequest", { requestId: asked[1] });
  held("what draws slides is there as the part comes", await came(() => page.evaluate<boolean>(LAYER), 20_000));
  await rest(500);
  await key("Enter", CTRL | SHIFT);
  held("with the one slide put down, not made again: a talk given from it is of one", await came(() => has("slides", '!!root.querySelector("[data-presenting]") && [...root.querySelectorAll("[aria-live=polite]")].some((e) => e.textContent === "1 / 1")'), 10_000));
  await key("Escape");
  await until("the talk over", () => has("slides", '!root.querySelector("[data-presenting]") && !document.fullscreenElement'));

  const had = asked.length;
  // (by the same server's other name: a browser may keep the files of a page it was just on, and ask for none again)
  await go("slides-given", url.replace("127.0.0.1", "localhost"));
  await page.evaluate('document.getElementById("slides").scrollIntoView()');
  held("a file that holds slides asks for the part", await came(async () => asked.length === had + 1, 20_000));
  held("and is not shown till it is there", !(await came(() => page.evaluate<boolean>(`!!${SHOWN}`), 1_500)));
  await page.send("Fetch.continueRequest", { requestId: asked[had] });
  await until("the file shown", () => page.evaluate<boolean>(`!!${SHOWN}`));
  await rest(500);
  const seen = (await page.evaluate<[boolean, boolean][]>("window.seen")).filter(([is]) => is);
  held(`it is shown with what draws its slides from the first frame (${seen.filter(([, them]) => !them).length} of ${seen.length} frames without)`, seen.length > 0 && seen.every(([, them]) => them));
  await end();
  // (the browser says in its console what was not there: that is what is tried here)
  errors.splice(0, errors.length, ...errors.filter((e) => !/404|presenting-/.test(e)));
}
