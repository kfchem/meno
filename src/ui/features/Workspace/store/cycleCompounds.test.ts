/** *Number compounds* on a catalytic cycle (utils/compoundNumbers `cycleCompounds`; docs/EDITOR-2D.md, *Catalytic cycles*): from the top, on round the way it goes. */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { ontoCycle } from "../../../../lib/chem/cycle";
import { styleOf } from "../../../../lib/chem/style";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { drawnAt } from "../chem/testdata/reactionStep";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { compoundNumbers, numberedFrom } from "../utils/compoundNumbers";
import { cycleThings, stepsOfCycle } from "../utils/cycles";
import { readWorkspace, workspaceText } from "../utils/workspace";
import type { Cycle } from "../../../../lib/chem/cycle";
import { drawnOf } from "../fileActions";
import { reactionsRead } from "../chem/atomMap";
import { notInReaction } from "../chem/reactionFile";
import { schemeRoles } from "../workflow/schemeRoles";
import type { Model } from "./types";

const R = 9 * L;
const FOUR = ["CCO", "CC=O", "CC(=O)O", "CCN"];
/** An editor on a page with a cycle and these structures on it, each at its angle in degrees: the first's atoms numbered from 1, the next's from 101. */
function page(smiles: string[], at: number[], more: Partial<Cycle> = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const model: Model = { atoms: [], bonds: [] };
  smiles.forEach((s, i) => {
    const a = (at[i] * Math.PI) / 180;
    const d = drawnAt(fromSmiles(s), 1 + 100 * i, R * Math.cos(a), R * Math.sin(a));
    const by = ontoCycle({ x: 0, y: 0, r: R }, cycleThings(d, [], styleOf(emptyWorkspaceDocument().style))[0].box);
    model.atoms.push(...d.atoms.map((x) => ({ ...x, x: x.x + by.x, y: x.y + by.y })));
    model.bonds.push(...d.bonds);
  });
  doc.reset({ ...emptyWorkspaceDocument(), model, nextId: 1000 });
  store.getState().addCycle({ x: 0, y: 0, r: R, ...more });
  const st = () => store.getState();
  /** The number under each structure, in the order they were given: "" for none. */
  const numbers = () => smiles.map((_, i) => st().captions.filter((c) => c.number && c.of && "atom" in c.of && Math.floor((c.of.atom - 1) / 100) === i).map((c) => c.text).join("+"));
  return { doc, st, numbers, cycle: () => st().cycles[0].id };
}

describe("a catalytic cycle's compounds numbered", () => {
  it("are 1 to 4 from the top, clockwise, in one step, each number its structure's own", () => {
    const e = page(FOUR, [90, 0, -90, 180]);
    e.st().numberCompounds({ cycle: e.cycle() });
    expect(e.numbers()).toEqual(["1", "2", "3", "4"]);
    expect(e.st().captions.every((c) => c.marks?.[0]?.bold)).toBe(true);
    // asked again, nothing to write
    const was = e.doc.getState();
    e.st().numberCompounds({ cycle: e.cycle() });
    expect(e.doc.getState()).toBe(was);
    e.doc.undo();
    expect(e.st().captions).toEqual([]);
  });

  it("whatever the order they were drawn in; of two as high at the top, the left one first", () => {
    const e = page(FOUR, [180, -90, 90, 0]);
    e.st().numberCompounds({ cycle: e.cycle() });
    expect(e.numbers()).toEqual(["4", "3", "1", "2"]);
    const square = page(FOUR, [45, -45, -135, 135]);
    square.st().numberCompounds({ cycle: square.cycle() });
    expect(square.numbers()).toEqual(["2", "3", "4", "1"]);
  });

  it("the way the cycle goes, where it is turned anticlockwise", () => {
    const e = page(FOUR, [90, 0, -90, 180], { ccw: true });
    e.st().numberCompounds({ cycle: e.cycle() });
    expect(e.numbers()).toEqual(["1", "4", "3", "2"]);
  });

  it("from the number asked, which is where they start when asked again, also once saved and opened; a compound there twice has one", () => {
    const e = page(["CCO", "CC=O", "OCC", "CCN"], [90, 0, -90, 180]);
    expect(numberedFrom(e.doc.getState(), { cycle: e.cycle() })).toBe(1);
    e.st().numberCompounds({ cycle: e.cycle() }, 5);
    expect(e.numbers()).toEqual(["5", "6", "5", "7"]);
    const o = page([], []);
    o.st().openWorkspace(readWorkspace(workspaceText(e.st()))!);
    expect(numberedFrom(o.doc.getState(), { cycle: o.cycle() })).toBe(5);
    expect(compoundNumbers(o.doc.getState(), { cycle: o.cycle() }, 5).map((c) => c.number)).toEqual([5, 5, 6, 7]);
  });

  it("leaves out what is beside the circle, and words on it; the numbers part no structure from its arrow", () => {
    const e = page(FOUR, [90, 0, -90, 180]);
    e.doc.edit("away", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id > 100 && a.id < 200 ? { ...a, x: a.x + 6 * L } : a)) } }));
    e.st().addCaption("base", R * Math.SQRT1_2, R * Math.SQRT1_2);
    const steps = () => {
      const d = e.doc.getState();
      return stepsOfCycle(d.cycles![0], cycleThings(d.model, d.captions ?? [], styleOf(d.style), d.cycles)).map((s) => [s.before, s.after].map((side) => side.map((ids) => Math.floor((ids[0] - 1) / 100))));
    };
    const was = steps();
    e.st().numberCompounds({ cycle: e.cycle() });
    expect(e.numbers()).toEqual(["1", "", "2", "3"]);
    expect(steps()).toEqual(was);
  });
});

