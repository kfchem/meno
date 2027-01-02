// Each place of a file of version 0.1.39 where a key of a small cage stands, its value kept once the file is read (./tiesSettled): an
// arrow's atom map, the atoms a step names, the molecules in 3D a set holds and a run gave, the step that ran on a cage, and a cage
// bound to a metal - each on a page with other structures beside it.
import { describe, expect, it } from "vitest";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { DrawnRecord, Model } from "../store/types";
import { compoundHash } from "../workflow/compoundOf";
import { recordNow } from "../workflow/entries";
import { ranOn, stateOf } from "../workflow/flow";
import { addSet, addStep, connect } from "../workflow/model";
import { readDrawn } from "./copyPaste";
import { linkOf, signedStill } from "./drawnLink";
import { tiesSettled } from "./tiesSettled";

const idsOf = (m: Model) => m.atoms.map((a) => a.id);
/** `data` as a file holds it, read: its keys of cages this version's. */
const opened = <T extends object>(data: T): T => tiesSettled(JSON.parse(JSON.stringify(data)), readDrawn) as unknown as T;
/** `cage` with naphthalene and a plain norbornane beside it, their ids after its own. */
function beside(cage: Model): Model {
  let id = 1000;
  const more = ["c1ccc2ccccc2c1", "C1CC2CCC1C2"].map((s, k) => {
    const m = drawnFromSmiles(s);
    const at = new Map(m.atoms.map((a) => [a.id, id++]));
    return { atoms: m.atoms.map((a) => ({ ...a, id: at.get(a.id)!, x: a.x + 30 * (k + 1) })), bonds: m.bonds.map((b) => ({ ...b, id: id++, a: at.get(b.a)!, b: at.get(b.b)! })) };
  });
  return { atoms: [...cage.atoms, ...more.flatMap((m) => m.atoms)], bonds: [...cage.bonds, ...more.flatMap((m) => m.bonds)] };
}

describe("norbornene drawn with one bridgehead's hand, which sets nothing", () => {
  const half = drawnFromSmiles("C1=C[C@H]2CCC1C2");
  const ids = idsOf(half);
  const page = beside(half);
  /** What version 0.1.39 wrote of it. */
  const drawnAs = "2;;1:C:0:,2:C:0:,3:C:0:,4:C:0:,5:C:0:,6:C:0:,7:C:0:,|,1-2:2:none,1-6:1:none,2-3:1:none,3-4:1:none,3-7:1:none,4-5:1:none,5-6:1:none,6-7:1:none,|,c3:-1";
  const made = { drawnFrom: ids, drawnAs };

  it("an arrow's atom map stands", () => {
    expect(signedStill(drawnAs, page, ids)).toBe(false);
    const atomMap = { drawnAs, reactant: { drawnFrom: ids }, product: { drawnFrom: [] } };
    expect(signedStill(opened({ ...page, arrows: [{ id: 5000, atomMap }] }).arrows[0].atomMap.drawnAs, page, ids)).toBe(true);
  });

  it("the atoms a step names are still those", () => {
    const steps = [{ names: { atoms: ids, as: drawnAs } }];
    expect(signedStill(opened({ ...page, steps }).steps[0].names.as, page, ids)).toBe(true);
    expect(signedStill(opened({ ...page, flow: { steps } }).flow.steps[0].names.as, page, ids)).toBe(true);
  });

  it("the molecules in 3D a set holds and a run gave are still made from it", () => {
    const now = opened({ ...page, sets: [{ collection: [made] }], steps: [{ runs: [{ results: { molecules: [made], rest: [made] } }] }] });
    const all = [...now.sets[0].collection, ...now.steps[0].runs[0].results.molecules, ...now.steps[0].runs[0].results.rest];
    expect(all.map((m) => linkOf(m, page))).toEqual(["live", "live", "live"]);
  });
});

describe.each([
  ["1-chloro-4-methylbicyclo[2.2.2]octane", "CC12CCC(Cl)(CC1)CC2", "qawchg"],
  ["4-methylbicyclo[2.2.2]octan-1-amine on a square platinum", "Cl[Pt](Cl)([NH3])[NH2]C12CCC(C)(CC1)CC2", "tt5410"],
])("%s, drawn plain", (_, smiles, of) => {
  const cage = drawnFromSmiles(smiles);
  const ids = idsOf(cage);
  const page = beside(cage);
  const record = { of, id: "own", properties: { measured: { value: 7, status: "computed" } } } as unknown as DrawnRecord;

  it("keeps its values, on the page and off it, whose key has changed", () => {
    expect(recordNow(record, page, ids)).not.toBe(record);
    const off = { ...cage, record };
    const now = opened({ ...page, sets: [{ members: [{ structure: ids, record }], drawnCollection: [off] }], steps: [{ runs: [{ results: { drawn: { made: [off], rest: [off] } } }] }] });
    const drawn = now.steps[0].runs[0].results.drawn;
    for (const kept of [now.sets[0].members[0].record, now.sets[0].drawnCollection[0].record, drawn.made[0].record, drawn.rest[0].record]) expect(recordNow(kept, page, ids)).toBe(kept);
  });

  it("a step that ran on it has run, and has not changed, the cage as it was or one bridgehead drawn since; on one edited it has", () => {
    let doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), model: page, molecules3d: [], nextId: 9000 };
    doc = addSet(doc, { x0: -500, y0: -500, x1: 500, y1: 500 });
    doc = addStep(doc, "duplicates", 600, 0);
    doc = connect(doc, { set: doc.sets![0].id }, doc.steps![0].id);
    const on = ranOn(doc, doc.steps![0], "meno")!;
    const is = compoundHash(page, ids)!;
    const was = compoundHash(page, ids, of)!;
    expect(on.structures!.filter((s) => s.endsWith(`:${is}`))).toHaveLength(1);
    const then = on.structures!.map((s) => (s.endsWith(`:${is}`) ? s.slice(0, -is.length) + was : s));
    const steps = [{ ...doc.steps![0], ran: { at: 1, ok: true, said: "done", input: "as 0.1.39 wrote it", on: { ...on, structures: then } } }];
    const read = opened({ ...page, steps }).steps;
    // (the cage with its methyl wedged: another drawing of the one compound)
    const methyl = cage.atoms.find((a) => a.el === "C" && cage.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!.id;
    const wedged = (b: Model["bonds"][number]) => (b.a === methyl || b.b === methyl ? { ...b, a: b.a === methyl ? b.b : b.a, b: methyl, stereo: "up" as const } : b);
    const drawn = { ...page, bonds: page.bonds.map(wedged) };
    const state = (model: Model, of: unknown[]) => stateOf({ ...doc, model, steps: of } as never, of[0] as never, "meno");
    expect([state(page, read), state(drawn, read)]).toEqual(["done", "done"]);
    expect(state(drawn, steps)).toBe("changed");
    const model = { ...page, atoms: page.atoms.map((a) => (a.id === ids[0] ? { ...a, el: "Br" } : a)) };
    const edited = opened({ ...model, steps }).steps;
    expect(state(model, edited)).toBe("changed");
  });
});
