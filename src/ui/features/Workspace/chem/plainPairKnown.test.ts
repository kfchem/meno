/**
 * Known answers for a pair lent by a plain line (lib/chem/perception/plainPair) - a ring's carbene on a metal, an adduct of a borane or an
 * alane - drawn by hand: the formula the page gives, the labels' hydrogens, the SMILES it writes and reads back, a MOL file, the block a
 * plugin is asked with, Clean-up and identity are the known compound's, each as the others.
 */
import { describe, expect, it } from "vitest";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { bondValenceSums, labelHydrogens, type Atom as LayoutAtom, type Bond as LayoutBond } from "../../../../lib/chem/layout2d";
import { elementOf } from "../../../../lib/chem/elements";
import { overBondedDrawn, writeMolfile } from "../../../../lib/chem/molWriter";
import { metal } from "../../../../lib/chem/perception/elements";
import { canTakeBond, implicitHydrogens, type Radical } from "../../../../lib/chem/perception/hydrogens";
import { drawnGroupsOf } from "../../../../lib/chem/stereoOpen";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { checked, readOf } from "../workflow/checkStructures";
import { laidOut } from "./cleanUp";
import { undrawnHydrogens, valenceTakenAt } from "./drawing";
import { drawnSmiles } from "./drawnSmiles";
import { identityOfDrawn } from "./identityOf";
import { blockOf } from "./blocks3d";
import { openStereo } from "./openStereo";

type Atom = Model["atoms"][number];
type Bond = Model["bonds"][number];

/** A drawing by hand, atom by atom: ids from 1, bonds from 1001. */
class Hand {
  atoms: Atom[] = [];
  bonds: Bond[] = [];
  at(el: string, x: number, y: number, more: Partial<Atom> = {}): number {
    this.atoms.push({ id: this.atoms.length + 1, x, y, r: 0.9, el, ...more });
    return this.atoms.length;
  }
  bond(a: number, b: number, order: Bond["order"] = 1, more: Partial<Bond> = {}): this {
    this.bonds.push({ id: 1001 + this.bonds.length, a, b, order, ...more });
    return this;
  }
  /** An atom of `el` on `to`, `angle` in degrees from it. */
  on(to: number, el: string, angle: number, order: Bond["order"] = 1, more: Partial<Atom> = {}): number {
    const from = this.atoms[to - 1];
    const id = this.at(el, from.x + 1.5 * Math.cos((angle * Math.PI) / 180), from.y + 1.5 * Math.sin((angle * Math.PI) / 180), more);
    this.bond(to, id, order);
    return id;
  }
  /** A ring of these atoms and bonds, its first at `x`, `y`, the ring to its right or its left. */
  ring(els: readonly string[], orders: readonly Bond["order"][], x: number, y: number, side: 1 | -1 = 1): number[] {
    const r = 0.75 / Math.sin(Math.PI / els.length);
    const ids = els.map((el, i) => this.at(el, x + side * r * (1 - Math.cos((2 * Math.PI * i) / els.length)), y + r * Math.sin((2 * Math.PI * i) / els.length)));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % ids.length], o));
    return ids;
  }
  get model(): Model {
    return { atoms: this.atoms, bonds: this.bonds };
  }
}

/** A formula of atoms and hydrogens counted: C and H first, a charge after. */
function hill(atoms: readonly { el: string; charge?: number }[], hs: readonly number[]): string {
  const n = new Map<string, number>([["C", 0], ["H", 0]]);
  atoms.forEach((a, i) => {
    n.set(a.el, (n.get(a.el) ?? 0) + 1);
    n.set("H", n.get("H")! + hs[i]);
  });
  const charge = atoms.reduce((q, a) => q + (a.charge ?? 0), 0);
  const els = n.get("C") ? ["C", "H", ...[...n.keys()].filter((el) => el !== "C" && el !== "H").sort()] : [...n.keys()].sort();
  return els.flatMap((el) => (n.get(el) ? [`${el}${n.get(el)! > 1 ? n.get(el) : ""}`] : [])).join("") + (charge ? (charge > 0 ? "+" : "-") : "");
}
/** A drawing's, as the page counts it. */
const formula = (m: Model): string => {
  const hs = undrawnHydrogens(m);
  return hill(m.atoms, m.atoms.map((a) => hs.get(a.id) ?? 0));
};
/** A MOL block's as a reader has it that takes each line for one bond of both its atoms, a P of four of them for a P(V). */
const asRead = (molfile: string): string => {
  const ct = readMolfile(molfile)!;
  const sums = ct.atoms.map(() => 0);
  for (const b of ct.bonds) for (const i of [b.a1, b.a2]) sums[i] += b.type < 4 ? b.type : metal.has(ct.atoms[i].symbol) ? 1 : 0;
  return hill(
    ct.atoms.map((a) => ({ el: a.symbol, charge: a.charge })),
    ct.atoms.map((a, i) => (a.valence != null ? a.valence - sums[i] : implicitHydrogens(a.symbol, sums[i], a.charge ?? 0, a.radical as Radical | undefined, 0))),
  );
};
const page = (molfile: string): Model => moleculesToEditorModel(readMoleculesFromText(molfile, "mol")).model as Model;

