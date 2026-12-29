/**
 * What is held of texts, tables and pictures in an element, and of the column they are read in (docs/ARCHITECTURE.md, *The column in any page*):
 * looked at, a text is read there, shut and opened again, and is what was given; edited, it is typed in with the app's own keys, none of which
 * the site or the page under it hears; and in a narrow element the column stands within its box.
 */
import type { Page } from "../figure/still/browser";
import { handsOn, OF_TEXT, rest, type At } from "./hands";
import { came, until } from "./served";

type Read = (bytes: Uint8Array) => Record<string, unknown>;

const COLUMN = `root.querySelector("aside[aria-label=Texts]")`;
const SITE_COLOR = "rgb(200, 30, 30)";

export async function columnHere(page: Page, read: Read, held: (what: string, holds: boolean) => void): Promise<void> {
  const { has, mouse, press, key, type, enter, pressOn, put, catchFiles, saved } = handsOn(page);
  const open = (id: string) => came(() => has(id, `!!${COLUMN} && ${COLUMN}.getBoundingClientRect().width > 100`), 5000);
  const shut = (id: string) => came(() => has(id, `!${COLUMN}`), 5000);
  const at = (id: string, x: number, y: number) => page.evaluate<At>(`((r) => ({ x: r.x + ${x}, y: r.y + ${y} }))(document.getElementById("${id}").getBoundingClientRect())`);
  const shown = async (id: string) => {
    await until(`"${id}" to be shown`, () => has(id, `!!root.querySelector(".page.shown")`));
    await rest(800);
  };
  const hide = async (id: string) => {
    await pressOn(id, "the column's own way to shut", `${COLUMN}?.querySelector('[aria-label="Hide texts"]')`);
    if (!(await shut(id))) throw new Error(`the column of "${id}" does not shut`);
    await rest(900);
  };
  /** The words of its column's text in lines, as its own copy key gives them; null where nothing is copied. */
  const words = async (id: string) => {
    await page.evaluate("void (window.copiedHere = null)");
    await pressOn(id, "the text", `${COLUMN}?.querySelector("[data-column-text]")?.parentElement`);
    await key("a", OF_TEXT);
    await key("c", OF_TEXT, "copy");
    await rest(300);
    return page.evaluate<string | null>("window.copiedHere");
  };
  await catchFiles();
  await page.evaluate(`(() => {
    window.heardHere = [];
    addEventListener("keydown", (e) => window.heardHere.push(e.key));
    addEventListener("copy", (e) => (window.copiedHere = e.clipboardData.getData("text/plain")), false);
    const { writeText, write } = navigator.clipboard;
    navigator.clipboard.writeText = function (text) { window.copiedHere = text; return writeText.call(this, text); };
    navigator.clipboard.write = async function (items) { for (const item of items) if (item.types.includes("text/plain")) window.copiedHere = await (await item.getType("text/plain")).text(); return write.call(this, items); };
  })()`);
  const SHEET = { x: 595, y: 256 };

  // ---- looked at
  await mouse("mouseMoved", { x: 2, y: 2 });
  await put({ reads: { src: "/files/whole.meno" } }, "width: 700px; height: 400px");
  await shown("reads");
  await enter("reads");
  held("looked at, the text it was given with open is read in its column", (await open("reads")) && (await words("reads")) === "What was done.\nWhat was seen.");
  held(`nothing in it is of the site's own look (${await page.evaluate<string>(`((b) => b && getComputedStyle(b).color)(document.getElementById("reads").shadowRoot.querySelector('[aria-label="Hide texts"]'))`)})`, await has("reads", `[...${COLUMN}.querySelectorAll("*")].every((e) => getComputedStyle(e).color !== "${SITE_COLOR}")`));
  await type("no");
  await key("Backspace");
  const still = await words("reads");
  held(`typed at, it stays as it was (${JSON.stringify(still)})`, still === "What was done.\nWhat was seen.");
  await hide("reads");
  await press(await at("reads", SHEET.x, SHEET.y), "left", 2);
  held("shut, it is opened again by two clicks on its sheet", await open("reads"));
  await rest(900);
  await pressOn("reads", "the text's own close", `${COLUMN}?.querySelector('[role=tablist] [aria-label^="Close"]')`);
  held("its tab closed, the column shuts", await shut("reads"));
  await rest(900);
  // (all of the page in view again, where it was first)
  await enter("reads");
  await key("1", OF_TEXT);
  await rest(900);
  await press(await at("reads", SHEET.x, SHEET.y), "left", 2);
  held("and it is opened again from its sheet all the same", await open("reads"));
  await rest(900);
  const again = await words("reads");
  held(`with its words (${JSON.stringify(again)})`, again === "What was done.\nWhat was seen.");

  // ---- edited: typed in, its keys its own
  type Kept = { texts: { name: string }[]; atoms: unknown[]; pictures: unknown[] };
  const kept = async (id: string) => (await saved(id, read)).holds as unknown as Kept;
  await put({ typed: { src: "/files/whole.meno", edit: "on" } }, "width: 700px; height: 400px");
  await shown("typed");
  await enter("typed");
  const before = await kept("typed");
  await page.evaluate("void window.heardHere.splice(0)");
  await pressOn("typed", "the text", `${COLUMN}?.querySelector("[data-column-text]")?.parentElement`);
  await key("a", OF_TEXT);
  await key("Backspace");
  await type("Now it is");
  await key("Enter");
  await type("written.");
  await key("Delete");
  await rest(300);
  const heard = await page.evaluate<string[]>("window.heardHere.splice(0)");
  const typed = await kept("typed");
  const now = await words("typed");
  held(`edited, a text is typed in there (${JSON.stringify(now)}), and the file saved has it changed`, now === "Now it is\nwritten." && typed.texts.length === 1 && JSON.stringify(typed.texts) !== JSON.stringify(before.texts));
  held("nothing on the page under it heard those keys", JSON.stringify([typed.atoms, typed.pictures]) === JSON.stringify([before.atoms, before.pictures]));
  held(`nor did the site hear what was typed (${heard.join(" ")})`, !heard.some((k) => k.length === 1 || k === "Enter" || k === "Backspace"));
  await key("z", OF_TEXT);
  await rest(300);
  const undone = await kept("typed");
  const back = await words("typed");
  held(`its undo key takes back what was typed (${JSON.stringify(back)}), and nothing on the page`, back !== now && !!back && JSON.stringify(undone.atoms) === JSON.stringify(before.atoms));
  // (once for the words selected, once for the column)
  await key("Escape");
  await key("Escape");
  held("Escape lets its words go, then shuts the column, and the element has the keys still", (await shut("typed")) && (await has("typed", "!!root.activeElement")));
  await rest(900);

  // ---- a narrow one
  await put({ narrow: { src: "/files/whole.meno", edit: "on" } }, "width: 240px; height: 300px");
  await shown("narrow");
  await enter("narrow");
  held("in a narrow element the column stands within its box, its way to shut there", (await open("narrow")) && (await has("narrow", `((box, c, b) => c.left >= box.left - 0.5 && c.right <= box.right + 0.5 && b.right <= box.right && c.bottom <= box.bottom + 0.5)(el.getBoundingClientRect(), ${COLUMN}.getBoundingClientRect(), ${COLUMN}.querySelector('[aria-label="Hide texts"]').getBoundingClientRect())`)));
  await hide("narrow");

  // ---- the site's wheel, till it has the keys
  await put({ passed: { src: "/files/whole.meno" } }, "width: 700px; height: 400px");
  await shown("passed");
  await page.evaluate(`(() => { const f = document.getElementById("field"); f.focus(); scrollTo(0, 0); })()`);
  const over = await at("passed", 560, 200);
  await mouse("mouseMoved", over);
  await until("the page under the pointer", () => has("passed", `!!root.querySelector(".page.shown:not([inert])") && !!${COLUMN}`));
  await rest(500);
  await mouse("mouseWheel", over, { deltaX: 0, deltaY: 120 });
  held("a wheel over the column scrolls the site, till the element has the keys", await came(() => page.evaluate<boolean>("scrollY > 60"), 3000));
  await page.evaluate("scrollTo(0, 0)");
}
