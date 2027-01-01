/**
 * A label's group keeps its stereocentres: an abbreviation of a person's own, whose SMILES marks some, put on a drawing is the compound
 * that SMILES is with its "*" written as the atom it is put on. Known answers: that text, read by Meno's reader with no drawing between
 * (`compound`), and the R and S of compounds whose descriptors everyone knows. Each label is said in every way the page says it: the
 * label as it stands, copied as SMILES, drawn out, that copied, and a MOL file of either.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { abbreviationOf, setCustomAbbreviations, structureProblem } from "../../../../lib/chem/abbreviations";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { identity } from "../../../../lib/chem/identity";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { watchConfiguration } from "../configuration/watch";
import { contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { abbreviationFromSelection } from "./abbreviationFromSelection";
import { cipAnswersOf, cipJobsOf } from "./cipMarks";
import { cleanUp } from "./cleanUp";
import { forFlatReaders } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { drawingOf } from "./fromSmiles";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";

const own = (smiles: string) => {
  expect(structureProblem(smiles), smiles).toBeNull();
  setCustomAbbreviations([{ label: "Xx", smiles, name: "own" }]);
};
afterEach(() => setCustomAbbreviations([]));

/** The compound a SMILES is, as the reader reads it: no drawing between. */
const compound = (smiles: string) => identity(smilesInput(smiles)).text;
/** How many centres and double bonds a compound's identity states. */
const stated = (text: string) => (text.match(/@-?1|:[ct]\b/g) ?? []).length;

const at = (deg: number, r = L) => ({ x: r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
/** A label on methyls, one along each way given in degrees - with none, alone - and carbons bonded to nothing at `beside`. */
function labelled(ways: readonly number[], el = "Xx", beside: readonly { x: number; y: number }[] = []): Model {
  return {
    atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el }, ...ways.map((w, k) => ({ id: k + 2, ...at(w), r: 0.9, el: "C" })), ...beside.map((p, k) => ({ id: k + 20, ...p, r: 0.9, el: "C" }))],
    bonds: ways.map((_, k) => ({ id: 50 + k, a: k + 2, b: 1, order: 1 as const })),
  };
}
/** `m` with a charge set at its label. */
const charged = (m: Model, charge: number): Model => ({ ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, charge } : a)) });
const expanded = (model: Model): Model => expandAbbreviation({ ...emptyWorkspaceDocument(), model, nextId: 100 }, 1).model;
const read = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;

/** The compound a drawing with a label is, in every way the page says it. */
async function said(m: Model): Promise<Record<string, string>> {
  const out = expanded(m);
  return {
    label: read(m),
    "label copied": compound(smilesToCopy(m).smiles),
    "label in a MOL file": read(await drawingOf(writeMolfile(forFlatReaders(m)))),
    "drawn out": read(out),
    "drawn out, copied": compound(smilesToCopy(out).smiles),
    "drawn out, in a MOL file": read(await drawingOf(writeMolfile(forFlatReaders(out)))),
  };
}
const allSay = (text: string) => ({ label: text, "label copied": text, "label in a MOL file": text, "drawn out": text, "drawn out, copied": text, "drawn out, in a MOL file": text });

/** The R and S of a drawing's carbons, sorted. */
const descriptors = (m: Model) =>
  cipJobsOf(m, { atoms: m.atoms.filter((a) => a.el === "C").map((a) => a.id), bonds: [] })
    .flatMap((job) => cipAnswersOf(job))
    .flatMap((a) => ("label" in a ? [a.label] : []))
    .sort()
    .join("");

