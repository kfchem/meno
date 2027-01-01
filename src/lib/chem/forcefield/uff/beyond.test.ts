/**
 * What the Universal Force Field's paper has no numbers or types for (./types, ./bound, ./parameters): each brought to rest from places at
 * random, against shapes and lengths that are known. Lengths made from radii are within what those are good for; shapes are exact.
 */
import { describe, expect, it } from "vitest";
import type { FieldBond, FieldMolecule } from "../field";
import { fieldFor } from "../fieldFor";
import { angleAt, between, made, moleculeOf, scattered } from "../places.fixtures";
import { settled } from "../settle";
import { uff, type UffOptions } from "./index";
import { uffParameters } from "./parameters";
import { uffTypes } from "./types";

type Making = { atoms: { el: string; charge?: number }[]; bonds: FieldBond[] };
/** An atom with others on it, each by its element and order. */
const around = (el: string, others: readonly (string | readonly [string, number])[], charge = 0): Making => ({
  atoms: [{ el, charge }, ...others.map((o) => ({ el: typeof o === "string" ? o : o[0] }))],
  bonds: others.map((o, k) => ({ a: 0, b: k + 1, order: typeof o === "string" ? 1 : o[1] })),
});
const times = (el: string, n: number) => Array.from({ length: n }, () => el);
/** `m` with a ring of `n` CH on atom 0, from a star at its middle or by a bond to each carbon. */
function withRing(m: Making, n: number, star = true): Making {
  const first = m.atoms.length;
  const ring = Array.from({ length: n }, (_, k) => first + k);
  m.atoms.push(...times("C", n).map((el) => ({ el })), ...times("H", n).map((el) => ({ el })));
  m.bonds.push(...ring.map((a, k) => ({ a, b: first + ((k + 1) % n), order: k % 2 || k === n - 1 ? 1 : 2 })), ...ring.map((a, k) => ({ a, b: first + n + k, order: 1 })));
  if (star) {
    m.atoms.push({ el: "*" });
    m.bonds.push({ a: 0, b: m.atoms.length - 1, order: 1, endpoints: ring });
  } else m.bonds.push(...ring.map((b) => ({ a: 0, b, order: 1 })));
  return m;
}
const withCarbonyls = (m: Making, n: number): Making => {
  for (let k = 0; k < n; k++) {
    const c = m.atoms.length;
    m.atoms.push({ el: "C" }, { el: "O" });
    m.bonds.push({ a: 0, b: c, order: 1 }, { a: c, b: c + 1, order: 3 });
  }
  return m;
};

/** The lowest of a few ends from places at random, no two atoms of it on one place. */
function shapeOf(m: FieldMolecule, options?: UffOptions): Float64Array {
  const field = made(uff(m, options));
  const real = m.atoms.flatMap((a, i) => (a.el === "*" ? [] : [i]));
  const ends = Array.from({ length: 12 }, (_, k) => settled(field.energy, scattered(m.atoms.length, k + 1))).flatMap((e) => ("refused" in e || real.some((i) => real.some((j) => j < i && between(e.places, i, j) < 0.5)) ? [] : [e]));
  return ends.reduce((low, e) => (e.energy < low.energy ? e : low)).places;
}
/** The angles at atom 0 between its first `n` others, in whole degrees, the smallest first. */
const anglesOf = (x: Float64Array, n: number) => Array.from({ length: n }, (_, i) => Array.from({ length: i }, (_, j) => Math.round(angleAt(x, i + 1, 0, j + 1)))).flat().sort((p, q) => p - q);
const toldOf = (m: FieldMolecule, options?: UffOptions) => made(uff(m, options)).told.join(" ");

