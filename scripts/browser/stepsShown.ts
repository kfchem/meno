/**
 * A workflow that has been run, in an element (docs/ARCHITECTURE.md, *Steps and results in any page*): a workspace's file with one, made by
 * the app's own code (./page/steps.ts), stands on its page with each step as it was left, whoever did it, though no plugin is there; what
 * is only looked at opens a step's card and reads it, with nothing to press that would do nothing; edited, no Run is offered; and it is
 * saved whole, whatever parts its author names.
 */
import type { Page } from "../figure/still/browser";
import { PAGE_PX } from "../../src/ui/features/Workspace/utils/pageScale";
import { CTRL, differs, draggedOn, handsOn, type At } from "./hands";
import { inkIn } from "./ink";
import { rest } from "./pace";
import { came, until } from "./served";

type Held = (what: string, holds: boolean) => void;
type Read = (bytes: Uint8Array) => Record<string, unknown>;
/** What the app finds out by itself of the molecules in 3D of any file it opens, and saves with them. */
const FOUND_OUT = ["mayHoldCopies", "symmetryNumbers"];
const told = (what: Record<string, unknown>) => JSON.stringify(what, (k, v: unknown) => (FOUND_OUT.includes(k) ? undefined : v));
const only = (what: Record<string, unknown>) => JSON.parse(told(what)) as Record<string, unknown>;
export type Framed = { id: number; x0: number; x1: number; y1: number; table?: unknown; made?: { holds?: string } };
type Placed = { id: number; x: number; y: number; kind: string; ran?: { ok: boolean; stopped?: true; said: string }; runs?: unknown[] };

/**
 * Where a place of the page is on the screen: reckoned from the table, which stands on the page in HTML, at its frame's top left. Once the
 * view is at rest, the same for five frames: it eases back as a menu shuts, which a machine with much to do still draws after the menu has
 * gone, and what is pressed where it was then is the page beside it.
 */
export const placeOn = (page: Page, table: Framed) => async (id: string, X: number, Y: number, right = 0, down = 0): Promise<At> => {
  const [x, y, scale] = await page.evaluate<number[]>(`(async (root) => {
    const now = () => {
      let at = [...root.querySelectorAll("*")].find((e) => !e.childElementCount && e.textContent === "Yield");
      while (at.offsetWidth < ${(0.9 * (table.x1 - table.x0)) / PAGE_PX}) at = at.parentElement;
      const b = at.getBoundingClientRect();
      return [b.x, b.y, b.width / at.offsetWidth];
    };
    let last = now();
    for (let same = 0, frames = 0; same < 5 && frames < 600; frames++) {
      await new Promise((go) => requestAnimationFrame(go));
      const next = now();
      same = next.join() === last.join() ? same + 1 : 0;
      last = next;
    }
    return last;
  })(document.getElementById("${id}").shadowRoot)`);
  const px = scale / PAGE_PX;
  return { x: x + (X - table.x0) * px + right * scale, y: y + (table.y1 - Y) * px + down * scale };
};

