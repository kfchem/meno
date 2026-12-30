/**
 * A step says *Changed* where the compound that came into it is another, never where the same one is only drawn another way (flow
 * `stateOf`): its run keeps what each structure drawn was (`StepRan.on`), beside the key of its drawing.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { identity } from "../../../../lib/chem/identity";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model, Molecule3D, WorkflowStep } from "../store/types";
import * as off from "../chem/identityOff";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { byOf } from "./doers";
import { drawnHash } from "./entries";
import { identityWaited, inputKey, stateOf } from "./flow";
import { exitsOf, type StepKind } from "./kinds";
import { addSet, addStep, connect, setRan } from "./model";
import "../../../../testing/runsThere";

/** A page of one drawing, all of it in a set, and a step of `kind` that takes the set. */
function pageOf(model: Model, kind: StepKind = "stereoisomers", more: Partial<WorkspaceDocument> = {}): WorkspaceDocument {
  let doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), ...more, model, nextId: 9000 };
  doc = addSet(doc, { x0: -900, y0: -900, x1: 900, y1: 900 });
  doc = addStep(doc, kind, 960, 0);
  return connect(doc, { set: doc.sets![0].id }, doc.steps![0].id);
}
const stepOn = (doc: WorkspaceDocument): WorkflowStep => doc.steps![0];
/** The page, its step run on what comes into it. */
const ran = (doc: WorkspaceDocument, ok = true) => setRan(doc, stepOn(doc).id, { at: 1, ok, said: "Done", input: inputKey(doc, stepOn(doc), byOf(stepOn(doc))) });
/** What the step that ran on `was` says once `now` is what comes into it. */
const after = (was: WorkspaceDocument, now: WorkspaceDocument) => {
  const step = { ...stepOn(now), ran: stepOn(was).ran };
  return stateOf({ ...now, steps: [step, ...now.steps!.slice(1)] }, step, byOf(step));
};
const said = (was: Model, now: Model, kind?: StepKind) => after(ran(pageOf(was, kind)), pageOf(now, kind));

const of = (smiles: string) => drawnFromSmiles(smiles, "flat", true);
const atoms = (m: Model, change: (a: Atom) => Atom): Model => ({ ...m, atoms: m.atoms.map(change) });
/** Each ring bond of one six-membered ring of alternate double bonds the other way: its other Kekule form. */
const otherKekule = (m: Model, ring: readonly number[]): Model => ({
  ...m,
  bonds: m.bonds.map((b) => (ring.includes(b.a) && ring.includes(b.b) ? { ...b, order: b.order === 2 ? 1 : 2 } : b)) as Bond[],
});
const RAD = Math.PI / 180;
const turned = (m: Model, deg: number): Model => atoms(m, (a) => ({ ...a, x: a.x * Math.cos(deg * RAD) - a.y * Math.sin(deg * RAD), y: a.x * Math.sin(deg * RAD) + a.y * Math.cos(deg * RAD) }));
const moved = (m: Model): Model => atoms(m, (a) => ({ ...a, x: a.x + 7, y: a.y - 4 }));

