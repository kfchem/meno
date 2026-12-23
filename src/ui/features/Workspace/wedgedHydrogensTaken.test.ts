import { describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, storeOf } from "./store";
import type { Atom, Bond, Model } from "./store/types";
import { createWorkspaceDocument } from "./document";
import { abbreviationFromSelection } from "./chem/abbreviationFromSelection";
import { cipAnswersOf, cipJobsOf, cipMarksFrom } from "./chem/cipMarks";
import { cleanUp } from "./chem/cleanUp";
import { drawnSmiles } from "./chem/drawnSmiles";
import { structureFromSmiles, withoutStereoOpen } from "./chem/fromSmiles";
import { dragsSelection } from "./store/slices/selectionSlice";
import { selectionMover } from "./utils/dragSelection";
import { partTaken } from "./utils/partTaken";
import { atomsTaken } from "./utils/selection";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../lib/chem/cleanUpOptions";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { styleOf } from "../../../lib/chem/style";
import bench from "../../../../scripts/layout/molecules.json";
import heldout from "../../../../scripts/layout/heldout.json";
import { measured } from "../../../testing/timeouts";

// An H drawn on a wedge says the configuration of the atom it is on, and goes where that atom goes, selected or not: in a copy, a cut,
// a drag, a turn, a delete (docs/EDITOR-2D.md, *Selecting*). Known answers: the stereocentres a copy states against those the page
// states, and the atoms taken, picked by hand.

vi.mock("../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

type Drawn = Pick<Model, "atoms" | "bonds">;

function page(model?: Drawn) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  if (model) doc.edit("draw", (d) => ({ ...d, model: { atoms: [...model.atoms], bonds: [...model.bonds] }, nextId: 1000 }));
  const st = store.getState;
  return {
    doc,
    store,
    st,
    model: () => st().model,
    /** Selected as Ctrl and clicks select: these atoms, these bonds, and nothing that goes with them. */
    pick: (atoms: Iterable<number>, bonds: Iterable<number> = []) => st().setSel({ atoms: new Set(atoms), bonds: new Set(bonds) }),
    clean: (options: Partial<CleanUpOptions> = {}) => cleanUp(store, [...atomsTaken(st().model, st().sel)], { ...CLEAN_UP_DEFAULTS, ...options }, { part: st().sel }),
  };
}
type Page = ReturnType<typeof page>;

const smilesOf = (name: string) => bench.molecules.concat(heldout.molecules).find((m) => m.name === name)!.smiles!;
const all = (m: Drawn): [number[], number[]] => [m.atoms.map((a) => a.id), m.bonds.map((b) => b.id)];
const among = (m: Drawn, ids: ReadonlySet<number>) => m.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)).map((b) => b.id);

/** A structure of the bench on a page, cleaned up with no H's drawn: its centres told by wedges in its skeleton. */
async function drawn(name: string): Promise<Page> {
  const p = page();
  p.st().pasteModel(withoutStereoOpen(await structureFromSmiles(smilesOf(name), styleOf(p.doc.getState().style))));
  p.pick(...all(p.model()));
  await p.clean({ hydrogens: "none" });
  return p;
}

/** The R's and S's a drawing states, by the atom. */
function centres(m: Drawn): Map<number, string> {
  const jobs = cipJobsOf(m as Model, { atoms: m.atoms.map((a) => a.id), bonds: [] });
  return new Map([...cipMarksFrom(jobs, jobs.map(cipAnswersOf)).centres].map(([id, letter]) => [id, String(letter)]));
}
/** How many centres the SMILES of a drawing states. */
const stated = (m: Drawn) => (drawnSmiles(m as never) ?? "").match(/\[[^\]]*@[^\]]*\]/g)?.length ?? 0;
const ids = (things: readonly { id: number }[] | undefined) => (things ?? []).map((x) => x.id).sort((x, y) => x - y);
const sorted = (xs: Iterable<number>) => [...xs].sort((x, y) => x - y);

