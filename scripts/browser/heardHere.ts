/**
 * What a press inside an element is taken for (docs/ARCHITECTURE.md, *Where a page hears its keys*): much of the page listens on the
 * window, which is told of it as a press on the element. Words put down, typed in and pressed among; a bond made double under the pointer;
 * an arrow drawn from atom to atom; a pen; an arrow drawn longer, and back again; an icon's name; and, the browser being a Mac's, a press with Ctrl.
 * What came of each is read from the file the element saves.
 */
import type { Page } from "../figure/still/browser";
import { CTRL, draggedOn, handsOn, type At } from "./hands";
import { comesToRest, inkIn, pictureIn } from "./ink";
import { nothingFor, rest } from "./pace";
import { came, once, until } from "./served";

type Read = (bytes: Uint8Array) => Record<string, unknown>;
type Things = { captions?: { text: string; x: number; y: number }[]; arrows?: { x: number; y: number; length: number }[]; relations?: unknown[]; inks?: { strokes: { points: unknown[] }[] }[]; [kind: string]: unknown };

/** The px a unit of the page takes, in an element of its natural size. */
const PX = 32 / 3;

export async function heardHere(page: Page, url: string, read: Read, held: (what: string, holds: boolean) => void): Promise<void> {
  const { has, mouse, press, type, enter, placed, pressOn, put, catchFiles, saved } = handsOn(page);
  let box = { x: 0, y: 0, width: 0, height: 0 };
  /** The site's page, opened anew. */
  const begun = async () => {
    await page.send("Page.navigate", { url });
    await until("the site's page", () => page.evaluate<boolean>(`document.readyState === "complete" && !!document.getElementById("more")`));
    await catchFiles();
  };
  /** An element in it that holds ethane alone, level in its middle, and has the keys. */
  const ethane = async () => {
    await mouse("mouseMoved", { x: 2, y: 2 });
    await put({ heard: { smiles: "CC", edit: "on" } }, "width: 560px; height: 290px");
    await enter("heard");
    await rest(500);
    box = await page.evaluate<typeof box>(`(({ x, y, width, height }) => ({ x, y, width, height }))(document.getElementById("heard").getBoundingClientRect())`);
  };
  const middle = (): At => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const [left, right] = [() => ({ x: middle().x - 9.6, y: middle().y }), () => ({ x: middle().x + 9.6, y: middle().y })];
  const onPage = async () => (await saved("heard", read)).holds as Things;
  /** The icon of Quick Add called `name`, as its root has it, and pressed. */
  const iconOf = (name: string) => `root.querySelector('[aria-label="Add"] button[aria-label="${name}"]')`;
  const icon = (name: string) => pressOn("heard", `"${name}" of Quick Add`, iconOf(name));
  const drag = async (from: At, to: At, more: object = {}, between?: () => Promise<void>, upAt = to) => {
    await mouse("mouseMoved", from, more);
    // (what lies under it is known a frame later, which a hand's press always is)
    await page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
    const by = (i: number): At => ({ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
    await draggedOn(page, from, [by(1)], more);
    for (let i = 1; i <= 8; i++) {
      if (i > 1) await mouse("mouseMoved", by(i), { button: "left", buttons: 1, ...more });
      await rest(20);
    }
    await between?.();
    await mouse("mouseReleased", upAt, { button: "left", clickCount: 1, ...more });
  };

  await begun();
  await ethane();

  // ---- an icon's name
  const aside = { x: box.x + 90, y: box.y + 60 };
  await press(aside, "left", 2);
  await until("Quick Add", () => has("heard", `!!${iconOf("Text")}`));
  await mouse("mouseMoved", await placed("heard", "Text", iconOf("Text")));
  held("an icon rested on says its name", await came(() => has("heard", `[...root.querySelectorAll("[role=tooltip]")].some((t) => t.textContent === "Text")`), 5000));

  // ---- words, put down by a press, typed, and pressed among
  await icon("Text");
  await until("a field for the words", () => has("heard", `!!root.activeElement?.matches("textarea, [data-text-field]")`));
  await type("reflux");
  await rest(400);
  const words = await inkIn(page, { x: box.x + 10, y: box.y + 10, width: 200, height: 110 });
  // (just inside the left end of what is drawn of them)
  const start = { x: box.x + 10 + words.x0 + 1, y: box.y + 10 + words.y };
  await press(start);
  await rest(200);
  await type("x ");
  await press({ x: box.x + 40, y: box.y + box.height - 40 });
  await rest(300);
  const kept = await once(onPage, ({ captions }) => captions?.length === 1 && captions[0].text === "x reflux");
  held(`words are typed where a press put them, and a press among them puts the caret there (${JSON.stringify(kept.captions?.map((c) => c.text))})`, kept.captions?.length === 1 && kept.captions[0].text === "x reflux");

  // ---- a bond's key, the pointer on it
  await ethane();
  await mouse("mouseMoved", { x: middle().x - 1, y: middle().y });
  await mouse("mouseMoved", middle());
  await rest(150);
  // (told by where it is on the keyboard, whatever it types)
  for (const kind of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type: kind, key: "2", code: "Digit2", windowsVirtualKeyCode: 50 });
  held("a bond under the pointer is made double by its key", await came(() => page.evaluate<boolean>(`document.getElementById("heard").smiles === "C=C"`), 3000));

  // ---- an arrow from one atom to the other, by two presses
  await ethane();
  await press({ x: box.x + 90, y: box.y + 40 }, "left", 2);
  await icon("Scheme");
  await icon("Electron-pushing arrow");
  await rest(300);
  for (const end of [left(), right()]) {
    await press(end);
    // (two presses, no double-click: so far apart whatever the pace)
    await nothingFor(700);
  }
  const arrows = await once(onPage, ({ relations }) => relations?.length === 1);
  held(`an electron-pushing arrow is drawn from the atom pressed to the next one pressed (${JSON.stringify(arrows.relations ?? null)})`, arrows.relations?.length === 1);

  // ---- a pen
  await ethane();
  await drag({ x: box.x + 60, y: box.y + 60 }, { x: box.x + 160, y: box.y + 110 }, { pointerType: "pen", force: 0.5 });
  const written = await once(onPage, ({ inks }) => inks?.length === 1);
  held(`a pen writes on the page (${JSON.stringify(written.inks?.map((k) => k.strokes.map((s) => s.points.length)) ?? null)})`, written.inks?.length === 1);

  // ---- an arrow drawn longer by its end; and longer and back again, which is no step to undo
  await ethane();
  await press({ x: box.x + 150, y: box.y + 60 }, "left", 2);
  await icon("Arrow");
  await rest(700);
  const arrow = async () => (await onPage()).arrows![0];
  const endOf = (a: { x: number; y: number; length: number }): At => ({ x: middle().x + (a.x + a.length / 2) * PX, y: middle().y - a.y * PX });
  const given = await arrow();
  const first = endOf(given);
  // (selected by a press on it, it has its ends to be drawn by)
  await press({ x: middle().x + given.x * PX, y: first.y });
  const atEnd = { x: first.x - 14, y: first.y - 14, width: 28, height: 28 };
  let [seen, still] = [-1, 0];
  await until("the arrow selected, and its end at rest", async () => {
    const { coloured, sum } = await inkIn(page, atEnd);
    still = coloured > 0 && sum === seen ? still + 1 : 0;
    seen = sum;
    return still >= 3;
  });
  await rest(900);
  await drag(first, { x: first.x + 50, y: first.y });
  // (taken hold of again a sixth of a second after it was let go, it is come back to a hair shorter, and that is a step: a hand's next drag is later)
  await comesToRest(page, () => pictureIn(page, box));
  const longer = await arrow();
  const end = endOf(longer);
  await drag(end, { x: end.x + 50, y: end.y }, {}, async () => {
    for (let i = 7; i >= 0; i--) await mouse("mouseMoved", { x: end.x + (50 * i) / 8, y: end.y }, { button: "left", buttons: 1 });
    await rest(100);
  }, end);
  await rest(400);
  const same = await arrow();
  await page.evaluate(`document.getElementById("heard").undo()`);
  await rest(400);
  const undone = await arrow();
  const lengths = [given, longer, same, undone].map((a) => a.length.toFixed(2));
  held(`an arrow is drawn longer by its end, and longer and back again it is no step: undo takes back the one before (${lengths.join(", ")})`, longer.length > given.length && lengths[2] === lengths[1] && lengths[3] === lengths[0]);

  // ---- a press with Ctrl, on a Mac the right one
  await page.send("Emulation.setUserAgentOverride", { userAgent: await page.evaluate<string>("navigator.userAgent"), platform: "MacIntel" });
  try {
    await begun();
    await ethane();
    // (what a Mac's browser asks for as the press goes down, where this one, on another system, does not)
    await page.evaluate(`void (window.asked = 0, window.buttons = [], addEventListener("contextmenu", () => window.asked++, true), addEventListener("pointerdown", (e) => window.buttons.push(e.button), true))`);
    const ctrl = { button: "left", clickCount: 1, modifiers: CTRL };
    await mouse("mouseMoved", right());
    await rest(200);
    await mouse("mousePressed", right(), { ...ctrl, buttons: 1 });
    await page.evaluate(`((at) => { if (!window.asked) document.getElementById("heard").shadowRoot.elementFromPoint(at.x, at.y).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, composed: true, cancelable: true, clientX: at.x, clientY: at.y, ctrlKey: true, button: 0, buttons: 1 })); })(${JSON.stringify(right())})`);
    await mouse("mouseReleased", right(), ctrl);
    const menu = `root.querySelector("[role=menu]")`;
    const opened = await came(() => has("heard", `!!${menu}`), 3000);
    // (nothing else is heard of it a moment after)
    await nothingFor(500);
    const items = await page.evaluate<string[]>(`[...(document.getElementById("heard").shadowRoot.querySelector("[role=menu]")?.querySelectorAll("button") ?? [])].map((b) => (b.ariaLabel || b.textContent).trim())`);
    held(`on a Mac a press with Ctrl on an atom is the right one: its menu, and nothing else (button ${await page.evaluate<string>("window.buttons.join()")}; ${items.slice(0, 4).join(" | ")})`, opened && items.length > 0 && (await page.evaluate<boolean>("window.buttons.join() === '2'")) && (await page.evaluate<boolean>(`document.getElementById("heard").smiles === "CC"`)));
  } finally {
    await page.send("Emulation.setUserAgentOverride", { userAgent: "" });
  }
}