describe("the shape round an atom that no type of the field describes", () => {
  it.each<[string, Making, number[]]>([
    ["tetrachloroplatinate, d8, a square", around("Pt", times("Cl", 4), -2), [90, 90, 90, 90, 180, 180]],
    ["tetrachlorozincate, d10, a tetrahedron", around("Zn", times("Cl", 4), -2), times("", 6).map(() => 109)],
    ["hexafluorozincate, an octahedron, though the only zinc type is tetrahedral", around("Zn", times("F", 6), -4), [...times("", 12).map(() => 90), 180, 180, 180]],
    ["selenium hexafluoride, an octahedron", around("Se", times("F", 6)), [...times("", 12).map(() => 90), 180, 180, 180]],
    ["five ligands, a trigonal bipyramid", around("Ta", times("F", 5)), [90, 90, 90, 90, 90, 90, 120, 120, 120, 180]],
    ["dichlorocuprate, a line", around("Cu", times("Cl", 2), -1), [180]],
    ["xenon tetrafluoride, a square", around("Xe", times("F", 4)), [90, 90, 90, 90, 180, 180]],
    ["xenon difluoride, a line", around("Xe", times("F", 2)), [180]],
    ["boron trifluoride, flat", around("B", times("F", 3)), [120, 120, 120]],
    ["carbon with five bonds", around("C", times("H", 5), 1), [90, 90, 90, 90, 90, 90, 120, 120, 120, 180]],
    ["sulfur hexafluoride, an octahedron", around("S", times("F", 6)), [...times("", 12).map(() => 90), 180, 180, 180]],
    ["hexafluorophosphate, an octahedron", around("P", times("F", 6), -1), [...times("", 12).map(() => 90), 180, 180, 180]],
    ["phosphorus pentafluoride, a trigonal bipyramid", around("P", times("F", 5)), [90, 90, 90, 90, 90, 90, 120, 120, 120, 180]],
    ["phosphorus pentachloride, a trigonal bipyramid", around("P", times("Cl", 5)), [90, 90, 90, 90, 90, 90, 120, 120, 120, 180]],
    ["iodine heptafluoride, a pentagonal bipyramid", around("I", times("F", 7)), [...times("", 5).map(() => 72), ...times("", 10).map(() => 90), ...times("", 5).map(() => 144), 180]],
    ["pentafluoroxenate(IV), a flat pentagon, a pair of electrons over and under it", around("Xe", times("F", 5), -1), [...times("", 5).map(() => 72), ...times("", 5).map(() => 144)]],
    ["hexachlorotellurate(IV), an octahedron, its pair without a place", around("Te", times("Cl", 6), -2), [...times("", 12).map(() => 90), 180, 180, 180]],
    ["hexafluorobromate(V), the same", around("Br", times("F", 6), -1), [...times("", 12).map(() => 90), 180, 180, 180]],
    ["xenon hexafluoride, an octahedron opened at one face (81 and 113 calculated)", around("Xe", times("F", 6)), [79, 79, 79, ...times("", 6).map(() => 81), 112, 112, 112, 154, 154, 154]],
    ["xenon oxide tetrafluoride, its bonds not leaning from a pair across from a double bond (91 or 92 measured)", around("Xe", [["O", 2], "F", "F", "F", "F"]), [...times("", 8).map(() => 90), 180, 180]],
    ["tetrachloronickelate, d8, a tetrahedron", around("Ni", times("Cl", 4), -2), times("", 6).map(() => 109)],
    ["triiodide, a line", around("I", times("I", 2), -1), [180]],
    ["tetrachloroiodate, a square", around("I", times("Cl", 4), -1), [90, 90, 90, 90, 180, 180]],
    ["perchlorate, a tetrahedron", around("Cl", [["O", 2], ["O", 2], ["O", 2], "O"]), times("", 6).map(() => 109)],
    ["an iodonium ion, bent at a right angle", around("I", times("Cl", 2), 1), [90]],
    ["a methyl radical, flat", around("C", times("H", 3)), [120, 120, 120]],
    ["a trifluoromethyl radical, a pyramid", around("C", times("F", 3)), [109, 109, 109]],
  ])("%s", (_, m, angles) => {
    const seen = anglesOf(shapeOf(m), m.atoms.length - 1);
    expect(seen.map((a, k) => Math.abs(a - angles[k]) <= 1)).toEqual(angles.map(() => true));
  });

  it.each<[string, Making, number, number]>([
    // (between a bond beside the pair and one across from it, or the waist's; between two across from each other; as measured, ./types `LEAN`)
    ["chlorine trifluoride", around("Cl", times("F", 3)), 87.5, 175], ["bromine trifluoride", around("Br", times("F", 3)), 86.2, 172.4],
    ["bromine pentafluoride", around("Br", times("F", 5)), 85.1, 170.2], ["iodine pentafluoride", around("I", times("F", 5)), 82.1, 164.2],
    ["sulfur tetrafluoride", around("S", times("F", 4)), 87.8, 173.1], ["selenium tetrafluoride", around("Se", times("F", 4)), 86.5, 169.2],
  ])("leans from a pair of electrons, more round a larger atom: %s", (_, m, beside, across) => {
    const seen = anglesOf(shapeOf(m), m.atoms.length - 1);
    expect(Math.abs(seen[0] - beside)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(seen[seen.length - 1] - across)).toBeLessThanOrEqual(3.5);
  });

  it.each<[string, Making]>([["pentafluoroxenate(IV)", around("Xe", times("F", 5), -1)], ["an iodine(V) tetrafluoride", around("I", ["C", "F", "F", "F", "F"])]])("has one low, whatever the places it starts from: %s", (_, m) => {
    const field = made(uff(m));
    const energies = Array.from({ length: 12 }, (_, k) => settled(field.energy, scattered(6, k + 1))).map((e) => ("refused" in e ? NaN : e.energy));
    expect(Math.max(...energies) - Math.min(...energies)).toBeLessThan(0.01);
  });

  it("leans no bond from a pair to a ligand as large as the atom: a diorganyltellurium diiodide", () => {
    const t = uffTypes(around("Te", ["C", "C", "I", "I"]));
    expect("refused" in t ? null : t.besidePairs.get(0)?.lean).toBeLessThan(0.5);
  });

  it("a noble gas's double bonds to oxygen are as short as measured: 1.76 A in the trioxide", () => {
    expect(Math.abs(between(shapeOf(around("Xe", [["O", 2], ["O", 2], ["O", 2]])), 0, 1) - 1.76)).toBeLessThan(0.02);
  });

  it("nickel(II) with four bonds: a tetrahedron with weak donors, a square with strong ones, and told", () => {
    const [ph3, ar] = ["(c1ccccc1)(c1ccccc1)c1ccccc1", "c1ccccc1"];
    // (each as measured; ./types `weakDonors` has the sources)
    const known: [string, string][] = [
      [`Cl[Ni-2](Cl)([P+]${ph3})[P+]${ph3}`, "tetrahedron"], [`Br[Ni-2](Br)(Br)[P+]${ph3}`, "tetrahedron"], ["Br[Ni-2](Br)([n+]1ccccc1)[n+]1ccccc1", "tetrahedron"], ["S=C=N[Ni-2](N=C=S)(N=C=S)N=C=S", "tetrahedron"],
      [`${ar}S[Ni-2](S${ar})(S${ar})S${ar}`, "tetrahedron"], ["C1CS[Ni-2]2(S1)SCCS2", "square"], ["N#C[Ni-2](C#N)(C#N)C#N", "square"], ["Cl[Ni-2](Cl)([P+](C)(C)C)[P+](C)(C)C", "square"],
      ["Cl[Ni-2]1(Cl)[P+](c2ccccc2)(c2ccccc2)CC[P+]1(c1ccccc1)c1ccccc1", "square"], ["Cl[Ni-2]1(Cl)[P+](c2ccccc2)(c2ccccc2)c2ccccc2[P+]1(c1ccccc1)c1ccccc1", "square"], [`Br[Ni-2](${ar})([P+]${ph3})[P+]${ph3}`, "square"], ["C1C[NH2][Ni+2]2([NH2]1)[NH2]CC[NH2]2", "square"],
      // (palladium's four are a square whatever its donors)
      [`Cl[Pd-2](Cl)([P+]${ph3})[P+]${ph3}`, "square"],
    ];
    const seen = known.map(([smiles]) => {
      const m = moleculeOf(smiles);
      const t = uffTypes(m);
      return "refused" in t ? null : [t.round.get(m.atoms.findIndex((a) => a.el === "Ni" || a.el === "Pd")), t.told.some((w) => w.startsWith("Ni(II) with four bonds is a square or a tetrahedron"))];
    });
    expect(seen).toEqual(known.map(([smiles, way]) => [way, smiles.includes("Ni")]));
  });

  it("a square has no second, false shape: one pair of bonds in line, the other two closed to 105 degrees, is higher by far", () => {
    const field = made(uff(around("Pt", times("Cl", 4), -2)));
    const at = (angles: readonly (readonly [number, number])[]) => {
      const x = new Float64Array(15);
      angles.forEach(([down, round], k) => x.set([Math.sin(down) * Math.cos(round), Math.sin(down) * Math.sin(round), Math.cos(down)].map((v) => 2.22 * v), 3 * (k + 1)));
      return field.energy(x, new Float64Array(15));
    };
    const degrees = (list: readonly (readonly [number, number])[]) => list.map(([p, q]) => [(p * Math.PI) / 180, (q * Math.PI) / 180] as const);
    const square = at(degrees([[90, 0], [90, 90], [90, 180], [90, 270]]));
    const bent = at(degrees([[75, 90], [75, 270], [127, 0], [127, 180]]));
    const falseOne = at(degrees([[14, 0], [166, 0], [90, 130], [90, 235]]));
    expect(bent).toBeGreaterThan(square + 20);
    expect(falseOne).toBeGreaterThan(square + 80);
  });

  it("a cluster's bonds say the angles in it: nonacarbonyldiiron's two irons 2.52 A apart over its bridges, 78 degrees at each", () => {
    const m: Making = { atoms: [{ el: "Fe" }, { el: "Fe" }], bonds: [{ a: 0, b: 1, order: 1 }] };
    const carbonyl = (order: number, ...to: number[]) => {
      const c = m.atoms.length;
      m.atoms.push({ el: "C" }, { el: "O" });
      m.bonds.push(...to.map((a) => ({ a, b: c, order: 1 })), { a: c, b: c + 1, order });
    };
    for (let k = 0; k < 3; k++) carbonyl(2, 0, 1);
    for (let k = 0; k < 6; k++) carbonyl(3, k % 2);
    const x = shapeOf(m);
    expect(Math.abs(between(x, 0, 1) - 2.52)).toBeLessThan(0.05);
    for (const c of [2, 4, 6]) expect(Math.abs(angleAt(x, 0, c, 1) - 78)).toBeLessThan(5);
  });

  it("sulfur tetrafluoride: a seesaw, its waist between 90 and 120 degrees (102 measured), its ends across from each other (173)", () => {
    const seen = anglesOf(shapeOf(around("S", times("F", 4))), 4);
    for (const a of seen.slice(0, 4)) expect(Math.abs(a - 88)).toBeLessThanOrEqual(2);
    expect(Math.abs(seen[4] - 102)).toBeLessThanOrEqual(3);
    expect(seen[5]).toBeGreaterThan(172);
  });

  it.each<[string, Making, number, number]>([
    ["the fluorines of a dialkyltrifluorophosphorane", around("P", ["C", "C", "F", "F", "F"]), 5, 1],
    ["fluorines, not the oxygen, of thionyl tetrafluoride", around("S", [["O", 2], "F", "F", "F", "F"]), 5, 1],
    ["the chlorines of an iodine(III) dichloride", around("I", ["C", "Cl", "Cl"]), 3, 1],
    ["the iodines of a diorganyltellurium diiodide", around("Te", ["C", "C", "I", "I"]), 4, 1],
    ["the fluorines of an iodine(V) tetrafluoride, its carbon the tip", around("I", ["C", "F", "F", "F", "F"]), 5, 2],
    ["the one oxygen of an alkoxyphosphorane, and a carbon", around("P", ["C", "C", "C", "C", "O"]), 5, 1],
  ])("lie across from each other: %s", (_, m, n, pairs) => {
    const x = shapeOf(m);
    const across = Array.from({ length: n }, (_, i) => Array.from({ length: i }, (_, j) => [j + 1, i + 1])).flat().filter(([i, j]) => angleAt(x, i, 0, j) > 160);
    expect(across).toHaveLength(pairs);
    const most = m.atoms.slice(1).some((a) => a.el === "F") ? "F" : m.atoms.slice(1).find((a) => a.el !== "C")!.el;
    for (const pair of across) expect(pair.map((i) => m.atoms[i].el)).toContain(most);
    if (m.atoms.filter((a) => a.el === most).length > 1) for (const pair of across) expect(pair.map((i) => m.atoms[i].el)).toEqual([most, most]);
  });

  it("keeps a double bond off the ends, whatever its atom: an iodine(V) oxide trichloride's chlorines lie across from each other", () => {
    const x = shapeOf(around("I", [["O", 2], "Cl", "Cl", "Cl"]));
    for (const k of [2, 3, 4]) expect(angleAt(x, 1, 0, k)).toBeLessThan(110);
  });

  it("leaves three bonds no other shape than the T: at right angles to each other all three, chlorine trifluoride is higher by far", () => {
    const m = around("Cl", times("F", 3));
    const field = made(uff(m));
    const at = (third: readonly number[]) => field.energy(Float64Array.from([0, 0, 0, 1.7, 0, 0, 0, 1.7, 0, ...third]), new Float64Array(12));
    expect(at([0, 0, 1.7]) - at([-1.7, 0, 0])).toBeGreaterThan(50);
  });

  it("is a type's own where that has the places: sulfate, sulfuryl fluoride, a phosphate, a sulfoxide", () => {
    for (const smiles of ["[O-]S(=O)(=O)[O-]", "O=S(=O)(F)F", "COP(=O)(OC)OC", "CS(=O)C", "CS(=O)(=O)C", "CP(C)C", "C[Si](C)(C)C"]) {
      const t = uffTypes(moleculeOf(smiles));
      expect("refused" in t ? null : [t.round.size, t.notAcross.size]).toEqual([0, 0]);
    }
  });

  it("a carbene's angle is wider where its two electrons are apart", () => {
    const at = (radical: "singlet" | "triplet") => anglesOf(shapeOf({ ...around("C", times("H", 2)), atoms: [{ el: "C", radical }, { el: "H" }, { el: "H" }] }), 2)[0];
    // (102 and 134 are measured)
    expect([at("singlet"), at("triplet")]).toEqual([109, 120]);
  });

  it("bends a halide that bridges two metals", () => {
    const x = shapeOf({ atoms: ["Cu", "I", "Cu", "I"].map((el) => ({ el })), bonds: [0, 1, 2, 3].map((a) => ({ a, b: (a + 1) % 4, order: 1 })) });
    expect(angleAt(x, 0, 1, 2)).toBeLessThan(110);
    expect(between(x, 0, 2)).toBeGreaterThan(2);
  });

  it("keeps nine ligands apart, no two nearer than 60 degrees", () => {
    expect(anglesOf(shapeOf(around("La", times("O", 9), 3)), 9)[0]).toBeGreaterThan(60);
  });

  it("is chosen by the bonds and the metal's d electrons", () => {
    const roundAt = (m: Making) => {
      const t = uffTypes(m);
      return "refused" in t ? null : t.round.get(0);
    };
    const chosen: [Making, string | undefined][] = [
      [withRing(withRing(around("Fe", [], 2), 5), 5), "line"], [withCarbonyls(withRing(around("Cr", []), 6), 3), "face"], [withRing(withRing(around("Zr", ["Cl", "Cl"]), 5), 5), "apart"],
      // (rhodium(I), d8, whose only type is octahedral; nickel(0), d10, whose only type is square)
      [around("Rh", times("Cl", 4), -3), "square"], [withCarbonyls(around("Ni", []), 4), "tetrahedron"], [around("Zn", times("F", 6), -4), "octahedron"],
      [around("B", times("F", 3)), "apart"], [around("B", times("F", 4), -1), undefined], [around("Sn", times("Cl", 2)), undefined], [around("P", times("F", 5)), "apart"],
      // (a pair lent to a metal takes no place, nor one of a cluster)
      [around("S", ["Fe", "Fe", "Fe", "Fe"]), undefined], [around("Te", times("Cl", 4)), "seesaw"], [around("Sn", times("Cl", 4), -2), "seesaw"], [around("Li", times("O", 4), 1), "tetrahedron"], [around("K", times("O", 6), 1), undefined],
    ];
    expect(chosen.map(([m]) => roundAt(m))).toEqual(chosen.map(([, way]) => way));
  });

  it("is a square where four atoms hold the metal in their plane, whatever its electrons, and a right angle in one small ring", () => {
    const roundAt = (smiles: string, el: string) => {
      const m = moleculeOf(smiles);
      const t = uffTypes(m);
      return "refused" in t ? null : t.round.get(m.atoms.findIndex((a) => a.el === el));
    };
    // (zinc's porphine; its salen; two ethylenediamines, a tetrahedron as four amines are; a catecholate; no chelate)
    const seen = [["C1=Cc2cc3ccc4cc5[n]6[Zn]7([n]2c1cc1ccc(cc6C=C5)[n]17)[n]34", "Zn"], ["C1CN2=Cc3ccccc3O[Zn]24Oc5ccccc5C=N14", "Zn"], ["C1C[NH2][Zn+2]2([NH2]1)[NH2]CC[NH2]2", "Zn"], ["[Zn]1OC2=CC=CC=C2O1", "Zn"], ["CO[Zn]OC", "Zn"]].map(([s, el]) => roundAt(s, el));
    expect(seen).toEqual(["square", "square", "tetrahedron", "face", "line"]);
  });

  it("is a tetrahedron at a ring's carbon that alone of its ring is bound to a metal", () => {
    const t = uffTypes(moleculeOf("[Fe]C1C=CC=C1"));
    expect("refused" in t ? null : t.types[1].name).toBe("C_3");
    const q = uffTypes(moleculeOf("[Fe][cH-]1cccc1"));
    expect("refused" in q ? null : q.types[1].name).toBe("C_3");
  });

  it("tells it", () => {
    expect(toldOf(around("La", times("O", 9), 3))).toMatch(/La has 9 bonds here/);
    expect(toldOf(around("C", times("H", 5), 1))).toMatch(/C has 5 bonds here/);
  });
});