/** Groups, by what of the "*" each tries, with how many centres and double bonds its compound on a methyl states. */
const GROUPS: [string, string, number][] = [
  ["a centre past the first atom", "*C[C@H](O)CCC", 1],
  ["the star first, at a centre", "*[C@H](O)CC", 1],
  ["the star last, at a centre", "CC[C@@H](O)*", 1],
  ["the star in the middle, at a centre", "CC[C@H](*)O", 1],
  ["the star in the middle, two centres on", "C[C@H](O)C(*)C[C@@H](N)CC", 2],
  ["a centre with no H", "*[C@](F)(Cl)Br", 1],
  ["a centre in a ring, with no H", "*[C@]1(O)CCCC[C@H]1C", 2],
  ["an amino acid by its N", "*N[C@@H](C)C(=O)O", 1],
  ["a sugar by its anomeric C, that left open", "*C1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", 4],
  ["a sugar by its anomeric C", "*[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", 5],
  ["a sugar by its anomeric O", "*O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", 5],
  ["menthyl", "*[C@@H]1C[C@H](C)CC[C@H]1C(C)C", 3],
  ["menthyloxy", "*O[C@@H]1C[C@H](C)CC[C@H]1C(C)C", 3],
  ["bornyl, a cage drawn in perspective", "*[C@@H]1C[C@@H]2CC[C@@]1(C)C2(C)C", 3],
  ["a double bond before a centre", "*/C=C/[C@H](C)O", 2],
  ["a double bond beside a centre with the star", "*[C@H](/C=C/C)O", 2],
  ["a sulfoxide's S", "*[S@](=O)CC", 1],
  ["a silicon", "*[Si@](F)(CC)c1ccccc1", 1],
];

/** Some of them, their "*" first, by what the atom of a label that carries one can do to them: a centre bonded to it, one past, a chair, no H, a double bond. */
const CARRIED = GROUPS.filter(([, smiles]) => ["*C[C@H](O)CCC", "*[C@H](O)CC", "*[C@](F)(Cl)Br", "*[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", "*[C@H](/C=C/C)O"].includes(smiles));

