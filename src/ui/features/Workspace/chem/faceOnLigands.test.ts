/**
 * Known answers for the hydrogens of a ring with an N, a P or an As on a metal, and of an alkene on one, however the bond is drawn: a line to
 * each atom, dashed lines, arrows, or one bond to the centre (lib/chem/perception/faceOn). Formulas and hydrogens worked out by hand.
 */
import { labelsAsAtoms } from "./atomsHeld";
import { describe, expect, it } from "vitest";
import { bondValenceSums, labelHydrogens, type Atom as LayoutAtom, type Bond as LayoutBond } from "../../../../lib/chem/layout2d";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { overBondedDrawn, writeMolfile } from "../../../../lib/chem/molWriter";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { checked, readOf, untoldSaid } from "../workflow/checkStructures";
import { laidOut } from "./cleanUp";
import { undrawnHydrogens } from "./drawing";
import { alkenesKept, alkeneTyped } from "./eta";
import { drawnSmiles } from "./drawnSmiles";
import { blockOf } from "./blocks3d";

type Atom = Model["atoms"][number];
type Bond = Model["bonds"][number];
/** How a ligand is bound in a drawing. */
type Way = "lines" | "dashes" | "arrows" | "centre";
const WAYS: readonly Way[] = ["lines", "dashes", "arrows", "centre"];

/** A drawing atom by atom, its metal the first: ids from 1, bonds from 1001. */
class Drawn {
  atoms: Atom[] = [];
  bonds: Bond[] = [];
  constructor(el: string, charge?: number) {
    this.at(el, 0, 0, charge ? { charge } : {});
  }
  at(el: string, x: number, y: number, more: Partial<Atom> = {}): number {
    this.atoms.push({ id: this.atoms.length + 1, x, y, r: 0.9, el, ...more });
    return this.atoms.length;
  }
  bond(a: number, b: number, order: Bond["order"] = 1, more: Partial<Bond> = {}): this {
    this.bonds.push({ id: 1001 + this.bonds.length, a, b, order, ...more });
    return this;
  }
  /** Atoms of these elements round a point, a bond of each order from one to the next, the last back to the first where there is one for it. */
  round(els: readonly string[], orders: readonly Bond["order"][], y: number, x = 0): number[] {
    const n = els.length;
    const ids = els.map((el, i) => this.at(el, x + 1.5 * Math.cos((2 * Math.PI * i) / n + 0.3), y + 1.5 * Math.sin((2 * Math.PI * i) / n + 0.3)));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % n], o));
    return ids;
  }
  /** A group of one carbon, or of a phenyl's six, on atom `on`. */
  group(on: number, phenyl = false, up = 0.8): this {
    const p = this.atoms[on - 1];
    const out = p.x < 0 ? -1.5 : 1.5;
    if (!phenyl) return this.bond(on, this.at("C", p.x + out, p.y + up));
    const six = this.round(Array(6).fill("C"), [2, 1, 2, 1, 2, 1], p.y + 1.6 * up, p.x + 2.4 * Math.sign(out));
    return this.bond(on, six[out > 0 ? 3 : 0]);
  }
  bind(ids: readonly number[], way: Way): this {
    if (way === "centre") {
      const on = ids.map((i) => this.atoms[i - 1]);
      const star = this.at("*", on.reduce((s, a) => s + a.x, 0) / on.length, on.reduce((s, a) => s + a.y, 0) / on.length);
      return this.bond(1, star, 1, { coordination: true, endpoints: [...ids], attach: "all" });
    }
    for (const i of ids) if (way === "arrows") this.bond(i, 1, 1, { dative: true });
    else this.bond(1, i, 1, way === "dashes" ? { coordination: true } : {});
    return this;
  }
  carbonyls(n: number): this {
    for (let k = 0; k < n; k++) {
      const c = this.at("C", 1.2 * (k - 1), -1.4, { charge: -1 });
      this.bond(c, this.at("O", 2 * (k - 1), -2.6, { charge: 1 }), 3).bond(c, 1, 1, { dative: true });
    }
    return this;
  }
  get model(): Model {
    return { atoms: this.atoms, bonds: this.bonds };
  }
}

