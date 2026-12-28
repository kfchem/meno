import { describe, expect, it } from "vitest";
import { faceOnAsAlkyne, faceOnOpen, faceOnSystems, faceOnValence, type FaceOnAtom, type FaceOnBond } from "./faceOn";
import { valenceCounts, type CountedAtom } from "./hydrogens";
import { overBonded } from "./overBonded";

/** A drawing built atom by atom: `ring` and `chain` give the atoms' indices, `lines` a line from a metal to each. */
class Drawn {
  atoms: CountedAtom[] = [];
  bonds: FaceOnBond[] = [];
  at(el: string, more: Partial<CountedAtom> = {}): number {
    return this.atoms.push({ el, ...more }) - 1;
  }
  bond(a: number, b: number, order = 1, more: Partial<FaceOnBond> = {}): this {
    this.bonds.push({ a, b, order, ...more });
    return this;
  }
  chain(orders: readonly number[], els: readonly string[] = []): number[] {
    const ids = [0, ...orders].map((_, i) => this.at(els[i] ?? "C"));
    orders.forEach((o, i) => this.bond(ids[i], ids[i + 1], o));
    return ids;
  }
  ring(orders: readonly number[], els: readonly string[] = []): number[] {
    const ids = orders.map((_, i) => this.at(els[i] ?? "C"));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % ids.length], o));
    return ids;
  }
  lines(metal: number, ids: readonly number[], more: Partial<FaceOnBond> = {}): this {
    for (const i of ids) this.bond(metal, i, 1, more);
    return this;
  }
  /** The formula of its atoms and their counted hydrogens, C and H first. */
  formula(): string {
    const { hs } = valenceCounts(this.atoms, this.bonds);
    const n = new Map<string, number>([["C", 0], ["H", 0]]);
    this.atoms.forEach((a, i) => {
      if (a.el !== "*") n.set(a.el, (n.get(a.el) ?? 0) + 1);
      n.set("H", n.get("H")! + hs[i]);
    });
    return [...n].flatMap(([el, k], i) => (k ? [[i < 2 ? "" : el, `${el}${k > 1 ? k : ""}`] as const] : [])).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, s]) => s).join("");
  }
  hydrogens(ids: readonly number[]): number[] {
    const { hs } = valenceCounts(this.atoms, this.bonds);
    return ids.map((i) => hs[i]);
  }
  systems(): number[][] {
    return faceOnSystems(this.atoms as FaceOnAtom[], this.bonds).map((s) => s.atoms);
  }
  ringed(): number[] {
    return [...overBonded(this.atoms, this.bonds).keys()];
  }
}

const CP = [2, 1, 2, 1, 1];
const BENZENE = [2, 1, 2, 1, 2, 1];
const single = (orders: readonly number[]) => orders.map(() => 1);

/** `n` rings of `orders` on one metal, each drawn with a line to each atom. */
const sandwich = (el: string, orders: readonly number[], n = 2, more: Partial<FaceOnBond> = {}) => {
  const d = new Drawn();
  const m = d.at(el);
  for (let k = 0; k < n; k++) d.lines(m, d.ring(orders), more);
  return d;
};
/** Carbonyls on a metal, each lending its pair. */
const carbonyls = (d: Drawn, metal: number, n: number) => {
  for (let k = 0; k < n; k++) {
    const c = d.at("C", { charge: -1 });
    d.bond(c, d.at("O", { charge: 1 }), 3).bond(c, metal, 1, { dative: true });
  }
  return d;
};