describe("a reaction drawn beside a catalytic cycle", () => {
  /** The cycle of four, and left of it ethane, an arrow and propane, two bonds short of the compound at the cycle's left. */
  const beside = () => {
    const e = page(FOUR, [90, 0, -90, 180]);
    const left = Math.min(...e.st().model.atoms.filter((a) => a.id > 300 && a.id < 400).map((a) => a.x));
    const [from, to] = [fromSmiles("CC"), fromSmiles("CCC")];
    /** A structure, its atoms from `first` on, its right edge at `x`. */
    const put = (m: typeof to, first: number, x: number) => {
      const d = drawnAt(m, first, 0, 0);
      const by = x - Math.max(...d.atoms.map((a) => a.x));
      return { ...d, atoms: d.atoms.map((a) => ({ ...a, x: a.x + by })) };
    };
    const given = put(to, 501, left - 2 * L);
    const start = Math.min(...given.atoms.map((a) => a.x));
    const taken = put(from, 601, start - 6 * L);
    e.doc.edit("scheme", (d) => ({
      ...d,
      model: { atoms: [...d.model.atoms, ...given.atoms, ...taken.atoms], bonds: [...d.model.bonds, ...given.bonds, ...taken.bonds] },
      arrows: [{ id: 900, x: start - 3 * L, y: given.atoms[0].y, angle: 0, length: 4 * L }],
    }));
    const of = (atoms: Iterable<number>) => [...new Set([...atoms].map((id) => Math.floor((id - 1) / 100)))].sort();
    return { ...e, of };
  };

  it("numbered 1 and 2, has the cycle with no numbers start at 3, and still where its own start once it has them; a name of a compound's own is no number", () => {
    const e = beside();
    const from = () => numberedFrom(e.doc.getState(), { cycle: e.cycle() });
    expect(from()).toBe(1);
    e.st().numberCompounds([900]);
    expect(from()).toBe(3);
    const second = e.st().captions.find((c) => c.text === "2")!;
    e.st().updateCaption(second.id, { text: "S7" });
    expect(from()).toBe(2);
    e.st().updateCaption(second.id, { text: "4b" });
    expect(from()).toBe(5);
    e.st().numberCompounds({ cycle: e.cycle() }, 5);
    expect(from()).toBe(5);
    e.st().numberCompounds([900], 11);
    expect(from()).toBe(5);
  });

  it("is numbered without the cycle's compounds, and the cycle without the reaction's", () => {
    const e = beside();
    e.st().numberCompounds([900]);
    const numbered = () => e.of(e.st().captions.flatMap((c) => (c.number && c.of && "atom" in c.of ? [c.of.atom] : [])));
    expect(numbered()).toEqual([5, 6]);
    e.doc.undo();
    e.st().numberCompounds({ cycle: e.cycle() });
    expect(numbered()).toEqual([0, 1, 2, 3]);
  });

  it("is itself alone in a conversation's reading, in a set's roles and in an RXN file, which names the cycle's compounds as left out", () => {
    const e = beside();
    const d = e.doc.getState();
    expect(reactionsRead(d.model, d.arrows[0], d.pluses, d.arrows, d.cycles).map((r) => [e.of(r.reactants.flat()), e.of(r.products.flat())])).toEqual([[[6], [5]]]);
    const structures = [0, 1, 2, 3, 5, 6].map((k) => d.model.atoms.filter((a) => Math.floor((a.id - 1) / 100) === k).map((a) => a.id));
    const roles = schemeRoles(d, { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 }, structures)!;
    expect(roles.roles.map((r) => r?.role ?? null)).toEqual([null, null, null, null, "product", "reactant"]);
    expect(e.of(notInReaction(drawnOf(e.st()))!.atoms)).toEqual([0, 1, 2, 3]);
  });
});