/** The same compound, drawn two ways. */
const SAME: [string, () => [Model, Model]][] = [
  ["the other Kekule form of o-xylene", () => [of("CC1=CC=CC=C1C"), of("CC1=C(C)C=CC=C1")]],
  ["the other Kekule form, its bonds changed in place", () => ((m) => [m, otherKekule(m, m.atoms.slice(1, 7).map((a) => a.id))])(of("CC1=CC=CC=C1C"))],
  ["another Kekule form of quinoline", () => [of("C1=CC=C2N=CC=CC2=C1"), of("C1=CC2=NC=CC=C2C=C1")]],
  ["nitro as a label and drawn out", () => [of("c1ccccc1[N+](=O)[O-]"), labelled("c1ccccc1C", "NO2")]],
  ["nitro's two oxygens the other way round", () => ((m) => [m, swapOxygens(m)])(of("Cc1ccccc1[N+](=O)[O-]"))],
  ["a methoxy as a label and drawn out", () => [of("c1ccccc1OC"), labelled("c1ccccc1C", "OMe")]],
  ["an ester as a label and drawn out", () => [of("c1ccccc1C(=O)OC"), labelled("c1ccccc1C", "CO2Me")]],
  ["an allene of one hand, drawn anew", () => [of("CC=[C@]=CC"), of("C(C)=[C@@]=CC")]],
  ["a hydrogen drawn out on a stereocentre", () => [of("C[C@H](O)CC"), withHydrogen(of("C[C@H](O)CC"), 1)]],
  ["a hydrogen drawn out on a plain carbon", () => [of("CC(C)O"), withHydrogen(of("CC(C)O"), 1)]],
  ["a stereocentre drawn anew, its atoms in another order", () => [of("C[C@H](O)CC"), of("CC[C@H](C)O")]],
  ["a double bond's sides, written from its other end", () => [of("C/C=C/CO"), of("OC/C=C/C")]],
  ["drawn anew, its atoms in another order", () => [of("CCOC(=O)c1ccncc1"), of("c1cc(C(=O)OCC)ccn1")]],
  ["a carboxylate's two oxygens the other way round", () => [of("CC(=O)[O-]"), of("CC([O-])=O")]],
  ["a sugar flat and as a chair", () => ((s) => [drawnFromSmiles(s, "flat"), drawnFromSmiles(s, "chairs")])("OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O")],
  ["a meso compound from its other end", () => [of("O[C@H](C)[C@@H](C)O"), of("C[C@@H](O)[C@H](O)C")]],
  ["the other Kekule form of azulene, its ring of ten", () => ((m) => [m, { ...m, bonds: m.bonds.map((b) => (azuleneRim(m, b) ? { ...b, order: b.order === 2 ? 1 : 2 } : b)) as Bond[] }])(of("Cc1ccc2cccccc12"))],
  // (still as near as a salt's ions stand: farther off they are two structures, lib/chem/salts)
  ["a salt's two parts apart", () => ((m) => [m, atoms(m, (a) => (a.el === "Na" ? { ...a, x: a.x + 2 } : a))])(of("CC(=O)[O-].[Na+]"))],
  ["turned", () => ((m) => [m, turned(m, 37)])(of("C[C@H](O)/C=C/c1ccccc1"))],
  ["moved", () => ((m) => [m, moved(m)])(of("C[C@H](O)/C=C/c1ccccc1"))],
  ["restyled: a colour, a label's side", () => ((m) => [m, atoms(m, (a) => ({ ...a, color: "#c00", labelSide: "left" }) as Atom)])(of("C[C@H](O)CC"))],
  ["its atom numbers shown", () => ((m) => [m, atoms(m, (a) => ({ ...a, numberShown: "order", numberText: { base: "1" } }) as Atom)])(of("C[C@H](O)CC"))],
];

/** Whether a bond of a methylazulene is of its rim: a ring's, and not the one its two rings share. */
const azuleneRim = (m: Model, b: Bond): boolean => {
  const at = (id: number) => m.bonds.filter((x) => x.a === id || x.b === id).length;
  const methyl = m.atoms.find((a) => at(a.id) === 1)!.id;
  const on = m.bonds.find((x) => x.a === methyl || x.b === methyl)!;
  const c1 = on.a === methyl ? on.b : on.a;
  return b !== on && !(at(b.a) === 3 && at(b.b) === 3 && b.a !== c1 && b.b !== c1);
};
/** `smiles`'s last atom made the label `el`. */
function labelled(smiles: string, el: string): Model {
  const m = of(smiles);
  return { ...m, atoms: m.atoms.map((a, i) => (i === m.atoms.length - 1 ? { ...a, el } : a)) };
}
/** The double bond to one of a nitro's oxygens and the charge on the other exchanged. */
function swapOxygens(m: Model): Model {
  const n = m.atoms.find((a) => a.el === "N")!;
  const os = m.bonds.filter((b) => (b.a === n.id || b.b === n.id) && m.atoms.some((a) => a.el === "O" && (a.id === b.a || a.id === b.b)));
  const charged = m.atoms.find((a) => a.el === "O" && a.charge)!;
  return {
    atoms: m.atoms.map((a) => (a.el !== "O" ? a : a === charged ? (({ charge: _c, ...rest }) => rest)(a) : { ...a, charge: -1 })) as Atom[],
    bonds: m.bonds.map((b) => (os.includes(b) ? { ...b, order: b.order === 2 ? 1 : 2 } : b)) as Bond[],
  };
}
/** A hydrogen drawn out on its atom at place `k`, into the widest gap round it. */
function withHydrogen(m: Model, k: number): Model {
  const c = m.atoms[k];
  const at = m.bonds.flatMap((b) => (b.a === c.id ? [b.b] : b.b === c.id ? [b.a] : [])).map((id) => m.atoms.find((a) => a.id === id)!).map((a) => Math.atan2(a.y - c.y, a.x - c.x)).sort((p, q) => p - q);
  const gaps = at.map((a, i) => ({ a, gap: (i + 1 < at.length ? at[i + 1] : at[0] + 2 * Math.PI) - a }));
  const widest = gaps.reduce((p, q) => (q.gap > p.gap ? q : p));
  const angle = widest.a + widest.gap / 2;
  return {
    atoms: [...m.atoms, { ...m.atoms[k], id: 5000, el: "H", x: c.x + Math.cos(angle), y: c.y + Math.sin(angle) }],
    bonds: [...m.bonds, { id: 5001, a: c.id, b: 5000, order: 1, stereo: "none" }],
  };
}