/** A drawing's formula as the page counts it: C and H first, a charge after. */
function formula(m: Model): string {
  const n = new Map<string, number>([["C", 0], ["H", 0]]);
  const add = (el: string, k: number) => void (k && n.set(el, (n.get(el) ?? 0) + k));
  const hs = undrawnHydrogens(m);
  for (const a of m.atoms) {
    if (a.el !== "*") add(a.el, 1);
    add("H", hs.get(a.id) ?? 0);
  }
  const charge = m.atoms.reduce((q, a) => q + (a.charge ?? 0), 0);
  const order = ["C", "H", ...[...n.keys()].filter((el) => el !== "C" && el !== "H").sort()];
  return order.flatMap((el) => (n.get(el) ? [`${el}${n.get(el)! > 1 ? n.get(el) : ""}`] : [])).join("") + (charge > 0 ? "+" : charge < 0 ? "-" : "");
}
const hsOf = (m: Model, ids: readonly number[]) => ids.map((i) => undrawnHydrogens(m).get(i));
const read = (text: string) => moleculesToEditorModel(readMoleculesFromText(text, "mol")).model as Model;
const cleaned = (m: Model) => laidOut(m, styleOf(DEFAULT_STYLE_CHOICE));

/** Each atom's hydrogens as its label on the page writes them, where they are not those the page counts: none. */
function labelsApart(m: Model): string[] {
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  const bonds = m.bonds.map(({ a, b, narrow, ...x }) => ({ ...x, a1: at.get(a)!, a2: at.get(b)!, ...(narrow == null ? {} : { narrow: at.get(narrow) }) }) as LayoutBond);
  const [sums, hs] = [bondValenceSums(m.atoms as LayoutAtom[], bonds), undrawnHydrogens(m)];
  return m.atoms.flatMap((a, i) => {
    const said = a.el === "*" ? 0 : labelHydrogens(a as LayoutAtom, i, sums, {});
    return said === (hs.get(a.id) ?? 0) ? [] : [`${a.el}${a.id}: ${said} on its label, ${hs.get(a.id) ?? 0} counted`];
  });
}

/** The formula by every way out of a drawing and in again; `centre`: a SMILES has no bond to a centre. */
async function everywhere(m: Model, known: string, centre: boolean): Promise<void> {
  expect(formula(m), "as drawn").toBe(known);
  expect(labelsApart(m), "the labels as drawn").toEqual([]);
  expect([...overBondedDrawn(m)]).toEqual([]);
  if (!centre) expect(formula(drawnFromSmiles(drawnSmiles(m), "flat", true)), "SMILES").toBe(known);
  for (const version of ["V2000", "V3000"] as const) expect(formula(read(writeMolfile(m, { version }))), version).toBe(known);
  expect(formula(read(blockOf(m).molblock)), "the block a plugin is asked with").toBe(known);
  const laid = await cleaned(m);
  // (a phosphine that would lie on something is written by its name there: counted drawn out - chem/namedWhereCrossed)
  const whole = (d: Model) => formula(labelsAsAtoms(d).drawing as Model);
  expect(whole(laid), "Clean-up").toBe(known);
  expect(labelsApart(laid), "the labels, cleaned up").toEqual([]);
  for (const version of ["V2000", "V3000"] as const) expect(whole(read(writeMolfile(laid, { version }))), `${version}, cleaned up`).toBe(known);
}

