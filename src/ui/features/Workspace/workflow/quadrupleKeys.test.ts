/**
 * A triple bond made a quadruple one, and the other way, is a change of the structure (lib/chem/perception/graph `orderSaid`): what was
 * worked out for the structure before is taken away and said, and the molecule in 3D made of it, a step run on it and an atom map of it
 * are each of another drawing. A structure without such a bond has the keys it had: nothing in a workspace of before is marked changed.
 */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, Bond, Model, Molecule3D } from "../store/types";
import { exportRefusal, mapStanding } from "../chem/atomMap";
import { givenKept, keepGiven } from "../chem/givenKept";
import { changesCounted } from "../conversation/changesSaid";
import { bondKindMenu, type BondKindName } from "../utils/bondKinds";
import { linkOf, signatureOf } from "../utils/drawnLink";
import { atomAs } from "../utils/atomAs";
import { groupShape } from "../utils/groupShape";
import { bondAs, readMarks } from "../utils/readMarks";
import { BEFORE_THE_EDIT, collectionHash, drawingKey, drawnHash, drawnKey, hash, numberingKey, recordNow, recordOn, type SetEntry } from "./entries";
import { inputKey, stateOf } from "./flow";
import { runMeno } from "./meno";
import { addSet, addStep, connect } from "./model";
import { numberedLike } from "../../../../lib/chem/referenceNumbering";

const bond = (id: number, a: number, b: number, order: Bond["order"], more: Partial<Bond> = {}): Bond => ({ id, a, b, order, stereo: "none", ...more });
/** Two metals joined by a triple bond, a chlorine on each (atoms 1 to 4, the bond 12); and beside them a nitrile, one of its bonds wedged (5 to 9). */
const PAGE: Model = {
  atoms: ([[1, "Cl", 0, 0], [2, "Mo", 1, 0], [3, "Mo", 2, 0], [4, "Cl", 3, 0], [5, "C", 6, 0], [6, "C", 7, 0], [7, "N", 8, 0], [8, "O", 6, 1], [9, "F", 5.2, -0.6]] as const).map(
    ([id, el, x, y]) => ({ id, el, x, y, r: 0.9 }),
  ),
  bonds: [bond(11, 1, 2, 1), bond(12, 2, 3, 3), bond(13, 3, 4, 1), bond(14, 5, 6, 1), bond(15, 6, 7, 3), bond(16, 5, 8, 1, { stereo: "up" }), bond(17, 5, 9, 1)],
};
const METALS = [1, 2, 3, 4];
const NITRILE = [5, 6, 7, 8, 9];
const in3d = (quadruple: boolean): Molecule3D => ({
  id: 60,
  atoms: [["Mo", 0], ["Mo", 2.2], ["Cl", 4.4]].map(([el, x]) => ({ el: el as string, x: x as number, y: 0, z: 0 })),
  bonds: [{ a1: 0, a2: 1, order: 3, ...(quadruple ? { quadruple: true as const } : {}) }, { a1: 1, a2: 2, order: 1 }],
  at: { x: 0, y: 0 },
});
/** The page with a set round all that is on it, and a Duplicates step that takes it. */
function withStep(model: Model, molecules3d: Molecule3D[]): WorkspaceDocument {
  let doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), model, molecules3d, nextId: 9000 };
  doc = addSet(doc, { x0: -30, y0: -30, x1: 30, y1: 30 });
  doc = addStep(doc, "duplicates", 60, 0);
  return connect(doc, { set: doc.sets![0].id }, doc.steps![0].id);
}
const short = (text: string) => hash(text).toString(36);

/** The page opened in the editor, its bond 12 of the kind `from`, and that bond made another kind as the bond's own menu makes it. */
function editor(from: BondKindName) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), ...withStep(PAGE, []) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const make = (kind: BondKindName) => bondKindMenu(store.getState(), 12)!.choose(kind);
  if (from !== "triple") make(from);
  return { doc, make };
}

describe.each([
  ["triple", "quadruple"],
  ["quadruple", "triple"],
] as const)("a %s bond made a %s one", (from, to) => {
  it("takes away what was worked out for the structure before, and says so; not where nothing of it changed", () => {
    const { doc, make } = editor(from);
    const record = recordOn({ from: ["structure:x"], properties: { energy: { value: -12.3, unit: "kJ/mol", status: "computed" } } } as never, doc.getState().model, METALS);
    expect(recordNow(record, doc.getState().model, METALS)).toBe(record);
    make(to);
    expect(recordNow(record, doc.getState().model, METALS)).toEqual({ from: ["structure:x"], stale: BEFORE_THE_EDIT });
    make(from);
    expect(recordNow(record, doc.getState().model, METALS)).toBe(record);
  });

  it("leaves the molecule in 3D made of the drawing before, marked so", () => {
    const { doc, make } = editor(from);
    const made = { drawnFrom: METALS, drawnAs: signatureOf(doc.getState().model, METALS) };
    expect(linkOf(made, doc.getState().model)).toBe("live");
    make(to);
    expect(linkOf(made, doc.getState().model)).toBe("changed");
    make(from);
    expect(linkOf(made, doc.getState().model)).toBe("live");
  });

  it("marks a step run on it as changed since", () => {
    const { doc, make } = editor(from);
    const step = () => doc.getState().steps![0];
    const ran = { at: 1, ok: true, said: "", input: inputKey(doc.getState(), step(), "meno"), kind: step().kind };
    const state = () => stateOf(doc.getState(), { ...step(), ran }, "meno");
    expect(state()).toBe("done");
    make(to);
    expect(state()).toBe("changed");
    make(from);
    expect(state()).toBe("done");
  });

  it("leaves an atom map of the drawing before: not one to write", () => {
    const { doc, make } = editor(from);
    const side = (drawnFrom: number[]) => ({ atoms: [], bonds: [], drawnFrom });
    const atomMap = { drawnAs: signatureOf(doc.getState().model, METALS), reactant: side([1, 2]), product: side([3, 4]), maps: [[0, 1]], complete: true, chosen: 0, shown: true };
    const arrow = { id: 1, x: 0, y: 0, angle: 0, length: 3, atomMap } as Arrow;
    expect(mapStanding(arrow, doc.getState().model)).toBe("ready");
    expect(exportRefusal(atomMap, doc.getState().model)).toBeNull();
    make(to);
    expect(mapStanding(arrow, doc.getState().model)).toBe("changed");
    expect(exportRefusal(atomMap, doc.getState().model)).not.toBeNull();
  });

  it("is another collection in a set, and is counted as one bond changed", () => {
    const { doc, make } = editor(from);
    const was = doc.getState();
    const held = (d: WorkspaceDocument) => collectionHash({ ...d, model: { atoms: [], bonds: [] } } as never, { ...d.sets![0], drawnCollection: [d.model] });
    make(to);
    const now = doc.getState();
    expect(collectionHash(now, now.sets![0])).not.toBe(collectionHash(was, was.sets![0]));
    expect(held(now)).not.toBe(held(was));
    expect(changesCounted(was, now)).toBe("Changed a bond, as one undo step.");
  });
});