describe("a label's group keeps its stereocentres", () => {
  it("on a bond from the left, the right and above, said in every way the page says it", { timeout: measured(4_000) }, async () => {
    for (const [what, smiles, units] of GROUPS) {
      own(smiles);
      const wanted = compound(smiles.replace("*", "C"));
      expect(stated(wanted), what).toBe(units);
      for (const way of [180, 0, 90]) expect(await said(labelled([way])), `${what}, ${way}`).toEqual(allSay(wanted));
    }
  });

  it("alone: an H where it would be attached, a centre there that then has two H none", { timeout: measured(1_500) }, async () => {
    for (const [what, smiles] of GROUPS) {
      // (a sulfinyl's S with an H: its reader's text refuses a mark there, and none is stated)
      const wanted = compound(smiles.includes("[S@]") ? "[SH](=O)CC" : smiles.replace("*", "[H]"));
      own(smiles);
      expect(await said(labelled([])), what).toEqual(allSay(wanted));
    }
    own("*[C@H](O)CC");
    expect(stated(read(labelled([])))).toBe(0);
    own("*[C@](F)(Cl)Br");
    expect(stated(read(labelled([])))).toBe(1);
  });

  it("on two bonds, its atom given room for both by a charge: the centres past that atom kept", async () => {
    own("*N[C@@H](C)C(=O)O");
    const wanted = compound("C[NH+](C)[C@@H](C)C(=O)O");
    expect(stated(wanted)).toBe(1);
    for (const ways of [[150, 270], [30, 150]]) expect(await said(charged(labelled(ways), 1))).toEqual(allSay(wanted));
    // (a phosphonium's P, a methyl and an amine's N on it: the mark was made with one of them the "*", and nothing says which)
    own("*[P@](CC)c1ccccc1");
    expect(stated(read(labelled([180])))).toBe(1);
    const between = charged(labelled([150, 270]), 1);
    const unlike = { ...between, atoms: between.atoms.map((a) => (a.id === 3 ? { ...a, el: "N" } : a)) };
    expect(await said(unlike)).toEqual(allSay(compound("C[P+](N)(CC)c1ccccc1")));
  });

  it("on two bonds, one more than its atom takes: the centres past that atom kept, and none stated there, whose \"*\" either may be", async () => {
    for (const [smiles, units] of [
      ["*N[C@@H](C)C(=O)O", 1],
      ["*C[C@H](O)CC", 1],
      ["*[C@H](O)CC", 0],
      ["*[C@@H]1C[C@H](C)CC[C@H]1C(C)C", 2],
    ] as const) {
      own(smiles);
      for (const ways of [[150, 270], [30, 150]]) {
        const m = labelled(ways);
        const label = read(m);
        expect(stated(label), smiles).toBe(units);
        expect([read(expanded(m)), read(await drawingOf(writeMolfile(forFlatReaders(m))))], smiles).toEqual([label, label]);
      }
    }
  });

  it("in a label read on its bonds: from a bond on its right turned round, an atom with two bonds that carries it", { timeout: measured(4_000) }, async () => {
    for (const [what, smiles, units] of CARRIED) {
      own(smiles);
      const group = smiles.slice(1);
      const joined = (text: string) => compound(text.replace("Xx", group));
      // (typed on a bond's left, so its O, its N or its ester's C at the bond)
      for (const [label, text] of [["XxO", "COXx"], ["XxNH", "CNXx"], ["XxO2C", "CC(=O)OXx"]] as const) {
        expect(stated(joined(text)), `${label}, ${what}`).toBe(units);
        expect(await said(labelled([0], label)), `${label}, ${what}`).toEqual(allSay(joined(text)));
      }
      // (in a chain, and at the end of a double bond)
      expect(await said(labelled([30, 150], "NXx")), `NXx, ${what}`).toEqual(allSay(joined("CN(C)Xx")));
      const double = labelled([180], "CHXx");
      expect(await said({ ...double, bonds: double.bonds.map((b) => ({ ...b, order: 2 as const })) }), `CHXx, ${what}`).toEqual(allSay(joined("C=CXx")));
    }
  });

  it("on a metal: bonded to it, or on a donor that lends it its pair", { timeout: measured(2_500) }, async () => {
    const onMetal = (label: string, way: number): Model => {
      const m = labelled([way], label);
      return { ...m, atoms: m.atoms.map((a) => (a.id === 2 ? { ...a, el: "Pd" } : a)) };
    };
    // (with no O or N of its own, which might lend its pair instead)
    for (const [what, smiles, units] of [
      ["a centre past the first atom", "*C[C@@H](Cl)Br", 1],
      ["at a centre", "*[C@](F)(Cl)Br", 1],
      ["menthyl", "*[C@@H]1C[C@H](C)CC[C@H]1C(C)C", 3],
      ["bornyl", "*[C@@H]1C[C@@H]2CC[C@@]1(C)C2(C)C", 3],
      ["a double bond beside a centre", "*[C@H](/C=C/C)F", 2],
    ] as const) {
      own(smiles);
      for (const [label, way, text, times] of [
        ["Xx", 180, "[Pd]Xx", 1],
        ["H2NXx", 180, "[NH2](->[Pd])Xx", 1],
        ["XxNH2", 0, "[NH2](->[Pd])Xx", 1],
        ["PMe2Xx", 180, "[P](->[Pd])(C)(C)Xx", 1],
        ["Xx2O", 0, "[O](->[Pd])(Xx)Xx", 2],
      ] as const) {
        const wanted = compound(text.split("Xx").join(smiles.slice(1)));
        expect(stated(wanted), `${label}, ${what}`).toBe(units * times);
        expect(await said(onMetal(label, way)), `${label}, ${what}`).toEqual(allSay(wanted));
      }
    }
  });

  it("has the R and S everyone knows: L-alanine, (R)-butan-2-ol, menthol and methyl beta-D-glucopyranoside", () => {
    for (const [smiles, wanted] of [
      // (N-methyl-L-alanine, 2S; and by its alpha carbon, L-alanine itself: the methyl the label is on is its side chain)
      ["*N[C@@H](C)C(=O)O", "S"],
      ["*[C@H](N)C(=O)O", "S"],
      // ((R)-butan-2-ol, the methyl its C1)
      ["CC[C@@H](*)O", "R"],
      // (methyl (1R,2S,5R)-menthyl ether)
      ["*O[C@@H]1C[C@H](C)CC[C@H]1C(C)C", "RRS"],
      // (methyl beta-D-glucopyranoside: 1R, 2R, 3S, 4S, 5R)
      ["*O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", "RRRSS"],
    ] as const) {
      own(smiles);
      expect(descriptors(expanded(labelled([180]))), smiles).toBe(wanted);
      expect(descriptors(drawnFromSmiles(smiles.replace("*", "C"))), smiles).toBe(wanted);
    }
  });

  it("where it is turned to lie clear of the drawing: never past the bond it hangs by", { timeout: measured(2_500) }, () => {
    let turned = 0;
    for (const smiles of ["*[C@H](O)CC", "*[C@](F)(Cl)Br", "*[C@@H]1C[C@H](C)CC[C@H]1C(C)C"]) {
      own(smiles);
      const plain = expanded(labelled([180]));
      const next = random(7);
      for (let t = 0; t < 40; t++) {
        const beside = Array.from({ length: 2 + Math.floor(next() * 5) }, () => at((next() * 1.6 - 0.8) * 180, (1 + next() * 2) * L));
        const out = expanded(labelled([180], "Xx", beside));
        if (out.atoms.some((a) => a.id >= 100 && Math.hypot(a.x - plain.atoms.find((p) => p.id === a.id)!.x, a.y - plain.atoms.find((p) => p.id === a.id)!.y) > 0.01)) turned++;
        expect(read(out), `${smiles}, ${t}`).toBe(compound(smiles.replace("*", "C") + ".C".repeat(beside.length)));
      }
    }
    expect(turned).toBeGreaterThan(20);
  });

  it("in a formula, on the atom the formula puts it on, as many times as it says", () => {
    const group = "*[C@H](O)CC";
    const past = "*C[C@@H](Cl)Br";
    for (const [smiles, label, whole] of [
      // (two on an O, three on an N, one on a chlorine; an H, where the centre has two and is none)
      [group, "Xx2O", "O([C@H](O)CC)[C@H](O)CC"],
      [group, "Xx3N", "N([C@H](O)CC)([C@H](O)CC)[C@H](O)CC"],
      [group, "XxCl", "Cl[C@H](O)CC"],
      [past, "Xx2O", "O(C[C@@H](Cl)Br)C[C@@H](Cl)Br"],
      [past, "XxCl", "ClC[C@@H](Cl)Br"],
      // (on a boron, in an anion and its salt)
      [past, "XxBF3-", "[B-](F)(F)(F)C[C@@H](Cl)Br"],
      [past, "NaXxBF3", "[Na+].[B-](F)(F)(F)C[C@@H](Cl)Br"],
      // (on a metal)
      [group, "HgXx2", "[Hg]([C@H](O)CC)[C@H](O)CC"],
      // (behind an O, an N carrying it, and an ester: joined as text)
      [group, "OXx", "O[C@H](O)CC"],
      [group, "CO2Xx", "C(=O)O[C@H](O)CC"],
    ] as const) {
      own(smiles);
      expect(abbreviationOf(label), label).toBeDefined();
      expect(read(labelled([], label)), label).toBe(compound(whole));
      expect(read(expanded(labelled([], label))), label).toBe(compound(whole));
    }
  });
});

