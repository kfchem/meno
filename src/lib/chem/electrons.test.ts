import { describe, expect, it } from "vitest";
import { electronsOf } from "./electrons";
import type { CountedAtom, Radical } from "./perception/hydrogens";
import { readSmiles } from "./smiles";

/** The pieces of a SMILES as Meno reads it, its bracket atoms' H's stated, with `marks` on its atoms by their places. */
function pieces(smiles: string, marks: Record<number, Radical> = {}) {
  const s = readSmiles(smiles);
  const atoms: CountedAtom[] = s.atoms.map((a, i) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.hs != null ? { hs: a.hs } : {}), ...(marks[i] ? { radical: marks[i] } : {}) }));
  const bonds = s.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.coordination ? { coordination: true } : {}) }));
  return electronsOf(atoms, bonds, { unnamed: new Set(atoms.flatMap((a, i) => (a.el === "*" ? [i] : []))) });
}
/** The one piece of a SMILES. */
function one(smiles: string, marks: Record<number, Radical> = {}) {
  const all = pieces(smiles, marks);
  expect(all, smiles).toHaveLength(1);
  return all[0];
}
/** Its electrons, charge and multiplicity. */
const said = (smiles: string, marks: Record<number, Radical> = {}) => {
  const { electrons, charge, multiplicity } = one(smiles, marks);
  return [electrons, charge, multiplicity];
};