describe("rings and chains bound to a metal through all their atoms", () => {
  /** How far the atoms from `from` on, `n` of them, are out of the plane of the first three. */
  const unflat = (x: Float64Array, from: number, n: number) => {
    const at = (i: number) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
    const [o, p, q] = [at(from), at(from + 1), at(from + 2)];
    const [u, v] = [p.map((c, k) => c - o[k]), q.map((c, k) => c - o[k])];
    const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return Math.max(...Array.from({ length: n }, (_, i) => Math.abs(at(from + i).reduce((s, c, k) => s + (c - o[k]) * w[k], 0) / Math.hypot(...w))));
  };

  it("ferrocene: Fe-C 2.06 A (measured 2.05 to 2.06), its rings flat and across from each other", () => {
    const m = withRing(withRing(around("Fe", [], 2), 5), 5);
    const x = shapeOf(m);
    const carbons = m.atoms.flatMap((a, i) => (a.el === "C" ? [i] : []));
    for (const i of carbons) expect(Math.abs(between(x, 0, i) - 2.06)).toBeLessThan(0.01);
    expect(angleAt(x, 11, 0, 22)).toBeGreaterThan(178);
    expect(Math.max(unflat(x, 1, 5), unflat(x, 12, 5))).toBeLessThan(0.02);
    expect(toldOf(m)).toMatch(/Fe is bound to 5 atoms of one ring or chain at once/);
  });

  it("(benzene)tricarbonylchromium: the three carbonyls near 88 degrees apart, the ring flat over them", () => {
    const m = withCarbonyls(withRing(around("Cr", []), 6), 3);
    const x = shapeOf(m);
    for (const [i, j] of [[14, 16], [14, 18], [16, 18]]) expect(Math.abs(angleAt(x, i, 0, j) - 88)).toBeLessThan(3);
    expect(unflat(x, 1, 6)).toBeLessThan(0.03);
    // (the star in the ring's middle: as far from each carbon)
    const out = Array.from({ length: 6 }, (_, k) => between(x, 13, k + 1));
    for (const d of out) expect(Math.abs(d - 1.4)).toBeLessThan(0.05);
  });

  it("Zeise's anion: a square with the alkene in one place of it, across the plane, Pt-C 2.13 A", () => {
    const m = around("Pt", times("Cl", 3), -1);
    m.atoms.push(...["C", "C", "H", "H", "H", "H", "*"].map((el) => ({ el })));
    m.bonds.push({ a: 4, b: 5, order: 2 }, ...[6, 7, 8, 9].map((b, k) => ({ a: k < 2 ? 4 : 5, b, order: 1 })), { a: 0, b: 10, order: 1, endpoints: [4, 5] });
    const x = shapeOf(m);
    expect(anglesOf(x, 3).map((a, k) => Math.abs(a - [90, 90, 180][k]) < 3)).toEqual([true, true, true]);
    for (const c of [4, 5]) expect(Math.abs(between(x, 0, c) - 2.13)).toBeLessThan(0.02);
    // (across the plane: each chlorine beside it as far from one carbon as from the other)
    const beside = [1, 2, 3].filter((k) => angleAt(x, k, 0, 10) < 120);
    for (const k of beside) expect(Math.abs(between(x, k, 4) - between(x, k, 5))).toBeLessThan(0.1);
  });

  it("an allyl's two hydrogens on one carbon, and a radical's, are pushed off one place, where the paper's own term is as low", () => {
    const allyl = around("Pd", ["Cl"]);
    allyl.atoms.push(...["C", "C", "C", ...times("H", 5), "*"].map((el) => ({ el })));
    allyl.bonds.push({ a: 2, b: 3, order: 2 }, { a: 3, b: 4, order: 1 }, ...[[2, 5], [2, 6], [3, 7], [4, 8], [4, 9]].map(([a, b]) => ({ a, b, order: 1 })), { a: 0, b: 10, order: 1, endpoints: [2, 3, 4] });
    for (const [m, at] of [[allyl, [2, 3, 4]], [around("C", times("H", 3)), [0]]] as const) {
      const t = uffTypes(m);
      if ("refused" in t) throw new Error("refused");
      expect([...t.wide].sort()).toEqual(at);
      const { angles } = uffParameters(m, t, {});
      const at0 = (form: readonly number[], c: number) => form.reduce((s, f, k) => s + f * c ** k, 0);
      for (const a of angles.filter((b) => t.wide.has(b.atoms[1]))) expect([at0(a.form, -0.5), at0(a.form, 1)].map((e) => +e.toFixed(9))).toEqual([0, 1.5]);
    }
    const ethylene = uffTypes(moleculeOf("C=C"));
    expect("refused" in ethylene ? null : ethylene.wide.size).toBe(0);
  });

  it("is the same ring drawn by a bond to each of its atoms", () => {
    const x = shapeOf(withRing(withRing(around("Fe", [], 2), 5, false), 5, false));
    for (const i of [1, 2, 3, 4, 5, 11, 12, 13, 14, 15]) expect(Math.abs(between(x, 0, i) - 2.06)).toBeLessThan(0.05);
    expect(Math.max(unflat(x, 1, 5), unflat(x, 11, 5))).toBeLessThan(0.02);
  });
});

