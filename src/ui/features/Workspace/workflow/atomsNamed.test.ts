/**
 * A step whose options name atoms - Enumerate's positions - copied, cut and
 * pasted, saved as a procedure and opened from a file (workflow/atomsNamed;
 * docs/WORKFLOWS.md, *Copying*): it names the pasted atoms, or those it named
 * where they are what they were, or none - never another atom. Known answer: pentane, its third carbon chosen, with
 * Cl is 3-chloropentane, wherever the two are pasted.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: () => ({ id: "stand-in", name: "Stand-in" }),
  chemAtHand: async () => true,
  chemWorker: async () => ({ request: async (op: string) => (op === "analyse" ? { atoms: [], bonds: [] } : { read: true, elements: [] }) }),
}));

import { readMenoFile } from "../../../../lib/doc/menoFile";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, Model } from "../store/types";
import { readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { withoutNames } from "./atomsNamed";
import { partsOf } from "./parts";
import { procedureOf, proceduresSaved, procedureWorkspace, saveProcedure } from "./procedures";
import "../../../../testing/runsThere";

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { store, st: () => store.getState() };
}
type Page = ReturnType<typeof page>;

/** A chain of `n` carbons drawn on a page after an atom since deleted, so that its atoms are not numbered from 1: their ids. */
function chainOf({ st }: Page, n: number): number[] {
  const first = st().addAtom(-20, 0, "C");
  st().setSel({ atoms: new Set([first]), bonds: new Set() });
  st().deleteSelection();
  const chain = [st().addAtom(0, 0, "C")];
  for (let k = 1; k < n; k++) chain.push(st().addAtomBonded(chain[k - 1], 1.5 * k, k % 2 ? 0.9 : 0, "C", 1));
  return chain;
}

/** A page with pentane, and an Enumerate step it goes into, its third carbon chosen - or those at `positions`. */
function pentane(positions = [2]) {
  const p = page();
  const { st } = p;
  const chain = chainOf(p, 5);
  const set = st().addSet({ x0: -5, y0: -5, x1: 15, y1: 5 });
  const step = st().addStep("enumerate", "meno", 40, 0);
  st().connect({ set }, step);
  st().updateStep(step, { options: { way: "substituents", positions: positions.map((k) => chain[k]).join(" "), groups: "Cl" } });
  return { ...p, chain, set, step };
}

/** What a copy of these takes, through the clipboard's text and back. */
function copied(p: Page, { atoms = [], sets = [], steps = [] }: { atoms?: number[]; sets?: number[]; steps?: number[] }): Drawn {
  p.st().setSel({ atoms: new Set(atoms), bonds: new Set(p.st().model.bonds.filter((b) => atoms.includes(b.a) && atoms.includes(b.b)).map((b) => b.id)) });
  p.store.setState({ selFlow: { sets: new Set(sets), steps: new Set(steps) } });
  return readRecord(recordText(partTaken(p.st())!.part))!;
}

const newest = (p: Page) => p.st().steps[p.st().steps.length - 1];
const chosen = (p: Page) => String(newest(p).options!.positions);

/** How many bonds each of a product's chain ends lies from the carbon its Cl is on. */
function endsFromCl(model: Model, atoms: readonly number[]): number[] {
  const near = (id: number) => model.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const el = (id: number) => model.atoms.find((a) => a.id === id)!.el;
  const cl = atoms.find((id) => el(id) === "Cl")!;
  const far = new Map([[near(cl)[0], 0]]);
  for (const id of far.keys()) for (const n of near(id)) if (el(n) === "C" && !far.has(n)) far.set(n, far.get(id)! + 1);
  return [...far].filter(([id]) => near(id).filter((n) => el(n) === "C").length === 1).map(([, d]) => d);
}

/** The products a step gives, run: where the Cl of each is. */
async function products(p: Page, step: number) {
  await p.st().runStep(step);
  const { ran } = p.st().steps.find((s) => s.id === step)!;
  if (!ran?.ok) return ran?.said;
  const members = p.st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!.members!;
  return members.map((m) => ("structure" in m ? endsFromCl(p.st().model, m.structure) : null));
}

const THREE_CHLOROPENTANE = [[2, 2]];
const NONE_CHOSEN = "No positions chosen: choose atoms on the drawing";