const CP: Bond["order"][] = [2, 1, 2, 1, 1];
const pyrrole = (el: string) => ["C", "C", "C", "C", el];
const sandwich = (way: Way, second: (d: Drawn) => number[]): Drawn => {
  const d = new Drawn("Fe");
  d.bind(d.round(Array(5).fill("C"), CP, 2.5), way);
  return d.bind(second(d), way);
};
/** A ring of `CP`'s bonds with a benzene fused on the bonds `at` name, each the first atom of one. */
const fused = (d: Drawn, benzo: 1 | 2, y: number): number[] => {
  // (the ring's bonds from its N round: N-C, C-C, C-C, C-C, C-N; a fused bond single in it, its two carbons' double bonds in the benzene)
  const five = d.round(["N", "C", "C", "C", "C"], benzo === 1 ? [1, 2, 1, 1, 1] : [1, 1, 1, 1, 1], y);
  const on = (p: number, q: number, x: number) => {
    const four = [0, 1, 2, 3].map((k) => d.at("C", x, y - 2 + 1.4 * k));
    d.bond(p, four[0], 2).bond(four[0], four[1], 1).bond(four[1], four[2], 2).bond(four[2], four[3], 1).bond(four[3], q, 2);
  };
  on(five[3], five[4], 4);
  if (benzo === 2) on(five[1], five[2], -4);
  return five;
};

const RINGS: [string, (way: Way) => Drawn, string][] = [
  ["azaferrocene", (w) => sandwich(w, (d) => d.round(pyrrole("N"), CP, -2.5)), "C9H9FeN"],
  ["azaferrocene, the ring's double bonds not drawn", (w) => sandwich(w, (d) => d.round(pyrrole("N"), [1, 1, 1, 1, 1], -2.5)), "C9H9FeN"],
  ["phosphaferrocene", (w) => sandwich(w, (d) => d.round(pyrrole("P"), CP, -2.5)), "C9H9FeP"],
  ["arsaferrocene", (w) => sandwich(w, (d) => d.round(pyrrole("As"), CP, -2.5)), "C9H9AsFe"],
  ["1,3-diazaferrocene, an imidazolyl's ring", (w) => sandwich(w, (d) => d.round(["C", "C", "N", "C", "N"], CP, -2.5)), "C8H8FeN2"],
  [
    "1,1'-diphosphaferrocene",
    (w) => {
      const d = new Drawn("Fe");
      for (const y of [2.5, -2.5]) d.bind(d.round(pyrrole("P"), CP, y), w);
      return d;
    },
    "C8H8FeP2",
  ],
  [
    "tricarbonyl(pyrrolyl)manganese",
    (w) => {
      const d = new Drawn("Mn");
      return d.bind(d.round(pyrrole("N"), CP, 2.5), w).carbonyls(3);
    },
    "C7H4MnNO3",
  ],
  ["(cyclopentadienyl)(indolyl)iron", (w) => sandwich(w, (d) => fused(d, 1, -3)), "C13H11FeN"],
  ["(carbazolyl)(cyclopentadienyl)iron", (w) => sandwich(w, (d) => fused(d, 2, -3)), "C17H13FeN"],
  // (what keeps its hydrogen, or has none to lose)
  ["tricarbonyl(N-methylpyrrole)chromium", (w) => {
    const d = new Drawn("Cr");
    const ring = d.round(pyrrole("N"), CP, 2.5);
    return d.bind(ring, w).group(ring[4]).carbonyls(3);
  }, "C8H7CrNO3"],
  ["tricarbonyl(pyridine)chromium, bound by its face", (w) => {
    const d = new Drawn("Cr");
    return d.bind(d.round(["N", "C", "C", "C", "C", "C"], [2, 1, 2, 1, 2, 1], 2.5), w).carbonyls(3);
  }, "C8H5CrNO3"],
  ["tricarbonyl(thiophene)chromium", (w) => {
    const d = new Drawn("Cr");
    return d.bind(d.round(pyrrole("S"), CP, 2.5), w).carbonyls(3);
  }, "C7H4CrO3S"],
];