/** A ring's carbon on `el` by a plain line: five atoms, the carbon first, a methyl on each `methyls` atom, and a `rest` on the metal. */
const azole = (els: string, methyls: readonly number[], el: string, rest: readonly string[] = [], orders: readonly Bond["order"][] = [1, 1, 2, 1, 1], more: Partial<Atom> = {}): Hand => {
  const h = new Hand();
  const ids = h.ring(els.split(" "), orders, 0, 0);
  for (const i of methyls) h.on(ids[i], "C", i === 1 ? 100 : -100);
  const m = h.on(ids[0], el, 180, 1, more);
  rest.forEach((x, k) => h.on(m, x, 180 + 60 * (k - (rest.length - 1) / 2)));
  return h;
};
/** A donor and an acceptor by a plain line, each with its groups. */
const adduct = (donor: string, on: readonly string[], acceptor: string, off: readonly string[], more: Partial<Atom> = {}): Hand => {
  const h = new Hand();
  const d = h.at(donor, 0, 0);
  const a = h.on(d, acceptor, 0, 1, more);
  on.forEach((el, k) => h.on(d, el, 180 + 60 * (k - (on.length - 1) / 2)));
  off.forEach((el, k) => h.on(a, el, 60 * (k - (off.length - 1) / 2)));
  return h;
};
const BH3 = { valence: 4 };
const ME3 = ["C", "C", "C"];
const F3 = ["F", "F", "F"];
/** Two ethyls on the first atom of `h`, a methyl on each of its last two. */
const ethyls = (h: Hand): Hand => {
  const [p, q] = [h.on(1, "C", 120), h.on(1, "C", 240)];
  h.on(p, "C", 180);
  h.on(q, "C", 180);
  return h;
};
const thfBorane = (): Hand => {
  const h = new Hand();
  h.ring(["O", "C", "C", "C", "C"], [1, 1, 1, 1, 1], 0, 0, -1);
  h.on(1, "B", 0, 1, BH3);
  return h;
};
const arylPhosphineBorane = (): Hand => {
  const h = new Hand();
  const [p, b] = [h.at("P", 0, 0), h.at("B", 4, 0)];
  h.bond(p, b);
  for (const [on, side, fluoro] of [[p, -1, false], [b, 1, true]] as const) {
    for (const y of [-5, 0, 5]) {
      const ring = h.ring(["C", "C", "C", "C", "C", "C"], [2, 1, 2, 1, 2, 1], h.atoms[on - 1].x + side * (y ? 1 : 1.6), y, side);
      h.bond(on, ring[0]);
      if (fluoro) ring.slice(1).forEach((c, i) => h.on(c, "F", [110, 60, 0, -60, -110][i]));
    }
  }
  return h;
};
const biscarbenePalladium = (): Hand => {
  const h = azole("C N C C N", [1, 4], "Pd", []);
  const pd = h.atoms.length;
  const other = h.ring(["C", "N", "C", "C", "N"], [1, 1, 2, 1, 1], -3, 0, -1);
  h.on(other[1], "C", 80);
  h.on(other[4], "C", -80);
  h.bond(pd, other[0]);
  h.on(pd, "Cl", 90);
  h.on(pd, "Cl", -90);
  return h;
};
/** A 1,3-dithiane's anion on `el`: a six-membered ring, the carbon between the two sulfurs first. */
const dithiane = (el: string): Hand => {
  const h = new Hand();
  h.ring(["C", "S", "C", "C", "C", "S"], [1, 1, 1, 1, 1, 1], 0, 0);
  h.on(1, el, 180);
  return h;
};
const pyridyl = (): Hand => {
  const h = new Hand();
  h.ring(["C", "N", "C", "C", "C", "C"], [2, 1, 2, 1, 2, 1], 0, 0);
  h.on(h.on(1, "Zn", 180), "Cl", 180);
  return h;
};

