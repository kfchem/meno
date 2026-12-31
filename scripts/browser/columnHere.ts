/**
 * What is held of texts, tables and pictures in an element, and of the column they are read in (docs/ARCHITECTURE.md, *The column in any page*):
 * looked at, a text is read there, shut and opened again, and is what was given; edited, it is typed in with the app's own keys, none of which
 * the site or the page under it hears; and in a narrow element the column stands within its box.
 */
import type { Page } from "../figure/still/browser";
import { handsOn, OF_TEXT, type At } from "./hands";
import { comesToRest, framesDrawn, inkIn, pictureIn } from "./ink";
import { nothingFor, rest } from "./pace";
import { came, once, until } from "./served";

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
  /** The page of the one called `id` come to rest, its view and all on it. */
  const atRest = async (id: string) => {
    const box = await page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, width, height }) => ({ x: x + scrollX, y: y + scrollY, width, height }))(document.getElementById("${id}").getBoundingClientRect())`);
    await comesToRest(page, () => pictureIn(page, box));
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

  // ---- the site's own letters, of any size
  /** The box two pictures differ in, and by how much of 255 at most; none, where they are the same. */
  const differ = (a: string, b: string) =>
    page.evaluate<string>(`(async () => {
      const [a, b] = await Promise.all(${JSON.stringify([a, b])}.map(async (data) => {
        const img = Object.assign(new Image(), { src: "data:image/png;base64," + data });
        await img.decode();
        const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
        c.drawImage(img, 0, 0);
        return c.getImageData(0, 0, img.width, img.height);
      }));
      const apart = [...a.data.keys()].filter((i) => a.data[i] !== b.data[i]);
      const at = apart.map((i) => [(i >> 2) % a.width, Math.floor((i >> 2) / a.width)]);
      const ends = (k) => at.reduce(([lo, hi], p) => [Math.min(lo, p[k]), Math.max(hi, p[k])], [1e9, -1]).join(" to ");
      return at.length ? "x " + ends(0) + ", y " + ends(1) + ", by " + apart.reduce((most, i) => Math.max(most, Math.abs(a.data[i] - b.data[i])), 0) : "";
    })()`);
  const compared = async () => {
    const pictures: string[][] = [];
    const places: string[] = [];
    for (const size of ["10px", "16px", "24px"]) {
      await mouse("mouseMoved", { x: 2, y: 2 });
      await page.evaluate(`void (document.documentElement.style.fontSize = "${size}")`);
      await put({ sized: { src: "/files/whole.meno" } }, "position: fixed; z-index: 9; left: 20px; top: 20px; width: 700px; height: 400px");
      await shown("sized");
      const boxes: string[] = [];
      // (each part by itself, where it stands: a molecule in 3D on the page is not drawn the same to the pixel twice; and as it is once at rest,
      //  however slow the machine draws: nothing in it or around it moving, its letters there, and two pictures of it, frames drawn between, the same)
      const taken = async (part: string) => {
        type Look = { still: boolean; clip: { x: number; y: number; width: number; height: number } };
        const look = async () => {
          const { still, clip } = await page.evaluate<Look>(`new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(() => go(((root) => {
            const part = root.querySelector("${part}");
            const { x, y, width, height } = part.getBoundingClientRect();
            const moving = root.getAnimations().some((a) => a.playState !== "finished" && (part.contains(a.effect.target) || a.effect.target.contains(part)));
            return { still: !moving && document.fonts.status === "loaded", clip: { x, y, width, height } };
          })(document.getElementById("sized").shadowRoot)))))`);
          return { still, box: JSON.stringify(clip), data: (await page.send<{ data: string }>("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } })).data };
        };
        let last = await look();
        const atRest = () => until(`${part} at rest`, async () => {
          const [before, now] = [last, await look()];
          last = now;
          return before.still && now.still && before.box === now.box && before.data === now.data;
        });
        await atRest();
        // (all of the window drawn anew: a browser that draws without a graphics card draws only what changed, and can leave a line at the
        //  edge of that as it was a frame before, till something else changes there)
        await page.evaluate(`(async () => {
          const frames = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)));
          const over = Object.assign(document.createElement("div"), { style: "position: fixed; inset: 0; z-index: 2147483647; background: white; pointer-events: none" });
          document.body.append(over);
          await frames();
          over.remove();
          await frames();
        })()`);
        last = await look();
        await atRest();
        boxes.push(last.box);
        return last.data;
      };
      const column = await taken("aside[aria-label=Texts]");
      // (where it has room, and moves no view)
      await press(await at("sized", 40, 120), "right");
      await until("a menu", () => has("sized", `!!root.querySelector("[role=menuitem]")`));
      await mouse("mouseMoved", { x: 2, y: 2 });
      pictures.push([column, await taken("[role=menu]")]);
      places.push(boxes.join(" "));
    }
    await page.evaluate(`void (document.documentElement.style.fontSize = "")`);
    const apartIn = (await Promise.all([0, 2].flatMap((k) => pictures[k].map((one, i) => differ(one, pictures[1][i]))))).filter(Boolean);
    if (new Set(places).size > 1) apartIn.push(places.join("; "));
    return { apartIn, at: places[1] };
  };
  // (what the site's letters do they do each time; a line the browser left undrawn, seen on GitHub's machines alone, it draws right in another
  //  round: once more then, and what the first showed is said)
  const first = await compared();
  const { apartIn, at: standAt } = first.apartIn.length ? await compared() : first;
  const onlyFirst = first.apartIn.length && !apartIn.length ? `; the first time not: ${first.apartIn.join(", ")}` : "";
  held(`the site's own letters 10, 16 or 24 px, the column and a menu are the same to the pixel, each at ${standAt}${onlyFirst}${apartIn.map((d) => ` (${d})`).join("")}`, !apartIn.length);

  // ---- looked at
  await mouse("mouseMoved", { x: 2, y: 2 });
  await put({ reads: { src: "/files/whole.meno" } }, "width: 700px; height: 400px");
  /** What is drawn on the page beside its column, or on all of it: from that part's own corner, and how wide the part is. */
  const beside = async () => {
    const box = await page.evaluate<{ x: number; y: number; width: number; height: number }>(`(({ x, y, right, height }, column) => ({ x: x + scrollX + 8, y: y + scrollY + 8, width: (column?.getBoundingClientRect().x ?? right) - x - 16, height: height - 16 }))(document.getElementById("reads").getBoundingClientRect(), document.getElementById("reads").shadowRoot.querySelector("aside[aria-label=Texts]"))`);
    return { ...(await inkIn(page, box)), width: box.width };
  };
  // (once it has faded in: before, the ink at an edge is too faint to be told)
  await until(`"reads" to be shown`, () => has("reads", `!!root.querySelector(".page.shown") && getComputedStyle(root.querySelector(".page")).opacity === "1"`));
  // (and that last step of it is on the screen)
  await framesDrawn(page);
  const come = await beside();
  await nothingFor(1200);
  const stood = await beside();
  const apart = (a: typeof come, b: typeof come) => Math.max(...(["x0", "y0", "x1", "y1", "width"] as const).map((k) => Math.abs(a[k] - b[k])));
  held(`a file with its column open is seen whole beside it as it comes, and stands there (${[come, stood].map((a) => `${a.x0.toFixed(1)} to ${a.x1.toFixed(1)} of ${a.width}`).join(" | ")})`, come.x0 > 4 && come.x1 < come.width - 4 && apart(come, stood) < 1);
  await enter("reads");
  held("looked at, the text it was given with open is read in its column", (await open("reads")) && (await words("reads")) === "What was done.\nWhat was seen.");
  held(`nothing in it is of the site's own look (${await page.evaluate<string>(`((b) => b && getComputedStyle(b).color)(document.getElementById("reads").shadowRoot.querySelector('[aria-label="Hide texts"]'))`)})`, await has("reads", `[...${COLUMN}.querySelectorAll("*")].every((e) => getComputedStyle(e).color !== "${SITE_COLOR}")`));
  await type("no");
  await key("Backspace");
  const still = await words("reads");
  held(`typed at, it stays as it was (${JSON.stringify(still)})`, still === "What was done.\nWhat was seen.");
  await hide("reads");
  const alone = await beside();
  await key("1", OF_TEXT);
  await atRest("reads");
  held(`and the column shut, as large as the whole of the element takes it (${alone.x0.toFixed(1)} to ${alone.x1.toFixed(1)} of ${alone.width})`, apart(alone, await beside()) < 1 && alone.x1 - alone.x0 > 2 * (come.x1 - come.x0));
  await press(await at("reads", SHEET.x, SHEET.y), "left", 2);
  held("shut, it is opened again by two clicks on its sheet", await open("reads"));
  await rest(900);
  await pressOn("reads", "the text's own close", `${COLUMN}?.querySelector('[role=tablist] [aria-label^="Close"]')`);
  held("its tab closed, the column shuts", await shut("reads"));
  await rest(900);
  // (all of the page in view again, where it was first)
  await enter("reads");
  await key("1", OF_TEXT);
  await atRest("reads");
  await press(await at("reads", SHEET.x, SHEET.y), "left", 2);
  held("and it is opened again from its sheet all the same", await open("reads"));
  await rest(900);
  const again = await words("reads");
  held(`with its words (${JSON.stringify(again)})`, again === "What was done.\nWhat was seen.");

  // ---- edited: typed in, its keys its own
  type Kept = { texts: { name: string }[]; atoms: unknown[]; pictures: unknown[]; sets: unknown[] };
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

  // ---- a thing held and dragged, and Escape with the button still down
  await enter("typed");
  await key("1", OF_TEXT);
  await atRest("typed");
  const sets = async () => JSON.stringify((await kept("typed")).sets);
  /** The table held at `x`, `y` of the element and dragged 64 px down and across, Escape pressed or not before it is let go. */
  const dragged = async (x: number, y: number, escape: boolean) => {
    const before = await sets();
    const from = await at("typed", x, y);
    await mouse("mouseMoved", from);
    await mouse("mousePressed", from, { button: "left", buttons: 1, clickCount: 1 });
    // (held so long, it is taken up)
    await nothingFor(900);
    for (let i = 1; i <= 8; i++) await mouse("mouseMoved", { x: from.x + 8 * i, y: from.y + 8 * i }, { button: "left", buttons: 1 });
    if (escape) await key("Escape");
    await mouse("mouseReleased", { x: from.x + 64, y: from.y + 64 }, { button: "left", clickCount: 1 });
    // (let go it lies elsewhere, or stays where it was)
    if (!escape) return once(sets, (now) => now !== before);
    await nothingFor(500);
    return sets();
  };
  const lay = await sets();
  const moved = await dragged(110, 222, false);
  held("a table held is dragged, and Escape takes back a drag under way", moved !== lay && (await dragged(174, 286, true)) === moved);

  // ---- a PDF, which no browser's page reads yet
  const sheet = read(await page.evaluate<string>(`fetch("/files/with-pdf.meno").then((r) => r.arrayBuffer()).then((b) => btoa([...new Uint8Array(b)].map((x) => String.fromCharCode(x)).join("")))`).then((b) => Buffer.from(b, "base64")));
  await mouse("mouseMoved", { x: 2, y: 2 });
  await page.evaluate(`(() => { window.saidOfPdfs = []; const { warn } = console; console.warn = (...of) => (window.saidOfPdfs.push(of.join(" ")), warn.apply(console, of)); })()`);
  await put({ paper: { src: "/files/with-pdf.meno", edit: "on" }, second: { src: "/files/with-pdf.meno" } }, "width: 340px; height: 300px");
  for (const id of ["paper", "second"]) await shown(id);
  await enter("paper");
  const warned = await page.evaluate<string[]>("window.saidOfPdfs.filter((w) => /PDF/.test(w))");
  held(`that a PDF is not shown here is said to the console once, whatever number there are (${warned.join(" | ")})`, warned.length === 1 && (await page.evaluate<boolean>(`document.getElementById("paper").shadowRoot.querySelector(".mark").hidden`)));
  const paper = (await saved("paper", read)).holds;
  held("its place on the page and all that is kept of it are saved as they were given", !!paper.pdfs && JSON.stringify(paper.pdfs) === JSON.stringify(sheet.pdfs));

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