describe("a step whose options name atoms, pasted", () => {
  it("gives 3-chloropentane where it was drawn, and in another workspace, where the atoms have other ids", async () => {
    const here = pentane();
    const drawn = copied(here, { atoms: here.chain, sets: [here.set], steps: [here.step] });
    expect(await products(here, here.step)).toEqual(THREE_CHLOROPENTANE);
    const there = page();
    there.st().pasteModel(drawn);
    expect(there.st().model.atoms.map((a) => a.id)).not.toEqual(here.chain);
    expect(chosen(there)).toBe(String(there.st().model.atoms[2].id));
    expect(await products(there, newest(there).id)).toEqual(THREE_CHLOROPENTANE);
  });

  it("names the pasted drawing's atoms in the same workspace, each of several, the first step's left as they are", () => {
    const p = pentane([1, 3]);
    p.st().pasteModel(copied(p, { atoms: p.chain, sets: [p.set], steps: [p.step] }));
    const pasted = p.st().model.atoms.map((a) => a.id).filter((id) => !p.chain.includes(id));
    expect(chosen(p)).toBe(`${pasted[1]} ${pasted[3]}`);
    expect(p.st().steps[0].options!.positions).toBe(`${p.chain[1]} ${p.chain[3]}`);
  });

  it("names the same atoms in the workspace saved and opened again", async () => {
    const p = pentane();
    const again = page();
    again.st().openWorkspace(readWorkspace(workspaceText(p.st()))!);
    expect(again.st().model.atoms.map((a) => a.id)).toEqual(p.chain);
    expect(chosen(again)).toBe(String(p.chain[2]));
    expect(await products(again, newest(again).id)).toEqual(THREE_CHLOROPENTANE);
  });

  it("copied without its drawing, goes on naming the atoms it named in the same workspace", () => {
    const p = pentane();
    p.st().pasteModel(copied(p, { steps: [p.step] }));
    expect(p.st().steps).toHaveLength(2);
    expect(chosen(p)).toBe(String(p.chain[2]));
    expect(newest(p)).not.toHaveProperty("names");
  });

  it("goes on naming them whatever is done to another structure on the page meanwhile", () => {
    const p = pentane();
    const other = p.st().addAtom(-20, 20, "C");
    const drawn = copied(p, { steps: [p.step] });
    p.st().addAtomBonded(other, -20, 21.5, "O", 1);
    p.st().pasteModel(drawn);
    expect(chosen(p)).toBe(String(p.chain[2]));
  });

  it("names none where an atom it named was deleted before it was copied", () => {
    const p = pentane([2, 4]);
    p.st().setSel({ atoms: new Set([p.chain[4]]), bonds: new Set() });
    p.st().deleteSelection();
    p.st().pasteModel(copied(p, { steps: [p.step] }));
    expect(p.st().steps).toHaveLength(2);
    expect(chosen(p)).toBe("");
  });

  it("copied without its drawing, names none in another workspace, though atoms there have the same ids", async () => {
    const here = pentane();
    const drawn = copied(here, { steps: [here.step] });
    const there = page();
    // (hexane: its first five carbons have the ids of pentane's)
    expect(chainOf(there, 6).slice(0, 5)).toEqual(here.chain);
    there.st().pasteModel(drawn);
    expect(chosen(there)).toBe("");
    expect(newest(there).options).toMatchObject({ way: "substituents", groups: "Cl" });
    const set = there.st().addSet({ x0: -5, y0: -5, x1: 25, y1: 5 });
    there.st().connect({ set }, newest(there).id);
    expect(await products(there, newest(there).id)).toBe(NONE_CHOSEN);
  });

  it("names none where the drawing it was chosen on is another by then", () => {
    const p = pentane();
    const drawn = copied(p, { steps: [p.step] });
    p.st().addAtomBonded(p.chain[4], 8, 1, "O", 1);
    p.st().pasteModel(drawn);
    expect(chosen(p)).toBe("");
  });

  it("names none where only some of the atoms it named were copied with it: never fewer positions unsaid", () => {
    const p = pentane([0, 4]);
    p.st().pasteModel(copied(p, { atoms: p.chain.slice(0, 2), steps: [p.step] }));
    expect(chosen(p)).toBe("");
  });

  it("names none, copied by a version that did not say which structure it named", () => {
    const p = pentane();
    const drawn = copied(p, { steps: [p.step] });
    drawn.flow!.steps = drawn.flow!.steps.map(({ names: _n, ...s }) => s);
    p.st().pasteModel(drawn);
    expect(chosen(p)).toBe("");
  });

  it("carries nothing more for a step that names no atom", () => {
    const p = pentane([]);
    expect(copied(p, { steps: [p.step] }).flow!.steps[0]).not.toHaveProperty("names");
  });
});