/** Each compound, its formula, and the atom whose pair the line holds with the hydrogens it has: none where no line holds one. */
const KNOWN: [string, () => Hand, string, [number, number]?][] = [
  ["(IMe)AgCl", () => azole("C N C C N", [1, 4], "Ag", ["Cl"]), "C5H8AgClN2", [1, 0]],
  ["(SIMe)AgCl, its ring saturated", () => azole("C N C C N", [1, 4], "Ag", ["Cl"], [1, 1, 1, 1, 1]), "C5H10AgClN2", [1, 0]],
  ["chloro(3-methylthiazol-2-ylidene)gold", () => azole("C N C C S", [1], "Au", ["Cl"]), "C4H5AuClNS", [1, 0]],
  ["chloro(3-methyloxazol-2-ylidene)copper", () => azole("C N C C O", [1], "Cu", ["Cl"]), "C4H5ClCuNO", [1, 0]],
  ["trans-dichlorobis(1,3-dimethylimidazol-2-ylidene)palladium", biscarbenePalladium, "C10H16Cl2N4Pd", [1, 0]],
  ["2-lithio-1,3-dithiane", () => dithiane("Li"), "C4H7LiS2"],
  ["1,3-dithian-2-yl on gold", () => dithiane("Au"), "C4H7AuS2"],
  ["2-lithio-1,3-dimethylimidazolidine", () => azole("C N C C N", [1, 4], "Li", [], [1, 1, 1, 1, 1]), "C5H11LiN2"],
  ["1-methylpyrrolidin-2-ylcopper", () => azole("C N C C C", [1], "Cu", [], [1, 1, 1, 1, 1]), "C5H10CuN"],
  ["thiazol-2-ylzinc chloride", () => azole("C N C C S", [], "Zn", ["Cl"], [2, 1, 2, 1, 1]), "C3H2ClNSZn"],
  ["1-methylimidazol-2-ylzinc chloride", () => azole("C N C C N", [4], "Zn", ["Cl"], [2, 1, 2, 1, 1]), "C4H5ClN2Zn"],
  ["2-pyridylzinc chloride", pyridyl, "C5H4ClNZn"],
  ["ammonia-borane", () => adduct("N", [], "B", [], BH3), "BH6N", [1, 3]],
  ["ammonia-borane, the boron's hydrogens drawn", () => adduct("N", [], "B", ["H", "H", "H"]), "BH6N", [1, 3]],
  ["ammonia-boron trifluoride", () => adduct("N", [], "B", F3), "BF3H3N", [1, 3]],
  ["methylamine-borane", () => adduct("N", ["C"], "B", [], BH3), "CH8BN", [1, 2]],
  ["trimethylamine-borane", () => adduct("N", ME3, "B", [], BH3), "C3H12BN", [1, 0]],
  ["trimethylphosphine-borane", () => adduct("P", ME3, "B", [], BH3), "C3H12BP", [1, 0]],
  ["dimethyl sulfide-borane", () => adduct("S", ["C", "C"], "B", [], BH3), "C2H9BS", [1, 0]],
  ["tetrahydrofuran-borane", thfBorane, "C4H11BO", [1, 0]],
  ["boron trifluoride etherate", () => ethyls(adduct("O", [], "B", F3)), "C4H10BF3O", [1, 0]],
  ["aluminium chloride etherate", () => ethyls(adduct("O", [], "Al", ["Cl", "Cl", "Cl"])), "C4H10AlCl3O", [1, 0]],
  ["triphenylphosphine-tris(pentafluorophenyl)borane", arylPhosphineBorane, "C36H15BF15P", [1, 0]],
  ["1,3-dimethylimidazol-2-ylidene-borane", () => azole("C N C C N", [1, 4], "B", [], undefined, BH3), "C5H11BN2", [1, 0]],
  ["the same carbene on boron trifluoride", () => azole("C N C C N", [1, 4], "B", F3), "C5H8BF3N2", [1, 0]],
  [
    "ammonia on trimethyl borate",
    () => {
      const h = adduct("N", [], "B", ["O", "O", "O"]);
      [3, 4, 5].forEach((o, k) => h.on(o, "C", 60 * (k - 1)));
      return h;
    },
    "C3H12BNO3",
    [1, 3],
  ],
  [
    "trimethylphosphonium trifluoroborate, its charges drawn",
    () => {
      const h = adduct("P", ME3, "B", F3);
      h.atoms[0].charge = 1;
      h.atoms[1].charge = -1;
      return h;
    },
    "C3H9BF3P",
  ],
  ["tetrafluoroborate", () => adduct("B", [], "F", []), "BF4-"],
  ["trimethylborane", () => adduct("B", ["C", "C"], "C", []), "C3H9B"],
];
// (tetrafluoroborate's other fluorines and its charge)
const drawnOf = (name: string, made: () => Hand): Model => {
  const h = made();
  if (name === "tetrafluoroborate") {
    h.atoms[0].charge = -1;
    for (const angle of [90, 180, 270]) h.on(1, "F", angle);
  }
  return h.model;
};
const EACH = KNOWN.map(([name, made, known, lends]) => [name, () => drawnOf(name, made), known, lends] as const);