describe("lengths the paper has no numbers for", () => {
  it("are the caller's by element, order, bonds and kind, for those bonds alone", () => {
    const asked: unknown[] = [];
    const m = around("Pt", ["Cl", "Cl", "Cl", "C"], -2);
    m.atoms.push(...times("H", 3).map((el) => ({ el })));
    m.bonds.push(...[5, 6, 7].map((b) => ({ a: 4, b, order: 1 })));
    const x = shapeOf(m, { lengths: (b) => (asked.push(b), b.elements.includes("Cl") ? 2.5 : undefined) });
    expect(between(x, 0, 1)).toBeCloseTo(2.5, 2);
    // (1.23 and 0.75: none was given for it)
    expect(between(x, 0, 4)).toBeCloseTo(1.98, 1);
    expect(asked).toContainEqual({ elements: ["Pt", "Cl"], order: 1, bonds: [4, 1], dative: false });
    expect(asked).toHaveLength(4);
    expect(toldOf(m, { lengths: () => 2 })).not.toMatch(/covalent radii/);
  });

  it.each<[string, Making, number, number]>([
    // (as the paper of the rule prints what it works out, but B-O, where its own numbers make 1.38 and it prints 1.36; then what is measured)
    ["B-F", around("B", times("F", 3)), 1.31, 1.313], ["Al-Cl", around("Al", times("Cl", 3)), 2.1, 2.06], ["Se-F", around("Se", times("F", 6)), 1.73, 1.69], ["B-O", around("B", times("O", 3)), 1.38, 1.37],
    ["B-N", around("B", times("N", 3)), 1.45, 1.44], ["Sn-C", around("Sn", times("C", 4)), 2.13, 2.14], ["As-Cl", around("As", times("Cl", 3)), 2.17, 2.16], ["Ge-C", around("Ge", times("C", 4)), 1.96, 1.95],
  ])("are by published radii and electronegativities for boron and the main groups: %s", (_, m, printed, measured) => {
    const length = between(shapeOf(m), 0, 1);
    expect(Math.abs(length - printed)).toBeLessThan(0.0075);
    expect(Math.abs(length - measured)).toBeLessThan(0.05);
    expect(toldOf(m)).toMatch(/taken from the two covalent radii and electronegativities/);
  });

  it("are the core's covalent radii for a whole double bond: an aminoborane's B=N 1.38 A (1.39 to 1.40 measured)", () => {
    expect(between(shapeOf({ atoms: [{ el: "B", charge: -1 }, { el: "N", charge: 1 }, ...times("H", 4).map((el) => ({ el }))], bonds: [{ a: 0, b: 1, order: 2 }, ...[2, 3, 4, 5].map((b, k) => ({ a: k < 2 ? 0 : 1, b, order: 1 }))] }), 0, 1)).toBeCloseTo(1.38, 2);
  });

  it("are the core's covalent radii where none is given, and told", () => {
    const m = around("Ti", times("Cl", 4));
    // (1.36 and 0.99)
    expect(between(shapeOf(m), 0, 1)).toBeCloseTo(2.35, 2);
    expect(toldOf(m)).toMatch(/length of Ti-Cl is taken from the two covalent radii, 2\.35 A/);
  });

  it("follow a bond's order: a quadruple one in octachlorodirhenate, 2.24 A as measured; none drawn, a half", () => {
    const m = around("Re", [["Re", 4], "Cl", "Cl", "Cl", "Cl"], -1);
    m.atoms.push(...times("Cl", 4).map((el) => ({ el })));
    m.bonds.push(...[6, 7, 8, 9].map((b) => ({ a: 1, b, order: 1 })));
    expect(Math.abs(between(shapeOf(m), 0, 1) - 2.24)).toBeLessThan(0.01);
    // (2.35 (1 + 0.1332 ln 2))
    expect(between(shapeOf(around("Ti", [["Cl", 0]])), 0, 1)).toBeCloseTo(2.567, 3);
  });

  it("take a pair lent to boron as half a bond: ammonia borane's B-N longer than an aminoborane's", () => {
    const m: Making = { atoms: [{ el: "B", charge: -1 }, { el: "N", charge: 1 }, ...times("H", 6).map((el) => ({ el }))], bonds: [{ a: 0, b: 1, order: 1 }, ...[2, 3, 4, 5, 6, 7].map((b, k) => ({ a: k < 3 ? 0 : 1, b, order: 1 }))] };
    // (1.58 measured in the crystal, 1.66 in the gas)
    expect(Math.abs(between(shapeOf(m), 0, 1) - 1.58)).toBeLessThan(0.02);
    expect(toldOf(m)).toMatch(/order of 1\/2|order 1\/2/);
    expect(toldOf(moleculeOf("CN(C)B(C)C"))).not.toMatch(/order 1\/2/);
  });

  it("are an element's own past lawrencium, its other numbers those of the one above it", () => {
    const m = around("Rf", times("Cl", 4));
    // (1.57 and 0.99)
    expect(between(shapeOf(m), 0, 1)).toBeCloseTo(2.56, 2);
    expect(toldOf(m)).toMatch(/no atom type for Rf: it is given the numbers of Hf/);
    expect(between(shapeOf(around("Rf", ["Rf"])), 0, 1)).toBeCloseTo(3.14, 2);
  });
});

