/**
 * A workflow that has been run, in an element (docs/ARCHITECTURE.md, *Steps and results in any page*): a workspace's file with one, made by
 * the app's own code (./page/steps.ts), stands on its page with each step as it was left, whoever did it, though no plugin is there; what
 * is only looked at opens a step's card and reads it, with nothing to press that would do nothing; edited, no Run is offered; and it is
 * saved whole, whatever parts its author names.
 */
import type { Page } from "../figure/still/browser";
import { PAGE_PX } from "../../src/ui/features/Workspace/utils/pageScale";
import { CTRL, differs, handsOn, rest } from "./hands";
import { came, until } from "./served";

type Held = (what: string, holds: boolean) => void;
type Read = (bytes: Uint8Array) => Record<string, unknown>;
/** What the app finds out by itself of the molecules in 3D of any file it opens, and saves with them. */
const FOUND_OUT = ["mayHoldCopies", "symmetryNumbers"];
const told = (what: Record<string, unknown>) => JSON.stringify(what, (k, v: unknown) => (FOUND_OUT.includes(k) ? undefined : v));
const only = (what: Record<string, unknown>) => JSON.parse(told(what)) as Record<string, unknown>;
type Placed = { id: number; x: number; y: number; kind: string; ran?: { ok: boolean; stopped?: true; said: string }; runs?: unknown[] };

export async function stepsShown(page: Page, bytes: Uint8Array, read: Read, held: Held): Promise<void> {
  const { has, press, key, enter, put, catchFiles, saved } = handsOn(page);
  const given = read(bytes);
  const steps = given.steps as Placed[];
  const table = (given.sets as { x0: number; x1: number; y1: number; table?: unknown }[]).find((s) => s.table)!;
  const one = (what: string, is: (s: Placed) => boolean) => steps.find(is) ?? (() => { throw new Error(`The file has no step ${what}.`); })();
  const failed = one("that failed", (s) => !!s.ran && !s.ran.ok && !s.ran.stopped);
  const done = one("run twice", (s) => !!s.runs?.length);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  await catchFiles();
  const SRC = { src: "/files/steps.meno" };
  /** Where a step's card is pressed: reckoned from the table, which stands on the page in HTML, at its frame's top left. */
  const onCard = async (id: string, s: Placed) => {
    const [x, y, scale] = await page.evaluate<number[]>(`((root) => {
      let at = [...root.querySelectorAll("*")].find((e) => !e.childElementCount && e.textContent === "Yield");
      while (at.offsetWidth < ${(0.9 * (table.x1 - table.x0)) / PAGE_PX}) at = at.parentElement;
      const b = at.getBoundingClientRect();
      return [b.x, b.y, b.width / at.offsetWidth];
    })(document.getElementById("${id}").shadowRoot)`);
    const px = scale / PAGE_PX;
    return { x: x + (s.x - table.x0) * px + 60 * scale, y: y + (table.y1 - s.y) * px + 14 * scale };
  };
  const MENU = `[...root.querySelectorAll("[role=menuitem], [role=menuitemcheckbox]")].map((e) => e.getAttribute("aria-label") || e.textContent.trim())`;
  const menu = async (id: string, s: Placed) => {
    await press(await onCard(id, s), "right");
    await came(() => has(id, `${MENU}.length > 0`), 3_000);
    await rest(200);
    const names = await page.evaluate<string[]>(`((root) => ${MENU})(document.getElementById("${id}").shadowRoot)`);
    await key("Escape");
    await until("the menu shut", () => has(id, `${MENU}.length === 0`));
    return names;
  };
  const card = `root.querySelector("[data-step-card] [role=group]")`;
  const inCard = (id: string, code: string) => page.evaluate<string[]>(`((card) => ${code})(document.getElementById("${id}").shadowRoot.querySelector("[data-step-card] [role=group]"))`);
  const buttons = (id: string) => inCard(id, `[...card.querySelectorAll("button:enabled")].map((b) => b.textContent.trim())`);
  const RUNS = /^(Run|Run from here|Run all|Stop|Stop all|Show files|Don't keep raw outputs|Adopt .*)$/;

  for (const [id, attributes] of [["looked", SRC], ["edited", { ...SRC, edit: "on" }]] as const) {
    await put({ [id]: attributes }, "width: 1400px; height: 900px", "width: 1450px");
    await until(`the workflow of "${id}"`, () => has(id, `!!root.querySelector(".page.shown") && [...root.querySelectorAll("*")].some((e) => !e.childElementCount && e.textContent === "Yield")`));
    await enter(id);
    await rest(500);
    const names = await menu(id, failed);
    held(`${id}: a step a plugin did and that failed says so still, no plugin there: what it said is copied from its menu (${names.join(", ")})`, names.includes("Copy failure"));
    held(`${id}: nothing that would run, stop or open a folder is in its menu`, names.length > 0 && !names.some((n) => RUNS.test(n)));
    if (id === "looked") held("looked: nor what would change it", names.every((n) => n.startsWith("Copy")));
    else held("edited: its options are, and it can be deleted", names.includes("Options\u2026") && names.includes("Delete step"));
    await press(await onCard(id, done), "left", 2);
    held(`${id}: pressed twice, the card of one done opens`, await came(() => has(id, `!!${card}`), 5_000));
    await rest(500);
    const [words] = await inCard(id, "[card.textContent]");
    held(`${id}: it says what it gave, and its earlier run (${words})`, words.includes("3 conformers") && words.includes("2 conformers") && !words.includes("run again"));
    held(`${id}: and does not say what running again would drop`, !words.includes("Running again"));
    const pressable = (await buttons(id)).filter((b) => b !== "Close");
    held(`${id}: ${id === "looked" ? "nothing in it can be pressed but Close" : "a run is kept and shown from it"} (${pressable.join(", ")})`, id === "looked" ? !pressable.length : ["Keep", "Show"].every((b) => pressable.includes(b)));
    await key("Escape");
    await until("the card shut", () => has(id, `!${card}`));
    if (id === "looked") await page.evaluate(`document.getElementById("looked").setAttribute("edit", "on")`);
    await enter(id);
    const { holds } = await saved(id, read, CTRL);
    held(`${id}: saved, it is what was given but for what the app finds out by itself (differs: ${differs(only(given), only(holds))})`, told(holds) === told(given));
  }
  for (const parts of ["drawing files", "files steps", "files results"]) {
    await put({ less: { ...SRC, edit: "on", parts } }, "width: 700px; height: 500px");
    await enter("less");
    const { holds } = await saved("less", read, CTRL);
    held(`with parts="${parts}" the file is saved whole (differs: ${differs(only(given), only(holds))})`, told(holds) === told(given));
  }
  await page.send("Emulation.clearDeviceMetricsOverride");
}