/** Two compounds. */
const OTHER: [string, string, string][] = [
  ["one centre inverted", "C[C@H](O)CC", "C[C@@H](O)CC"],
  ["one centre of two inverted", "C[C@H](O)[C@@H](C)Cl", "C[C@H](O)[C@H](C)Cl"],
  ["a centre no longer stated", "C[C@H](O)CC", "CC(O)CC"],
  ["E for Z", "C/C=C/CO", "C/C=C\\CO"],
  ["an allene of the other hand", "CC=[C@]=CC", "CC=[C@@]=CC"],
  ["a ketone's enol", "CC(=O)CC", "CC(O)=CC"],
  ["2-pyridone and 2-hydroxypyridine", "O=c1cccc[nH]1", "Oc1ccccn1"],
  ["an imidazole's hydrogen on its other nitrogen", "Cc1c[nH]cn1", "Cc1cnc[nH]1"],
  ["a charge moved", "[O-]c1ccc(C(=O)O)cc1", "Oc1ccc(C(=O)[O-])cc1"],
  ["a zwitterion and its neutral form", "[NH3+]CC(=O)[O-]", "NCC(=O)O"],
  ["a proton gained", "CCN", "CC[NH3+]"],
  ["an isotope", "CC(=O)O", "[13CH3]C(=O)O"],
  ["a deuterium for a hydrogen", "c1ccccc1", "[2H]c1ccccc1"],
  ["an electron gained", "C[CH]C", "CCC"],
  ["a salt's ion gone", "CC(=O)[O-].[Na+]", "CC(=O)[O-]"],
  ["a salt's other ion", "CC(=O)[O-].[Na+]", "CC(=O)[O-].[K+]"],
  ["a place on a ring", "Cc1ccccc1Cl", "Cc1cccc(Cl)c1"],
  ["one element", "c1ccncc1", "c1ccccc1"],
  ["a double bond made single", "C=CCO", "CCCO"],
  ["one carbon more", "CCOC", "CCOCC"],
  ["one atom map number", "[CH3:1][CH2:2]O", "[CH3:2][CH2:1]O"],
  ["atom map numbers given", "CCO", "[CH3:1][CH2:2]O"],
  ["atom map numbers taken away", "[CH3:1][CH2:2]O", "CCO"],
];

/** One structure to Remove duplicates, and two to a calculation: in doubt it has changed. */
const IN_DOUBT: [string, string, string][] = [
  ["a sulfoxide with its charges and without", "CS(=O)CC", "C[S+]([O-])CC"],
  ["a cyclooctatetraene's double bonds shifted", "CC1=C(C)C=CC=CC=C1", "CC1=CC=CC=CC=C1C"],
  ["a cyclobutadiene's", "CC1=C(C)C=C1", "CC1=CC=C1C"],
  ["a large ring's double bonds, one the other way", "C1=C/C=C\\C=C/C=C\\C=C/C=C\\C=C\\1", "C1=C/C=C/C=C/C=C\\C=C/C=C/C=C\\1"],
];

afterEach(() => vi.restoreAllMocks());