export async function stepsShown(page: Page, bytes: Uint8Array, read: Read, held: Held): Promise<void> {
  const { has, mouse, press, pressOn, key, enter, put, catchFiles, saved } = handsOn(page);
  const given = read(bytes);
  const steps = given.steps as Placed[];
  const sets = given.sets as Framed[];
  const table = sets.find((s) => s.table)!;
  const chart = sets.find((s) => s.made?.holds === "chart")!;
  const one = (what: string, is: (s: Placed) => boolean) => steps.find(is) ?? (() => { throw new Error(`The file has no step ${what}.`); })();
  const failed = one("that failed", (s) => !!s.ran && !s.ran.ok && !s.ran.stopped);
  const checked = one("that checks structures", (s) => s.kind === "check-structures");
  const done = one("run twice", (s) => !!s.runs?.length);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  await catchFiles();
  const SRC = { src: "/files/steps.meno" };
  const place = placeOn(page, table);
  /** Where a step's card is pressed. */
  const onCard = (id: string, s: Placed) => place(id, s.x, s.y, 60, 14);
  const MENU = `[...root.querySelectorAll("[role=menuitem], [role=menuitemcheckbox]")].map((e) => e.getAttribute("aria-label") || e.textContent.trim())`;
  const menuAt = async (id: string, at: At, choose?: string) => {
    await press(at, "right");
    await came(() => has(id, `${MENU}.length > 0`), 3_000);
    await rest(200);
    const names = await page.evaluate<string[]>(`((root) => ${MENU})(document.getElementById("${id}").shadowRoot)`);
    if (choose && names.includes(choose)) await pressOn(id, `"${choose}"`, `[...root.querySelectorAll("[role=menuitem], [role=menuitemcheckbox]")].find((e) => (e.getAttribute("aria-label") || e.textContent.trim()) === "${choose}")`);
    else await key("Escape");
    await until("the menu shut", () => has(id, `${MENU}.length === 0`));
    return names;
  };
  const menu = async (id: string, s: Placed) => menuAt(id, await onCard(id, s));
  const card = `root.querySelector("[data-step-card] [role=group]")`;
  const inCard = (id: string, code: string) => page.evaluate<string[]>(`((card) => ${code})(document.getElementById("${id}").shadowRoot.querySelector("[data-step-card] [role=group]"))`);
  const buttons = (id: string) => inCard(id, `[...card.querySelectorAll("button:enabled")].map((b) => b.textContent.trim())`);
  const RUNS = /^(Run|Run from here|Run all|Stop|Stop all|Show files|Don't keep raw outputs|Adopt .*)$/;

  /** The ink of a part of the page, the pointer off it. */
  const seen = async (id: string, x0: number, y1: number, x1: number, y0: number) => {
    await mouse("mouseMoved", { x: 4, y: 4 });
    await rest(600);
    const [a, b] = [await place(id, x0, y1), await place(id, x1, y0)];
    return inkIn(page, { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y });
  };
  const apart = (a: { sum: number }, b: { sum: number }) => Math.abs(a.sum - b.sum) > 0.005 * a.sum;
  const row = (n: number) => `root.querySelectorAll("[role=row]")[${n}]?.textContent`;
  const rowsAre = (id: string, code: string) => came(() => has(id, code), 5_000);
  /** A large table read, a level pressed, conformers gone through and shown together: what a visitor does with results, whether or not they may be changed. */
  const handled = async (id: string) => {
    const names = await menuAt(id, await place(id, table.x0 + 1, table.y1 - 0.55), "Open as a table");
    held(`${id}: a table is opened from its frame's tab (${names.join(", ")}): its first rows`, await rowsAre(id, `/run 1\\D*71$/.test(${row(1)}) && root.querySelectorAll("[role=row]").length < 200`));
    await rest(500);
    const head = `[...root.querySelectorAll("[role=columnheader]")].find((e) => /Yield/.test(e.textContent)).querySelector("button")`;
    await pressOn(id, "the head of a column", head);
    const up = await rowsAre(id, `/run 8\\D*71$/.test(${row(2)})`);
    await pressOn(id, "the head of a column", head);
    held(`${id}: it is sorted by a column, up and down again`, up && (await rowsAre(id, `/77$/.test(${row(1)})`)));
    const over = await page.evaluate<At>(`(({ x, y }) => ({ x: x + 20, y: y + 120 }))(document.getElementById("${id}").shadowRoot.querySelector("[role=columnheader]").getBoundingClientRect())`);
    await mouse("mouseWheel", over, { deltaX: 0, deltaY: 20_000 });
    held(`${id}: and scrolled to its last row, of 400, the site staying`, (await rowsAre(id, `[...root.querySelectorAll("[role=row]")].some((r) => /run 393\\D*71$/.test(r.textContent))`)) && !(await page.evaluate<number>("scrollY")));
    await pressOn(id, "the table's Close", `root.querySelector("[aria-label='Close yields']")`);
    await until("the column shut", () => has(id, `!root.querySelector("[role=columnheader]")`));
    await rest(700);
    // (the saddle of the three species, of two conformers, its lower the second)
    const saddle = () => seen(id, 3.2, -11.8, 6.8, -16.2);
    const none = await saddle();
    await pressOn(id, "a level of the energy diagram", `root.querySelectorAll("[data-set-diagram] svg > g:not([data-thin])")[1].querySelector("rect")`);
    const chosen = await saddle();
    held(`${id}: a level of the energy diagram pressed, the molecule it is of is chosen (ink ${none.sum.toFixed(0)}, then ${chosen.sum.toFixed(0)})`, apart(none, chosen));
    await enter(id);
    const one = await saddle();
    const offered = await menuAt(id, await place(id, 5, -14), "Show all conformers");
    const all = await saddle();
    held(`${id}: its conformers are shown together (${offered.join(", ")}; ink ${one.sum.toFixed(0)}, then ${all.sum.toFixed(0)})`, offered.includes("Show all conformers") && apart(one, all));
    await menuAt(id, await place(id, 5, -14), "Show one conformer");
    await enter(id);
    const again = await saddle();
    held(`${id}: and one again (ink ${again.sum.toFixed(0)})`, !apart(one, again));
  };

  for (const [id, attributes] of [["looked", SRC], ["edited", { ...SRC, edit: "on" }]] as const) {
    await put({ [id]: attributes }, "width: 1400px; height: 900px", "width: 1450px");
    await until(`the workflow of "${id}"`, () => has(id, `!!root.querySelector(".page.shown") && [...root.querySelectorAll("*")].some((e) => !e.childElementCount && e.textContent === "Yield")`));
    await enter(id);
    await rest(500);
    const names = await menu(id, failed);
    held(`${id}: a step a plugin did and that failed says so still, no plugin there: what it said is copied from its menu (${names.join(", ")})`, names.includes("Copy failure"));
    held(`${id}: nothing that would run, stop or open a folder is in its menu`, names.length > 0 && !names.some((n) => RUNS.test(n)));
    if (id === "looked") held("looked: nor what would change it", names.every((n) => n.startsWith("Copy")));
    else held("edited: nor a log that the file does not have; its options are, and it can be deleted", !names.includes("Show log") && names.includes("Options\u2026") && names.includes("Delete step"));
    await press(await onCard(id, done), "left", 2);
    held(`${id}: pressed twice, the card of one done opens`, await came(() => has(id, `!!${card}`), 5_000));
    await rest(500);
    const [words] = await inCard(id, "[card.textContent]");
    held(`${id}: it says who did it, with what and what it gave, and its earlier run (${words})`, words.startsWith("Sketchkit") && words.includes("Force field: KF1") && words.includes("3 conformers") && words.includes("2 conformers") && !words.includes("run again"));
    held(`${id}: and does not say what running again would drop`, !words.includes("Running again"));
    const pressable = (await buttons(id)).filter((b) => b !== "Close");
    held(`${id}: ${id === "looked" ? "nothing in it can be pressed but Close" : "a run is kept and shown from it"} (${pressable.join(", ")})`, id === "looked" ? !pressable.length : ["Keep", "Show"].every((b) => pressable.includes(b)));
    await key("Escape");
    await until("the card shut", () => has(id, `!${card}`));
    if (id === "looked") await handled(id);
    if (id === "looked") await page.evaluate(`document.getElementById("looked").setAttribute("edit", "on")`);
    await enter(id);
    const { holds } = await saved(id, read, CTRL);
    held(`${id}: saved, it is what was given but for what the app finds out by itself (differs: ${differs(only(given), only(holds))})`, told(holds) === told(given));
  }
  // What a visitor may change: results moved and copied, a log read, and all of it undone
  await put({ worked: { ...SRC, edit: "on" } }, "width: 1400px; height: 900px", "width: 1450px");
  await until("the page worked on", () => has("worked", `!!root.querySelector(".page.shown") && !!root.querySelector("[data-set-diagram]")`));
  await enter("worked");
  await rest(500);
  await handled("worked");
  const runsAsked = () => page.evaluate<boolean>(`performance.getEntriesByType("resource").some((e) => /editing\\/calculations-/.test(e.name))`);
  const asked = await runsAsked();
  const logs = await menuAt("worked", await onCard("worked", done), "Show log");
  held(`a log the file has is shown (${logs.join(", ")})`, await came(() => has("worked", `[...root.querySelectorAll("button")].some((b) => b.getAttribute("aria-label") === "Close Conformers log")`), 5_000));
  held("what runs steps is fetched for a log alone, and by nothing before it", !asked && (await runsAsked()));
  await key("z", CTRL);
  const tabAt = await place("worked", chart.x0, chart.y1, 24, 9);
  const to = { x: tabAt.x + 120, y: tabAt.y + 60 };
  await mouse("mouseMoved", tabAt);
  await draggedOn(page, tabAt, [0.25, 0.5, 0.75, 1].map((k) => ({ x: tabAt.x + 120 * k, y: tabAt.y + 60 * k })));
  await rest(100);
  await mouse("mouseReleased", to, { button: "left", clickCount: 1 });
  await rest(700);
  const moved = (await saved("worked", read, CTRL)).holds.sets as Framed[];
  const chartNow = moved.find((s) => s.id === chart.id)!;
  held(`a step's result is moved by its tab (from ${chart.x0.toFixed(1)} to ${chartNow.x0.toFixed(1)})`, chartNow.x0 > chart.x0 + 1 && chartNow.y1 < chart.y1);
  await key("z", CTRL);
  await rest(700);
  const undone = (await saved("worked", read, CTRL)).holds.sets as Framed[];
  held("and is back where it was once that is undone", JSON.stringify(undone.map((s) => [s.id, s.x0, s.y1])) === JSON.stringify((given.sets as Framed[]).map((s) => [s.id, s.x0, s.y1])));

  // A finger, over what is drawn in HTML too: the site's until a tap, then the page's own
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 700, deviceScaleFactor: 1, mobile: false });
  await put({ fingered: SRC }, "width: 1400px; height: 900px", "width: 1450px");
  await until("the page a finger is put on", () => has("fingered", `!!root.querySelector(".page.shown") && !!root.querySelector("[data-set-diagram]")`));
  await rest(500);
  const finger = async (from: At, by: number) => {
    const touch = (type: string, dy?: number) => page.send("Input.dispatchTouchEvent", { type, touchPoints: dy === undefined ? [] : [{ x: from.x, y: from.y + dy }] });
    // (as one till it is a drag: a finger that stays is one held)
    await Promise.all([touch("touchStart", 0), ...(by ? [1, 2] : []).map((i) => touch("touchMove", (by * i) / 8))]);
    for (let i = 3; by && i <= 8; i++) await touch("touchMove", (by * i) / 8);
    await rest(60);
    await touch("touchEnd");
    await rest(700);
  };
  const scrolled = () => page.evaluate<number>("scrollY");
  const OVER = { "a step's card": () => onCard("fingered", checked), "a table": () => place("fingered", table.x0 + 5, table.y1 - 3), "an energy diagram": () => place("fingered", (chart.x0 + chart.x1) / 2, chart.y1 - 3) };
  for (const [what, at] of Object.entries(OVER)) {
    await page.evaluate("scrollTo(0, 0)");
    await finger(await at(), -100);
    held(`a finger's drag over ${what} scrolls the site (${await scrolled()} px)`, (await scrolled()) > 20);
  }
  await page.evaluate("scrollTo(0, 0)");
  await finger(await place("fingered", table.x1 + 6, table.y1 - 3), 0);
  await until("the page of the one tapped", () => has("fingered", `!!root.activeElement && !!root.querySelector(".page.shown:not([inert])")`));
  // (over what is laid on the page in HTML - a table, a diagram - it is the site's still: that keeps its own touches, components/PanZoom2D)
  const [was, before] = [await onCard("fingered", checked), await scrolled()];
  await finger(was, -60);
  const now = await onCard("fingered", checked);
  held(`after a tap, one over a step's card moves the page's own view (${(now.y - was.y).toFixed(0)} px), and the site stays`, now.y - was.y < -20 && (await scrolled()) === before);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });

  for (const parts of ["drawing files", "files steps", "files results"]) {
    await put({ less: { ...SRC, edit: "on", parts } }, "width: 700px; height: 500px");
    await enter("less");
    const { holds } = await saved("less", read, CTRL);
    held(`with parts="${parts}" the file is saved whole (differs: ${differs(only(given), only(holds))})`, told(holds) === told(given));
  }
  await page.send("Emulation.clearDeviceMetricsOverride");
}
