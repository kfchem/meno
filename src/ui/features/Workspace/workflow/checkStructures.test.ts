import { describe, expect, it } from "vitest";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { fromCtfile } from "../../../../utils/structureParsers";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { inTurns } from "../utils/inTurns";
import { checked, checkedInTurns, overOf, partFormula, readOf, untoldSaid, type Check, electronsAnswered, electronsOpen } from "./checkStructures";
import { measured } from "../../../../testing/timeouts";

const none = new Set<Check>();
/** What the step says of a drawing, its options at their defaults but for those kept. */
const ofDrawing = (drawn: Model, keep: ReadonlySet<Check> = none) => checked(readOf(drawn), keep);
const of = (smiles: string, keep: ReadonlySet<Check> = none) => ofDrawing(drawnFromSmiles(smiles), keep);

const at = (id: number, el: string, x = 0, more: object = {}) => ({ id, el, x, y: 0, r: 0.9, ...more });
const bond = (id: number, a: number, b: number, order: 1 | 2 | 3 = 1, more: object = {}) => ({ id, a, b, order, ...more });

/** The first atom of `labels` with each of the others on it by a single bond, a carbon each, then its label typed on it. */
function typed(labels: readonly string[]): Model {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const angle = (i: number) => (2 * Math.PI * i) / (labels.length - 1);
  const atoms = labels.map((_, i) => (i ? at(i + 1, "C", 1.5 * Math.cos(angle(i)), { y: 1.5 * Math.sin(angle(i)) }) : at(1, "C")));
  doc.edit("draw", (d) => ({ ...d, model: { atoms, bonds: labels.slice(1).map((_, i) => bond(100 + i, 1, i + 2)) }, nextId: 1000 }));
  labels.forEach((label, i) => label !== "C" && store.getState().writeLabel([i + 1], label));
  return doc.getState().model;
}

/** `label` typed alone, with `charge` set on it. */
function charged(label: string, charge: number): Model {
  const drawn = typed([label]);
  return { ...drawn, atoms: drawn.atoms.map((a) => ({ ...a, charge })) };
}

/** A V3000 file's one structure, its atoms' and its bonds' lines, as it comes into a drawing. */
function fromFile(atoms: readonly string[], bonds: readonly string[]): Model {
  const numbered = (lines: readonly string[]) => lines.map((l, i) => `M  V30 ${i + 1} ${l}`);
  const ct = readMolfile(["", "", "", "  0  0  0     0  0            999 V3000", "M  V30 BEGIN CTAB", `M  V30 COUNTS ${atoms.length} ${bonds.length} 0 0 0`, "M  V30 BEGIN ATOM", ...numbered(atoms), "M  V30 END ATOM", "M  V30 BEGIN BOND", ...numbered(bonds), "M  V30 END BOND", "M  V30 END CTAB", "M  END", ""].join("\n"))!;
  const read = fromCtfile(ct);
  return {
    atoms: read.atoms.map((a, i) => ({ ...a, id: i + 1, r: 0.9 })),
    bonds: read.bonds.map((b, i) => {
      const { endpoints, attach } = ct.bonds[i];
      return { id: 1000 + i, a: b.a1 + 1, b: b.a2 + 1, order: b.order, ...(endpoints?.length ? { endpoints: endpoints.map((e) => e + 1), attach } : {}) };
    }),
  } as Model;
}
/** A ring's atom lines, `n` carbons around `y`, the last with `more`. */
const ringLines = (n: number, y = 0, more = "") => Array.from({ length: n }, (_, i) => `C ${(1.4 * Math.cos((2 * Math.PI * i) / n)).toFixed(3)} ${(y + 0.5 * Math.sin((2 * Math.PI * i) / n)).toFixed(3)} 0 0${i === n - 1 ? more : ""}`);
/** The electrons of each piece. */
const electrons = (drawn: Model) => readOf(drawn).pieces.map((p) => p.electrons);
/** Pieces made one structure. */
const madeOne = (smiles: string): Model => {
  const m = drawnFromSmiles(smiles);
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, joined: 1 })) };
};