describe("a step whose structure is drawn another way", () => {
  it.each(SAME)("stays done: %s", (_, pair) => {
    const [was, now] = pair();
    expect(said(was, now)).toBe("done");
    expect(said(now, was)).toBe("done");
  });
  it("where the key of its drawing alone would say another, but for these", () => {
    const key = (m: Model) => ((d) => inputKey(d, stepOn(d), "meno"))(pageOf(m));
    expect(SAME.filter(([, pair]) => ((p) => key(p[0]) === key(p[1]))(pair())).map(([name]) => name)).toEqual([
      "a salt's two parts apart",
      "turned",
      "moved",
      "restyled: a colour, a label's side",
      "its atom numbers shown",
    ]);
  });
});

describe("a step whose structure is another", () => {
  it.each(OTHER)("says Changed: %s", (_, was, now) => {
    expect(said(of(was), of(now))).toBe("changed");
    expect(said(of(now), of(was))).toBe("changed");
  });
  it.each(IN_DOUBT)("and where it cannot be told for certain: %s", (_, was, now) => {
    expect(said(of(was), of(now))).toBe("changed");
    expect(said(of(now), of(was))).toBe("changed");
    expect(said(of(was), of(was))).toBe("done");
    // (one to Remove duplicates)
    const [p, q] = [of(was), of(now)].map((m) => drawnHash(m, m.atoms.map((a) => a.id)));
    expect(p).toBe(q);
  });
  it("and a nitro group drawn with a nitrogen of five bonds and no charges, another structure to Meno", () => {
    const m = of("Cc1ccccc1[N+](=O)[O-]");
    const five: Model = { atoms: m.atoms.map(({ charge: _c, ...a }) => a), bonds: m.bonds.map((b) => (m.atoms.some((a) => a.charge === -1 && (a.id === b.a || a.id === b.b)) ? { ...b, order: 2 } : b)) as Bond[] };
    expect(said(m, five)).toBe("changed");
  });
});

const XYLENE = "CC1=CC=CC=C1C";
const XYLENE_AGAIN = "CC1=C(C)C=CC=C1";
/** Several drawings on one page, each beside the last, no two atoms or bonds of one id. */
const beside = (...ms: Model[]): Model =>
  ms.reduce<Model>(
    (all, m, k) => ({
      atoms: [...all.atoms, ...m.atoms.map((a) => ({ ...a, id: a.id + 400 * k, x: a.x + 30 * k }))],
      bonds: [...all.bonds, ...m.bonds.map((b) => ({ ...b, id: b.id + 400 * k, a: b.a + 400 * k, b: b.b + 400 * k }))],
    }),
    { atoms: [], bonds: [] },
  );
const withStep = (doc: WorkspaceDocument, change: Partial<WorkflowStep>): WorkspaceDocument => ({ ...doc, steps: doc.steps!.map((s, i) => (i ? s : { ...s, ...change })) });
/** A record on the first structure of the page's set, as a step before gives one. */
const recorded = (doc: WorkspaceDocument, value: number): WorkspaceDocument => ({
  ...doc,
  sets: doc.sets!.map((set) => ({ ...set, members: set.members!.map((m, i) => (i || !("structure" in m) ? m : { ...m, record: { ...m.record, properties: { energy: { value, unit: "kJ/mol", status: "computed" } } } })) })) as WorkspaceDocument["sets"],
});

describe("what else comes in", () => {
  const [was, now] = [of(XYLENE), of(XYLENE_AGAIN)];
  it("is a change, however the structure is drawn: an option, a value on its record", () => {
    const options = (most: number) => (m: Model) => withStep(pageOf(m), { options: { most } });
    expect(after(ran(options(4)(was)), options(4)(now))).toBe("done");
    expect(after(ran(options(4)(was)), options(5)(now))).toBe("changed");
    expect(after(ran(recorded(pageOf(was, "filter"), 1)), recorded(pageOf(now, "filter"), 1))).toBe("done");
    expect(after(ran(recorded(pageOf(was, "filter"), 1)), recorded(pageOf(now, "filter"), 2))).toBe("changed");
  });
  it("is each structure of the set, in its place: one redrawn is the same, one more, one fewer or two exchanged is not", () => {
    const [a, b] = [of("CCO"), of("CCN")];
    const page = ran(pageOf(beside(was, a), "duplicates"));
    expect(after(page, pageOf(beside(now, a), "duplicates"))).toBe("done");
    expect(after(page, pageOf(beside(now, b), "duplicates"))).toBe("changed");
    expect(after(page, pageOf(beside(now, a, b), "duplicates"))).toBe("changed");
    expect(after(page, pageOf(now, "duplicates"))).toBe("changed");
    expect(after(page, pageOf(beside(a, now), "duplicates"))).toBe("changed");
  });
});