describe("a ligand bound face-on, drawn with a line from the metal to each atom", () => {
  it.each([
    ["ferrocene", sandwich("Fe", CP), "C10H10Fe"],
    ["ferrocene of single bonds", sandwich("Fe", single(CP)), "C10H10Fe"],
    ["ferrocene of dashed lines", sandwich("Fe", CP, 2, { coordination: true }), "C10H10Fe"],
    ["magnesocene", sandwich("Mg", CP), "C10H10Mg"],
    ["cyclopentadienylthallium", sandwich("Tl", CP, 1), "C5H5Tl"],
    ["bis(benzene)chromium", sandwich("Cr", BENZENE), "C12H12Cr"],
    ["bis(benzene)chromium of single bonds", sandwich("Cr", single(BENZENE)), "C12H12Cr"],
    ["bis(benzene)chromium of aromatic bonds", sandwich("Cr", BENZENE.map(() => 4)), "C12H12Cr"],
    ["uranocene", sandwich("U", [2, 1, 2, 1, 2, 1, 2, 1]), "C16H16U"],
  ])("%s has its hydrogens", (_, d, formula) => {
    expect(d.formula()).toBe(formula);
    expect(d.ringed()).toEqual([]);
  });

  it("ferrocene as ions, a charge on one carbon of each ring, is the same", () => {
    const d = new Drawn();
    const fe = d.at("Fe", { charge: 2 });
    for (let k = 0; k < 2; k++) {
      const ring = d.ring(CP);
      d.atoms[ring[4]].charge = -1;
      d.lines(fe, ring);
    }
    expect(d.formula()).toBe("C10H10Fe");
  });

  it("(benzene)Cr(CO)3 is C9H6CrO3", () => {
    expect(carbonyls(sandwich("Cr", BENZENE, 1), 0, 3).formula()).toBe("C9H6CrO3");
  });

  it("[CpFe(CO)2]2, its irons bonded to one another, is C14H10Fe2O4", () => {
    const d = new Drawn();
    const [a, b] = [d.at("Fe"), d.at("Fe")];
    d.bond(a, b);
    for (const fe of [a, b]) carbonyls(d.lines(fe, d.ring(CP)), fe, 2);
    expect(d.formula()).toBe("C14H10Fe2O4");
  });

  it("methylzinc cyclopentadienide keeps the methyl's three", () => {
    const d = sandwich("Zn", CP, 1);
    const me = d.at("C");
    d.bond(0, me);
    expect(d.hydrogens([me])).toEqual([3]);
    expect(d.formula()).toBe("C6H8Zn");
  });

  it.each([[[2, 1]], [[1, 1]]])("the allylpalladium chloride dimer, its allyls %j, is C6H10Cl2Pd2", (orders) => {
    const d = new Drawn();
    const [p, q, x, y] = [d.at("Pd"), d.at("Pd"), d.at("Cl"), d.at("Cl")];
    d.bond(p, x).bond(q, x).bond(p, y).bond(q, y);
    for (const pd of [p, q]) d.lines(pd, d.chain(orders));
    expect(d.formula()).toBe("C6H10Cl2Pd2");
  });

  it("(butadiene)Fe(CO)3 is C7H6FeO3", () => {
    const d = new Drawn();
    const fe = d.at("Fe");
    d.lines(fe, d.chain([2, 1, 2]));
    expect(carbonyls(d, fe, 3).formula()).toBe("C7H6FeO3");
  });

  it("a methylated ring has one hydrogen less a methyl, and no carbon with a bond too many", () => {
    const d = new Drawn();
    const fe = d.at("Fe");
    for (let k = 0; k < 2; k++) {
      const ring = d.ring(CP);
      d.lines(fe, ring);
      for (const i of ring) d.bond(i, d.at("C"));
    }
    expect(d.formula()).toBe("C20H30Fe");
    expect(d.ringed()).toEqual([]);
  });

  it("a ring on two metals gives its odd electron once: the triple-decker's middle ring has five hydrogens", () => {
    const d = new Drawn();
    const [a, b] = [d.at("Ni"), d.at("Ni")];
    const middle = d.ring(CP);
    d.lines(a, d.ring(CP)).lines(b, d.ring(CP)).lines(a, middle).lines(b, middle);
    expect(d.hydrogens(middle)).toEqual([1, 1, 1, 1, 1]);
    expect(d.formula()).toBe("C15H15Ni2");
  });

  it("a hetero ring's N or O gives nothing it has not: a pyridine's N none, a pyrrolyl's N no hydrogen", () => {
    const pyridine = new Drawn();
    const n = pyridine.ring(BENZENE, ["N"]);
    pyridine.lines(pyridine.at("Cr"), n);
    expect(pyridine.hydrogens(n)).toEqual([0, 1, 1, 1, 1, 1]);
    const pyrrolyl = new Drawn();
    const ring = pyrrolyl.ring(CP, ["C", "C", "C", "C", "N"]);
    pyrrolyl.lines(pyrrolyl.at("Fe"), ring);
    expect(pyrrolyl.hydrogens(ring)).toEqual([1, 1, 1, 1, 0]);
  });
});

