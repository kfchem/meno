import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { joined } from "../utils/asConformers";
import { barsAbove } from "../utils/barsAbove";
import { chipEnergies, setChipRuns } from "../utils/chipSaid";
import { readCarried3D } from "../utils/copyPaste";
import { lowestElsewhere, lowestKept, lowestKnown, lowestOf } from "../utils/lowest";
import { sharesOf } from "../utils/molecule3d";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { readOne } from "../conversation/tools";
import { inScope } from "../conversation/scope";
import { setEntries, setMolecules, type SetEntry } from "./entries";
import { resultOf } from "./flow";
import { runMeno, runMenoPair } from "./meno";
import { addSet, addStep, connect } from "./model";
import { isFailure, workedOf } from "./programs";
import { resultsOf, runStep, type RunWith } from "./run";
import { aboveSaid, framesMolecule, tableRows } from "./setTable";
import "../../../../testing/runsThere";

/*
 * docs/WORKFLOWS.md, *One lowest*. Six conformers of one compound, made up,
 * their energies in hartrees above -76 Eh, and in kcal/mol by hand
 * (1 Eh = 627.5095 kcal/mol):
 *
 *   #1 0.0030  1.88    #2 0.0000  0.00    #3 0.0080  5.02
 *   #4 0.0017  1.07    #5 0.0050  3.14    #6 0.0100  6.28
 *
 * From #4, the lowest without #2: #1 0.0013 0.82, #3 0.0063 3.95, #5 0.0033
 * 2.07, #6 0.0083 5.21.
 */
const ABOVE = [0.003, 0, 0.008, 0.0017, 0.005, 0.01];
const E = ABOVE.map((e) => -76 + e);
const LEVEL = { readers: [], program: "A made-up program", version: "1.0", method: "M-1" };
const BY = "A made-up program 1.0 \u00b7 M-1";

/** Water's shapes, as if each were a conformer: its angle opened a little more in each. */
const shape = (k: number) => [0, 0, 0, 0.96, 0, 0, -0.24 - 0.05 * k, 0.93, 0];
const waters = (energies: readonly number[] = E, more: Partial<Molecule3D> = {}): Omit<Molecule3D, "id"> => ({
  at: { x: 0, y: 0 },
  atoms: ["O", "H", "H"].map((el, i) => ({ el, x: shape(0)[3 * i], y: shape(0)[3 * i + 1], z: 0 })),
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
  ...(energies.length > 1 ? { frames: energies.slice(1).map((_, k) => shape(k + 1)) } : {}),
  energies: [...energies],
  numbers: energies.map((_, k) => k + 1),
  conformerSet: true,
  calc: LEVEL,
  symmetryNumbers: energies.map(() => 1),
  ...more,
});

const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };
type Kind = Parameters<typeof addStep>[1];
/** A page with `molecules` in a set wired into a step (2) - run. */
function through(kind: Kind, options: Record<string, string | number>, molecules: Omit<Molecule3D, "id">[] = [waters()]): WorkspaceDocument {
  let doc = emptyWorkspaceDocument();
  for (const m of molecules) doc = addMolecule3d(doc, { ...m, at: { x: 0, y: 0 } });
  doc = addSet(doc, { x0: -3, y0: -3, x1: 3 + 2 * molecules.length, y1: 3 });
  doc = addStep(doc, kind, 10, 0, options);
  return runStep(connect(doc, { set: 1 }, 2), 2, W);
}
const out = (doc: WorkspaceDocument, exit = "out") => setMolecules(doc, resultOf(doc, 2, exit)!);

