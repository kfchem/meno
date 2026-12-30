// What is asked of a selection before the part that does it (./workflow) has come: done to what was selected as that then stands, once, as one
// step of Undo with its frame fitted, and letting go of nothing the person has gone on to - the same as with the part there.
import { beforeAll, expect, it, vi } from "vitest";
import { Suspense } from "react";
import "../../../../test/pluginsInPlace";
import { takeSteps, holdSteps } from "../../../../lib/doc/takeSteps";
import { DrawnLayoutProvider } from "../components/DrawnLayout";
import { mountedOn } from "../components/pageMounted.fixture";
import SelectionPort2D from "../components/SelectionPort2D";
import type { HitHandlers } from "../pageGl/PageHits";
import { documentOf } from "../store";
import { addSet } from "../workflow/model";
import { onceThere, saidOn, undoOfWaiting } from "./asked";
import { giveLater, type Doors } from "./registry";

const layer = vi.hoisted(() => ({ on: null as unknown }));
vi.mock("../pageGl/PageLayer", () => ({ default: (props: { on: unknown }) => ((layer.on = props.on), null) }));

/** What the window hears, by the page that asked last: each page is told its own alone. */
let turn = 0;
const heard = new Map<string, Map<(e: unknown) => void, number>>();
const hearing = (k: string) => heard.get(k) ?? heard.set(k, new Map()).get(k)!;
const listening = () => [...heard.values()].reduce((n, fs) => n + fs.size, 0);

let made = 0;
/** A page with a chain of three drawn on it, selected, another beside it whose end lies over the frame it would take; and its port. */
async function selected() {
  const mine = (turn = ++made);
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Suspense fallback={null}>
        <SelectionPort2D />
      </Suspense>
    </DrawnLayoutProvider>
  ));
  vi.stubGlobal("window", { ...window, addEventListener: (k: string, f: () => void) => void hearing(k).set(f, turn), removeEventListener: (k: string, f: () => void) => void hearing(k).delete(f) });
  Object.assign(document.documentElement, { dataset: {} });
  const canvas = p.three.gl.domElement;
  Object.assign(canvas, { closest: () => null, getRootNode: () => ({ elementFromPoint: () => canvas }) });
  const st = p.store.getState;
  const doc = documentOf(p.store)!;
  const said: string[] = [];
  saidOn(p.store, (words) => said.push(words));
  holdSteps(doc, (n) => undoOfWaiting(p.store, n));
  const chain = (at: readonly (readonly [number, number])[]) => at.map(([x, y]) => (st().addAtom(x, y, "C"), st().model.atoms.slice(-1)[0].id)).map((id, k, ids) => (k && st().addBond(ids[k - 1], id, 1), id));
  let ids: number[] = [], beside: number[] = [];
  await p.does(() => void (ids = chain([[0, 0], [1.2, 0.7], [2.4, 0]])));
  await p.does(() => void (beside = chain([[1.2, -0.5], [1.2, -2], [1.2, -3.5]])));
  await p.does(() => st().setSel({ atoms: new Set(ids), bonds: new Set() }));
  const on = layer.on as HitHandlers;
  const event = (type: string, x: number, y: number) => ({ type, button: 0, clientX: x, clientY: y, key: type === "keydown" ? "Escape" : undefined, stopPropagation: () => undefined, preventDefault: () => undefined });
  const say = (type: string, x = 400, y = 300) => p.does(() => [...hearing(type)].forEach(([f, of]) => of === mine && f(event(type, x, y))));
  const press = () => p.does(() => on.down!("port:selection", "port", { event: event("pointerdown", 400, 300) } as never));
  const at = doc.getState();
  return {
    ...p, st, doc, said, ids, beside, say, press, at,
    click: async () => (await press(), await say("pointerup")),
    /** The steps made since the page stood as it does here, by their names. */
    steps: () => {
      let n = 0;
      while (n < 9 && doc.peek(-n) !== at) n++;
      return n;
    },
    frame: () => st().sets.map(({ x0, y0, x1, y1 }) => [x0, y0, x1, y1]),
    drawn: () => st().model.atoms.map(({ x, y }) => [x, y]),
  };
}
type Page = Awaited<ReturnType<typeof selected>>;

const pages: Record<string, Page> = {};
/** The wire each page had as the part had come. */
const wires: Record<string, unknown> = {};
const page = async (name: string, asked: (p: Page) => Promise<unknown>) => {
  pages[name] = await selected();
  await asked(pages[name]);
};