describe("the same by one multi-centre bond", () => {
  const centred = (el: string, orders: readonly number[], els?: readonly string[], attach: "all" | "any" = "all") => {
    const d = new Drawn();
    const m = d.at(el);
    for (let k = 0; k < 2; k++) {
      const ring = d.ring(orders, els);
      d.bond(m, d.at("*"), 1, { coordination: true, endpoints: ring, attach });
    }
    return d;
  };
  it("ferrocene and bis(benzene)chromium have their hydrogens, drawn with their double bonds or with none", () => {
    expect(centred("Fe", CP).formula()).toBe("C10H10Fe");
    expect(centred("Fe", single(CP)).formula()).toBe("C10H10Fe");
    expect(centred("Cr", BENZENE).formula()).toBe("C12H12Cr");
  });
  it("a pyrrolyl's N, a phospholyl's P and an arsolyl's As have none, their third bond the metal's", () => {
    expect(centred("Fe", CP, ["C", "C", "C", "C", "N"]).formula()).toBe("C8H8FeN2");
    expect(centred("Fe", single(CP), ["C", "C", "C", "C", "N"]).formula()).toBe("C8H8FeN2");
    expect(centred("Fe", CP, ["C", "C", "C", "C", "P"]).formula()).toBe("C8H8FeP2");
    expect(centred("Fe", CP, ["C", "C", "C", "C", "As"]).formula()).toBe("C8H8As2Fe");
  });
  it("a 1,2-azaborolyl keeps its B-H and its N-H, the pair of its N the ring's", () => {
    expect(centred("Fe", single(CP), ["C", "C", "C", "B", "N"]).formula()).toBe("C6H10B2FeN2");
  });
  it("a ring of six keeps the N-H of a 1,2-dihydro-1,2-azaborine, and says it is open", () => {
    const d = centred("Cr", [2, 1, 2, 1, 1, 1], ["C", "C", "C", "C", "B", "N"]);
    expect(d.formula()).toBe("C8H12B2CrN2");
    expect(faceOnOpen(d.atoms, d.bonds, d.bonds.map((b) => b.order)).map((i) => d.atoms[i].el)).toEqual(["N", "N"]);
  });
  it("a bond to any one of a ring's atoms, not said which, takes nothing", () => {
    const d = centred("Fe", CP, undefined, "any");
    expect(d.systems()).toEqual([]);
    expect(d.formula()).toBe("C10H12Fe");
  });
});

describe("a C=C or a C#C", () => {
  /** A metal and a C=C with a line to each end: `groups` on its two carbons. */
  const pair = (el: string, order: number, groups: readonly [number, number], more: Partial<FaceOnBond> = {}) => {
    const d = new Drawn();
    const m = d.at(el);
    const ends = d.chain([order]);
    d.lines(m, ends, more);
    groups.forEach((n, k) => {
      for (let g = 0; g < n; g++) d.bond(ends[k], d.at("C"));
    });
    return { d, ends };
  };
  it("ethylene in Zeise's anion keeps its four hydrogens", () => {
    const { d, ends } = pair("Pt", 2, [0, 0]);
    for (let k = 0; k < 3; k++) d.bond(0, d.at("Cl"));
    expect(d.hydrogens(ends)).toEqual([2, 2]);
  });
  it("both C=C of a cycloocta-1,5-diene on nickel keep theirs: (COD)2Ni is C16H24Ni", () => {
    const d = new Drawn();
    const ni = d.at("Ni");
    for (let k = 0; k < 2; k++) {
      const r = d.ring([2, 1, 1, 1, 2, 1, 1, 1]);
      d.lines(ni, [r[0], r[1], r[4], r[5]]);
    }
    expect(d.formula()).toBe("C16H24Ni");
  });
  it("a C=C whose carbon has two groups, or whose lines are lent, is an alkene", () => {
    const two = pair("Pt", 2, [2, 1]);
    expect(two.d.hydrogens(two.ends)).toEqual([0, 1]);
    const lent = pair("Pt", 2, [1, 1], { dative: true });
    expect(lent.d.hydrogens(lent.ends)).toEqual([1, 1]);
  });
  it("one with a group at an end or at both and plain lines stays as it is drawn on any metal, an alkyne's complex, and is told of", () => {
    for (const metal of ["Pt", "Zr"])
      for (const [groups, hs] of [[[1, 1], [0, 0]], [[1, 0], [0, 1]]] as const) {
        const { d, ends } = pair(metal, 2, groups);
        expect(d.systems()).toEqual([]);
        expect(d.hydrogens(ends)).toEqual(hs);
        expect(faceOnAsAlkyne(d.atoms, d.bonds)).toEqual([ends]);
      }
  });
  it("one on two metals stays as it is drawn, an alkyne across the two", () => {
    const { d, ends } = pair("Co", 2, [1, 1]);
    d.lines(d.at("Co"), ends);
    expect(d.hydrogens(ends)).toEqual([0, 0]);
    expect(faceOnAsAlkyne(d.atoms, d.bonds)).toEqual([]);
  });
  it("an alkyne drawn with its triple bond is no carbon of five bonds", () => {
    const { d, ends } = pair("Pt", 3, [1, 1]);
    expect(d.hydrogens(ends)).toEqual([0, 0]);
    expect(d.ringed()).toEqual([]);
  });
  it("two on a magnesium, or a C=O on a metal, are no such ligand", () => {
    expect(pair("Mg", 2, [0, 0]).d.systems()).toEqual([]);
    const d = new Drawn();
    d.lines(d.at("Ni"), d.chain([2], ["C", "O"]));
    expect(d.systems()).toEqual([]);
  });
});