describe("a step that reads how a structure is drawn", () => {
  const [was, now] = [of(XYLENE), of(XYLENE_AGAIN)];
  it("says Changed as it did: Check structures, and Enumerate at positions chosen on the drawing", () => {
    expect(said(was, now, "check-structures")).toBe("changed");
    const at = (positions: string) => (m: Model) => withStep(pageOf(m, "enumerate"), { options: { way: positions ? "substituents" : "rgroups", positions } });
    expect(after(ran(at("3")(was)), at("3")(now))).toBe("changed");
    expect(after(ran(at("")(was)), at("")(now))).toBe("done");
  });
  it("and one that asked, or was answered: its questions name the drawing's atoms", () => {
    const asked = { key: "k", kind: "stereo" as const, row: "r", said: "C2", atoms: [1], bonds: [], choices: ["C"], every: 2 };
    const page = ran(pageOf(was));
    expect(after(withStep(page, { ran: { ...stepOn(page).ran!, asked: [asked] } }), pageOf(now))).toBe("changed");
    const answered = (m: Model) => withStep(pageOf(m), { options: { open: "ask" }, answers: { k: { choice: "every", at: 1 } } });
    expect(after(ran(answered(was)), answered(was))).toBe("done");
    expect(after(ran(answered(was)), answered(now))).toBe("changed");
  });
  it("and one with restraints wired in, which name its atoms by number", () => {
    const table = { columns: [{ name: "atoms", kind: "text" }], rows: [["1 2"]], unread: [], left: [] } as unknown as NonNullable<WorkspaceDocument["sets"]>[number]["table"];
    const wired = (m: Model) => {
      const doc = pageOf(m, "conformers");
      const set = { ...doc.sets![0], id: 700, members: [], table };
      return { ...doc, sets: [...doc.sets!, set], wires: [...doc.wires!, { id: 701, from: { set: 700 }, to: { step: stepOn(doc).id, port: "restraints" } }] };
    };
    expect(said(was, now, "conformers")).toBe("done");
    expect(after(ran(wired(was)), wired(was))).toBe("done");
    expect(after(ran(wired(was)), wired(now))).toBe("changed");
  });
  it("and one whose results are found again by their structure's lasting id, which its drawing makes", () => {
    const onto = (m: Model) => {
      let doc = pageOf(m, "conformers");
      const step = stepOn(doc).id;
      doc = { ...doc, sets: [...doc.sets!, { ...doc.sets![0], id: 800, members: [], made: { step, exit: exitsOf("conformers")[0].id } }] };
      doc = addStep(doc, "onto-structures", 1200, 0);
      return { ...doc, wires: [...doc.wires!, { id: 801, from: { set: 800 }, to: { step: doc.steps![1].id, port: "results" } }] };
    };
    expect(after(ran(onto(was)), onto(was))).toBe("done");
    expect(after(ran(onto(was)), onto(now))).toBe("changed");
  });
  it("and one that failed: how it is drawn may be why", () => {
    expect(after(ran(pageOf(was), false), pageOf(was))).toBe("failed");
    expect(after(ran(pageOf(was), false), pageOf(now))).toBe("changed");
  });
});

describe("a molecule in 3D", () => {
  const water = (x: number, more: Partial<Molecule3D> = {}): Molecule3D => ({
    id: 60,
    atoms: [["O", 0, 0], ["H", x, 0], ["H", -0.24, 0.93]].map(([el, px, py]) => ({ el: el as string, x: px as number, y: py as number, z: 0 })),
    bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
    at: { x: 0, y: 0 },
    ...more,
  });
  const page = (m: Molecule3D) => pageOf({ atoms: [], bonds: [] }, "duplicates", { molecules3d: [m] });
  it("is the same moved and turned, and another by one coordinate, a charge or a value: by its key, that none of its atoms has a map number kept beside it", () => {
    const was = ran(page(water(0.96)));
    expect(stepOn(was).ran!.on).toMatchObject({ structures: [], maps: "0" });
    expect(after(was, page(water(0.96, { at: { x: 5, y: 2 }, turn: [0, 0, 1, 0] } as Partial<Molecule3D>)))).toBe("done");
    expect(after(was, page(water(0.97)))).toBe("changed");
    expect(after(was, page(water(0.96, { energies: [-76.4] })))).toBe("changed");
    const m = water(0.96);
    expect(after(was, page({ ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, charge: 1 })) }))).toBe("changed");
  });
});