describe("a pair lent by a plain line, and what looks like one", () => {
  it.each(EACH)("%s: its formula and its labels' hydrogens, no atom ringed for too many bonds", (_, drawn, known, lends) => {
    const model = drawn();
    expect(formula(model)).toBe(known);
    if (lends) expect(undrawnHydrogens(model).get(lends[0])).toBe(lends[1]);
    const bonds = model.bonds.map(({ a, b, ...x }) => ({ ...x, a1: a - 1, a2: b - 1 }) as LayoutBond);
    const sums = bondValenceSums(model.atoms as LayoutAtom[], bonds);
    expect(hill(model.atoms, model.atoms.map((a, i) => labelHydrogens(a as LayoutAtom, i, sums, {})))).toBe(known);
    expect([...overBondedDrawn(model)]).toEqual([]);
  });

  it.each(EACH)("%s: *Check structures* counts the electrons of its formula, finds none unpaired and keeps it", (_, drawn, known) => {
    const electrons = [...known.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((n, [, el, k]) => n + elementOf(el)!.number * Number(k || 1), known.endsWith("-") ? 1 : 0);
    const read = readOf(drawn());
    expect(read.pieces.map((p) => [p.electrons, p.unpaired])).toEqual([[electrons, []]]);
    expect(checked(read, new Set())).toMatchObject({ as: "drawn" });
  });

  it.each(EACH)("%s: the SMILES written of it reads back to the same formula, with no unpaired electron", (_, drawn, known) => {
    const back = drawnFromSmiles(drawnSmiles(drawn()), "flat", true);
    expect(formula(back)).toBe(known);
    expect(back.atoms.filter((a) => a.radical)).toEqual([]);
    expect([...overBondedDrawn(back)]).toEqual([]);
  }, 60_000);

  it.each(EACH)("%s: a MOL file of it and the block a plugin is asked with say its hydrogens to a reader that takes each line for a bond, and to the page", (_, drawn, known) => {
    const model = drawn();
    const files = [writeMolfile(model, { version: "V2000" }), writeMolfile(model, { version: "V3000" }), blockOf(model).molblock];
    expect(files.map(asRead)).toEqual([known, known, known]);
    expect(files.map((f) => formula(page(f)))).toEqual([known, known, known]);
  });

  it.each(EACH)("%s: Clean-up keeps its formula, and it is one compound with its file read back", async (_, drawn, known) => {
    const model = drawn();
    const cleaned = await laidOut(model, styleOf(DEFAULT_STYLE_CHOICE));
    expect(formula(cleaned)).toBe(known);
    const { text } = identityOfDrawn(model);
    expect(identityOfDrawn(cleaned).text).toBe(text);
    expect(identityOfDrawn(page(writeMolfile(model, { version: "V3000" }))).text).toBe(text);
  }, 60_000);

  it.each(EACH.filter(([, , , lends]) => lends))("%s: a file that states no valence of the donor, as one written before the rule, is read the same", (_, drawn, known, lends) => {
    const file = writeMolfile(drawn(), { version: "V3000" });
    const older = file.split("\n").map((l) => (l.startsWith(`M  V30 ${lends![0]} `) ? l.replace(/ VAL=\d+/, "") : l)).join("\n");
    expect(formula(page(older))).toBe(known);
  });
});

describe("a pair lent by a plain line, as it is drawn on", () => {
  it("states the donor's valence where a reader would count another, and nowhere else", () => {
    const stated = (name: string) => readMolfile(writeMolfile(drawnOf(name, KNOWN.find(([n]) => n === name)![1]), { version: "V3000" }))!.atoms[0].valence;
    expect(["(IMe)AgCl", "ammonia-borane", "trimethylphosphine-borane", "dimethyl sulfide-borane", "1,3-dimethylimidazol-2-ylidene-borane"].map(stated)).toEqual([3, 4, 4, 3, 3]);
    expect(["tetrahydrofuran-borane", "trimethylamine-borane", "1,3-dithian-2-yl on gold", "thiazol-2-ylzinc chloride"].map(stated)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("the nitrogen of ammonia-borane takes a methyl in place of each of its three hydrogens, and no fourth; a carbene's carbon none", () => {
    const room = (m: Model, id: number) => canTakeBond(m.atoms[id - 1].el, valenceTakenAt(id, m));
    const methyls = (n: number) => adduct("N", ME3.slice(0, n), "B", [], BH3).model;
    expect([0, 1, 2, 3].map((n) => [formula(methyls(n)), room(methyls(n), 1)])).toEqual([["BH6N", true], ["CH8BN", true], ["C2H10BN", true], ["C3H12BN", false]]);
    expect(room(azole("C N C C N", [1, 4], "Ag", ["Cl"]).model, 1)).toBe(false);
  });

  it("the labels' own sums count each line as the arrow it stands for; and where the drawing does not say which it is, as it is drawn", () => {
    const sumsOf = (m: Model, dative: number | undefined) => {
      const bonds = m.bonds.map(({ id, a, b, ...x }) => ({ ...x, a1: a - 1, a2: b - 1, ...(id === dative ? { dative: true } : {}) }) as LayoutBond);
      const { orderSum, toMetals } = bondValenceSums(m.atoms as LayoutAtom[], bonds);
      return [orderSum, toMetals].map((sum) => m.atoms.map((_, i) => sum.get(i) ?? 0));
    };
    for (const name of ["(IMe)AgCl", "ammonia-boron trifluoride", "aluminium chloride etherate", "the same carbene on boron trifluoride"]) {
      const { atoms, bonds } = drawnOf(name, KNOWN.find(([n]) => n === name)![1]);
      const k = bonds.findIndex((b) => b.a === 1 && ["Ag", "B", "Al"].includes(atoms[b.b - 1].el!));
      expect(sumsOf({ atoms, bonds }, undefined)).toEqual(sumsOf({ atoms, bonds }, bonds[k].id));
    }
    const hydroxide = adduct("B", ["O", "O", "O"], "O", []).model;
    const sums = bondValenceSums(hydroxide.atoms as LayoutAtom[], hydroxide.bonds.map(({ a, b, ...x }) => ({ ...x, a1: a - 1, a2: b - 1 }) as LayoutBond));
    expect(hydroxide.atoms.map((a, i) => labelHydrogens(a as LayoutAtom, i, sums, {}))).toEqual([0, 1, 1, 1, 1]);
  });

  it("a phosphine-borane of three unlike groups has its one centre: open where no wedge says it, and one of a group where it is marked so", async () => {
    // (ethyl(methyl)(propyl)phosphine-borane)
    const h = adduct("P", ["C", "C", "C"], "B", [], BH3);
    h.on(h.on(4, "C", 150), "C", 180);
    h.on(5, "C", 240);
    expect(formula(h.model)).toBe("C6H18BP");
    expect((await openStereo(null, [blockOf(h.model).molblock])).left.atoms).toEqual([0]);
    h.bonds[1].stereo = "up";
    h.atoms[0].stereoGroup = { kind: "and", n: 1 };
    const { molblock } = blockOf(h.model);
    expect((await openStereo(null, [molblock])).left.atoms).toEqual([]);
    const { groups, held } = drawnGroupsOf([molblock])!;
    expect([groups.map((g) => g.centres), held]).toEqual([[[0]], []]);
  });

  it("a SMILES typed of an adduct keeps the boron's hydrogens as its valence, and the donor's as the page counts them", () => {
    for (const [smiles, known, donor] of [["C[P](C)(C)[BH3]", "C3H12BP", 1], ["C[S](C)[BH3]", "C2H9BS", 1], ["[NH3][BH3]", "BH6N", 0], ["CN1C=CN(C)[C]1[BH3]", "C5H11BN2", 6]] as const) {
      const typed = drawnFromSmiles(smiles, "flat", true);
      expect(formula(typed)).toBe(known);
      expect([typed.atoms[donor].valence, typed.atoms[donor].radical]).toEqual([undefined, undefined]);
      expect(typed.atoms.find((a) => a.el === "B")!.valence).toBe(4);
    }
    // (read as it is written: one carbon in brackets with none, one out of them with one, OpenSMILES)
    expect(["CN1C=CN(C)[C]1[Ag]Cl", "CN1C=CN(C)C1[Ag]Cl"].map((s) => formula(drawnFromSmiles(s, "flat", true)))).toEqual(["C5H8AgClN2", "C5H9AgClN2"]);
  });
});