describe("a ring with an N, a P or an As on a metal, bound by its face", () => {
  it.each(RINGS.flatMap(([name, drawn, known]) => WAYS.map((way) => [name, way, drawn, known] as const)))("%s, by %s: one formula, in and out", async (_, way, drawn, known) => {
    const { model } = drawn(way);
    await everywhere(model, known, way === "centre");
    expect(readOf(model).open).toBeUndefined();
  }, 60_000);

  it("a pyrrole keeps its N-H where the drawing says so: bound by its four carbons alone, or its H drawn or stated", () => {
    for (const way of WAYS) {
      const four = new Drawn("Os", 2);
      const ring = four.round(pyrrole("N"), CP, 2.5);
      four.bind(ring.slice(0, 4), way);
      expect(hsOf(four.model, ring)).toEqual([1, 1, 1, 1, 1]);
      const drawn = new Drawn("Cr");
      const at = drawn.round(pyrrole("N"), CP, 2.5);
      drawn.bind(at, way).carbonyls(3).bond(at[4], drawn.at("H", 0, 5));
      expect(formula(drawn.model)).toBe("C7H5CrNO3");
      expect([...overBondedDrawn(drawn.model)]).toEqual([]);
      const stated = new Drawn("Cr");
      const its = stated.round(pyrrole("N"), CP, 2.5);
      stated.bind(its, way).carbonyls(3);
      stated.atoms[its[4] - 1].valence = way === "lines" ? 4 : 3;
      expect(formula(stated.model)).toBe("C7H5CrNO3");
      expect([...overBondedDrawn(stated.model)]).toEqual([]);
      // (a label typed, NH, told by its letters: its N, and its H)
      const typed = new Drawn("Cr");
      const those = typed.round(pyrrole("NH"), CP, 2.5);
      typed.bind(those, way).carbonyls(3);
      expect([way, formula(read(writeMolfile(typed.model)))]).toEqual([way, "C7H4CrNHO3"]);
      expect([...overBondedDrawn(typed.model)]).toEqual([]);
    }
  });

  it("a pyrrolyl bound by its nitrogen has no hydrogen there", () => {
    const d = new Drawn("Fe");
    const ring = d.round(pyrrole("N"), CP, 2.5);
    d.bond(1, ring[4]);
    expect(hsOf(d.model, ring)).toEqual([1, 1, 1, 1, 0]);
  });

  it("in a ring of another size the drawing leaves the N's hydrogen open, and *Check structures* says so", () => {
    for (const way of WAYS) {
      const azepine = new Drawn("Fe");
      const ring = azepine.round(["C", "C", "C", "C", "C", "C", "N"], [2, 1, 2, 1, 2, 1, 1], 3);
      const read = readOf(azepine.bind(ring, way).model);
      expect(read.open).toEqual([{ el: "N" }]);
      expect(untoldSaid([checked(read, new Set())])).toContain("1 with hydrogens the drawing leaves open (N)");
      azepine.atoms[ring[6] - 1].valence = way === "lines" ? 4 : 3;
      expect(readOf(azepine.model).open).toBeUndefined();
    }
  });
});

/** A C=C on a metal bound by its two carbons: their other groups, a methyl or a phenyl each, on one side of it or `trans` to each other. */
const alkene = (metal: string, groups: readonly [number, number], way: Way, more: { order?: Bond["order"]; phenyl?: boolean; trans?: boolean } = {}): { d: Drawn; ends: [number, number] } => {
  const d = new Drawn(metal);
  const ends: [number, number] = [d.at("C", -0.7, 1.8), d.at("C", 0.7, 1.8)];
  d.bond(ends[0], ends[1], more.order ?? 2).bind(ends, way);
  groups.forEach((n, k) => {
    for (let g = 0; g < n; g++) d.group(ends[k], more.phenyl, (more.trans && k ? -1 : 1) * (g ? -0.8 : 0.8));
  });
  return { d, ends };
};
/** Two phosphines on the metal, each with three methyls, phenyls or cyclohexyls. */
const phosphines = (d: Drawn, group: "Me" | "Ph" | "Cy" = "Me"): Drawn => {
  for (const x of [-1.5, 1.5]) {
    const p = d.at("P", x, -1.5);
    d.bond(p, 1);
    for (let k = 0; k < 3; k++)
      d.bond(p, group === "Me" ? d.at("C", 2 * x, -1 - k) : d.round(Array(6).fill("C"), group === "Ph" ? [2, 1, 2, 1, 2, 1] : [1, 1, 1, 1, 1, 1], -2 - 4 * k, 4 * x)[0]);
  }
  return d;
};
/** A ring on a metal by the first two of its atoms. */
const ringOn = (metal: string, orders: Bond["order"][], way: Way): Drawn => {
  const d = new Drawn(metal);
  return d.bind(d.round(orders.map(() => "C"), orders, 3).slice(0, 2), way);
};
/** Dimethyl fumarate's or dimethyl acetylenedicarboxylate's two esters on the carbons of a C=C. */
const diester = (metal: string, way: Way, trans: boolean): Drawn => {
  const { d, ends } = alkene(metal, [0, 0], way);
  ends.forEach((c, k) => {
    const [s, up] = [k ? 1 : -1, trans && k ? -1 : 1];
    const [x, y] = [d.atoms[c - 1].x, d.atoms[c - 1].y];
    const acyl = d.at("C", x + 1.4 * s, y + 0.8 * up);
    const o = d.at("O", x + 2.8 * s, y);
    d.bond(c, acyl).bond(acyl, d.at("O", x + 1.4 * s, y + 2.2 * up), 2).bond(acyl, o).bond(o, d.at("C", x + 4.2 * s, y + 0.8 * up));
  });
  return d;
};