describe("an atom map number of a molecule in 3D", () => {
  /** Water, its atoms with these map numbers, and a drawing on the page or none. */
  const water = (maps: readonly (number | undefined)[], more: Partial<Molecule3D> = {}): Molecule3D => ({
    id: 60,
    atoms: [["O", 0, 0], ["H", 0.96, 0], ["H", -0.24, 0.93]].map(([el, x, y], i) => ({ el: el as string, x: x as number, y: y as number, z: 0, ...(maps[i] ? { map: maps[i] } : {}) })),
    bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
    at: { x: 0, y: 0 },
    ...more,
  });
  const page = (m: Molecule3D, model: Model = { atoms: [], bonds: [] }) => pageOf(model, "duplicates", { molecules3d: [m] });
  const NONE = [undefined, undefined, undefined];
  it.each([
    ["changed", [1, 2, 3], [1, 3, 2]],
    ["given", NONE, [1, 2, 3]],
    ["taken away", [1, 2, 3], NONE],
    ["given to one more", [1, undefined, undefined], [1, 2, undefined]],
    ["moved to an atom like it", [1, 2, undefined], [1, undefined, 2]],
  ])("%s is a change of what a step ran on: a file written of it, and its results, carry the number", (_, was, now) => {
    const done = ran(page(water(was)));
    expect(after(done, done)).toBe("done");
    expect(after(done, page(water(was, { at: { x: 5, y: 2 } })))).toBe("done");
    expect(after(done, page(water(now)))).toBe("changed");
    // (and with the numbers back, by an undo or by hand, it is what it ran on again)
    expect(after(done, page(water([...was])))).toBe("done");
    // (the key itself is as it was: a job under way still knows what it started on, and a page of before keeps its runs)
    expect(inputKey(page(water(now)), stepOn(page(water(now))), "meno")).toBe(stepOn(done).ran!.input);
  });
  it("on the page, but not in what comes into the step, is none", () => {
    const beside = (maps: readonly (number | undefined)[]) => ({ ...water(maps), id: 61, at: { x: 5000, y: 0 } });
    const done = ran(pageOf({ atoms: [], bonds: [] }, "duplicates", { molecules3d: [water(NONE), beside(NONE)] }));
    expect(after(done, pageOf({ atoms: [], bonds: [] }, "duplicates", { molecules3d: [water(NONE), beside([1, 2, 3])] }))).toBe("done");
  });
  it("is kept with the page saved; a run of before, which says nothing of them, stays done", () => {
    const back = (doc: WorkspaceDocument) => {
      const [from, to] = [createWorkspaceDocument(), createWorkspaceDocument()];
      from.reset({ ...from.getState(), ...doc });
      const [store, again] = [createEditorStore(from), createEditorStore(to)];
      connectStoreToDocument(store, from);
      connectStoreToDocument(again, to);
      again.getState().openWorkspace(readWorkspace(workspaceText(store.getState()))!);
      return to.getState();
    };
    const done = ran(page(water([1, 2, 3])));
    const opened = back(done);
    expect(stepOn(opened).ran!.on).toEqual(stepOn(done).ran!.on);
    expect(after(opened, opened)).toBe("done");
    expect(after(opened, page(water([1, 3, 2])))).toBe("changed");
    for (const maps of [3, "a b", ""]) {
      const { on, ...bare } = stepOn(done).ran!;
      const unread = back({ ...done, steps: [{ ...stepOn(done), ran: { ...bare, on: { ...on!, maps: maps as never } } }] });
      expect(stepOn(unread).ran!.on).toBeUndefined();
    }
    const { on: _on, ...bare } = stepOn(done).ran!;
    const before = back({ ...done, steps: [{ ...stepOn(done), ran: bare }] });
    expect(after(before, before)).toBe("done");
    expect(after(before, page(water([1, 3, 2])))).toBe("done");
  });
  it("numbered anew while its step ran, it says Changed", async () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.reset({ ...doc.getState(), ...page(water([1, 2, 3])) });
    const running = store.getState().runStep(stepOn(doc.getState()).id);
    doc.edit("number", (d) => ({ ...d, molecules3d: [water([1, 3, 2])] }));
    await running;
    await later();
    const step = stepOn(doc.getState());
    expect(step.ran?.ok).toBe(true);
    expect(stateOf(doc.getState(), step, byOf(step))).toBe("changed");
    doc.edit("number", (d) => ({ ...d, molecules3d: [water([1, 2, 3])] }));
    expect(stateOf(doc.getState(), stepOn(doc.getState()), byOf(step))).toBe("done");
  });
});

