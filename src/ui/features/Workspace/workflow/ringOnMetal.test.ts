/**
 * A ring bound face-on to a metal, laid out and put on the page by a step
 * (utils/importers `layoutOf`; workflow/run `drawnRooms`): every place a
 * number and both rings whole, whatever ids its atoms have; and a workspace
 * saved with what lies nowhere on the page opens again without it
 * (utils/workspace `lyingNowhere`).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: () => ({ id: "stand-in", name: "Stand-in" }),
  chemAtHand: async () => true,
  chemWorker: async () => ({ request: async (op: string) => (op === "analyse" ? { atoms: [], bonds: [] } : { read: true, elements: [] }) }),
}));

import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { drawnBox, layoutOf } from "../../../../utils/importers";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { lyingNowhere, nowhereUnsaved, readWorkspace, workspaceFile, workspaceText } from "../utils/workspace";
import { structuresOf } from "./entries";
import { savedSaid } from "../utils/savedSaid";
import "../../../../testing/runsThere";

// (what a save says of this one thing alone)
const nowhereSaid = (...a: Parameters<typeof nowhereUnsaved>) => savedSaid([nowhereUnsaved(...a)]);

type Drawing = { atoms: { el: string; x: number; y: number }[]; bonds: { a: number; b: number; order: 1 | 2; ends?: number[] }[] };

/** A ring of five carbons seen from the side, its middle at `y`, and the star its metal's bond ends at; the atoms from `from` on. */
function ring(y: number, from: number, metal: number): Drawing {
  const around = [0, 1, 2, 3, 4].map((k) => ({ el: "C", x: L * 0.85 * Math.sin((k * 2 * Math.PI) / 5), y: y + 0.35 * L * 0.85 * Math.cos((k * 2 * Math.PI) / 5) }));
  const five = around.map((_, k) => from + k);
  return {
    atoms: [...around, { el: "*", x: 0, y }],
    bonds: [...five.map((a, k) => ({ a, b: five[(k + 1) % 5], order: (k % 5 === 0 || k === 2 ? 2 : 1) as 1 | 2 })), { a: metal, b: from + 5, order: 1, ends: five }],
  };
}
const FE = { el: "Fe", x: 0, y: 0 };
/** An iron, a cyclopentadienyl over it and an ethyl under it. */
const CP_FE_ETHYL: Drawing = (() => {
  const cp = ring(1.5 * L, 1, 0);
  return { atoms: [FE, ...cp.atoms, { el: "C", x: 0, y: -L }, { el: "C", x: 0.87 * L, y: -1.5 * L }], bonds: [...cp.bonds, { a: 0, b: 7, order: 1 }, { a: 7, b: 8, order: 1 }] };
})();
const FERROCENE: Drawing = (() => {
  const [over, under] = [ring(1.5 * L, 1, 0), ring(-1.5 * L, 7, 0)];
  return { atoms: [FE, ...over.atoms, ...under.atoms], bonds: [...over.bonds, ...under.bonds] };
})();

/** A drawing with its atom `i` given the id `idOf(i)`; `turned`, its atoms listed from the last. */
function drawn(d: Drawing, idOf: (i: number) => number, turned = false): Model {
  const atoms = d.atoms.map((a, i) => ({ id: idOf(i), r: 0.9, ...a }));
  return {
    atoms: turned ? atoms.reverse() : atoms,
    bonds: d.bonds.map(({ a, b, order, ends }, k) => ({ id: 900 + k, a: idOf(a), b: idOf(b), order, stereo: "none" as const, ...(ends ? { endpoints: ends.map(idOf), attach: "all" as const } : {}) })),
  };
}

/** The numbers of a layout, all of them: what it draws and how far it reaches. */
function numbersOf(made: object): number[] {
  const out: number[] = [];
  const read = (v: unknown): void => {
    if (typeof v === "number") out.push(v);
    else if (v && typeof v === "object") Object.values(v).forEach(read);
  };
  read(made);
  return out;
}