// (bound by plain lines: an alkyne's complexes, by their valences; and what says of itself that it is an alkene)
const BY_LINES: [string, () => Drawn, string][] = [
  ["bis(triphenylphosphine)(diphenylacetylene)platinum", () => phosphines(alkene("Pt", [1, 1], "lines", { phenyl: true }).d, "Ph"), "C50H40P2Pt"],
  ["(cyclohexyne)bis(triphenylphosphine)platinum", () => phosphines(ringOn("Pt", [2, 1, 1, 1, 1, 1], "lines"), "Ph"), "C42H38P2Pt"],
  ["(benzyne)bis(tricyclohexylphosphine)nickel", () => phosphines(ringOn("Ni", [2, 1, 2, 1, 2, 1], "lines"), "Cy"), "C42H70NiP2"],
  ["(benzyne)bis(tricyclohexylphosphine)nickel, its double bonds the other way", () => phosphines(ringOn("Ni", [1, 2, 1, 2, 1, 2], "lines"), "Cy"), "C42H70NiP2"],
  ["propyne on platinum", () => alkene("Pt", [0, 1], "lines").d, "C3H4Pt"],
  ...["Pt", "Pd", "Ni", "Co", "Ti", "Zr"].flatMap((m): [string, () => Drawn, string][] => [
    [`2-butyne on ${m}`, () => alkene(m, [1, 1], "lines").d, `C4H6${m}`],
    [`dimethyl acetylenedicarboxylate on ${m}`, () => diester(m, "lines", false), m < "O" ? `C6H6${m}O4` : `C6H6O4${m}`],
  ]),
];
const ALKENES: [string, (way: Way) => Drawn, string, readonly Way[]][] = [
  ["(trans-stilbene)bis(triphenylphosphine)platinum", (w) => phosphines(alkene("Pt", [1, 1], w, { phenyl: true, trans: true }).d, "Ph"), "C50H42P2Pt", ["lines", "dashes", "arrows"]],
  ["(trans-stilbene)bis(trimethylphosphine)platinum", (w) => phosphines(alkene("Pt", [1, 1], w, { phenyl: true, trans: true }).d), "C20H30P2Pt", WAYS],
  ["dimethyl fumarate on nickel", (w) => diester("Ni", w, true), "C6H8NiO4", WAYS],
  ["trans-2-butene on zirconium", (w) => alkene("Zr", [1, 1], w, { trans: true }).d, "C4H8Zr", WAYS],
  ["2-methyl-2-butene on nickel", (w) => alkene("Ni", [2, 1], w).d, "C5H10Ni", WAYS],
  ["propene on platinum", (w) => alkene("Pt", [0, 1], w).d, "C3H6Pt", ["dashes", "arrows", "centre"]],
  ["cyclooctene on rhodium", (w) => ringOn("Rh", [2, 1, 1, 1, 1, 1, 1, 1], w), "C8H14Rh", ["dashes", "arrows", "centre"]],
  ["cis-2-butene on silver", (w) => alkene("Ag", [1, 1], w).d, "C4H8Ag", ["dashes", "arrows", "centre"]],
];