describe("a page saved", () => {
  const [was, now] = [of(XYLENE), of(XYLENE_AGAIN)];
  /** The page saved as a workspace's file and opened again, each as the editor does it. */
  const opened = (page: WorkspaceDocument): WorkspaceDocument => {
    const [from, to] = [createWorkspaceDocument(), createWorkspaceDocument()];
    from.reset({ ...from.getState(), ...page });
    const [store, again] = [createEditorStore(from), createEditorStore(to)];
    connectStoreToDocument(store, from);
    connectStoreToDocument(again, to);
    again.getState().openWorkspace(readWorkspace(workspaceText(store.getState()))!);
    return to.getState();
  };
  it("keeps what each structure was, and opens with its step done, drawn another way or not", () => {
    const back = opened(ran(pageOf(was)));
    expect(stepOn(back).ran!.on).toEqual(stepOn(ran(pageOf(was))).ran!.on);
    expect(after(back, back)).toBe("done");
    expect(after(back, pageOf(now))).toBe("done");
    expect(after(back, pageOf(of("CC1=CC=CC(C)=C1")))).toBe("changed");
  });
  it("with more or fewer structures kept than come in is not taken for the same", () => {
    const page = ran(pageOf(was));
    const { rest, structures } = stepOn(page).ran!.on!;
    for (const other of [[...structures, ...structures], ["0:0", ...structures]]) {
      const back = opened(withStep(page, { ran: { ...stepOn(page).ran!, on: { rest, structures: other } } }));
      expect(stepOn(back).ran!.on!.structures).toEqual(other);
      expect(after(back, back)).toBe("done");
      expect(after(back, pageOf(now))).toBe("changed");
    }
  });
  it("before it kept this, or with it unreadable, is compared by its drawing as it was", () => {
    const { on: _on, ...before } = stepOn(ran(pageOf(was))).ran!;
    for (const on of [undefined, 3, { rest: "a" }, { rest: "a", structures: [] }, { rest: "a", structures: ["a b"] }, { rest: 1, structures: ["a:b"] }]) {
      const back = opened(withStep(pageOf(was), { ran: { ...before, ...(on === undefined ? {} : { on: on as never }) } }));
      expect(stepOn(back).ran!.on).toBeUndefined();
      expect(after(back, back)).toBe("done");
      expect(after(back, pageOf(now))).toBe("changed");
    }
  });
});

/** A worker that answers after the drawing thread has gone on, as a real one does. */
class LaterWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  postMessage(m: { id: number; input: Parameters<typeof identity>[0] }) {
    setTimeout(() => this.onmessage?.({ data: { id: m.id, ok: true, found: identity(m.input) } } as MessageEvent), 0);
  }
  terminate() {}
}
const later = () => new Promise((done) => setTimeout(done, 20));
/** Triphenylphosphine with `one` more on a ring, too large for its identity to be worked out while the page is drawn: another in each test, as identities are kept. */
const large = (one: string) => of(`P(C1=CC=CC=C1)(C1=CC=CC=C1)C1=CC=CC=C1${one}`);