it("has the gradient of its energy where a ring, a square, five and nine bonds are, and pairs of electrons among the bonds", () => {
  for (const m of [around("S", times("F", 4)), around("Xe", times("F", 5), -1), around("Xe", times("F", 6)), around("Ni", times("Cl", 4), -2), around("I", ["C", "F", "F", "F", "F"]), around("I", ["C", "Cl", "Cl"]), around("S", [["O", 2], "F", "F", "F", "F"]), withCarbonyls(withRing(around("Cr", []), 6), 3), withRing(withRing(around("Fe", [], 2), 5, false), 5), around("Pt", times("Cl", 4), -2), around("Ta", times("F", 5)), around("La", times("O", 9), 3)]) {
    const [field, x] = [made(uff(m)), scattered(m.atoms.length, 4)];
    const [g, unused] = [new Float64Array(x.length), new Float64Array(x.length)];
    field.energy(x, g);
    x.forEach((v, i) => {
      x[i] = v + 1e-5;
      const up = field.energy(x, unused);
      x[i] = v - 1e-5;
      const down = field.energy(x, unused);
      x[i] = v;
      expect(Math.abs((up - down) / 2e-5 - g[i]) / Math.max(1, Math.abs(g[i]))).toBeLessThan(1e-6);
    });
  }
});