describe("a C=C on a metal", () => {
  it.each(BY_LINES)("%s, by plain lines: as drawn, one formula in and out", async (_, drawn, known) => {
    await everywhere(drawn().model, known, false);
  }, 60_000);

  it.each(ALKENES.flatMap(([name, drawn, known, ways]) => ways.map((way) => [name, way, drawn, known] as const)))("%s, by %s: an alkene, one formula in and out", async (_, way, drawn, known) => {
    await everywhere(drawn(way).model, known, way === "centre");
    expect(readOf(drawn(way).model).alkyne).toBeUndefined();
  }, 60_000);

  it("its two carbons joined by a single bond are a metallacyclopropane's, with the hydrogens drawn so", async () => {
    const { d, ends } = alkene("Pt", [1, 1], "lines", { order: 1, phenyl: true });
    expect(hsOf(d.model, ends)).toEqual([1, 1]);
    await everywhere(phosphines(d).model, "C20H30P2Pt", false);
  }, 60_000);

  it("a hydrogen past an alkyne's, drawn or stated on one carbon, or a wedge or a hash from one, says an alkene: the other carbon has its own too", () => {
    const drawn = alkene("Pt", [1, 1], "lines");
    drawn.d.bond(drawn.ends[0], drawn.d.at("H", -1, 3));
    expect(formula(drawn.d.model)).toBe("C4H8Pt");
    const stated = alkene("Pt", [1, 1], "lines");
    stated.d.atoms[stated.ends[0] - 1].valence = 5;
    expect(formula(stated.d.model)).toBe("C4H8Pt");
    // (each carbon's label too, as the layout counts it)
    const { atoms, bonds } = stated.d.model;
    const laid = [atoms as LayoutAtom[], bonds.map(({ a, b, ...x }) => ({ ...x, a1: a - 1, a2: b - 1 }) as LayoutBond)] as const;
    expect(stated.ends.map((id) => labelHydrogens(laid[0][id - 1], id - 1, bondValenceSums(...laid), {}))).toEqual([1, 1]);
    for (const stereo of ["up", "down"] as const) {
      const wedged = alkene("Pt", [1, 1], "lines");
      wedged.d.bonds.find((b) => b.a === wedged.ends[1] && b.b !== 1)!.stereo = stereo;
      expect(formula(wedged.d.model)).toBe("C4H8Pt");
    }
    // (the one hydrogen of a propyne's CH is its own)
    const propyne = alkene("Pt", [0, 1], "lines");
    propyne.d.bond(propyne.ends[0], propyne.d.at("H", -1.5, 2.5));
    expect(formula(propyne.d.model)).toBe("C3H4Pt");
  });

  it("groups all but in line with the C=C are on neither side of it, and an alkyne's complex that states its valences is not told of", () => {
    const { d, ends } = alkene("Pt", [0, 0], "lines");
    ends.forEach((c, k) => d.bond(c, d.at("C", k ? 2.2 : -2.2, k ? 1.7 : 1.9)));
    expect(formula(d.model)).toBe("C4H6Pt");
    expect(readOf(d.model).alkyne).toBe(true);
    for (const c of ends) d.atoms[c - 1].valence = 4;
    expect(formula(d.model)).toBe("C4H6Pt");
    expect(readOf(d.model).alkyne).toBeUndefined();
  });

  it("CH typed on a stilbene's carbon states it, and no hydrogen is made of the CH of a propyne", () => {
    const { d, ends } = alkene("Pt", [1, 1], "lines");
    expect([...alkeneTyped(d.model, [ends[0]], 1)]).toEqual([[ends[0], 5]]);
    expect(alkeneTyped(d.model, [ends[0]], 2).size).toBe(0);
    const propyne = alkene("Pt", [0, 1], "lines");
    expect(alkeneTyped(propyne.d.model, [propyne.ends[0]], 1).size).toBe(0);
    expect([...alkeneTyped(propyne.d.model, [propyne.ends[0]], 2)]).toEqual([[propyne.ends[0], 5]]);
  });

  it("groups moved to the other side by Clean-up leave the hydrogens as they were, each way", () => {
    const [cis, trans] = [false, true].map((t) => alkene("Pt", [1, 1], "lines", { trans: t }));
    expect([...alkenesKept(trans.d.model, cis.d.model)]).toEqual(trans.ends.map((i) => [i, 5]));
    expect([...alkenesKept(cis.d.model, trans.d.model)]).toEqual(cis.ends.map((i) => [i, 4]));
    expect(alkenesKept(cis.d.model, cis.d.model).size).toBe(0);
  });

  it("a text's own hydrogens are kept", () => {
    const stated = drawnFromSmiles("[Pt]1C(C)=C1C", "flat", true);
    expect(formula(stated)).toBe("C4H6Pt");
    expect(formula(drawnFromSmiles("[Pt]1[CH](C)=[CH]1C", "flat", true))).toBe("C4H8Pt");
  }, 60_000);

  it("*Check structures* says that plain lines were read as an alkyne complex and how the alkene is drawn, only where it may be either", () => {
    const said = (d: Drawn) => untoldSaid([checked(readOf(d.model), new Set())]) ?? "";
    const words = "1 with a C=C on a metal read as an alkyne complex (an alkene: one line to the middle of the C=C, or dashed lines)";
    expect(said(alkene("Pt", [1, 1], "lines").d)).toContain(words);
    expect(said(ringOn("Zr", [2, 1, 1, 1, 1, 1], "lines"))).toContain(words);
    for (const way of ["dashes", "arrows", "centre"] as const) expect(said(alkene("Pt", [1, 1], way).d)).not.toContain("alkyne");
    expect(said(alkene("Pt", [1, 1], "lines", { trans: true }).d)).not.toContain("alkyne");
    expect(said(ringOn("Ni", [2, 1, 2, 1, 2, 1], "lines"))).not.toContain("alkyne");
  });
});