// (each asks while the part is still to come; it comes once, for all of them)
beforeAll(async () => {
  let come: (door: Doors["workflow"]) => void = () => {};
  giveLater("workflow", () => new Promise((there) => (come = there)));
  await page("twice", async (p) => (await p.click(), await p.click()));
  await page("moved", async (p) => (await p.click(), await p.does(() => p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (p.ids.includes(a.id) ? { ...a, x: a.x + 40 } : a)) } })))));
  await page("grown", async (p) => (await p.click(), await p.does(() => void p.st().addAtomBonded(p.ids[2], 3.6, 0.7, "C", 1))));
  await page("gone", async (p) => (await p.click(), await p.does(() => p.doc.edit("delete", (d) => ({ ...d, model: { atoms: d.model.atoms.filter((a) => !p.ids.includes(a.id)), bonds: d.model.bonds.filter((b) => !p.ids.includes(b.a)) } })))));
  await page("elsewhere", async (p) => {
    await p.press();
    await p.say("pointermove", 480, 310);
    await p.say("pointerup", 480, 310);
    await p.does(() => p.st().setSel({ atoms: new Set(p.beside), bonds: new Set() }));
  });
  await page("drawn since", async (p) => (await p.click(), await p.does(() => void p.st().addAtom(20, 20, "O"))));
  await page("undone", async (p) => (await p.click(), await p.does(() => void takeSteps(p.doc, -1))));
  await page("undone since", async (p) => (await p.click(), await p.does(() => void p.st().addAtom(20, 20, "O")), await p.does(() => void takeSteps(p.doc, -1))));
  await page("typing", async (p) => (await p.click(), await p.does(() => p.st().setCaptionEdit({ id: null, at: { x: 9, y: 9 } }))));
  await page("put otherwise", (p) => p.does(() => onceThere("workflow", p.store, () => void p.doc.edit("put a set", (d) => addSet(d, { x0: -1, y0: -0.7, x1: 3.4, y1: 2 })))));
  await page("escaped", async (p) => (await p.press(), await p.say("pointermove", 480, 310), await p.say("keydown")));
  await page("left", async (p) => (await p.press(), await p.say("pointermove", 480, 310), await p.say("blur")));
  expect(Object.values(pages).map((p) => p.st().sets.length)).toEqual(Object.keys(pages).map(() => 0));
  come({} as Doors["workflow"]);
  await pages.twice.does(() => new Promise((r) => setTimeout(r, 20)));
  for (const name of ["escaped", "left"]) wires[name] = pages[name].st().wireDrag;
  // (and one asked for with the part there, its press let go as the page settles frames then)
  await page("there", async (p) => {
    const was = p.doc.getState();
    await p.click();
    await p.does(() => p.st().settleFrames(was));
  });
});

it("pressed twice, the set is there once, fitted, its neighbour eased out of it: as with the part there, one step of Undo", async () => {
  const { twice: p, there } = pages;
  expect(p.frame()).toHaveLength(1);
  expect(p.frame()).toEqual(there.frame());
  expect(p.drawn()).toEqual(there.drawn());
  expect(p.drawn()[3][1]).toBeLessThan(-0.6);
  expect([p.steps(), there.steps(), p.st().sel.atoms.size, p.said]).toEqual([1, 1, 0, []]);
  await p.does(() => void takeSteps(p.doc, -1));
  expect(p.doc.getState()).toBe(p.at);
});

it("what was moved or drawn on meanwhile is in the set as it stands now, and with nothing of it left none is made", () => {
  const { moved, grown, gone } = pages;
  expect(moved.st().sets.map((s) => s.members?.length)).toEqual([1]);
  expect(moved.frame()[0][0]).toBeGreaterThan(38);
  expect([grown.st().sets.length, grown.steps(), grown.st().sel.atoms.size]).toEqual([1, 2, 0]);
  expect(grown.frame()[0][2]).toBeGreaterThan(3.6);
  expect([gone.st().sets.length, gone.steps(), gone.said]).toEqual([0, 1, []]);
});

it("what was selected since stays selected, and no Quick Add opens over it", () => {
  const p = pages.elsewhere;
  expect([p.st().sets.length, [...p.st().sel.atoms], p.st().quickAdd]).toEqual([1, p.beside, null]);
});

it("is a step of its own after what was drawn since, its fit in it", async () => {
  const p = pages["drawn since"];
  expect([p.st().sets.length, p.steps()]).toEqual([1, 2]);
  await p.does(() => void takeSteps(p.doc, -1));
  expect([p.st().sets.length, p.st().model.atoms.length, p.drawn()[3]]).toEqual([0, 7, [1.2, -0.5]]);
});

it("comes between two of the person's steps, not while words are typed", async () => {
  const p = pages.typing;
  expect(p.st().sets).toHaveLength(0);
  await p.does(() => p.st().setCaptionEdit(null));
  expect([p.st().sets.length, p.steps()]).toEqual([1, 1]);
});

it("is one step to undo with what its frame moves, whatever made it", () => {
  const p = pages["put otherwise"];
  expect([p.st().sets.length, p.steps(), p.drawn()[3][1] < -0.6]).toEqual([1, 1, true]);
});

it("asked last, is what an Undo takes back, and nothing else; one of what was done since lets go of it, and that can be redone", async () => {
  const { undone, "undone since": since } = pages;
  expect([undone.st().sets.length, undone.doc.getState() === undone.at]).toEqual([0, true]);
  expect([since.st().sets.length, since.st().model.atoms.length, since.said]).toEqual([0, 6, []]);
  await since.does(() => void takeSteps(since.doc, 1));
  expect(since.st().model.atoms).toHaveLength(7);
});

it("Escape and the window left end the wire, not the set", async () => {
  for (const name of ["escaped", "left"]) expect([pages[name].st().sets.length, wires[name], pages[name].st().quickAdd]).toEqual([1, null, null]);
  await pages.left.say("pointerup", 480, 310);
  expect([pages.escaped.st().quickAdd, pages.left.st().quickAdd, listening()]).toEqual([null, null, 0]);
});