describe("the field for a molecule, whichever is chosen", () => {
  const forUs = (m: FieldMolecule, chosen: "MMFF94" | "MMFF94s" | "UFF") => {
    const f = fieldFor(m, chosen);
    if ("refused" in f) throw new Error(f.refused.join(" "));
    return f;
  };
  it("is the one chosen where that can do it", () => {
    for (const chosen of ["MMFF94", "MMFF94s", "UFF"] as const) {
      const f = forUs(moleculeOf("CCO"), chosen);
      expect([f.used, f.field.name, f.instead]).toEqual([chosen, chosen, undefined]);
    }
  });
  it("is UFF for the whole of it where that cannot, saying why", () => {
    const f = forUs(moleculeOf("CB(C)C"), "MMFF94s");
    expect([f.used, f.field.name]).toEqual(["UFF", "UFF"]);
    expect(f.instead).toEqual({ refused: ["MMFF94 has no atom type for boron with a bond."], atoms: [1], each: [[1]] });
  });
  it("does an atom that is alone, a proton among them", () => {
    for (const [el, charge] of [["H", 1], ["H", 0], ["Na", 1], ["Fe", 2]] as const) expect(forUs({ atoms: [{ el, charge }], bonds: [] }, "MMFF94").field.energy(new Float64Array(3), new Float64Array(3))).toBe(0);
  });
  it("takes deuterium as hydrogen, and refuses an R group", () => {
    expect(forUs({ atoms: [{ el: "C" }, ...["D", "D", "D", "T"].map((el) => ({ el }))], bonds: [1, 2, 3, 4].map((b) => ({ a: 0, b, order: 1 })) }, "MMFF94").used).toBe("MMFF94");
    expect("refused" in fieldFor({ atoms: [{ el: "C" }, { el: "*" }], bonds: [{ a: 0, b: 1, order: 1 }] }, "MMFF94")).toBe(true);
  });
});