describe("the other keys of a structure", () => {
  const four: Model = { ...PAGE, bonds: PAGE.bonds.map((b) => (b.id === 12 ? { ...b, quadruple: true } : b)) };

  it("tell the two apart: a molecule in 3D that a step takes, a numbering, a group's shape, a mark of what was read, a given drawing", () => {
    const keyOf = (m: Molecule3D) => {
      const doc = withStep(PAGE, [m]);
      return inputKey(doc, doc.steps![0], "meno");
    };
    expect(keyOf(in3d(true))).not.toBe(keyOf(in3d(false)));
    const entry = (m: Molecule3D) => ({ atoms: m.atoms, bonds: m.bonds }) as SetEntry;
    expect(numberingKey([entry(in3d(true))])).not.toBe(numberingKey([entry(in3d(false))]));
    expect(numberedLike(in3d(true), [in3d(true), in3d(false)]).map((r) => "order" in r)).toEqual([true, false]);
    // (Duplicates sets aside one of two alike, and never one of the other bond at the same places)
    const kept = (...ms: Molecule3D[]) => {
      const out = runMeno("duplicates", ms.map((m, i) => ({ ...entry(m), compound: i, number: 1, xyz: m.atoms.flatMap((a) => [a.x, a.y, a.z]) }) as SetEntry), "molecules");
      return "kept" in out ? out.kept.length : out;
    };
    expect([kept(in3d(true), in3d(true)), kept(in3d(true), in3d(false))]).toEqual([1, 2]);
    expect(groupShape(four, METALS)).not.toBe(groupShape(PAGE, METALS));
    expect(atomAs(PAGE.atoms[1], four.bonds)).not.toBe(atomAs(PAGE.atoms[1], PAGE.bonds));
    expect(bondAs(four.bonds[1])).not.toBe(bondAs(PAGE.bonds[1]));
    const read = (m: Model): Model => ({ ...m, bonds: m.bonds.map((b) => (b.id === 12 ? { ...b, unsure: { as: bondAs(PAGE.bonds[1]), said: ["read so"] } } : b)) }) as never;
    expect(readMarks(read(PAGE)).bonds.has(12)).toBe(true);
    expect(readMarks(read(four)).bonds.has(12)).toBe(false);
    keepGiven(PAGE, { units: [] } as never);
    expect(givenKept(PAGE)).toBeDefined();
    expect(givenKept(four)).toBeUndefined();
  });
});

describe("a structure without a quadruple bond", () => {
  it("has the keys it had before Meno knew of one, to the letter: nothing of a workspace of before is marked changed", () => {
    expect(signatureOf(PAGE, METALS)).toBe("1:Cl:0:,2:Mo:0:,3:Mo:0:,4:Cl:0:,|,1-2:1:none,2-3:3:none,3-4:1:none");
    expect(signatureOf(PAGE, NITRILE)).toBe("5:C:0:,6:C:0:,7:N:0:,8:O:0:,9:F:0:,|,5-6:1:none,5-8:1:none,5-9:1:none,6-7:3:none,|,c5:1");
    expect([METALS, NITRILE].map((ids) => short(drawnKey(PAGE, ids)))).toEqual(["3ic2gs", "k8mvv2"]);
    expect([METALS, NITRILE].map((ids) => short(drawingKey(PAGE, ids)))).toEqual(["1snxhq8", "11i7uwm"]);
    expect([METALS, NITRILE].map((ids) => drawnHash(PAGE, ids))).toEqual(["1gevo7b", "1sobbq2"]);
    expect(short(groupShape(PAGE, [...METALS, ...NITRILE]))).toBe("9j8pbx");
    expect(PAGE.bonds.map((b) => bondAs(b))).toEqual(["1|none||", "3|none||", "1|none||", "1|none||", "3|none||", "1|up||", "1|none||"]);
    const doc = withStep(PAGE, [in3d(false)]);
    expect(collectionHash(doc, doc.sets![0])).toBe("201bb3e60c61afdc");
    expect(numberingKey([in3d(false) as unknown as SetEntry])).toBe("1d37sce");
    expect(inputKey(doc, doc.steps![0], "meno")).toBe("1qsnepv");
  });
});