describe("what is bound by its atoms, not its face, keeps the hydrogens it has", () => {
  const ringOn = (orders: readonly number[], at: readonly number[], metal = "Pd") => {
    const d = new Drawn();
    const m = d.at(metal);
    const ring = d.ring(orders);
    d.lines(m, at.map((i) => ring[i]));
    return { d, ring };
  };
  it("an aryl, a cyclopropyl and a cyclopentadienyl bound by one carbon", () => {
    const aryl = ringOn(BENZENE, [0]);
    expect(aryl.d.hydrogens(aryl.ring)).toEqual([0, 1, 1, 1, 1, 1]);
    const cyclopropyl = ringOn([1, 1, 1], [0]);
    expect(cyclopropyl.d.hydrogens(cyclopropyl.ring)).toEqual([1, 2, 2]);
    const sigma = ringOn(CP, [4]);
    expect(sigma.d.hydrogens(sigma.ring)).toEqual([1, 1, 1, 1, 1]);
  });
  it("an alkyl", () => {
    const d = new Drawn();
    const m = d.at("Pd");
    const [a, b] = d.chain([1]);
    d.lines(m, [a]);
    expect(d.hydrogens([a, b])).toEqual([2, 3]);
  });
  it.each([
    ["a metallacyclobutane", [1, 1], [0, 2], [2, 2, 2]],
    ["a metallacyclopropane", [1], [0, 1], [2, 2]],
    ["a metallacyclopentadiene", [2, 1, 2], [0, 3], [1, 1, 1, 1]],
    ["a metallacyclopentene", [1, 2, 1], [0, 3], [2, 1, 1, 2]],
  ])("%s", (_, orders, at, hs) => {
    const d = new Drawn();
    const m = d.at("Zr");
    const ids = d.chain(orders);
    d.lines(m, at.map((i) => ids[i]));
    expect(d.systems()).toEqual([]);
    expect(d.hydrogens(ids)).toEqual(hs);
  });
  it("a benzyne, two of its carbons bound", () => {
    const { d, ring } = ringOn(BENZENE, [0, 1], "Zr");
    expect(d.systems()).toEqual([]);
    expect(d.hydrogens(ring)).toEqual([0, 0, 1, 1, 1, 1]);
  });
  it("a ferrole's ring keeps its hydrogens on the iron that is in it and the one that is on it", () => {
    const d = new Drawn();
    const [inRing, onRing] = [d.at("Fe"), d.at("Fe")];
    const c = d.chain([2, 1, 2]);
    d.lines(inRing, [c[0], c[3]]).lines(onRing, c).bond(inRing, onRing);
    expect(d.hydrogens(c)).toEqual([1, 1, 1, 1]);
  });
});

describe("what the metal takes", () => {
  it("is by line: nothing of a carbon with a double bond, one of the odd carbon", () => {
    const d = sandwich("Fe", CP, 1);
    const orders = d.bonds.map((b) => b.order);
    const taken = faceOnValence(d.atoms, d.bonds, orders)!;
    expect([5, 6, 7, 8, 9].map((line) => taken.lines.get(line))).toEqual([0, 0, 0, 0, 1]);
    expect(taken.held.size).toBe(0);
  });
  it("is null where nothing is bound so, and leaves the bonds' orders as drawn for a valence that is stated", () => {
    const d = new Drawn();
    d.chain([1, 2]);
    expect(faceOnValence(d.atoms, d.bonds, [1, 2])).toBeNull();
    const cp = sandwich("Fe", CP, 1);
    const { sum, drawn } = valenceCounts(cp.atoms, cp.bonds);
    expect(sum.slice(1)).toEqual([3, 3, 3, 3, 3]);
    expect(drawn.slice(1)).toEqual([4, 4, 4, 4, 3]);
  });
});