describe("in the editor", () => {
  afterEach(() => {
    delete (globalThis as { Worker?: unknown }).Worker;
    off.forgetIdentities();
  });
  const editorOf = (model: Model) => {
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), ...pageOf(model, "duplicates") });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const state = () => ((s) => stateOf(s, stepOn(s), "meno"))(doc.getState());
    const redraw = (m: Model) => doc.edit("redraw", (x) => ({ ...x, model: m }));
    return { doc, store, id: stepOn(doc.getState()).id, state, redraw };
  };
  /** `large` with that ring in its other Kekule form. */
  const flipped = (m: Model): Model => otherKekule(m, m.atoms.slice(13, 19).map((a) => a.id));

  it("a step run keeps what its structures were, one edit undone and all; redrawn it is done, made another it says Changed", async () => {
    const { doc, store, id, state, redraw } = editorOf(of(XYLENE));
    await store.getState().runStep(id);
    expect(stepOn(doc.getState()).ran!.on!.structures).toEqual([expect.stringMatching(/^[0-9a-z]+:[0-9a-z]+$/)]);
    const at = stepOn(doc.getState()).ran!.at;
    const m = doc.getState().model;
    redraw(otherKekule(m, m.atoms.slice(1, 7).map((a) => a.id)));
    expect(state()).toBe("done");
    redraw(atoms(doc.getState().model, (a) => (a.id === m.atoms[0].id ? { ...a, el: "Cl" } : a)));
    expect(state()).toBe("changed");
    doc.undo();
    expect(state()).toBe("done");
    expect(stepOn(doc.getState()).ran!.at).toBe(at);
  });

  it("a large structure's identity comes after the run and is put with it, no step of the history; redrawn, Changed only until its new one is known", async () => {
    (globalThis as { Worker?: unknown }).Worker = LaterWorker;
    off.forgetIdentities();
    const { doc, store, id, state, redraw } = editorOf(large("C"));
    const kept = () => stepOn(doc.getState()).ran!.on!.structures;
    await store.getState().runStep(id);
    await later();
    expect(kept()).toEqual([expect.stringMatching(/^[0-9a-z]+:[0-9a-z]+$/)]);
    redraw(flipped(doc.getState().model));
    expect(identityWaited(doc.getState().model)).toBe(false);
    expect(state()).toBe("changed");
    // (the page asks its steps' states again as that lands: components/Workflow2D)
    expect(identityWaited(doc.getState().model)).toBe(true);
    await later();
    expect(state()).toBe("done");
  });

  it("a run asked for while that is being worked out waits for it: a step before that has not changed is not run again", async () => {
    (globalThis as { Worker?: unknown }).Worker = LaterWorker;
    off.forgetIdentities();
    const { doc, store, id, state, redraw } = editorOf(large("Cl"));
    await store.getState().runStep(id);
    await later();
    const at = stepOn(doc.getState()).ran!.at;
    redraw(flipped(doc.getState().model));
    expect(state()).toBe("changed");
    vi.spyOn(Date, "now").mockReturnValue(at + 60_000);
    await store.getState().runAll();
    expect(stepOn(doc.getState()).ran!.at).toBe(at);
    expect(state()).toBe("done");
  });

  it("one redrawn while its step ran is known to be what the step ran on; made another meanwhile, it says Changed", async () => {
    for (const [change, says] of [[(m: Model) => otherKekule(m, m.atoms.slice(1, 7).map((a) => a.id)), "done"], [(m: Model) => atoms(m, (a) => (a.id === m.atoms[0].id ? { ...a, el: "F" } : a)), "changed"]] as const) {
      const { doc, store, id, state, redraw } = editorOf(of(XYLENE));
      const ended = store.getState().runStep(id);
      redraw(change(doc.getState().model));
      expect(stepOn(doc.getState()).ran).toBeUndefined();
      await ended;
      await later();
      expect(state()).toBe(says);
    }
  });

  it("works out the identity of the one structure redrawn, once, and none where a drawing is as it was", async () => {
    const page = ran(pageOf(beside(of(XYLENE), of("CCO"), of("CCN")), "duplicates"));
    const asked = vi.spyOn(off, "identityKnown");
    const edited = { ...page, model: { ...page.model } };
    for (let i = 0; i < 3; i++) expect(stateOf(edited, stepOn(edited), "meno")).toBe("done");
    expect(asked).not.toHaveBeenCalled();
    const redrawn = () => ({ ...page, model: otherKekule(page.model, page.model.atoms.slice(1, 7).map((a) => a.id)) });
    for (let i = 0; i < 3; i++) expect(((d) => stateOf(d, stepOn(d), "meno"))(redrawn())).toBe("done");
    expect(asked.mock.calls.length).toBeLessThanOrEqual(1);
  });
});
