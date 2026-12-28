/**
 * The valence a MOL file states (V3000's VAL, V2000's vvv) of each atom a program reading the file would give other hydrogens than
 * the core does (lib/chem/molWriter `statedValences`): its bonds' orders as written, summed, and the core's hydrogens - so that what a
 * reader leaves for hydrogens is what the core counts. Known answers: Me3Sn-R and Me2Al-R carry no H, nor an iodine of two or four
 * bonds, nor an NHC's or a Fischer carbene's carbon, nor CO's or an isocyanide's on a metal; an atom a reader counts as the core does
 * states nothing.
 */
import { describe, expect, it } from "vitest";
import { writeMolfile, writeMolfile3d, type WriterModel } from "./molWriter";
import { readSmiles } from "./smiles";
import { metal } from "./perception/elements";

/** A SMILES as drawn atoms, each at its own place, its bonds as single, double or triple as read; the bonds given (by atoms from 1) lent. */
function drawn(smiles: string, lent: [number, number][] = []): WriterModel {
  // (read as written: a CO's O drawn of three bonds, uncharged, has more than the page lets it take, and a typed SMILES of one is refused)
  const s = readSmiles(smiles, { overBonded: "read" });
  return {
    atoms: s.atoms.map((a, i) => ({ id: i + 1, el: a.el, x: i, y: (i % 3) * 0.7, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: s.bonds.map((b, k) => {
      const pair = lent.find(([x, y]) => (x === b.a1 + 1 && y === b.a2 + 1) || (x === b.a2 + 1 && y === b.a1 + 1));
      // (a lent bond from the atom that lends it)
      return { id: 1000 + k, a: pair ? pair[0] : b.a1 + 1, b: pair ? pair[1] : b.a2 + 1, order: (b.order === 4 ? 1 : b.order) as 1 | 2 | 3, ...(pair ? { dative: true } : {}) };
    }),
  };
}

/**
 * Each atom that states a valence, by its element: the valence stated, and what a reader leaves of it for hydrogens - the valence less
 * the orders of the atom's bonds as written, a single, double or triple bond by its type, a coordination bond (9) one at a metal it is
 * written to (its second atom) and none elsewhere, as a file's valence counts it at a metal.
 */
function stated(molfile: string): { el: string; val: number; left: number }[] {
  const lines = molfile.split("\n");
  const atoms = lines.slice(lines.indexOf("M  V30 BEGIN ATOM") + 1, lines.indexOf("M  V30 END ATOM")).map((l) => l.split(" "));
  const bonds = lines.slice(lines.indexOf("M  V30 BEGIN BOND") + 1, lines.indexOf("M  V30 END BOND")).map((l) => l.split(" ").slice(4, 7).map(Number));
  const sum = atoms.map(() => 0);
  for (const [type, a, b] of bonds) {
    const order = type <= 3 ? type : 0;
    sum[a - 1] += order;
    sum[b - 1] += type === 9 && metal.has(atoms[b - 1][4]) ? 1 : order;
  }
  return atoms.flatMap((f, i) => {
    const m = /VAL=(-?\d+)/.exec(f.join(" "));
    if (!m) return [];
    const val = Number(m[1]) === -1 ? 0 : Number(m[1]);
    return [{ el: f[4], val, left: val - sum[i] }];
  });
}
const v3000 = (m: WriterModel) => stated(writeMolfile(m, { version: "V3000" }));

describe("the valence a MOL file states where a reader would count hydrogens otherwise than the core", () => {
  it("states a tin's, an aluminium's and a lead's: Me3Sn-R and Me2Al-R carry no H", () => {
    expect(v3000(drawn("C[Sn](C)(C)CC"))).toEqual([{ el: "Sn", val: 4, left: 0 }]);
    expect(v3000(drawn("C[Sn](C)C"))).toEqual([{ el: "Sn", val: 3, left: 0 }]);
    expect(v3000(drawn("C[Al](C)CC"))).toEqual([{ el: "Al", val: 3, left: 0 }]);
    expect(v3000(drawn("Cl[Sn]Cl"))).toEqual([{ el: "Sn", val: 2, left: 0 }]);
    expect(v3000(drawn("C[Pb](C)(C)C"))).toEqual([{ el: "Pb", val: 4, left: 0 }]);
  });

  it("states the odd carbon of a cyclopentadienyl one multi-centre bond holds: three, one of them its hydrogen; no carbon with a double bond, nor a benzene's", () => {
    const over = (el: string, orders: readonly (1 | 2)[]): WriterModel => ({
      atoms: [{ id: 1, el, x: 0, y: 0 }, ...orders.map((_, i) => ({ id: 2 + i, el: "C", x: Math.cos(i), y: 2 + Math.sin(i) })), { id: 20, el: "*", x: 0, y: 2 }],
      bonds: [
        ...orders.map((order, i) => ({ a: 2 + i, b: 2 + ((i + 1) % orders.length), order })),
        { a: 1, b: 20, order: 1 as const, coordination: true, endpoints: orders.map((_, i) => 2 + i), attach: "all" as const },
      ],
    });
    expect(v3000(over("Fe", [2, 1, 2, 1, 1])).filter((x) => x.el === "C")).toEqual([{ el: "C", val: 3, left: 1 }]);
    expect(v3000(over("Mg", [2, 1, 2, 1, 1])).filter((x) => x.el === "C")).toEqual([{ el: "C", val: 3, left: 1 }]);
    expect(v3000(over("Cr", [2, 1, 2, 1, 2, 1])).filter((x) => x.el === "C")).toEqual([]);
  });

  it("states a metal's, a lone one's none: an ether's Mg, its Br and the pair the ether lends; cisplatin's Pt; a lone Na", () => {
    expect(v3000(drawn("CCO(CC)[Mg]Br", [[3, 6]]))).toEqual([{ el: "Mg", val: 2, left: 0 }]);
    expect(v3000(drawn("N[Pt](N)(Cl)Cl", [[1, 2], [3, 2]]))).toEqual([{ el: "Pt", val: 4, left: 0 }]);
    expect(v3000(drawn("[Na]"))).toEqual([{ el: "Na", val: 0, left: 0 }]);
  });

  it("states an iodine's of two or four bonds, never of one", () => {
    expect(v3000(drawn("CIC"))).toEqual([{ el: "I", val: 2, left: 0 }]);
    expect(v3000(drawn("CI(C)(C)C"))).toEqual([{ el: "I", val: 4, left: 0 }]);
    expect(v3000(drawn("CI"))).toEqual([]);
  });

  it("states an NHC's carbon on a metal and a Fischer carbene's: no H", () => {
    // (CN1C=CN(C)C1[Pd](Cl)Cl: the carbene carbon, 7, lends to the Pd, 8)
    const nhc = v3000(drawn("CN1C=CN(C)C1[Pd](Cl)Cl", [[7, 8]]));
    expect(nhc.filter((x) => x.el === "C")).toEqual([{ el: "C", val: 2, left: 0 }]);
    const fischer = v3000(drawn("COC(c1ccccc1)[W]", [[3, 10]]));
    expect(fischer.filter((x) => x.el === "C")).toEqual([{ el: "C", val: 2, left: 0 }]);
  });

  it("states CO's carbon on a metal and an isocyanide's: no H", () => {
    expect(v3000(drawn("O#C[Ni]", [[2, 3]])).filter((x) => x.el === "C")).toEqual([{ el: "C", val: 3, left: 0 }]);
    expect(v3000(drawn("CN#C[Pd]", [[3, 4]])).filter((x) => x.el === "C")).toEqual([{ el: "C", val: 3, left: 0 }]);
  });

  it("states nothing of an atom a reader counts as the core does", () => {
    for (const smiles of ["CCO", "c1ccccc1", "CS(C)=O", "CC(=O)[O-]", "C[N+](C)(C)C", "CP(C)C", "ClC(Cl)Cl", "C[Si](C)(C)C", "OB(O)c1ccccc1"]) {
      expect(v3000(drawn(smiles)), smiles).toEqual([]);
    }
  });

  it("keeps a valence the drawing sets", () => {
    const set = drawn("C[Sn](C)C");
    set.atoms = set.atoms.map((a) => (a.el === "Sn" ? { ...a, valence: 4 } : a));
    expect(v3000(set)).toEqual([{ el: "Sn", val: 4, left: 1 }]);
  });

  it("states it in V2000 too, in the valence field", () => {
    const tin = writeMolfile(drawn("C[Sn](C)(C)CC"), { version: "V2000" });
    const line = tin.split("\n").find((l) => / Sn /.test(l))!;
    // (aaaddcccssshhhbbbvvv: the valence, the sixth field after the symbol)
    expect(line.slice(34).trim().split(/\s+/)[5]).toBe("4");
  });

  it("states it in 3D, each H an atom: Me4Sn's tin its four bonds, its carbons nothing", () => {
    const atoms = [{ el: "Sn", x: 0, y: 0, z: 0 }];
    const bonds: { a1: number; a2: number; order: number }[] = [];
    for (let c = 0; c < 4; c++) {
      atoms.push({ el: "C", x: 2 * Math.cos(c), y: 2 * Math.sin(c), z: c - 1.5 });
      bonds.push({ a1: 0, a2: atoms.length - 1, order: 1 });
      const carbon = atoms.length - 1;
      for (let h = 0; h < 3; h++) {
        atoms.push({ el: "H", x: atoms[carbon].x + Math.cos(h), y: atoms[carbon].y + Math.sin(h), z: atoms[carbon].z });
        bonds.push({ a1: carbon, a2: atoms.length - 1, order: 1 });
      }
    }
    expect(stated(writeMolfile3d(atoms, bonds, { version: "V3000" }))).toEqual([{ el: "Sn", val: 4, left: 0 }]);
  });
});