describe.each([
  ["Estradiol", 5, 3],
  ["Cholesterol", 8, 4],
  ["Morphine", 5, 3],
  ["Strychnine", 6, 5],
  ["Romidepsin", 4, 2],
] as const)("%s, its %i centres told by wedges, %i of them by an H's: every atom but those H's picked", (name, count, hs) => {
  const cleaned = async () => {
    const p = await drawn(name);
    p.pick(...all(p.model()));
    await p.clean();
    const heavy = new Set(p.model().atoms.filter((a) => a.el !== "H").map((a) => a.id));
    expect([p.model().atoms.length - heavy.size, centres(p.model()).size, stated(p.model())]).toEqual([hs, count, count]);
    return { ...p, heavy };
  };
  const PICKS: [string, (p: Page & { heavy: Set<number> }) => void][] = [
    ["the atoms", (p) => p.pick(p.heavy)],
    ["the bonds", (p) => p.pick([], among(p.model(), p.heavy))],
    ["the atoms and the bonds", (p) => p.pick(p.heavy, among(p.model(), p.heavy))],
  ];

  it.each(PICKS)("%s: a copy has every centre as the page has it, a drag and a turn-over keep them", async (_, pick) => {
    const p = await cleaned();
    const was = p.model();
    pick(p);
    const copy = partTaken(p.st())!.part;
    expect([ids(copy.atoms), ids(copy.bonds)]).toEqual([ids(was.atoms), ids(was.bonds)]);
    expect([centres(copy), stated(copy)]).toEqual([centres(was), count]);

    selectionMover(p.store, "drag").to(3 * L, 2 * L);
    expect(p.model().atoms.map((a) => [a.id, a.x, a.y])).toEqual(was.atoms.map((a) => [a.id, expect.closeTo(a.x + 3 * L, 6), expect.closeTo(a.y + 2 * L, 6)]));
    p.st().turnSelectionOver("vertical");
    expect(centres(p.model())).toEqual(centres(was));
  }, measured(1_300));

  it("Delete and Cut leave none of it, and one undo brings all of it back", async () => {
    const p = await cleaned();
    const was = p.model();
    p.pick(p.heavy);
    expect(partTaken(p.st())!.cut).toBeUndefined();
    p.st().deleteSelection();
    expect([p.model().atoms, p.model().bonds]).toEqual([[], []]);
    p.doc.undo();
    expect(p.model()).toEqual(was);
  }, measured(900));
});

describe("a part of a structure picked, cleaned up and copied", () => {
  const leftHalf = (m: Drawn) => {
    const middle = m.atoms.map((a) => a.x).sort((x, y) => x - y)[Math.floor(m.atoms.length / 2)];
    return m.atoms.filter((a) => a.x <= middle);
  };

  it.each<[string, string, number, number, (m: Drawn) => Atom[]]>([
    ["Reserpine", "its left half", 6, 3, leftHalf],
    ["Cholesterol", "its left half", 8, 4, leftHalf],
    ["Strychnine", "its left half", 6, 1, leftHalf],
  ])("%s, %s: of its %i centres the copy states %i, before the Clean-up and after", async (name, _, whole, count, part) => {
    const p = await drawn(name);
    const held = new Set(part(p.model()).map((a) => a.id));
    p.pick(held, among(p.model(), held));
    const copied = () => stated(partTaken(p.st())!.part);
    expect([stated(p.model()), copied()]).toEqual([whole, count]);
    await p.clean();
    expect([stated(p.model()), copied()]).toEqual([whole, count]);
  }, measured(1_800));

  it.each<[string, number, number]>([["Paclitaxel", 11, 2], ["Bryostatin 1", 11, 5]])("%s cleaned up, then all picked but one end and the H's drawn: the copy states all %i centres, its %i H's with it", async (name, count, hs) => {
    const p = await drawn(name);
    p.pick(...all(p.model()));
    await p.clean();
    const was = p.model();
    const heavy = was.atoms.filter((a) => a.el !== "H");
    const end = heavy.find((a) => was.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!;
    p.pick(heavy.flatMap((a) => (a === end ? [] : a.id)));
    const copy = partTaken(p.st())!.part;
    expect([was.atoms.length - copy.atoms.length, copy.atoms.filter((a) => a.el === "H").length, stated(was), stated(copy)]).toEqual([1, hs, count, count]);
  }, measured(1_800));

  it("Estradiol, every bond picked and no atom, cleaned up: the copy has its 5 centres", async () => {
    const p = await drawn("Estradiol");
    p.pick([], p.model().bonds.map((b) => b.id));
    expect(stated(partTaken(p.st())!.part)).toBe(5);
    await p.clean();
    expect([stated(partTaken(p.st())!.part), stated(p.model())]).toEqual([5, 5]);
  }, measured(900));
});

/** An atom, and a bond drawn from `a`. */
const atom = (id: number, el: string, x: number, y: number, more: Partial<Atom> = {}): Atom => ({ id, el, r: 0.9, x: x * L, y: y * L, ...more });
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });
/** C1 of a butan-2-ol: its ethyl (2, 3), its methyl (4), its O (5), and an H (6) on a wedge from it, or what `h` and `on` make of it. */
const butanol = (h: Partial<Atom> = {}, on: Partial<Bond> = { stereo: "up" }): Drawn => ({
  atoms: [atom(1, "C", 0, 0), atom(2, "C", 0.87, 0.5), atom(3, "C", 1.73, 0), atom(4, "C", -0.87, 0.5), atom(5, "O", 0, -1), atom(6, "H", 0.7, -0.7, h)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 1, 4), bond(14, 1, 5), bond(15, 1, 6, on)],
});