/** What the page tells of each conformer of a molecule: its number and its energy above, as its chip, its table, and the energies copied each have it. */
function told(m: Molecule3D): string[] {
  const n = m.energies!.length;
  const zero = lowestElsewhere(m);
  const facts = { count: n, energies: m.energies, numbers: m.numbers, ...(zero ? { zero } : {}) };
  const bars = barsAbove(m.energies!, m.failed, m.marksUnread, zero?.energy).above;
  const copied = chipEnergies({ ...facts, frame: 0 } as Parameters<typeof chipEnergies>[0])!.split("\n").slice(1);
  const rows = tableRows([m], "conformers");
  return Array.from({ length: n }, (_, k) => {
    const [chip] = setChipRuns({ ...facts, frame: k }).map((r) => r.text).join("").split(" \u00b7 ").slice(-1);
    const all = new Set([chip, `${bars[k]!.toFixed(2)} kcal/mol`, `${copied[k].split("\t")[2]} kcal/mol`, `${rows[k].above?.toFixed(2)} kcal/mol`]);
    expect([...all]).toHaveLength(1);
    return `#${m.numbers![k]} ${chip}`;
  });
}

describe("the parts of a set split by a step", () => {
  it("Rank's The rest is told from the lowest before it: 1.07 kcal/mol, not 0.00", () => {
    const doc = through("rank", { property: "energy", keep: 1 });
    expect(out(doc).map(told)).toEqual([["#2 0.00 kcal/mol"]]);
    expect(out(doc, "rest").map(told)).toEqual([["#1 1.88 kcal/mol", "#3 5.02 kcal/mol", "#4 1.07 kcal/mol", "#5 3.14 kcal/mol", "#6 6.28 kcal/mol"]]);
    // (kept with it: which conformer that is, its energy, and what worked it out)
    expect(out(doc, "rest")[0].zero).toEqual({ energy: -76, number: 2, by: BY });
    // (the shares of each set are its own still)
    expect(sharesOf(out(doc)[0])).toEqual([1]);
    expect(sharesOf(out(doc, "rest")[0])!.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });

  it("Rank highest first: what it keeps is told from the lowest it left out", () => {
    const doc = through("rank", { property: "energy", keep: 2, order: "highest first" });
    expect(out(doc).map(told)[0].sort()).toEqual(["#3 5.02 kcal/mol", "#6 6.28 kcal/mol"]);
    expect(out(doc, "rest").map(told)[0].sort()).toEqual(["#1 1.88 kcal/mol", "#2 0.00 kcal/mol", "#4 1.07 kcal/mol", "#5 3.14 kcal/mol"]);
  });

  it("Filter, an energy window, Remove duplicates' Alike and Choose one's The rest alike", () => {
    // (above -75.994 Eh: #3 and #6)
    const filter = through("filter", { conditions: "energy > -75.994 Eh" });
    expect(out(filter).map(told)).toEqual([["#3 5.02 kcal/mol", "#6 6.28 kcal/mol"]]);
    const window = through("energy-window", { window: 2 });
    expect(out(window).map(told)).toEqual([["#1 1.88 kcal/mol", "#2 0.00 kcal/mol", "#4 1.07 kcal/mol"]]);
    expect(out(window, "rest").map(told)).toEqual([["#3 5.02 kcal/mol", "#5 3.14 kcal/mol", "#6 6.28 kcal/mol"]]);
    const chosen = through("choose", { which: "lowest" });
    expect(out(chosen, "rest").map(told)).toEqual([["#1 1.88 kcal/mol", "#3 5.02 kcal/mol", "#4 1.07 kcal/mol", "#5 3.14 kcal/mol", "#6 6.28 kcal/mol"]]);
    // (two frames of one shape: #2, and #3 the same shape 0.0080 Eh above it, 5.02 kcal/mol)
    const twice = waters([-76.0 + 0.003, -76, -76 + 0.008]);
    const alike = through("duplicates", {}, [{ ...twice, frames: [shape(1), shape(1)], symmetryNumbers: undefined }]);
    expect(out(alike).map(told)).toEqual([["#1 1.88 kcal/mol", "#2 0.00 kcal/mol"]]);
    expect(out(alike, "rest").map(told)).toEqual([["#3 5.02 kcal/mol"]]);
  });

  it("split again, is told from the lowest before the first split", () => {
    const [rest] = out(through("rank", { property: "energy", keep: 1 }), "rest");
    const again = through("rank", { property: "energy", keep: 2 }, [rest]);
    expect(out(again).map(told)[0].sort()).toEqual(["#1 1.88 kcal/mol", "#4 1.07 kcal/mol"]);
    expect(out(again, "rest").map(told)[0].sort()).toEqual(["#3 5.02 kcal/mol", "#5 3.14 kcal/mol", "#6 6.28 kcal/mol"]);
  });

  it("a set whole, or with the lowest in it, keeps nothing: its own conformers say it", () => {
    const doc = through("rank", { property: "energy", keep: 6 });
    expect(out(doc)[0]).not.toHaveProperty("zero");
    expect(told(out(doc)[0]).sort()[1]).toBe("#2 0.00 kcal/mol");
  });

  it("is not told from one that did not finish", () => {
    const failed = ABOVE.map((_, k) => (k === 1 ? ({ kind: "not-converged", why: "Not converged" } as never) : null));
    const e = setEntries([{ ...waters(E, { failed }), id: 1 } as Molecule3D], "conformers");
    expect(e[0].zero).toEqual({ energy: E[3], number: 4, by: BY });
  });
});

describe("the lowest kept with a set", () => {
  const rest = () => out(through("rank", { property: "energy", keep: 1 }), "rest")[0];

  it("is used only of energies the same thing worked out", () => {
    const m = rest();
    // (the same conformers with energies of another method: from their own lowest, #4)
    const other = { ...m, calc: { ...LEVEL, method: "M-2" } };
    expect(told(other).find((t) => t.startsWith("#4"))).toBe("#4 0.00 kcal/mol");
    expect(lowestKnown(other)).toMatchObject({ energy: E[3], number: 4 });
  });

  it("is not carried by a step that works out new energies, though by the same method", () => {
    const [e] = setEntries([rest()], "conformers");
    expect(e.zero).toMatchObject({ number: 2 });
    for (const kind of ["energy", "optimise"] as const) {
      const w = workedOf(kind, e, { atoms: ["O", "H", "H"], frames: [[...e.xyz]], energies: [-76.02], program: LEVEL.program, version: LEVEL.version, method: LEVEL.method } as never, []);
      if (isFailure(w)) throw new Error(w.why);
      expect(w.energy).toBe(-76.02);
      expect(w).not.toHaveProperty("zero");
    }
  });

  it("is saved, opened and copied with it", () => {
    const doc = through("rank", { property: "energy", keep: 1 });
    const before = told(out(doc, "rest")[0]);
    const page = () => {
      const document = createWorkspaceDocument();
      const store = createEditorStore(document);
      connectStoreToDocument(store, document);
      return { document, store };
    };
    const [saving, { document: opening, store }] = [page(), page()];
    saving.document.edit("as it was", () => doc);
    store.getState().openWorkspace(readWorkspace(workspaceText(saving.store.getState()))!, true);
    const opened = opening.getState();
    const again = setMolecules(opened, resultOf(opened, 2, "rest")!)[0];
    expect(again.zero).toEqual({ energy: -76, number: 2, by: BY });
    expect(told(again)).toEqual(before);
    const copy = readCarried3D(JSON.parse(JSON.stringify(rest())))!;
    expect(copy.zero).toEqual({ energy: -76, number: 2, by: BY });
    // (one that does not read is left out; one of an earlier file, its energy alone, is of the set's own energies)
    expect(readCarried3D({ ...rest(), zero: { energy: "low" } })!.zero).toBeUndefined();
    expect(readCarried3D({ ...rest(), zero: -76 })!.zero).toEqual({ energy: -76, by: BY });
  });

  it("goes with the conformers chosen from its table, to the page", () => {
    const m = rest();
    const at = (n: number) => m.numbers!.indexOf(n);
    expect(told({ ...framesMolecule(m, [at(5), at(3)]), id: 9, at: { x: 0, y: 0 } })).toEqual(["#5 3.14 kcal/mol", "#3 5.02 kcal/mol"]);
    // (and those chosen from a whole set are told from that set's lowest)
    const whole = { ...waters(), id: 1 } as Molecule3D;
    expect(told({ ...framesMolecule(whole, [3, 0]), id: 9, at: { x: 0, y: 0 } })).toEqual(["#4 1.07 kcal/mol", "#1 1.88 kcal/mol"]);
  });

  it("of a part of a set that says none, as one an earlier page holds, is not told in its table", () => {
    const part = { ...waters([E[0], E[3]], { partOf: true, numbers: [1, 4] }), id: 1 } as Molecule3D;
    expect(tableRows([part], "conformers").map((r) => r.above)).toEqual([undefined, undefined]);
    expect(lowestKnown(part)).toBeUndefined();
  });
});

describe("sets put together again", () => {
  const split = () => {
    const doc = through("rank", { property: "energy", keep: 1 });
    return [out(doc)[0], out(doc, "rest")[0]];
  };

  it("joined as conformers on the page, are told from the lowest of the two", () => {
    const [first, rest] = split();
    const whole = joined([rest, first]);
    if ("why" in whole) throw new Error(whole.why);
    expect(whole.set).not.toHaveProperty("zero");
    expect(barsAbove(whole.set.energies!).above.map((x) => x!.toFixed(2)).sort()).toEqual(["0.00", "1.07", "1.88", "3.14", "5.02", "6.28"]);
    // (two parts without it: the one kept with either, whose number is none of the joined set's)
    const parts = joined([rest, rest]);
    if ("why" in parts) throw new Error(parts.why);
    expect(parts.set.zero).toEqual({ energy: -76, by: BY });
  });

  /** One compound's conformers of one drawing, as two branches made them: b's own lowest 0.0020 Eh above a's - 1.26 kcal/mol. */
  const drawn = { drawnFrom: [11, null, null], drawnAs: "a made-up signature" };
  const a = { ...waters([-76, -76 + 0.004], drawn), id: 1 } as Molecule3D;
  const b = { ...waters([-76 + 0.002, -76 + 0.005], drawn), id: 2 } as Molecule3D;
  const merged = (x: Molecule3D, y: Molecule3D) => {
    const o = runMenoPair("merge", { entries: setEntries([x], "conformers"), holds: "conformers" }, { entries: setEntries([y], "conformers"), holds: "conformers" });
    if (!o.ok) throw new Error(o.said);
    return resultsOf(o, "merge").molecules.map((m, i) => ({ ...m, id: i + 1, at: { x: 0, y: 0 } }) as Molecule3D);
  };

  it("one compound's sets from two branches, merged, are told from the lowest of the two", () => {
    // (0.0040 Eh is 2.51 kcal/mol, 0.0020 is 1.26, 0.0050 is 3.14)
    expect(merged(a, b).map(told)).toEqual([["#1 0.00 kcal/mol", "#2 2.51 kcal/mol"], ["#1 1.26 kcal/mol", "#2 3.14 kcal/mol"]]);
    expect(merged(b, a).map(told)).toEqual([["#1 1.26 kcal/mol", "#2 3.14 kcal/mol"], ["#1 0.00 kcal/mol", "#2 2.51 kcal/mol"]]);
    // (both wired into one step alike)
    expect(setEntries([a, b], "conformers").map((e: SetEntry) => e.zero!.energy)).toEqual([-76, -76, -76, -76]);
  });

  it("but not of another method, another drawing, or another stereoisomer: each from its own", () => {
    const own = [["#1 0.00 kcal/mol", "#2 2.51 kcal/mol"], ["#1 0.00 kcal/mol", "#2 1.88 kcal/mol"]];
    expect(merged(a, { ...b, calc: { ...LEVEL, method: "M-2" } }).map(told)).toEqual(own);
    expect(merged(a, { ...b, drawnFrom: [12, null, null] }).map(told)).toEqual(own);
    expect(merged({ ...a, stereo: { atoms: { 0: "R" }, bonds: {} } }, { ...b, stereo: { atoms: { 0: "S" }, bonds: {} } }).map(told)).toEqual(own);
  });
});

describe("what is kept with a set made of conformers", () => {
  const [a, b] = [{ energy: -2, number: 1, by: "one" }, { energy: -5, number: 2, by: "another" }];

  it("is the lowest of those the same thing worked out", () => {
    expect(lowestOf([a, b, { ...a, energy: -3 }, undefined], "one")).toEqual({ ...a, energy: -3 });
    expect(lowestOf([b], "one")).toBeUndefined();
  });

  it("and of a part only where each of its conformers says one: beside one that says none, a lower one may have been left out", () => {
    const part = { energy: -1, partOf: true as const };
    expect(lowestKept([{ ...part, zero: a }, { ...part, zero: a }], "one")).toEqual(a);
    expect(lowestKept([{ ...part, zero: a }, part], "one")).toBeUndefined();
    expect(lowestKept([{ ...part, zero: a }, { ...part, zero: b }], "one")).toBeUndefined();
  });
});

describe("the words", () => {
  const rest = () => out(through("rank", { property: "energy", keep: 1 }), "rest")[0];

  it("say which lowest where it is not among those shown - the energies copied, the table's line, a conversation's", () => {
    const m = rest();
    const zero = lowestElsewhere(m)!;
    const copied = chipEnergies({ count: 5, frame: 0, energies: m.energies, numbers: m.numbers, zero } as Parameters<typeof chipEnergies>[0])!;
    expect(copied.split("\n")[0]).toBe("Frame\tEnergy (Eh)\tAbove the lowest, #2, not among these (kcal/mol)");
    expect(aboveSaid(tableRows([m], "conformers"))).toBe("above the lowest, #2, not among these");
    expect(aboveSaid(tableRows([m, { ...m, id: 7 }], "conformers"))).toBe("above each compound's lowest, not among these for 2 of them");
    // (nor is it "not among these" of a part it is in: #2 and #4 chosen from the table of the six, which keep it too)
    const first = { ...framesMolecule({ ...waters(), id: 1 } as Molecule3D, [1, 3]), id: 2, at: { x: 0, y: 0 } } as Molecule3D;
    expect(first.zero).toMatchObject({ energy: -76, number: 2 });
    expect([lowestElsewhere(first), aboveSaid(tableRows([first], "conformers"))]).toEqual([undefined, null]);
    // (a set with its lowest in it says no more than before)
    expect(aboveSaid(tableRows([{ ...waters(), id: 1 } as Molecule3D], "conformers"))).toBeNull();
    const doc = addMolecule3d(emptyWorkspaceDocument(), m);
    const id = doc.molecules3d![0].id;
    const read = readOne(doc, inScope(doc, { page: true } as never), "molecule", id) as { energies: unknown };
    expect(read.energies).toEqual({ values: m.energies, unit: "hartree", lowest: { value: -76, conformer: 2, among: false } });
  });

  it("changes nothing a later step works out", () => {
    const m = rest();
    const { zero: _zero, ...bare } = m;
    for (const [kind, options] of [["rank", { property: "energy", keep: 2 }], ["energy-window", { window: 1.5 }], ["populations", { temperature: 298.15 }]] as const) {
      const [x, y] = [m, bare as Molecule3D].map((of) => runMeno(kind, setEntries([of], "conformers"), "conformers", options));
      const kept = (o: typeof x) => (o.ok ? [o.said, o.shares, ...[o.kept, o.aside].map((es) => es.map((e) => [e.number, e.energy]))] : o.said);
      expect(kept(x)).toEqual(kept(y));
    }
  });
});