describe("a V2000 file of a ligand bound through its centre", () => {
  it("has a line to each of its atoms, no star, and is read again as the complex, its rings bound", async () => {
    const laid = await cleaned(sandwich("lines", (d) => d.round(pyrrole("N"), CP, -2.5)).model);
    expect(laid.bonds.filter((b) => b.endpoints?.length)).toHaveLength(2);
    const file = writeMolfile(laid, { version: "V2000" });
    const ct = readMolfile(file)!;
    expect(ct.atoms.map((a) => a.symbol)).not.toContain("*");
    expect(ct.bonds.filter((b) => ct.atoms[b.a1].symbol === "Fe" || ct.atoms[b.a2].symbol === "Fe")).toHaveLength(10);
    const again = await cleaned(read(file));
    expect(formula(again)).toBe("C9H9FeN");
    expect(again.bonds.filter((b) => b.endpoints?.length)).toHaveLength(2);
    // (what holds such a bond is written unless one is asked for)
    expect(writeMolfile(laid)).toContain("V3000");
  }, 60_000);

  it("keeps the hydrogens of what the lines alone would read otherwise, and a valence stated", () => {
    const ethylene = alkene("Mg", [1, 1], "centre").d;
    expect(formula(ethylene.model)).toBe("C4H8Mg");
    expect(formula(read(writeMolfile(ethylene.model, { version: "V2000" })))).toBe("C4H8Mg");
    const stated = sandwich("centre", (d) => d.round(pyrrole("N"), CP, -2.5));
    stated.atoms.find((a) => a.el === "N")!.valence = 3;
    stated.atoms[0].valence = 2;
    const back = read(writeMolfile(stated.model, { version: "V2000" }));
    expect([formula(stated.model), formula(back)]).toEqual(["C9H10FeN", "C9H10FeN"]);
    expect(undrawnHydrogens(back).get(1)).toBe(0);
  });
});