const WAYS: [string, (i: number) => number, boolean][] = [
  ["from 0", (i) => i, false],
  ["from 1", (i) => i + 1, false],
  ["far from 0", (i) => i + 341, false],
  ["in no order, its atoms listed from the last", (i) => 500 + ((i * 7) % 13), true],
];

describe("a ring bound to a metal, laid out", () => {
  describe.each([["CpFe-ethyl", CP_FE_ETHYL, 1], ["ferrocene", FERROCENE, 2]] as const)("%s", (_, d, rings) => {
    it.each(WAYS)("its atoms numbered %s: every place a number, a circle in each ring, and as large as ever", (_way, idOf, turned) => {
      const model = drawn(d, idOf, turned);
      const { layout } = layoutOf(model);
      expect(numbersOf(layout).filter((n) => Number.isNaN(n))).toEqual([]);
      // (each circle in its ring's middle, its ring's five bonds round it)
      expect(layout.circles.map((c) => Math.round((c.c.y / L) * 10) / 10).sort((p, q) => q - p)).toEqual([1.5, -1.5].slice(0, rings));
      const box = drawnBox(model);
      const first = drawnBox(drawn(d, (i) => i));
      for (const side of ["minX", "maxX", "minY", "maxY"] as const) expect(box[side], side).toBeCloseTo(first[side], 9);
      expect(box.maxY).toBeGreaterThan(1.5 * L);
      expect(box.minY).toBeLessThan(-1.5 * L);
    });
  });

  it("of a part without all of its ring: no ring bound there, and every place a number still", () => {
    const whole = drawn(CP_FE_ETHYL, (i) => i + 341);
    const part = { atoms: whole.atoms.filter((a) => a.id !== 343), bonds: whole.bonds.filter((b) => b.a !== 343 && b.b !== 343) };
    const { layout } = layoutOf(part);
    expect(numbersOf(layout).filter((n) => Number.isNaN(n))).toEqual([]);
    expect(layout.circles).toEqual([]);
    // (nor is anything else of it taken for a bound ring's: a carbon's unpaired electron is drawn, as where the metal is bound to nothing)
    const radical = { ...part, atoms: part.atoms.map((a) => (a.id === 342 ? { ...a, radical: "doublet" as const } : a)) };
    const unbound = { ...radical, bonds: radical.bonds.map(({ endpoints: _ends, attach: _attach, ...b }) => b) };
    expect(layoutOf(radical).layout).toEqual(layoutOf(unbound).layout);
    expect(layoutOf(radical).layout).not.toEqual(layout);
  });
});

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { store, st: () => store.getState() };
}
const elementsOf = (model: Model, ids: readonly number[]) => ids.map((id) => model.atoms.find((a) => a.id === id)!.el).sort().join("");

describe("a step's structures with a ring on a metal", () => {
  it("lie on the page after a second run as after the first, and the workspace saved then opens with them", async () => {
    const { st } = page();
    st().pasteModel(drawn(CP_FE_ETHYL, (i) => i + 341));
    const far = st().model.atoms[8].id;
    const set = st().addSet({ x0: -8, y0: -8, x1: 8, y1: 8 });
    const step = st().addStep("enumerate", "meno", 30, 0);
    st().connect({ set }, step);
    st().updateStep(step, { options: { way: "substituents", positions: `${far}`, groups: "F\nCl" } });
    for (const run of ["first", "second"]) {
      await st().runStep(step);
      expect(st().steps[0].ran, st().steps[0].ran?.said).toMatchObject({ ok: true });
      expect(structuresOf(st().model), run).toHaveLength(3);
      expect(st().model.atoms.filter((a) => !Number.isFinite(a.x) || !Number.isFinite(a.y)), run).toEqual([]);
    }
    const read = readWorkspace(workspaceText(st()));
    const there = page();
    there.st().openWorkspace(read!);
    expect(structuresOf(there.st().model).map((ids) => elementsOf(there.st().model, ids))).toEqual(["*CCCCCCCFe", "*CCCCCCCFFe", "*CCCCCCCClFe"]);
    expect(there.st().sets.find((b) => b.made?.step === step)?.members).toHaveLength(2);
  });
});