describe("the electrons of a structure as drawn", () => {
  it("counts them: its atoms' and hydrogens' atomic numbers, less its charge", () => {
    // (by hand: methane 6 + 4; water 8 + 2; benzene 6 x 6 + 6; ammonium 7 + 4 - 1; hydroxide 8 + 1 + 1; acetate 2 x 6 + 2 x 8 + 3 + 1)
    expect(said("C")).toEqual([10, 0, 1]);
    expect(said("O")).toEqual([10, 0, 1]);
    expect(said("c1ccccc1")).toEqual([42, 0, 1]);
    expect(said("[NH4+]")).toEqual([10, 1, 1]);
    expect(said("[OH-]")).toEqual([10, -1, 1]);
    expect(said("CC(=O)[O-]")).toEqual([32, -1, 1]);
    expect(said("[H+]")).toEqual([0, 1, 1]);
    expect(said("[He+2]")).toEqual([0, 2, 1]);
  });

  it("counts each part apart: the ions of a salt", () => {
    expect(pieces("[Na+].[Cl-]").map((p) => [p.electrons, p.charge, p.multiplicity])).toEqual([[10, 1, 1], [18, -1, 1]]);
    expect(pieces("C[N+](C)(C)C.F[P-](F)(F)(F)(F)F").map((p) => p.charge)).toEqual([1, -1]);
  });

  it("finds every electron paired where the drawing says so: charge-separated, lent, hypervalent, charged", () => {
    const closed = [
      "C[N+](=O)[O-]", "CS(=O)C", "C[S+]([O-])C", "CS(=O)(=O)C", "CP(=O)(C)C", "C[P+](C)(C)[CH2-]", "CP(C)(C)=C", "C[N+](C)(C)[O-]",
      "[NH3+]CC(=O)[O-]", "[N-]=[N+]=[N-]", "[C-]#[O+]", "C[N+]#[C-]", "N#[N+][O-]", "[O-]Cl(=O)(=O)=O", "F[P-](F)(F)(F)(F)F", "F[B-](F)(F)F",
      "F[Si-2](F)(F)(F)(F)F", "FS(F)(F)(F)(F)F", "FS(F)(F)F", "F[Xe]F", "F[Xe](F)(F)F", "FI(F)(F)(F)F", "FI(F)(F)(F)(F)(F)F", "C[CH+]C", "[CH3-]", "CB(C)C", "[BH4-]",
      "[H][H]", "[H-]", "[He]", "[Xe]", "[S-2]",
    ];
    for (const s of closed) expect(one(s), s).toMatchObject({ unpaired: [], either: [], beyond: [], multiplicity: 1 });
  });

  it("tells of oxygen alone, a triplet in its ground state that O=O does not show, its multiplicity not said", () => {
    expect(one("O=O")).toMatchObject({ electrons: 16, oxygen: true, multiplicity: null });
    // (superoxide's odd electron; peroxide; hydrogen peroxide; singlet oxygen marked so)
    expect(one("[O]O").oxygen).toBeUndefined();
    for (const s of ["[O-][O-]", "OO", "O=C=O", "O=S=O"]) expect(one(s), s).toMatchObject({ multiplicity: 1 });
    expect(one("O=O", { 0: "singlet" })).toMatchObject({ multiplicity: 1 });
  });

  it("finds an electron with no partner on an atom drawn short of a bond, marked or not", () => {
    // (each by hand: a methyl's nine electrons; Me3Sn's 50 + 3 x 9; NO's 15; a phosphoranyl's; dimethylthallium's cation is closed)
    expect(one("[CH3]")).toMatchObject({ electrons: 9, unpaired: [0], multiplicity: 2 });
    expect(one("C", { 0: "doublet" })).toMatchObject({ electrons: 9, unpaired: [0], multiplicity: 2 });
    expect(one("C[Sn](C)C")).toMatchObject({ electrons: 77, unpaired: [1], multiplicity: 2 });
    expect(one("[N]=O")).toMatchObject({ electrons: 15, unpaired: [0], multiplicity: 2 });
    for (const s of ["C[O]", "C[N]C", "C[S]", "[Cl]", "[H]", "C[Si](C)C", "C[P](C)(C)C", "C[B]C", "O=[Cl]=O", "C[Pb](C)C", "[CH]"]) expect(one(s), s).toMatchObject({ either: [], multiplicity: 2 });
    // (two of them, on two atoms)
    expect(one("[CH2]CC[CH2]")).toMatchObject({ unpaired: [0, 3], multiplicity: 3 });
  });

  it("takes a carbene as it is marked - a singlet's two a pair, a triplet's not - and, unmarked, says it is not said", () => {
    expect(one("C", { 0: "singlet" })).toMatchObject({ electrons: 8, unpaired: [], either: [], multiplicity: 1 });
    expect(one("C", { 0: "triplet" })).toMatchObject({ electrons: 8, unpaired: [0], multiplicity: 3 });
    expect(one("[CH2]")).toMatchObject({ electrons: 8, unpaired: [], either: [0], multiplicity: null });
    for (const s of ["C[N]", "[O]", "[C]", "C[Si]C", "Cl[Ge]Cl", "[Sn]"]) expect(one(s).either, s).toHaveLength(1);
    // (an NHC, drawn with no mark)
    expect(one("CN1C=CN(C)[C]1")).toMatchObject({ either: [6], multiplicity: null });
  });

  it("takes an s2 pair as one: a lower valence of tin, lead and bismuth, a lone ion's", () => {
    for (const s of ["Cl[Sn]Cl", "Cl[Pb]Cl", "Cl[Bi](Cl)Cl", "[Sn+2]", "[Pb+2]", "[Bi+3]", "[Ge+2]", "[Sb+3]", "[Tl+]", "[In+]", "[Mg]", "[Ca]", "Cl[Tl]"]) expect(one(s), s).toMatchObject({ either: [], unpaired: [], multiplicity: 1 });
  });

  it("finds an odd count with no atom to name: a metal of the main groups short of a bond", () => {
    // (Na 11; AlMe2 13 + 18; HgMe 80 + 9; Me3AlCl drawn with no charge 13 + 27 + 17)
    expect(said("[Na]")).toEqual([11, 0, 2]);
    expect(said("C[Al]C")).toEqual([31, 0, 2]);
    expect(said("C[Hg]")).toEqual([89, 0, 2]);
    expect(said("C[Al](C)(C)Cl")).toEqual([57, 0, 2]);
    for (const s of ["[Na+]", "C[Al](C)C", "C[Mg]Br", "C[Li]", "C[Zn]C", "C[Hg]C", "[Zn+2]", "[Al+3]"]) expect(one(s), s).toMatchObject({ unpaired: [], multiplicity: 1 });
  });

  it("names no main-group metal a donor's bond may be to: Al(I) with an ammonia drawn on it by a plain line has a pair, not one electron alone", () => {
    // (AlCl(NH3): 13 + 17 + 10)
    expect(one("Cl[Al][NH3]")).toMatchObject({ electrons: 40, unpaired: [], either: [], multiplicity: 1 });
  });

  it("counts a ring bound through its pi system, drawn with no charge, one H to each carbon: C5H5, not C5H6", () => {
    // (0-4 the ring, two double bonds drawn; 5 its centre's star; 6 the metal; 7 a methyl)
    const ring: CountedAtom[] = Array.from({ length: 5 }, () => ({ el: "C" }));
    const ringBonds = [2, 1, 2, 1, 1].map((order, i) => ({ a: i, b: (i + 1) % 5, order }));
    const bound = (metal: string | CountedAtom, more: CountedAtom[] = [], cp = ring) =>
      electronsOf([...cp, { el: "*" }, typeof metal === "string" ? { el: metal } : metal, ...more], [...ringBonds, { a: 6, b: 5, order: 1, coordination: true, endpoints: [0, 1, 2, 3, 4] }, ...more.map((_, i) => ({ a: 6, b: 7 + i, order: 1 }))], { stars: new Set([5]) });
    // (Zn 30 + C5H5 35 + CH3 9; Tl 81 + 35)
    expect(bound("Zn", [{ el: "C", hs: 3 }])).toMatchObject([{ electrons: 74, unpaired: [], beyond: [], multiplicity: 1 }]);
    expect(bound("Tl")).toMatchObject([{ electrons: 116, unpaired: [], multiplicity: 1 }]);
    // (its charge drawn, by which the fifth C has one H already: C5H5- 36 and Tl+ 80)
    const charged = ring.map((a, i) => (i === 4 ? { ...a, charge: -1 } : a));
    expect(bound({ el: "Tl", charge: 1 }, [], charged)).toMatchObject([{ charge: 0, electrons: 116, unpaired: [], multiplicity: 1 }]);
  });

  it("takes a doublet on the ring's carbon with no double bond for the bond it gives the metal, and one on any other atom for a radical's", () => {
    // (0-4 the ring, 5 its star, 6 Tl, 7 a CH2 on the ring's first carbon)
    const bound = (marked: Record<number, Radical>, side = false) => {
      const atoms: CountedAtom[] = [..."CCCCC"].map((el) => ({ el }));
      atoms.push({ el: "*" }, { el: "Tl" }, ...(side ? [{ el: "C" }] : []));
      const bonds = [2, 1, 2, 1, 1].map((order, i) => ({ a: i, b: (i + 1) % 5, order }));
      const all = electronsOf(atoms.map((x, i) => (marked[i] ? { ...x, radical: marked[i] } : x)), [...bonds, { a: 6, b: 5, order: 1, coordination: true, endpoints: [0, 1, 2, 3, 4] }, ...(side ? [{ a: 0, b: 7, order: 1 }] : [])], { stars: new Set([5]) });
      expect(all).toHaveLength(1);
      return all[0];
    };
    // (Tl 81, C5H5 35: a neutral ring's fifth CH drawn a doublet, its H kept)
    expect(bound({ 4: "doublet" })).toMatchObject({ electrons: 116, unpaired: [], multiplicity: 1 });
    // (a triplet's two are not one bond's)
    expect(bound({ 4: "triplet" })).toMatchObject({ unpaired: [4] });
    // (on a carbon with its double bond drawn, in place of its H: C5H4, 34)
    expect(bound({ 1: "doublet" })).toMatchObject({ electrons: 115, unpaired: [1], multiplicity: 2 });
    // (on a CH2 beside the ring: C5H4 34 and CH2 8)
    expect(bound({ 7: "doublet" }, true)).toMatchObject({ electrons: 123, unpaired: [7], multiplicity: 2 });
    expect(bound({ 4: "doublet", 7: "doublet" }, true)).toMatchObject({ electrons: 123, unpaired: [7], multiplicity: 2 });
  });

  it("takes a bond to any one of several atoms for one bond to one of them, in place of a hydrogen", () => {
    // (a methyl, 7, at any place of a benzene ring, 0-5, whose star is 6: toluene, 7 x 6 + 8; and a Cl on one of three CH2 of a cyclohexane: 6 x 6 + 11 + 17)
    const six = (orders: number[], hs?: number): [CountedAtom[], { a: number; b: number; order: number }[]] => [orders.map(() => ({ el: "C", ...(hs != null ? { hs } : {}) })), orders.map((order, i) => ({ a: i, b: (i + 1) % 6, order }))];
    const at = (orders: number[], el: string, endpoints: number[], hs?: number) => {
      const [atoms, bonds] = six(orders, hs);
      return electronsOf([...atoms, { el: "*" }, { el }], [...bonds, { a: 6, b: 7, order: 1, coordination: true, endpoints, attach: "any" }], { stars: new Set([6]) });
    };
    expect(at([2, 1, 2, 1, 2, 1], "C", [0, 1, 2, 3, 4, 5])).toMatchObject([{ electrons: 50, unpaired: [], either: [], multiplicity: 1 }]);
    expect(at([1, 1, 1, 1, 1, 1], "Cl", [0, 1, 2])).toMatchObject([{ electrons: 64, unpaired: [], multiplicity: 1 }]);
    // (the first of them with no hydrogen to give, a carbonyl's C: a chlorocyclohexanone, 6 x 6 + 9 + 8 + 17)
    const [ring, ringBonds] = six([1, 1, 1, 1, 1, 1]);
    const ketone = electronsOf([...ring, { el: "*" }, { el: "Cl" }, { el: "O" }], [...ringBonds, { a: 0, b: 8, order: 2 }, { a: 7, b: 6, order: 1, endpoints: [0, 1], attach: "any" }], { stars: new Set([6]) });
    expect(ketone).toMatchObject([{ electrons: 70, unpaired: [], multiplicity: 1 }]);
    // (the ring's hydrogens stated: one of them gives way all the same)
    expect(at([2, 1, 2, 1, 2, 1], "C", [0, 1], 1)).toMatchObject([{ electrons: 50, unpaired: [], multiplicity: 1 }]);
  });

  it("counts D and T as hydrogen", () => {
    // (CH3D 10; D2O 10; HT 2; CD3, a radical, 9)
    const on = (el: string, others: string[]) => electronsOf([{ el }, ...others.map((o) => ({ el: o }))], others.map((_, i) => ({ a: 0, b: i + 1, order: 1 })))[0];
    expect(on("C", ["D"])).toMatchObject({ electrons: 10, multiplicity: 1 });
    expect(on("O", ["D", "D"])).toMatchObject({ electrons: 10, multiplicity: 1 });
    expect(electronsOf([{ el: "D" }], [])[0]).toMatchObject({ electrons: 1, unpaired: [0], multiplicity: 2 });
    expect(on("H", ["T"])).toMatchObject({ electrons: 2, multiplicity: 1 });
    expect(electronsOf([{ el: "C", radical: "doublet" }, { el: "D" }, { el: "D" }, { el: "D" }], [1, 2, 3].map((b) => ({ a: 0, b, order: 1 })))[0]).toMatchObject({ electrons: 9, unpaired: [0], multiplicity: 2 });
  });

  it("says a transition metal's electrons are paired where its d count does, and otherwise that they are not said", () => {
    // (d10: Ni(CO)4, Pd(PMe3)4, Cu(I), Ag(I); d0: TiCl4; d8, square planar, of the second and third rows: Pd(II), Pt(II), Au(III))
    const paired = [
      "[O+]#[C-][Ni]([C-]#[O+])([C-]#[O+])[C-]#[O+]", "CP(C)(C)->[Pd](<-P(C)(C)C)(<-P(C)(C)C)<-P(C)(C)C", "Cl[Cu]", "[Ag+]", "Cl[Ti](Cl)(Cl)Cl", "[Ti+4]",
      "Cl[Pd-2](Cl)(Cl)Cl", "Cl[Pd](Cl)(<-P(C)(C)C)<-P(C)(C)C", "Cl[Pt](Cl)(<-[NH3])<-[NH3]", "Cl[Au-](Cl)(Cl)Cl",
    ];
    for (const s of paired) expect(one(s), s).toMatchObject({ beyond: [], unpaired: [], multiplicity: 1 });
    // (an oxo two charges, drawn on it by a double bond: Mn(VII), Os(VIII), Cr(VI), V(V), a sulfide's Mo(VI), all d0)
    for (const s of ["O=[Mn](=O)(=O)[O-]", "O=[Os](=O)(=O)=O", "O=[Cr](=O)=O", "O=[V](Cl)(Cl)Cl", "O=[Cr](=O)(Cl)Cl", "S=[Mo](=S)([S-])[S-]"]) expect(one(s), s).toMatchObject({ beyond: [], unpaired: [], multiplicity: 1 });
    // (V(IV), d1, with one; Mn(VI), d1, with two; Re(V), d2)
    for (const s of ["O=[V](Cl)Cl", "O=[Mn](=O)([O-])[O-]", "O=[Re](Cl)(Cl)Cl"]) expect(one(s), s).toMatchObject({ beyond: [1], multiplicity: null });
    // (d9 Cu(II); high or low spin Fe(II); d8 of the first row, tetrahedral or square planar; a lone Ni atom, 3d8 4s2; Pd(II) alone)
    for (const s of ["[Cu+2]", "Cl[Cu]Cl", "[Fe+2]", "Cl[Fe](Cl)Cl", "Cl[Ni-2](Cl)(Cl)Cl", "[Ni]", "[Pd+2]", "[Gd+3]"]) {
      const p = one(s);
      expect(p, s).toMatchObject({ unpaired: [], either: [], multiplicity: null });
      expect(p.beyond, s).toHaveLength(1);
    }
    // (a chloride between two metals brings its one charge to the two together: Pd(II) twice; with an amide on each besides, Pt(III), d7;
    //  iodides between two Cu, Cu(I), d10; an oxo between two metals two charges, one to each, Ti(IV) and Re(VII), d0; a hydroxide one, half
    //  to each, Pt(II))
    for (const s of ["Cl[Pd]1(<-P(C)(C)C)Cl[Pd](Cl)(<-P(C)(C)C)Cl1", "I1[Cu]I[Cu]1", "Cl[Ti](Cl)(Cl)O[Ti](Cl)(Cl)Cl", "O=[Re](=O)(=O)O[Re](=O)(=O)=O", "Cl[Pt]1(<-P(C)(C)C)[OH][Pt](Cl)(<-P(C)(C)C)[OH]1"]) expect(one(s), s).toMatchObject({ beyond: [], unpaired: [], multiplicity: 1 });
    expect(one("[NH2][Pt]1(Cl)Cl[Pt]([NH2])(Cl)Cl1").beyond).toEqual([1, 4]);
    // (an oxide between three Cu: how much of its charge is whose, not told. A d0 past group 8, Ir(IX) alone: none a drawing tells. A methoxyl
    //  drawn as lending its O a pair, an odd number of electrons in all: the Pd's d8 is not all there is to say)
    expect(one("[Cu]1O2[Cu](Cl)O1[Cu]2")).toMatchObject({ electrons: 120, beyond: [0, 2, 5], multiplicity: null });
    expect(one("[Ir+9]").beyond).toEqual([0]);
    expect(one("Cl[Pd](Cl)(<-P(C)(C)C)<-[O]C")).toMatchObject({ electrons: 139, unpaired: [], beyond: [1], multiplicity: null });
    // (an amine's N drawn on a metal by a plain line, its two H's stated, brings its pair: Co(III), d6, not d0)
    expect(one("[Co+3]([NH2]C)([NH2]C)([NH2]C)([NH2]C)([NH2]C)[NH2]C").beyond).toEqual([0]);
  });

  /**
   * The metal 0 with ligands bound to it by their pi systems, each `n` carbons in a ring or a row with the double bonds that leave at most
   * one of them without, or with those said (`doubles`) and a double bond to another C on each of `out`, by a bond to their middle or by a
   * line to each, and with `more` on it by a single bond each.
   */
  const bound = (el: string, ligands: { n: number; ring?: boolean; charge?: number; first?: string; doubles?: number[]; out?: number[] }[], more: string[], lines: boolean, charge = 0) => {
    const atoms: CountedAtom[] = [{ el, ...(charge ? { charge } : {}) }];
    const bonds: Parameters<typeof electronsOf>[1][number][] = [];
    const stars = new Set<number>();
    for (const { n, ring = n > 4, charge: own = 0, first = "C", doubles, out = [] } of ligands) {
      const at = Array.from({ length: n }, (_, i) => atoms.push({ el: i ? "C" : first, ...(own && i === n - 1 ? { charge: own } : {}) }) - 1);
      at.forEach((a, i) => (i < n - 1 || ring) && bonds.push({ a, b: at[(i + 1) % n], order: (doubles ? doubles.includes(i) : i % 2 === 0 && i < n - 1) ? 2 : 1 }));
      for (const i of out) bonds.push({ a: at[i], b: atoms.push({ el: "C" }) - 1, order: 2 });
      if (lines) at.forEach((a) => bonds.push({ a: 0, b: a, order: 1 }));
      else {
        stars.add(atoms.push({ el: "*" }) - 1);
        bonds.push({ a: 0, b: atoms.length - 1, order: 1, coordination: true, endpoints: at });
      }
    }
    for (const x of more) bonds.push({ a: 0, b: atoms.push({ el: x }) - 1, order: 1 });
    return electronsOf(atoms, bonds, { stars })[0];
  };
  const CP = { n: 5 };

  it("counts a ligand bound by its pi system, and a hydride: Cp2TiCl2, Cp2ZrHCl, Cp2ZrMe2, CpTiCl3 and Zr(allyl)4 are d0, by a bond to the ring's middle and by its lines", () => {
    // (Ti 22, Zr 40, C5H5 35, C3H5 23, Cl 17, H 1, CH3 9)
    const d0: [string, Parameters<typeof bound>[1], string[], number][] = [
      ["Ti", [CP, CP], ["Cl", "Cl"], 126], ["Zr", [CP, CP], ["H", "Cl"], 128], ["Zr", [CP, CP], ["C", "C"], 128], ["Ti", [CP], ["Cl", "Cl", "Cl"], 108], ["Zr", [{ n: 3 }, { n: 3 }, { n: 3 }, { n: 3 }], [], 132],
    ];
    for (const lines of [false, true])
      for (const [el, ligands, more, count] of d0) expect(bound(el, ligands, more, lines), `${el} ${more} ${lines}`).toMatchObject({ electrons: count, beyond: [], unpaired: [], multiplicity: 1 });
    // (its charges drawn: Ti2+ with two C5H5-)
    expect(bound("Ti", [{ n: 5, charge: -1 }, { n: 5, charge: -1 }], ["Cl", "Cl"], false, 2)).toMatchObject({ electrons: 126, beyond: [], multiplicity: 1 });
    // (d10 with alkenes, which bring none: Ni(C2H4)3, 28 + 48; a hydride's on platinum, d8: trans-PtHCl(PMe3)2, its H an atom or written with the metal)
    expect(bound("Ni", [{ n: 2 }, { n: 2 }, { n: 2 }], [], false)).toMatchObject({ electrons: 76, beyond: [], multiplicity: 1 });
    for (const s of ["[H][Pt](Cl)(<-P(C)(C)C)<-P(C)(C)C", "[PtH](Cl)(<-P(C)(C)C)<-P(C)(C)C"]) expect(one(s), s).toMatchObject({ beyond: [], multiplicity: 1 });
  });

  it("does not say of any other count, nor where a ligand's charge is not told", () => {
    const open: [string, Parameters<typeof bound>[1], string[]][] = [
      // (ferrocene, d6; Cp2WCl2, d2; Cr(C6H6)2, d6; Cp2TiCl, d1; CpRh(C2H4)2, d8 of three ligands)
      ["Fe", [CP, CP], []], ["W", [CP, CP], ["Cl", "Cl"]], ["Cr", [{ n: 6 }, { n: 6 }], []], ["Ti", [CP, CP], ["Cl"]], ["Rh", [CP, { n: 2 }, { n: 2 }], []],
      // (a ring of eight, none or two; of four; one with a B; a p-quinodimethane bound by its ring, two double bonds leaving it: each would count d0 were it taken for neutral)
      ["Ti", [{ n: 8 }], ["Cl", "Cl", "Cl", "Cl"]], ["Ti", [{ n: 4, ring: true }], ["Cl", "Cl", "Cl", "Cl"]], ["Ti", [{ n: 6, first: "B" }], ["Cl", "Cl", "Cl", "Cl"]], ["Ti", [{ n: 6, doubles: [1, 4], out: [0, 3] }], ["Cl", "Cl", "Cl", "Cl"]],
    ];
    for (const [el, ligands, more] of open) expect(bound(el, ligands, more, false).beyond, `${el} ${ligands.map((l) => l.n)} ${more}`).toEqual([0]);
    // (allyl palladium chloride, d8 with a pi ligand, by three lines as by one)
    for (const lines of [false, true]) expect(bound("Pd", [{ n: 3 }], ["Cl"], lines), `${lines}`).toMatchObject({ electrons: 86, beyond: [0] });
    // (two carbons with a line each: a C=C is an alkene, a C-C a three-ring of single bonds, which would be Ti(VI))
    expect([[0], []].map((doubles) => bound("Ti", [{ n: 2, doubles }], ["Cl", "Cl", "Cl", "Cl"], true).beyond)).toEqual([[], [0]]);
    // (four in a row, a diene's, bring none: Ti(IV) as before)
    expect(bound("Ti", [{ n: 4 }], ["Cl", "Cl", "Cl", "Cl"], false).beyond).toEqual([]);
  });

  it("does not say of a ring between two metals, whose charge is whose", () => {
    // (0-5 a benzene ring, 6 and 7 its stars, 8 and 9 the metals, each with four Cl: Ti(IV) were the ring neutral)
    const ring = [2, 1, 2, 1, 2, 1].map((order, i) => ({ a: i, b: (i + 1) % 6, order }));
    const cl = (m: number, from: number) => [0, 1, 2, 3].map((k) => ({ a: m, b: from + k, order: 1 }));
    const atoms: CountedAtom[] = [..."CCCCCC", "*", "*", "Ti", "Ti", ...Array<string>(8).fill("Cl")].map((el) => ({ el }));
    const more = [...ring, ...cl(8, 10), ...cl(9, 14)];
    const middle = [[8, 6], [9, 7]].map(([a, b]) => ({ a, b, order: 1, coordination: true, endpoints: [0, 1, 2, 3, 4, 5] }));
    const lines = [8, 9].flatMap((m) => [0, 1, 2, 3, 4, 5].map((c) => ({ a: m, b: c, order: 1 })));
    for (const to of [middle, lines]) expect(electronsOf(atoms, [...more, ...to], { stars: new Set([6, 7]) })[0].beyond).toEqual([8, 9]);
  });

  it("judges no atom bonded to a metal by its bonds - a carbonyl's, a phosphine's, a bridging chloride's - but keeps a mark drawn", () => {
    expect(one("Cl[Pd]1(<-P(C)(C)C)Cl[Pd](Cl)(<-P(C)(C)C)Cl1").unpaired).toEqual([]);
    expect(one("CO[Cu]", { 0: "doublet" })).toMatchObject({ unpaired: [0] });
  });

  it("gives no count of a piece with an atom that is no element's, and names it", () => {
    expect(one("*c1ccccc1")).toMatchObject({ electrons: null, beyond: [0], unpaired: [], multiplicity: null });
    // (but still finds the electron drawn on another atom)
    expect(one("*[CH]C")).toMatchObject({ electrons: null, unpaired: [1] });
  });

  it("counts atoms said to be together as one piece, with no bond between them", () => {
    // (two AlCl2, 13 + 2 x 17 each, and a water: an odd number apart, an even one together)
    const atoms = ["Al", "Cl", "Cl", "O", "Al", "Cl", "Cl"].map((el) => ({ el }));
    const bonds = [[0, 1], [0, 2], [4, 5], [4, 6]].map(([a, b]) => ({ a, b, order: 1 as const }));
    const read = (together?: number[]) => electronsOf(atoms, bonds, { together }).map((p) => [p.atoms.length, p.electrons, p.multiplicity]);
    expect(read()).toEqual([[3, 47, 2], [1, 10, 1], [3, 47, 2]]);
    expect(read([0, 1, 2, 4, 5, 6])).toEqual([[6, 94, 1], [1, 10, 1]]);
  });

  it("joins no pieces by a hydrogen bond, and counts a pi system's star as no atom", () => {
    const water: CountedAtom[] = [{ el: "O" }, { el: "H" }, { el: "O" }];
    expect(electronsOf(water, [{ a: 0, b: 1, order: 1 }, { a: 1, b: 2, order: 1, hydrogen: true }]).map((p) => p.electrons)).toEqual([10, 10]);
    // (ferrocene, each ring five CH bound through a star: 26 + 2 x 35)
    const ring = (at: number): CountedAtom[] => Array.from({ length: 5 }, () => ({ el: "C", hs: 1, at }));
    const atoms: CountedAtom[] = [{ el: "Fe" }, ...ring(1), ...ring(6), { el: "*" }, { el: "*" }];
    const bonds = [1, 6].flatMap((s, k) => [
      ...[2, 1, 2, 1, 1].map((order, i) => ({ a: s + i, b: s + ((i + 1) % 5), order })),
      { a: 0, b: 11 + k, order: 1, coordination: true, endpoints: [0, 1, 2, 3, 4].map((i) => s + i) },
    ]);
    const all = electronsOf(atoms, bonds, { stars: new Set([11, 12]) });
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ electrons: 96, unpaired: [], either: [], beyond: [0] });
    expect(all[0].atoms).toHaveLength(11);
  });

  it("does not judge an atom with too many bonds by them, only by the whole count", () => {
    // (CH5 drawn: 11 electrons, an odd number; its C's five bonds no measure of its own)
    const five: CountedAtom[] = [{ el: "C" }, ...Array.from({ length: 5 }, () => ({ el: "H" }))];
    expect(electronsOf(five, [1, 2, 3, 4, 5].map((b) => ({ a: 0, b, order: 1 })))[0]).toMatchObject({ electrons: 11, unpaired: [], multiplicity: 2 });
    // (a chlorine bonded to two carbons, no charge drawn: 17 + 2 x 9)
    const methyl: CountedAtom = { el: "C", hs: 3 };
    expect(electronsOf([methyl, { el: "Cl" }, methyl], [{ a: 0, b: 1, order: 1 }, { a: 1, b: 2, order: 1 }])[0]).toMatchObject({ electrons: 35, unpaired: [], multiplicity: 2 });
  });
});