describe("a procedure of a step whose options name atoms", () => {
  it("names none, saved now or before, its other options as they are", () => {
    const p = pentane();
    const parts = partsOf(p.st(), new Set([p.set]), new Set([p.step]));
    expect(parts.steps[0].options!.positions).toBe(String(p.chain[2]));
    const id = saveProcedure("Chlorides", parts);
    const saved = proceduresSaved().find((x) => x.id === id)!;
    expect(saved.parts.steps[0].options).toEqual({ way: "substituents", positions: "", groups: "Cl" });
    expect(procedureOf({ id: "p-1", name: "Before", saved: 1, flow: parts })!.parts.steps[0].options!.positions).toBe("");
    useAppSettings.getState().setProcedures([]);
  });

  it("leaves a step that names no atom the same", () => {
    const step = { id: 1, kind: "enumerate" as const, x: 0, y: 0, options: { way: "lists", lists: "R1: Me" } };
    expect(withoutNames(step)).toBe(step);
  });
});

describe("a file whose step names atoms, opened", () => {
  const opened = (text: string) => {
    const p = page();
    p.st().openWorkspace(readWorkspace(text)!, true);
    return p;
  };

  it("a procedure shared by an earlier version, which kept the page's atoms, names none: a structure pasted into its set has none of its atoms taken for them", async () => {
    const here = pentane();
    const parts = partsOf(here.st(), new Set([here.set]), new Set([here.step]));
    const there = opened(readMenoFile(await procedureWorkspace({ id: "p-1", name: "Before", saved: 1, parts })).workspace);
    expect(chosen(there)).toBe("");
    expect(newest(there).options).toMatchObject({ way: "substituents", groups: "Cl" });
    const set = there.st().sets.find((b) => !b.made)!;
    const drawn = copied(here, { atoms: here.chain });
    there.st().pasteModel({ ...drawn, atoms: drawn.atoms.map((a) => ({ ...a, x: a.x + set.x0 + 1, y: a.y + set.y0 + 1 })) });
    // (the file's step named the third carbon there by its number, and an atom has that number here)
    expect(there.st().model.atoms.map((a) => a.id)).toContain(here.chain[2]);
    expect(await products(there, newest(there).id)).toBe(NONE_CHOSEN);
    there.st().updateStep(newest(there).id, { options: { ...newest(there).options, positions: String(there.st().model.atoms[2].id) } });
    expect(await products(there, newest(there).id)).toEqual(THREE_CHLOROPENTANE);
  });

  it("a workspace names the atoms it named, as they were written - and none where one of them had been deleted", () => {
    const p = pentane([1, 3]);
    p.st().updateStep(p.step, { options: { ...newest(p).options, positions: `${p.chain[3]}, ${p.chain[1]}` } });
    expect(chosen(opened(workspaceText(p.st())))).toBe(`${p.chain[3]}, ${p.chain[1]}`);
    p.st().setSel({ atoms: new Set([p.chain[3]]), bonds: new Set() });
    p.st().deleteSelection();
    expect(chosen(p)).toBe(`${p.chain[3]}, ${p.chain[1]}`);
    expect(chosen(opened(workspaceText(p.st())))).toBe("");
  });

  it("a workspace names the atoms of a structure one of its sets holds off the page", async () => {
    const p = pentane();
    await p.st().runStep(p.step);
    const out = p.st().sets.find((b) => b.made?.step === p.step && b.made.exit === "out")!;
    const [product] = out.members!.flatMap((m) => ("structure" in m ? [m.structure] : []));
    const cl = product.find((id) => p.st().model.atoms.find((a) => a.id === id)!.el === "Cl")!;
    const end = product.find((id) => id !== cl && p.st().model.bonds.filter((b) => b.a === id || b.b === id).length === 1)!;
    const next = p.st().addStep("enumerate", "meno", 80, 0);
    p.st().updateStep(next, { options: { way: "substituents", positions: String(end), groups: "Br" } });
    p.st().connect({ set: out.id }, next);
    expect(p.st().model.atoms.map((a) => a.id)).not.toContain(end);
    const again = opened(workspaceText(p.st()));
    expect(again.st().steps.find((s) => s.id === next)!.options!.positions).toBe(String(end));
  });
});