describe("which H goes along with the atom it is on", () => {
  const taken = (p: Page) => {
    const t = partTaken(p.st())!;
    return { copied: ids(t.part.atoms), cut: ids((t.cut ?? t.part).atoms), moved: sorted(atomsTaken(p.model(), p.st().sel)) };
  };

  it.each<[string, Partial<Bond>]>([["up", { stereo: "up" }], ["down", { stereo: "down" }], ["wavy", { stereo: "wavy" }]])("one on a bond drawn %s", (_, on) => {
    const p = page(butanol({}, on));
    p.pick([1, 5]);
    expect(taken(p)).toEqual({ copied: [1, 5, 6], cut: [1, 5, 6], moved: [1, 5, 6] });
    p.pick([1, 2, 3, 4, 5]);
    expect(taken(p)).toEqual({ copied: [1, 2, 3, 4, 5, 6], cut: [1, 2, 3, 4, 5, 6], moved: [1, 2, 3, 4, 5, 6] });
  });

  it.each<[string, Partial<Atom>, Partial<Bond>]>([
    ["a deuterium", { isotope: 2 }, { stereo: "up" }],
    ["a tritium", { isotope: 3 }, { stereo: "down" }],
    ["a hydride", { charge: -1 }, { stereo: "up" }],
    ["an H with a map number", { map: 6 }, { stereo: "up" }],
    ["an H on a plain bond", {}, {}],
    ["an H on a hydrogen bond", {}, { hydrogen: true } as never],
  ])("not %s, left out: it is an atom of its own", (_, h, on) => {
    const p = page(butanol(h, on));
    p.pick([1, 5]);
    expect(taken(p)).toEqual({ copied: [1, 5], cut: [1, 5], moved: [1, 5] });
    p.st().deleteSelection();
    expect(ids(p.model().atoms)).toContain(6);
  });

  it("not the H of a metal, nor the other H of H2", () => {
    const metal = page({ atoms: [atom(1, "Rh", 0, 0), atom(2, "Cl", 1, 0), atom(3, "H", 0, 1)], bonds: [bond(11, 1, 2), bond(12, 1, 3, { stereo: "up" })] });
    metal.pick([1, 2]);
    expect(taken(metal)).toEqual({ copied: [1, 2], cut: [1, 2], moved: [1, 2] });
    const h2 = page({ atoms: [atom(1, "H", 0, 0), atom(2, "H", 1, 0), atom(3, "O", 5, 0)], bonds: [bond(11, 1, 2, { stereo: "up" })] });
    h2.pick([1, 3]);
    expect(taken(h2)).toEqual({ copied: [1, 3], cut: [1, 3], moved: [1, 3] });
  });

  it("an H picked alone is taken alone, and deleted alone", () => {
    const p = page(butanol());
    p.pick([6]);
    expect(taken(p)).toEqual({ copied: [6], cut: [6], moved: [6] });
    p.st().deleteSelection();
    expect(ids(p.model().atoms)).toEqual([1, 2, 3, 4, 5]);
  });

  it("one atom picked: copied, cut and deleted with its H; dragged, it moves by itself in its structure", () => {
    const p = page(butanol());
    p.pick([1]);
    expect(taken(p)).toEqual({ copied: [1, 6], cut: [1, 6], moved: [1] });
    expect(dragsSelection(p.st(), 1)).toBe(false);
    p.st().deleteSelection();
    // (its methyl, left with no bond, with it: a bare carbon is only the meeting of its bonds)
    expect(ids(p.model().atoms)).toEqual([2, 3, 5]);
  });

  it("an atom deleted under the pointer: its H goes with it", () => {
    const p = page(butanol());
    p.st().deleteAtom(1);
    expect(ids(p.model().atoms)).toEqual([2, 3, 5]);
    p.doc.undo();
    p.st().deleteAtom(5);
    expect(ids(p.model().atoms)).toEqual([1, 2, 3, 4, 6]);
  });

  it("a bond picked alone: copied with its two atoms and their H's, moved with them - and cut and deleted alone", () => {
    const p = page(butanol());
    p.pick([], [14]);
    const t = partTaken(p.st())!;
    expect([ids(t.part.atoms), ids(t.part.bonds), ids(t.cut!.atoms), ids(t.cut!.bonds)]).toEqual([[1, 5, 6], [14, 15], [], [14]]);
    expect(sorted(atomsTaken(p.model(), p.st().sel))).toEqual([1, 5, 6]);
    p.st().deleteSelection();
    expect([ids(p.model().atoms), ids(p.model().bonds)]).toEqual([[1, 2, 3, 4, 5, 6], [11, 12, 13, 15]]);
  });

  it("what is selected stays as it was picked: the H is taken along, not selected", () => {
    const p = page(butanol());
    p.pick([1, 5], [14]);
    partTaken(p.st());
    selectionMover(p.store, "drag").to(L, 0);
    expect([sorted(p.st().sel.atoms), sorted(p.st().sel.bonds)]).toEqual([[1, 5], [14]]);
    expect(p.model().atoms.find((a) => a.id === 6)!.x).toBeCloseTo(1.7 * L, 6);
  });

  it("a group picked without the H at its centre is saved as an abbreviation, by its one bond to the rest", () => {
    const p = page(butanol());
    p.pick([1, 2, 3, 4]);
    const made = abbreviationFromSelection(p.model(), atomsTaken(p.model(), p.st().sel));
    // (an abbreviation keeps no wedge, and says so)
    expect(made).toEqual({ smiles: "*C(CC)(C)[H]", notKept: expect.any(String) });
  });
});