describe("a label on a structure that keeps configurations of its own", () => {
  it("is still its group with its centres: three labels, one drawn out, and that cleaned up", { timeout: measured(3_000) }, async () => {
    vi.useFakeTimers();
    try {
      setCustomAbbreviations([
        { label: "Xa", smiles: "*N[C@@H](C)C(=O)O", name: "an amino acid" },
        { label: "Xb", smiles: "*C[C@H](F)Cl", name: "a halide" },
        { label: "Xz", smiles: "*/C=C/F", name: "a double bond" },
      ]);
      const wanted = compound("C(O/C=C/F)(N[C@@H](C)C(=O)O)C[C@H](F)Cl");
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const stop = watchConfiguration(store, doc);
      const page = () => store.getState();
      const c = page().addAtom(0, 0, "C");
      const o = page().addAtomBonded(c, 0, L, "O", 1);
      const [a, b, z] = [page().addAtomBonded(c, L, 0, "C", 1), page().addAtomBonded(c, -L, 0, "C", 1), page().addAtomBonded(o, L, 2 * L, "C", 1)];
      page().writeLabel([a], "Xa");
      page().writeLabel([b], "Xb");
      page().writeLabel([z], "Xz");
      const says = () => [read(page().model), compound(smilesToCopy(page().model).smiles)];
      expect(says()).toEqual([wanted, wanted]);
      page().expandAbbreviation(b);
      expect(page().model.atoms.some((x) => x.config)).toBe(true);
      expect(page().model.atoms.map((x) => x.el)).toEqual(expect.arrayContaining(["Xa", "Xz"]));
      expect(says()).toEqual([wanted, wanted]);
      vi.useRealTimers();
      await cleanUp(store, null, CLEAN_UP_DEFAULTS);
      expect(says()).toEqual([wanted, wanted]);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a drawn selection saved as an abbreviation, and that put down again", () => {
  /** `drawn`'s atoms but the first saved, and the abbreviation it gives, a label placed anew on a methyl. */
  const savedAndPlaced = (drawn: Model) => {
    const ids = new Set(drawn.atoms.slice(1).map((a) => a.id));
    const saved = abbreviationFromSelection(drawn, ids);
    if (!("smiles" in saved)) throw new Error(saved.problem);
    own(saved.smiles);
    return { saved, ids };
  };

  it("is the same compound: with no wedge drawn, and - its wedges said not kept - with none of its configurations, never another", () => {
    for (const [smiles, flat] of [
      ["CC(O)CC", "CC(O)CC"],
      ["CC1OC(CO)C(O)C(O)C1O", "CC1OC(CO)C(O)C(O)C1O"],
      ["C[C@H](O)CC", "CC(O)CC"],
      ["C[C@@H]1C[C@H](C)CC[C@H]1C(C)C", "CC1CC(C)CCC1C(C)C"],
    ]) {
      const { saved } = savedAndPlaced(drawnFromSmiles(smiles));
      expect(!!saved.notKept, smiles).toBe(smiles.includes("@"));
      expect(read(labelled([180])), smiles).toBe(compound(flat));
      expect(read(expanded(labelled([180]))), smiles).toBe(compound(flat));
    }
  });

  it("keeps, under the label it becomes where it stands, the wedges it was drawn with", () => {
    for (const smiles of ["C[C@H](O)CC", "C[C@@H]1C[C@H](C)CC[C@H]1C(C)C"]) {
      const drawn = drawnFromSmiles(smiles);
      const { ids } = savedAndPlaced(drawn);
      const doc = contractToAbbreviation({ ...emptyWorkspaceDocument(), model: drawn, nextId: 500 }, ids, "Xx");
      expect(doc.model.atoms.map((a) => a.el), smiles).toEqual(["C", "Xx"]);
      expect(read(doc.model), smiles).toBe(compound(smiles));
      expect(read(expandAbbreviation(doc, doc.model.atoms[1].id).model), smiles).toBe(compound(smiles));
    }
  });

  it("is the same compound under that label with its bond turned, a centre at the atom it hangs by among them", { timeout: measured(2_500) }, async () => {
    let own = 0;
    for (const smiles of ["C[C@H](O)CC", "C[C@](F)(Cl)CC", "C[C@@H]1C[C@H](C)CC[C@H]1C(C)C", "CO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"]) {
      const drawn = drawnFromSmiles(smiles);
      const { ids } = savedAndPlaced(drawn);
      const { model } = contractToAbbreviation({ ...emptyWorkspaceDocument(), model: drawn, nextId: 500 }, ids, "Xx");
      const [methyl, label] = model.atoms;
      // (some said by a wedge of the group's own at that atom, which its bond turned past would say the other hand with)
      if (label.abbrev!.bonds.some((b) => b.narrow === label.abbrev!.attach[0])) own++;
      // (the label the atom `expanded` draws out, 1)
      const id = (n: number) => (n === label.id ? 1 : n === methyl.id ? 2 : n);
      for (const way of [10, 100, 190, 280]) {
        const p = at(way);
        const m: Model = {
          atoms: [{ ...methyl, id: 2, x: label.x + p.x, y: label.y + p.y }, { ...label, id: 1 }],
          bonds: model.bonds.map((b) => ({ ...b, a: id(b.a), b: id(b.b), ...(b.narrow != null ? { narrow: id(b.narrow) } : {}) })),
        };
        expect(await said(m), `${smiles}, ${way}`).toEqual(allSay(compound(smiles)));
      }
    }
    expect(own).toBeGreaterThan(0);
  });
});

/** Numbers from 0 to 1, the same each time. */
function random(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** A small group with one to four marked centres, made at random: its "*" first, last or on a branch, its centres in a chain or a ring. */
function madeGroup(next: () => number): string {
  const one = <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)];
  const count = 1 + Math.floor(next() * 4);
  const star = next() < 0.4 ? -1 : next() < 0.4 ? count : Math.floor(next() * count);
  const mark = () => one(["@", "@@"]);
  const branch = () => one(["C", "O", "N", "F", "Cl", "CC", "C(C)C", "OC", "C=C", "C#N"]);
  const ring = count > 1 && next() < 0.5;
  let text = star === -1 ? "*" : ring ? "" : one(["C", "O", "CC", "N"]);
  if (star === -1 && next() < 0.4) text += one(["C", "O", "N", "CC"]);
  for (let k = 0; k < count; k++) {
    const open = ring && k === 0 ? "1" : "";
    const close = ring && k === count - 1 ? "1" : "";
    const on = k === star ? "*" : branch();
    text += next() < 0.7 ? `[C${mark()}H]${open}${close}(${on})` : `[C${mark()}]${open}${close}(${on})(${branch()})`;
    if (k < count - 1) text += one(["", "C", "O", "CC"]);
    else if (ring) text = `${text.slice(0, text.lastIndexOf("[C"))}${one(["CC", "CO", "OC"])}${text.slice(text.lastIndexOf("[C"))}`;
  }
  return text + (star === count ? "*" : one(["C", "O", "CC", "CO"]));
}

describe("two hundred groups made at random", () => {
  it("each on a methyl is its SMILES with the methyl written for the star", { timeout: measured(6_000) }, () => {
    const next = random(2026);
    const seen = new Set<string>();
    const wrong: string[] = [];
    let centres = 0;
    while (seen.size < 200) {
      const smiles = madeGroup(next);
      if (seen.has(smiles) || structureProblem(smiles)) continue;
      seen.add(smiles);
      own(smiles);
      const wanted = compound(smiles.replace("*", "C"));
      centres += stated(wanted);
      const m = labelled([[180, 0, 90, 270][seen.size % 4]]);
      if (read(m) !== wanted) wrong.push(`${smiles}: the label`);
      if (read(expanded(m)) !== wanted) wrong.push(`${smiles}: drawn out`);
    }
    expect(wrong).toEqual([]);
    expect(centres).toBeGreaterThan(300);
  });
});