describe("a structure that lies nowhere on the page", () => {
  /** An ethanol and a methylamine in a set, those of the ethanol's atoms in `lost` at no place. */
  function withLost(lost: readonly number[], where: Partial<{ x: number; y: number }> = { x: NaN, y: NaN }) {
    const p = page();
    const { st } = p;
    const ids = [st().addAtom(0, 0, "C")];
    ids.push(st().addAtomBonded(ids[0], 1.5, 0.9, "C", 1));
    ids.push(st().addAtomBonded(ids[1], 3, 0, "O", 1));
    ids.push(st().addAtom(10, 0, "C"));
    ids.push(st().addAtomBonded(ids[3], 11.5, 0.9, "N", 1));
    st().addSet({ x0: -20, y0: -20, x1: 20, y1: 20 });
    const model = { ...st().model, atoms: st().model.atoms.map((a) => (lost.includes(ids.indexOf(a.id)) ? { ...a, ...where } : a)) };
    // (the whole drawing, of which the page shows this: utils/stacks)
    p.store.setState({ model, fullModel: model });
    return { ...p, ids };
  }

  it.each([
    ["one atom of it at no place", [2], { x: NaN }],
    ["its height no number", [0], { y: NaN }],
    ["endlessly far", [1], { x: Infinity }],
    ["all of it", [0, 1, 2], { x: NaN, y: NaN }],
  ] as const)("is left out of the file whole, and the rest opens: %s", async (_, lost, where) => {
    const { st, ids } = withLost(lost, where);
    expect(lyingNowhere(st().model).map((s) => [...s].sort((p, q) => p - q))).toEqual([ids.slice(0, 3)]);
    const read = readWorkspace(workspaceText(st()));
    expect(read).not.toBeNull();
    expect(read!.drawn.atoms.map((a) => a.el)).toEqual(["C", "N"]);
    expect(read!.drawn.bonds).toHaveLength(1);
    expect((await workspaceFile(st())).nowhere).toBe(1);
    // (the page itself is not changed by saving)
    expect(st().model.atoms).toHaveLength(5);
  });

  it("is in no set of the file either", () => {
    const { st, store, ids } = withLost([0]);
    store.setState({ sets: st().sets.map((b) => ({ ...b, members: [{ structure: ids.slice(0, 3) }, { structure: ids.slice(3) }] })) });
    expect(JSON.parse(workspaceText(st())).sets[0].members).toEqual([{ structure: ids.slice(3) }]);
  });

  it("a set at no place does not keep the rest from opening either: it is left out as the file is read, and counted", () => {
    const { st, store } = withLost([]);
    store.setState({ sets: st().sets.map((b) => ({ ...b, x0: NaN })) });
    const read = readWorkspace(workspaceText(st()))!;
    expect(read.drawn.atoms).toHaveLength(5);
    expect(read.leftOut?.set).toBe(1);
  });

  it("is not made of one that has its place", async () => {
    const { st } = withLost([]);
    expect(lyingNowhere(st().model)).toEqual([]);
    expect((await workspaceFile(st())).nowhere).toBe(0);
    expect(readWorkspace(workspaceText(st()))!.drawn.atoms).toHaveLength(5);
  });

  it("is said once the file is saved, counted", () => {
    expect(nowhereSaid(0)).toBeNull();
    expect(nowhereSaid(1)).toBe("Saved, but 1 structure is not in the file: it has no place on the page, where nothing of it is seen.");
    expect(nowhereSaid(1200)).toBe("Saved, but 1,200 structures are not in the file: they have no place on the page, where nothing of them is seen.");
  });
});
