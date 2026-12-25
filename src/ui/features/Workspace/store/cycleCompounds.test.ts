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