describe("Check structures, Meno's", () => {
  it("keeps as drawn a structure with nothing to find", () => {
    for (const s of ["CCO", "c1ccncc1", "CC(=O)[O-]", "[NH3+]CC(=O)[O-]", "C[N+](=O)[O-]", "CS(C)=O", "[Na+]", "[Cl-]", "CB(C)C", "C[Zn]C", "Cl[Sn]Cl", "Cl[Pd](Cl)(<-P(C)(C)C)<-P(C)(C)C"]) {
      expect(of(s), s).toEqual({ as: "drawn" });
    }
  });

  it("finds, in turn, more than one part, an atom with too many bonds, a part with no electrons, a radical", () => {
    expect(of("[Na+].[Cl-]")).toEqual({ aside: "2 parts (a salt, an adduct, or a mixture)", kind: "parts" });
    // (C with five bonds, an uncharged N with four)
    const five: Model = {
      atoms: [at(1, "C"), at(2, "C", 1.5), at(3, "N", 3), at(4, "C", 4.5), at(5, "C", 6), at(6, "C", 7.5)],
      bonds: [bond(11, 1, 2, 3), bond(12, 2, 3, 2), bond(13, 3, 4), bond(14, 3, 5)],
    };
    const joined = { atoms: five.atoms.slice(0, 5), bonds: five.bonds };
    expect(ofDrawing(joined)).toEqual({ aside: "an atom with more bonds than it can have (C, N)", kind: "valence" });
    expect(of("[H+]")).toEqual({ aside: "a part with no electrons (H+)", kind: "no electrons" });
    expect(of("[CH3]")).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
    expect(of("C[Sn](C)C")).toEqual({ aside: "a radical: unpaired electrons on Sn", kind: "radical" });
    // (the first found: a salt with a radical in it, a salt)
    expect(of("[CH3].[Na+]")).toMatchObject({ kind: "parts" });
    expect(of("[CH3].[Na+]", new Set<Check>(["parts"]))).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
  });

  it("sets O2 aside as the diradical it is, unless radicals are kept", () => {
    expect(of("O=O")).toEqual({ aside: "a radical: O2 has two unpaired electrons, which O=O does not say", kind: "radical" });
    expect(of("O=O", new Set<Check>(["radicals"]))).toEqual({ as: "drawn" });
    expect(of("OO")).toEqual({ as: "drawn" });
  });

  it("finds an odd number of electrons with no atom to name, and says what the drawing does not say", () => {
    expect(of("C[Hg]")).toEqual({ aside: "a radical: an odd number of electrons, so at least one unpaired", kind: "radical" });
    // (a lone C atom; a carbene marked: a singlet's two a pair, a triplet's not)
    expect(of("[C]")).toMatchObject({ aside: "electrons in no bond on C: paired or not, the drawing does not say", kind: "radical or not" });
    const carbene = (radical?: "singlet" | "triplet"): Model => ({ atoms: [at(1, "C"), at(2, "C", 1.5, { hCount: 0, ...(radical ? { radical } : {}) }), at(3, "C", 3)], bonds: [bond(11, 1, 2), bond(12, 2, 3)] });
    expect(ofDrawing(carbene("singlet"))).toEqual({ as: "drawn" });
    expect(ofDrawing(carbene("triplet"))).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
    expect(ofDrawing(carbene())).toMatchObject({ kind: "radical or not" });
  });


  it("asks only of electrons the drawing leaves open, with the atoms that hold them, and carries out each answer", () => {
    // (N,N'-dimethylimidazol-2-ylidene drawn with no dots; its carbon C2 the one that may hold a pair or not)
    const ylidene = (c2: object = {}): Model => ({
      atoms: [at(1, "C", 0), at(2, "N", 1), at(3, "C", 2, { hCount: 0, ...c2 }), at(4, "N", 3), at(5, "C", 4), at(6, "C", 5), at(7, "C", 6)],
      bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 4, 5), bond(15, 4, 6), bond(16, 6, 7, 2), bond(17, 7, 2)],
    });
    const drawnSo = ylidene();
    const found = ofDrawing(drawnSo);
    const q = electronsOpen(found, drawnSo)!;
    expect(q).toEqual({ kind: "electrons", said: "electrons in no bond on C: paired or not, the drawing does not say", atoms: [2], bonds: [], choices: [], every: 0 });
    expect(electronsAnswered(found, { choice: "paired" })).toEqual({ as: "drawn" });
    expect(electronsAnswered(found, { choice: "radical" })).toEqual({ aside: "a radical: electrons in no bond on C, chosen by you", kind: "radical" });
    expect(electronsAnswered(found, { choice: "aside" })).toEqual({ aside: "electrons in no bond on C: paired or not, the drawing does not say", kind: "radical or not" });
    // (nothing asked of what is known: the same drawn as a singlet or a triplet, TEMPO, O2, a metal's own electrons; nor where radicals are kept)
    const known: [Model, object][] = [
      [ylidene({ radical: "singlet" }), { as: "drawn" }],
      [ylidene({ radical: "triplet" }), { kind: "radical" }],
      [drawnFromSmiles("CC1(C)CCCC(C)(C)N1[O]"), { kind: "radical" }],
      [drawnFromSmiles("O=O"), { kind: "radical" }],
      [drawnFromSmiles("Cl[Fe]Cl"), { as: "drawn", untold: ["Fe"] }],
    ];
    for (const [m, as] of known) expect([ofDrawing(m), electronsOpen(ofDrawing(m), m)]).toEqual([expect.objectContaining(as), null]);
    expect(electronsOpen(ofDrawing(drawnSo, new Set<Check>(["radicals"])), drawnSo)).toBeNull();
    // (beside a metal whose own are not told: said to be paired, it is kept with that said, as any other)
    const both: Model = { atoms: [...drawnSo.atoms, at(21, "Fe", 20), at(22, "Cl", 21), at(23, "Cl", 22)], bonds: [...drawnSo.bonds, bond(31, 21, 22), bond(32, 21, 23)] };
    expect(electronsAnswered(ofDrawing(both, new Set<Check>(["parts"])), { choice: "paired" })).toEqual({ as: "drawn", untold: ["Fe"] });
  });

  it("keeps one it cannot tell a radical or not, and says so: a metal's own electrons, an R, a label it does not know", () => {
    expect(of("[Fe+2]")).toEqual({ as: "drawn", untold: ["Fe"] });
    expect(of("*c1ccccc1")).toMatchObject({ as: "drawn", untold: [expect.any(String)] });
    const unknown: Model = { atoms: [at(1, "C"), at(2, "Xyz", 1.5)], bonds: [bond(11, 1, 2)] };
    expect(ofDrawing(unknown)).toEqual({ as: "drawn", untold: ["Xyz"] });
    // (an R by its number, as it is drawn)
    expect(ofDrawing({ atoms: [at(1, "C"), at(2, "R#", 1.5, { rgroups: [1] })], bonds: [bond(11, 1, 2)] })).toEqual({ as: "drawn", untold: ["R1"] });
    // (not looked for: nothing said of it)
    for (const s of ["[Fe+2]", "[Cu+2]"]) expect(of(s, new Set<Check>(["radicals"])), s).toEqual({ as: "drawn" });
  });

  it("counts an abbreviation as what it stands for, and says of a label alone there is nothing to check", () => {
    const labelled = (label: string): Model => ({ atoms: [at(1, "C"), at(2, label, 1.5)], bonds: [bond(11, 1, 2)] });
    for (const label of ["OMe", "NO2", "CO2H", "Ph", "SO2Me", "CF3"]) expect(ofDrawing(labelled(label)), label).toEqual({ as: "drawn" });
    expect(ofDrawing({ atoms: [at(1, "R")], bonds: [] })).toEqual({ aside: "no structure to check: R alone", kind: "unreadable" });
    expect(ofDrawing({ atoms: [at(1, "R#", 0, { rgroups: [2] })], bonds: [] })).toEqual({ aside: "no structure to check: R2 alone", kind: "unreadable" });
  });

  it("finds the rings of ferrocene their hydrogens, drawn bond by bond to the iron", () => {
    // (each C of a ring one H: none of them short of a bond)
    const ring = (from: number, y: number) => Array.from({ length: 5 }, (_, i) => ({ id: from + i, el: "C", x: 1.2 * Math.cos((2 * Math.PI * i) / 5), y: y + 0.4 * Math.sin((2 * Math.PI * i) / 5), r: 0.9 }));
    const rings = [1, 6].flatMap((s) => [2, 1, 2, 1, 1].map((order, i) => bond(20 + s + i, s + i, s + ((i + 1) % 5), order as 1 | 2)));
    const atoms = [...ring(1, 1.6), ...ring(6, -1.6), { id: 11, el: "Fe", x: 0, y: 0, r: 0.9 }];
    const spokes: Model = { atoms, bonds: [...rings, ...Array.from({ length: 10 }, (_, i) => bond(40 + i, i + 1, 11))] };
    expect(ofDrawing(spokes)).toEqual({ as: "drawn", untold: ["Fe"] });
    // (26 + 2 x (5 x 6 + 5))
    expect(readOf(spokes).pieces.map((p) => p.electrons)).toEqual([96]);
  });

  it("takes a typed Cp or allyl on a metal as bound to it, no radical", () => {
    // (each by hand; Fe 26, C5H5 35, C10H15 75, Ti 22, Cl 17, Co 27, CO 14, Rh 45, PMe3 42, Pd 46, C3H5 23, PPh3 138, Na 11, Mg 12, Zn 30, CH3 9, Zr 40, H 1, Sn 50)
    const cases: [string[], number, object][] = [
      [["Fe", "Cp", "Cp"], 96, { untold: ["Fe"] }],
      [["Fe", "Cp*", "Cp*"], 176, { untold: ["Fe"] }],
      [["Ti", "Cp", "Cp", "Cl", "Cl"], 126, {}],
      [["Co", "Cp", "CO", "CO"], 90, { untold: ["Co"] }],
      [["Rh", "Cp*", "Cl", "Cl", "PMe3"], 196, { untold: ["Rh"] }],
      [["Pd", "allyl", "Cl", "PPh3"], 224, { untold: ["Pd"] }],
      [["Cp2TiCl2"], 126, {}],
      [["Cp2ZrHCl"], 128, {}],
      [["Sn", "Cp", "Cp"], 120, {}],
      [["Mg", "Cp", "Cp"], 82, {}],
      [["Zn", "Cp", "C"], 74, {}],
    ];
    for (const [labels, count, more] of cases) {
      const drawn = typed(labels);
      expect(electrons(drawn), labels.join(" ")).toEqual([count]);
      expect(ofDrawing(drawn), labels.join(" ")).toEqual({ as: "drawn", ...more });
    }
  });

  it("takes a file's ring bound to a metal, its fifth carbon marked a doublet, the same, and a radical beside the ring for one", () => {
    const five = (from: number) => [2, 1, 2, 1, 1].map((order, i) => `${order} ${from + i} ${from + ((i + 1) % 5)}`);
    const ferrocene = (mark: string, metal = "Fe", more: string[] = [], moreBonds: string[] = []) =>
      fromFile([...ringLines(5, 2, mark), ...ringLines(5, -2, mark), `${metal} 0 0 0 0`, "* 0 2 0 0", "* 0 -2 0 0", ...more], [...five(1), ...five(6), "1 11 12 ENDPTS=(5 1 2 3 4 5) ATTACH=ALL", "1 11 13 ENDPTS=(5 6 7 8 9 10) ATTACH=ALL", ...moreBonds]);
    for (const mark of ["", " RAD=2"]) {
      expect(electrons(ferrocene(mark)), mark).toEqual([96]);
      expect(ofDrawing(ferrocene(mark)), mark).toEqual({ as: "drawn", untold: ["Fe"] });
      // (cobaltocene: its odd electron is the metal's matter, and said to be there)
      expect(electrons(ferrocene(mark, "Co")), mark).toEqual([97]);
      expect(ofDrawing(ferrocene(mark, "Co")), mark).toEqual({ as: "drawn", odd: ["Co"] });
    }
    // (a CH2 on the ring's first carbon, a doublet's: C11H11Fe)
    const beside = ferrocene(" RAD=2", "Fe", ["C 3 3 0 0 RAD=2"], ["1 1 14"]);
    expect(electrons(beside)).toEqual([103]);
    expect(ofDrawing(beside)).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
  });

  it("takes a file's group at a variable place as on one of its atoms", () => {
    // (toluene 50, chlorocyclohexane 64)
    const six = (orders: number[]) => orders.map((order, i) => `${order} ${i + 1} ${((i + 1) % 6) + 1}`);
    const toluene = fromFile([...ringLines(6), "* 0 0 0 0", "C 2.5 2.5 0 0"], [...six([2, 1, 2, 1, 2, 1]), "1 7 8 ENDPTS=(6 1 2 3 4 5 6) ATTACH=ANY"]);
    const chloride = fromFile([...ringLines(6), "* 0 0 0 0", "Cl 2.5 2.5 0 0"], [...six([1, 1, 1, 1, 1, 1]), "1 7 8 ENDPTS=(3 1 2 3) ATTACH=ANY"]);
    expect([electrons(toluene), electrons(chloride)]).toEqual([[50], [64]]);
    expect([ofDrawing(toluene), ofDrawing(chloride)]).toEqual([{ as: "drawn" }, { as: "drawn" }]);
  });

  it("checks pieces made one structure, with no bond in any, as one: each piece's electrons its own", () => {
    expect(electrons(madeOne("[Na+].[Cl-]"))).toEqual([10, 18]);
    for (const s of ["[Na+].[Cl-]", "O.O", "[NH4+].[Cl-]"]) expect(ofDrawing(madeOne(s)), s).toEqual({ as: "drawn" });
    expect(ofDrawing(madeOne("[CH3].[CH3]"))).toMatchObject({ kind: "radical" });
    expect(ofDrawing(madeOne("[H+].[Cl-]"))).toEqual({ aside: "a part with no electrons (H+)", kind: "no electrons" });
    // (one of them a metal whose ligands are not stated: none of it read)
    const unstated: Model = { atoms: [at(1, "PdLn", 0, { joined: 1 }), at(2, "Cl", 4, { charge: -1, joined: 1 })], bonds: [] };
    expect(readOf(unstated).parts).toBe(0);
    // (nothing to read at all: said with no name in it)
    expect(checked({ parts: 0, over: [], pieces: [] }, none)).toEqual({ aside: "no structure to check", kind: "unreadable" });
  });

  it("takes a D and a T as hydrogens: on a carbon, alone as a lone H is, and in HD two atoms", () => {
    expect(electrons(typed(["C", "D"]))).toEqual([10]);
    expect(ofDrawing(typed(["C", "D"]))).toEqual({ as: "drawn" });
    for (const label of ["H", "D", "T"]) expect(ofDrawing(typed([label])), label).toEqual({ aside: `a radical: unpaired electrons on ${label}`, kind: "radical" });
    expect(electrons(typed(["HD"]))).toEqual([2]);
    expect(ofDrawing(typed(["HD"]))).toEqual({ as: "drawn" });
  });

  it("counts each ion and each molecule a label writes as a part", () => {
    // (by hand: K+ 18, Na+ 10, Li+ 2, CO3(2-) 32, Cl- 18, AlH4- 18, SO4(2-) 50, Cu2+ 27, MnO4- 58, AcO- 32, TsOH 90, H2O 10)
    const cases: [string, number[]][] = [
      ["K2CO3", [18, 18, 32]],
      ["NaCl", [10, 18]],
      ["NaOAc", [32, 10]],
      ["LiAlH4", [2, 18]],
      ["CuSO4", [27, 50]],
      ["KMnO4", [18, 58]],
      ["TsOH\u00b7H2O", [90, 10]],
    ];
    for (const [label, counts] of cases) {
      const drawn = typed([label]);
      expect(electrons(drawn), label).toEqual(counts);
      expect(ofDrawing(drawn), label).toEqual({ aside: `${counts.length} parts (a salt, an adduct, or a mixture)`, kind: "parts" });
      expect(ofDrawing(drawn, new Set<Check>(["parts"])), label).toMatchObject({ as: "drawn" });
      // (made one structure by the chemist: one)
      expect(readOf({ ...drawn, atoms: drawn.atoms.map((a) => ({ ...a, joined: 1 })) }).parts, label).toBe(1);
    }
    // (a label that writes one molecule: one)
    for (const label of ["Et3N", "HOAc", "Pd(PPh3)4", "OsO4"]) expect(readOf(typed([label])).parts, label).toBe(1);
  }, measured(2_550));

  it("counts a formula of several metals as one compound, main-group metals too, and its electrons together", () => {
    // (by hand: Al 13, C 6, H 1, Cl 17, Ga 31, In 49, Mg 12, Be 4, Li 3, Zn 30, Rh 45, O 8, Ti 22; Al2Cl4's two AlCl2 and Zn2Cp2's two ZnCp have an odd number each)
    const cases: [string, number][] = [
      ["Al2Me6", 80],
      ["Al2Cl6", 128],
      ["Al2Et6", 128],
      ["Et3Al2Cl3", 128],
      ["Ga2Cl6", 164],
      ["In2Cl6", 200],
      ["Mg2Cl4", 92],
      ["Be2Cl4", 76],
      ["Li4Me4", 48],
      ["[Al(OiPr)3]4", 448],
      ["Al2Cl4", 94],
      ["Zn2Cp2", 130],
    ];
    for (const [label, count] of cases) {
      const drawn = typed([label]);
      expect(readOf(drawn).parts, label).toBe(1);
      expect(electrons(drawn), label).toEqual([count]);
      expect(ofDrawing(drawn), label).toEqual({ as: "drawn" });
    }
    expect(electrons(typed(["Rh2(OAc)4"]))).toEqual([214]);
    expect(ofDrawing(typed(["Rh2(OAc)4"]))).toEqual({ as: "drawn", untold: ["Rh"] });
    // (an aluminium and a titanium held by a chloride and a CH2)
    expect(ofDrawing(typed(["Cp2TiCH2ClAlMe2"]))).toEqual({ as: "drawn", untold: ["Ti"] });
  });

  it("counts an ion of several metals as one, the metal its charge is written on with the rest", () => {
    // (by hand: Al2Cl7- 26 + 119 + 1, Al2Me5+ 26 + 45 - 1, Rh2(OAc)4+ 214 - 1; Ru 44, PF6- 70, Cl- 18)
    const cases: [string, number, number, object][] = [
      ["Al2Cl7", -1, 146, { as: "drawn" }],
      ["Al2Me5", 1, 70, { as: "drawn" }],
      ["Rh2(OAc)4", 1, 213, { as: "drawn", odd: ["Rh"] }],
    ];
    for (const [label, charge, count, said] of cases) {
      const drawn = charged(label, charge);
      expect(readOf(drawn).parts, label).toBe(1);
      expect(electrons(drawn), label).toEqual([count]);
      expect(ofDrawing(drawn), label).toEqual(said);
    }
    const parts = new Set<Check>(["parts"]);
    for (const [label, counts, said] of [
      ["[Rh2(OAc)4]PF6", [213, 70], { as: "drawn", odd: ["Rh"] }],
      ["[Ru2(OAc)4]Cl", [211, 18], { as: "drawn", odd: ["Ru"] }],
      ["[Al2Me5]PF6", [70, 70], { as: "drawn" }],
    ] as const) {
      expect(readOf(typed([label])).parts, label).toBe(2);
      expect(electrons(typed([label])), label).toEqual(counts);
      expect(ofDrawing(typed([label]), parts), label).toEqual(said);
    }
    // (ions each with its charge are as many: K+ and MgCl3-, two Al3+ and three SO4(2-), two Cu(NH3)4(2+) and four Cl-)
    for (const [label, count] of [["KMgCl3", 2], ["Al2(SO4)3", 5], ["[Cu(NH3)4]2Cl4", 6]] as const) expect(readOf(typed([label])).parts, label).toBe(count);
    // (nor is a metal ion alone taken in, as in a label a file gives its atoms: CH3MgCl with Li+ and Cl-)
    const abbrev = {
      atoms: ([["Mg", 0], ["Cl", 0], ["C", 0], ["Li", 1], ["Cl", -1]] as const).map(([el, charge], i) => ({ el, x: 1.5 * i, y: 0, ...(charge ? { charge } : {}) })),
      bonds: [1, 2].map((a2) => ({ a1: 0, a2, order: 1 as const })),
      attach: [0],
    };
    const given: Model = { atoms: [at(1, "RMgX", 0, { abbrev })], bonds: [] };
    expect(readOf(given).parts).toBe(3);
    expect(electrons(given)).toEqual([38, 2, 18]);
  });

  it("tells a salt of two metals from such a compound by the metal that is a cation", () => {
    const parts = new Set<Check>(["parts"]);
    const count = (label: string) => readOf(typed([label])).parts;
    // (Na and K always; Li, Mg and Ba beside a metal of a later group)
    for (const label of ["K2PtCl4", "Na2PdCl4", "Li2CuCl4", "Li2MgCl4"]) expect(count(label), label).toBe(3);
    for (const label of ["BaPtCl4", "MgPtCl4", "KAuCl4", "LiAlH4"]) expect(count(label), label).toBe(2);
    expect(count("K3Fe(CN)6")).toBe(4);
    expect(count("Na2SO4")).toBe(3);
    // (no metal but cations: each NaCl its two ions, each LiOMe too, as NaCl and LiOMe are)
    for (const label of ["Na2Cl2", "Li2Cl2", "Li2(OMe)2"]) expect(count(label), label).toBe(4);
    // (a lithium on carbon is none, whatever else it holds, nor one on a pi ligand)
    for (const label of ["Li2Ph2", "Li2Ph2(THF)4", "Li4Me4(THF)4", "Li2Cp2"]) expect(count(label), label).toBe(1);
    // (kept, the electrons of each ion: K+ 19 - 1, PtCl4 2- 78 + 4 x 17 + 2; Li+ 3 - 1, CuCl4 2- 29 + 4 x 17 + 2)
    expect(electrons(typed(["K2PtCl4"]))).toEqual([18, 18, 148]);
    expect(ofDrawing(typed(["K2PtCl4"]), parts)).toEqual({ as: "drawn" });
    expect(electrons(typed(["Li2CuCl4"]))).toEqual([2, 2, 99]);
    expect(ofDrawing(typed(["Li2CuCl4"]), parts)).toEqual({ as: "drawn", odd: ["Cu"] });
  });

  it("counts what a label writes on each side of a dot apart, and adds it up", () => {
    const count = (label: string) => readOf(typed([label])).parts;
    for (const label of ["CuCl\u00b7ZnCl2", "PdCl2\u00b7CuCl2", "SmI2\u00b7NiI2", "TiCl3\u00b7AlCl3", "CuCl.ZnCl2"]) expect(count(label), label).toBe(2);
    expect(count("Rh2(OAc)4\u00b72H2O")).toBe(3);
    expect(count("Al2Me6\u00b72THF")).toBe(3);
    expect(count("K2PtCl4\u00b7CuCl2")).toBe(4);
    expect(electrons(typed(["K2PtCl4\u00b7CuCl2"]))).toEqual([18, 18, 148, 63]);
    expect(count("ZnCl2\u00b72LiCl")).toBe(5);
    // (magnesium's halide is ions, as lithium's is)
    expect(count("ZnCl2\u00b7MgCl2")).toBe(4);
    // (Na+, BO3- and four waters, by a dot or a full stop)
    for (const label of ["NaBO3\u00b74H2O", "NaBO3.4H2O"]) expect(count(label), label).toBe(6);
    // (a phosphate's salt drawn on nothing is a group, as a sulfate's is: no metal with ligands)
    for (const label of ["OPO3Na2", "OPO3K2", "OSO3Na"]) expect(ofDrawing(typed([label])), label).toEqual({ aside: `no structure to check: ${label} alone`, kind: "unreadable" });
    // (a file that gives the label's atoms with it: the label still says which molecules they are)
    const { model: read } = moleculesToEditorModel(readMoleculesFromText(writeMolfile(typed(["CuCl\u00b7ZnCl2"])), "mol"));
    expect(read.atoms).toMatchObject([{ el: "CuCl\u00b7ZnCl2", abbrev: { atoms: { length: 5 } } }]);
    expect(readOf(read)).toMatchObject({ parts: 2, pieces: [{ electrons: 46 }, { electrons: 64 }] });
    // (a charge on the label is the first molecule's alone, by hand: CuCl+ 46 - 1, Rh2(OAc)4+ 214 - 1)
    expect(electrons(charged("CuCl\u00b7ZnCl2", 1))).toEqual([45, 64]);
    expect(ofDrawing(charged("CuCl\u00b7ZnCl2", 1), new Set<Check>(["parts"]))).toEqual({ as: "drawn", odd: ["Cu"] });
    expect(readOf(charged("Rh2(OAc)4\u00b72H2O", 1)).pieces.map((p) => [partFormula(p.atoms), p.electrons])).toEqual([["Rh2O8C8+", 213], ["O", 10], ["O", 10]]);
    expect(electrons(charged("2CuCl\u00b7ZnCl2", 1))).toEqual([45, 46, 64]);
    // (dots on it too)
    const dotted = typed(["CuCl\u00b7ZnCl2"]);
    expect(readOf({ ...dotted, atoms: dotted.atoms.map((a) => ({ ...a, radical: "doublet" as const })) }).pieces.map((p) => p.unpaired.length)).toEqual([1, 0]);
    // (on a carbon the label is one structure with it: one part)
    expect(readOf(typed(["MgCl\u00b7MgCl2", "C"])).parts).toBe(1);
    // (an adduct is set aside as two, and says it may be one)
    for (const label of ["BF3\u00b7OEt2", "BH3\u00b7THF", "CuBr\u00b7SMe2"]) expect(ofDrawing(typed([label])), label).toEqual({ aside: "2 parts (a salt, an adduct, or a mixture)", kind: "parts" });
  });

  it("takes a pi ligand typed alone as the molecule it is, with nothing where a metal would be", () => {
    // (by hand: C8H12, C7H8, C10H14, and dibenzylideneacetone's C17H14O)
    for (const [label, count] of [["cod", 60], ["nbd", 50], ["p-cymene", 74], ["dba", 124]] as const) {
      expect(electrons(typed([label])), label).toEqual([count]);
      expect(readOf(typed([label])).parts, label).toBe(1);
      expect(ofDrawing(typed([label])), label).toEqual({ as: "drawn" });
    }
  });

  it("reads the charge an atom's label states, and says of a charged group it does not know that it cannot tell", () => {
    // (on a carbon, by hand: CH3NH3+, CH3O-, CH3NH-, (CH3)OH2+, CH3CO2-, CH3PPh3+, CH3CH2NMe3+)
    for (const [label, count] of [["NH3+", 18], ["O-", 18], ["N-", 18], ["O+", 18], ["CO2-", 32], ["PPh3+", 146], ["CH2NMe3+", 50]] as const) {
      const drawn = typed(["C", label]);
      expect(electrons(drawn), label).toEqual([count]);
      expect(ofDrawing(drawn), label).toEqual({ as: "drawn" });
    }
    for (const label of ["Ph-", "C6H4NMe3+", "CH2\u2022"]) expect(ofDrawing(typed(["C", label])), label).toEqual({ as: "drawn", untold: [label] });
  });

  it("keeps a metal's odd number of electrons and says it is one, wherever the metal's own are not told", () => {
    // (Cu 29 + 2 x 17, Fe 26 + 3 x 17, V 23 + 4 x 17: each odd; Fe(II) even)
    for (const [s, el, n] of [["Cl[Cu]Cl", "Cu", 63], ["Cl[Fe](Cl)Cl", "Fe", 77], ["Cl[V](Cl)(Cl)Cl", "V", 91]] as const) {
      expect(electrons(drawnFromSmiles(s)), s).toEqual([n]);
      expect(of(s), s).toEqual({ as: "drawn", odd: [el] });
    }
    expect(of("Cl[Fe]Cl")).toEqual({ as: "drawn", untold: ["Fe"] });
    // (an R leaves the count itself open)
    expect(Object.keys(of("*[Cu]Cl"))).toEqual(["as", "untold"]);
  });

  it("says too many bonds before a radical, and with its parts kept looks at every one of them", () => {
    // (an O of three bonds on a carbon marked a doublet)
    const both: Model = { atoms: [at(1, "C", 0, { radical: "doublet" }), at(2, "O", 1.5), at(3, "C", 3), at(4, "C", 1.5, { y: 1.5 })], bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 2, 4)] };
    expect(ofDrawing(both)).toEqual({ aside: "an atom with more bonds than it can have (O)", kind: "valence" });
    expect(ofDrawing(both, new Set<Check>(["valence"]))).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
    const parts = new Set<Check>(["parts"]);
    expect(of("CCO.[H+]", parts)).toEqual({ aside: "a part with no electrons (H+)", kind: "no electrons" });
    expect(of("CCO.[CH3]", parts)).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
    expect(of("CCO.C[Hg]", parts)).toMatchObject({ kind: "radical" });
    expect(of("CCO.[CH2]", parts)).toMatchObject({ kind: "radical or not" });
    expect(of("CCO.Cl[Fe]Cl", parts)).toEqual({ as: "drawn", untold: ["Fe"] });
    expect(of("CCO.Cl[Cu]Cl", parts)).toEqual({ as: "drawn", odd: ["Cu"] });
  });

  it("is worked out in turns, the same as at once, saying how far it is, and given up where it is stopped", async () => {
    const drawn = ["CCO", "[CH3]", "Cl[Cu]Cl", "[Na+].[Cl-]"].map((s) => drawnFromSmiles(s));
    // (a clock that moves on with each look: every structure its own turn)
    let t = 0;
    const how = { now: () => (t += 100), tell: 0, pause: async () => {} };
    const told: number[] = [];
    const out = await inTurns((due) => checkedInTurns(drawn, none, due), { ...how, onDone: (n) => told.push(n) });
    expect(out).toEqual(drawn.map((m) => ofDrawing(m)));
    expect(told).toEqual([1, 2, 3]);
    expect(await inTurns((due) => checkedInTurns(drawn, none, due), { ...how, stopped: () => true })).toBeNull();
  });

  it("judges too many bonds by the one rule the page marks atoms by", () => {
    // ([Pd(allyl)Cl]2's bridge drawn with plain bonds: a chloride between two Pd lends a pair to the second)
    expect(of("Cl[Pd]1(<-P(C)(C)C)Cl[Pd](Cl)(<-P(C)(C)C)Cl1")).toEqual({ as: "drawn" });
    const chloronium: Model = { atoms: [at(1, "C"), at(2, "Cl", 1.5), at(3, "C", 3)], bonds: [bond(4, 1, 2), bond(5, 2, 3)] };
    expect(overOf(chloronium)).toEqual([{ el: "Cl" }]);
    expect(ofDrawing(chloronium)).toEqual({ aside: "an atom with more bonds than it can have (Cl)", kind: "valence" });
    const methoxy: Model = { atoms: [at(1, "C"), at(2, "OMe", 1.5)], bonds: [bond(4, 1, 2, 2)] };
    expect(overOf(methoxy)).toEqual([{ el: "O" }]);
    expect(overOf({ atoms: [at(1, "C"), at(2, "O", 1.5)], bonds: [bond(4, 1, 2, 2)] })).toEqual([]);
  });

  it("looks for none of what its options keep", () => {
    const all = "[H+].[CH3]";
    expect(of(all, new Set<Check>(["parts", "valence", "electrons", "radicals"]))).toEqual({ as: "drawn" });
    expect(of(all, new Set<Check>(["parts", "valence", "electrons"]))).toMatchObject({ kind: "radical" });
    expect(of(all, new Set<Check>(["parts", "valence"]))).toMatchObject({ aside: "a part with no electrons (H+)" });
  });

  it("adds to the step's line how many it could not tell radicals of, and what left it open", () => {
    expect(untoldSaid([{ as: "drawn" }, { aside: "2 parts", kind: "parts" }])).toBeNull();
    expect(untoldSaid([{ as: "drawn", untold: ["Fe"] }, { as: "drawn" }, { as: "drawn", untold: ["R", "Fe"] }])).toBe("2 not checked for radicals (Fe, R)");
    expect(untoldSaid([{ as: "drawn", untold: ["Fe", "Co", "Ni", "R"] }])).toBe("1 not checked for radicals (Fe, Co, Ni, others)");
    expect(untoldSaid([{ as: "drawn", odd: ["Cu"] }, { as: "drawn", odd: ["Cu"] }])).toBe("2 kept with an odd number of electrons (Cu)");
    expect(untoldSaid([{ as: "drawn", odd: ["V"] }, { as: "drawn", untold: ["Fe"] }])).toBe("1 not checked for radicals (Fe) \u00b7 1 kept with an odd number of electrons (V)");
  });

  it("writes a part as its formula: its elements in the order met, how many, and its charge", () => {
    expect(partFormula([{ el: "H", charge: 1 }])).toBe("H+");
    expect(partFormula([{ el: "He", charge: 2 }])).toBe("He2+");
    expect(partFormula([{ el: "C", charge: 0 }, { el: "H", charge: 0 }, { el: "H", charge: 0 }, { el: "O", charge: -1 }])).toBe("CH2O-");
  });
});
