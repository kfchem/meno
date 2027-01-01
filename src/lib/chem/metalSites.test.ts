import { describe, expect, it } from "vitest";
import { byLengths } from "../../testing/byLengths";
import { bondAt, metalCost, oxidesAt, oxideTold, shortestOf, sitesOf, type Written } from "./metalSites";
import { COORDINATION_BOND } from "./molecule";
import { NO_BOND, ordersFromSmiles, type OrdersAtom } from "./ordersFromSmiles";

type File = { atoms: OrdersAtom[]; bonds: { a1: number; a2: number; order: number }[] };

/** Atoms by where they stand, in angstroms, "C 0 0 0", those nearer each other than bonded atoms are bonded: as a file of coordinates is read. */
function points(rows: readonly string[], longest: (a: string, b: string) => number = () => 1.75): File {
  const atoms = rows.map((r) => {
    const [el, x, y, z = 0] = r.split(" ");
    return { el, x: Number(x), y: Number(y), z: Number(z) };
  });
  const bonds = atoms.flatMap((p, a2) => atoms.slice(0, a2).flatMap((q, a1) => (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < longest(q.el, p.el) ? [{ a1, a2, order: 1 }] : [])));
  return { atoms, bonds };
}
const METALS = new Set(["Mo", "Pd", "Fe", "Ir", "Na", "Ni"]);
const toMetal = (most: number) => (a: string, b: string) => (METALS.has(a) || METALS.has(b) ? most : 1.75);
/** A ring of `el` in the plane, `r` from its centre, that its atoms `of` are of. */
const ring = (of: string, r: number) => of.split(" ").map((el, k, all) => `${el} ${r * Math.cos((2 * Math.PI * k) / all.length)} ${r * Math.sin((2 * Math.PI * k) / all.length)} 0`);

/** The same file with its atoms and its bonds in another order, `turn` of them; `from`, what each atom was. */
function turned(f: File, turn: number): File & { from: number[] } {
  const n = f.atoms.length;
  let seed = turn * 7919 + 1;
  const next = () => (seed = (seed * 48271) % 2147483647);
  const from = f.atoms.map((_, i) => [next(), i]).sort((p, q) => p[0] - q[0]).map(([, i]) => i);
  const at = new Array<number>(n);
  from.forEach((i, k) => (at[i] = k));
  return { atoms: from.map((i) => f.atoms[i]), bonds: f.bonds.map((b) => [next(), b] as const).sort((p, q) => p[0] - q[0]).map(([, b]) => ({ ...b, a1: at[b.a1], a2: at[b.a2] })), from };
}

/** What the file's atoms are given, counted from 1 and in its own order, whatever the order they are read in: "C1 1-, Li5 1+", an unpaired electron as a dot, one shared with a metal by a ring: "C1 o". Where another order gives another answer, both. */
function given(f: File, smiles: string): string {
  const said = new Set(
    Array.from({ length: 12 }, (_, turn) => {
      const t = turned(f, turn);
      const r = ordersFromSmiles(t.atoms, t.bonds, smiles);
      const shares = (k: number) => r.shared.some((x) => x.atom === k);
      return t.from
        .map((i, k) => [i, `${f.atoms[i].el}${i + 1}${r.charges[k] ? ` ${Math.abs(r.charges[k])}${r.charges[k] > 0 ? "+" : "-"}` : ""}${r.radicals[k] ? " ." : ""}${shares(k) ? " o" : ""}`, r.charges[k] || r.radicals[k] || shares(k)] as const)
        .filter(([, , has]) => has)
        .sort((p, q) => p[0] - q[0])
        .map(([, text]) => text)
        .join(", ");
    }),
  );
  return [...said].sort().join(" OR ");
}

/** 2-Phenylpyridine flat on iridium: C1-C6 the phenyl, C1 on the pyridine, C2 on the metal; C7-C12 the pyridine, N8 on it. */
const phenylpyridine: File = (() => {
  const six = ring("C C C C C C", 1.39).map((r) => r.split(" ").map((t, k) => (k ? Number(t) : t)) as [string, number, number, number]);
  const f = points([...six.map(([el, x, y]) => `${el} ${x} ${y}`), ...six.map(([, x, y], k) => `${k === 1 ? "N" : "C"} ${4.25 - x} ${y}`), "Ir 2.05 2.6"], toMetal(2.2));
  return f;
})();

describe("which of the SMILES's atoms alike stands at the metal", () => {
  it("the one it writes with the minus charge, of a molecule whose file has no hydrogens", () => {
    expect(phenylpyridine.bonds.filter((b) => b.a2 === 12).map((b) => b.a1)).toEqual([1, 7]);
    for (const smiles of ["[Ir+3].[c-]1ccccc1-c1ccccn1", "[Ir+3].[C-]1=CC=CC=C1C2=CC=CC=N2", "c1ccnc(c1)-c1cccc[c-]1.[Ir+3]"]) expect(given(phenylpyridine, smiles), smiles).toBe("C2 1-, Ir13 3+");
    const six = "1-2:1.39 2-3:1.39 3-4:1.39 4-5:1.39 5-6:1.39 6-1:1.39";
    // (phenylmagnesium bromide; butyllithium; (trimethylsilyl)methyllithium)
    expect(given(byLengths("C C C C C C Mg Br", `${six} 1-7:2.15 7-8:2.45`), "[c-]1ccccc1.[Mg+2].[Br-]")).toBe("C1 1-, Mg7 2+, Br8 1-");
    expect(given(byLengths("C C C C Li", "1-2:1.53 2-3:1.53 3-4:1.53 1-5:2.1"), "[Li+].[CH2-]CCC")).toBe("C1 1-, Li5 1+");
    expect(given(byLengths("C Si C C C Li", "1-2:1.84 2-3:1.87 2-4:1.87 2-5:1.87 1-6:2.1"), "[Li+].[CH2-][Si](C)(C)C")).toBe("C1 1-, Li6 1+");
    // (one end of ethylene glycol; hydrogen phosphate's; a benzoate beside a benzoic acid that is on no metal)
    expect(given(byLengths("O C C O Zn", "1-2:1.42 2-3:1.52 3-4:1.42 1-5:1.95"), "[Zn+2].OCC[O-]")).toBe("O1 1-, Zn5 2+");
    expect(given(byLengths("P O O O O Zn", "1-2:1.53 1-3:1.50 1-4:1.57 1-5:1.57 2-6:1.95"), "[Zn+2].OP(=O)(O)[O-]")).toBe("O2 1-, Zn6 2+");
    expect(given(byLengths("C C O O C C O O Cu", "1-2:1.51 2-3:1.26 2-4:1.27 5-6:1.51 6-7:1.26 6-8:1.27 3-9:1.95"), "[Cu+].CC(=O)O.CC(=O)[O-]")).toBe("O3 1-, Cu9 1+");
  });

  it("as where the file has its hydrogens, but for those on carbon", () => {
    const f = byLengths("O C C O Zn H", "1-2:1.42 2-3:1.52 3-4:1.42 1-5:1.95 4-6:0.97");
    expect(given(f, "[Zn+2].OCC[O-]")).toBe("O1 1-, Zn5 2+");
    // (that on the metal has the hydrogen: the file's word before the metal's)
    expect(given(byLengths("O C C O Zn H", "1-2:1.42 2-3:1.52 3-4:1.42 1-5:2.05 1-6:0.97"), "[Zn+2].OCC[O-]")).toBe("O4 1-, Zn5 2+");
  });

  it("of several at metals, the larger charge by the shorter bonds, or by the more of them", () => {
    // (vanadyl with five waters, its oxide at 1.58; an oxide between two irons that have a water each; a sulfide beside hydrogen sulfide; a hydroxide beside a water)
    const waters = [3, 4, 5, 6, 7].map((k) => `1-${k}:2.03`).join(" ");
    expect(given(byLengths("V O O O O O O", `1-2:1.58 ${waters}`), "[V+4].[O-2].O.O.O.O.O")).toBe("V1 4+, O2 2-");
    expect(given(byLengths("Fe Fe O O O", "1-3:1.8 2-3:1.8 1-4:2.05 2-5:2.05"), "[Fe+3].[Fe+3].O.O.[O-2]")).toBe("Fe1 3+, Fe2 3+, O3 2-");
    expect(given(byLengths("Mo S S", "1-2:2.15 1-3:2.5"), "[Mo+4].S.[S-2]")).toBe("Mo1 4+, S2 2-");
    expect(given(byLengths("Zn O O", "1-2:2.1 1-3:1.9"), "[Zn+2].O.[OH-]")).toBe("Zn1 2+, O3 1-");
    // (one that is at no metal has none, however short the others' bonds)
    expect(given(byLengths("Zn O O N", "1-2:1.9 1-4:2.05"), "[Zn+2].O.[OH-].N")).toBe("Zn1 2+, O2 1-");
  });

  it("the one with an unpaired electron before one with neither", () => {
    expect(given(byLengths("C C C C Co", "1-2:1.53 2-3:1.53 3-4:1.53 1-5:2.0"), "[Co+2].[CH2]CCC")).toBe("C1 o, Co5 2+");
  });

  it("a plus charge on one of the atoms the metal holds, not on the CH2 or CH3 beside them; every bond of the file to it stays", () => {
    // (cyclohexadienyl on iron, C1-C5 held and the CH2, C6, folded away; crotyl on palladium, C1-C3 held and the CH3, C4, beside them; cyclohexenyl, C1-C3 held)
    const about = (r: number, angles: readonly number[]) => angles.map((a) => `C ${r * Math.cos((a * Math.PI) / 180)} ${r * Math.sin((a * Math.PI) / 180)} 0`);
    const near = toMetal(2.5);
    const dienyl = points([...about(1.41, [60, 120, 180, 240, 300]), "C 1.25 0 0.66", "Fe -0.35 0 -1.62"], near);
    const crotyl = points(["C -1.21 0.68 0", "C 0 0 0", "C 1.22 0.69 0", "C 2.52 -0.07 0", "Pd 0 0.95 1.9"], near);
    const enyl = points([...about(1.42, [120, 180, 240]), "C 0.75 -1.3 0.45", "C 1.45 0 0.1", "C 0.75 1.3 0.45", "Pd -1 0 -1.95"], near);
    const held = (f: File) => f.bonds.filter((b) => METALS.has(f.atoms[b.a2].el)).map((b) => b.a1 + 1).join(" ");
    expect([held(dienyl), held(crotyl), held(enyl)]).toEqual(["1 2 3 4 5", "1 2 3", "1 2 3"]);
    for (const smiles of ["[Fe].[CH+]1C=CC=CC1", "[Fe].C1C=CC=C[CH+]1"]) expect(given(dienyl, smiles), smiles).toBe("C1 1+ OR C5 1+");
    expect(given(crotyl, "[Pd].[CH2+]C=CC")).toBe("C1 1+");
    expect(given(crotyl, "[Pd].C[CH+]C=C")).toBe("C3 1+");
    expect(given(enyl, "[Pd].[CH+]1C=CCCC1")).toBe("C1 1+ OR C3 1+");
    for (const [f, smiles] of [[dienyl, "[Fe].[CH+]1C=CC=CC1"], [crotyl, "[Pd].[CH2+]C=CC"], [enyl, "[Pd].[CH+]1C=CCCC1"]] as const) {
      for (let turn = 0; turn < 12; turn++) {
        const t = turned(f, turn);
        const r = ordersFromSmiles(t.atoms, t.bonds, smiles);
        expect([r.leftOut, r.against, r.bonds.filter((b) => b.order === COORDINATION_BOND).length], `${smiles} ${turn}`).toEqual([[], [], held(f).split(" ").length]);
      }
    }
  });

  it("not against the configuration written: of two arms alike, the one it has the charge on", () => {
    // (3-fluoroglutarate's two arms, O5 of the one on zinc: one hand has the charge there, the other on the other arm, O10 or O11)
    const arm = (at: (x: number, y: number, z: number) => string) => [`C ${at(-0.88, -0.88, 0.88)}`, `C ${at(-1.76, -1.76, 0.1)}`, `O ${at(-1.76, -2.95, 0.4)}`, `O ${at(-2.92, -1.3, -0.2)}`];
    const f = points(["C 0 0 0", ...arm((x, y, z) => `${x} ${y} ${z}`), "F 0.8 0.8 0.8", ...arm((x, y, z) => `${z} ${y} ${x}`), "Zn -4.72 -0.7 -0.4"], (a, b) => (a === "Zn" || b === "Zn" ? 2.1 : 1.6));
    expect(f.bonds.filter((b) => b.a2 === 10)).toEqual([{ a1: 4, a2: 10, order: 1 }]);
    expect(given(f, "OC(=O)C[C@H](F)CC(=O)[O-].[Zn+2]")).toBe("O5 1-, Zn11 2+");
    expect(given(f, "OC(=O)C[C@@H](F)CC(=O)[O-].[Zn+2]")).toBe("O10 1-, Zn11 2+");
  });

  it("in this order: two minus charges, one, an unpaired electron, a pair, a pi bond or an empty orbital, nothing to bind it with, a plus charge besides; of two alike in these, the one with fewer hydrogens", () => {
    const w = (charge: number, lends: boolean, hs = 2, more: Partial<Written> = {}): Written => ({ el: "C", charge, hs, lends, own: lends, open: false, line: false, ...more });
    const order = [w(-2, true), w(-1, true), w(0, true, 2, { radical: "doublet" }), w(0, true, 1), w(0, true), w(1, false, 1, { open: true }), w(0, false, 2, { open: true }), w(0, false, 0), w(1, false, 0)];
    const cost = metalCost(order, [0, null, 1]);
    const at = order.map((_, i) => cost(i, 0));
    expect(at).toEqual([...at].sort((p, q) => p - q));
    expect(new Set(at).size).toBe(order.length);
    // (a whole step for each charge, and for a pair)
    expect(at[1] - at[0]).toBeCloseTo(10, 5);
    expect(at[7] - at[4]).toBeGreaterThan(8);
    expect(at[5] - at[4]).toBeGreaterThan(3);
    expect(at[7] - at[6]).toBeGreaterThan(3);
    // (nothing where there is no metal; more where the bond is the stronger)
    expect(order.map((_, i) => cost(i, 1))).toEqual(order.map(() => 0));
    expect(cost(1, 2) - cost(0, 2)).toBeGreaterThan(cost(1, 0) - cost(0, 0));
  });
  /** Oxygens far from one another, each at metals so far away, along x: "Zn 1.9", "Fe 2.0 Fe 2.0"; none, "". */
  const oxygens = (each: readonly string[]) => each.map((_, k) => ({ el: "O", x: 0, y: 10 * k, z: 0 }));
  const metalsAt = (each: readonly string[]) => {
    const q: Record<string, number> = { K: 1, Cs: 1, Mg: 2, Ca: 2, Zn: 2, Cu: 2, Fe: 3, La: 3, V: 4, Zr: 4, W: 6 };
    return each.flatMap((text, atom) => [...text.matchAll(/(\w+) ([\d.]+)/g)].map(([, el, d]) => ({ atom, metal: { el, x: Number(d), y: 10 * atom, z: 0 }, charge: q[el] })));
  };

  it("an oxide by its bond: at one kind of metal shorter by 0.35 angstroms than a water's; at others by as much, each measured by its own single bond", () => {
    const told = (...each: [string, string]) => oxideTold(shortestOf(oxygens(each), metalsAt(each)), 0, 1);
    expect([told("V 1.60", "V 2.05"), told("V 1.60", "V 1.95"), told("V 1.60", "V 1.94"), told("Fe 1.79 Fe 1.79", "Fe 2.10"), told("V 1.60", "Zr 2.40"), told("V 1.60", ""), told("V 2.05", "V 1.60")]).toEqual([true, true, false, false, false, false, false]);
    // (an oxide between a vanadium and a zirconium: by the bond that is the shorter for its metal)
    expect([told("V 1.65 Zr 2.3", "V 2.05"), told("V 1.65 Zr 2.3", "Zr 2.3")]).toEqual([true, false]);
    const marked = (oxides: number, hydroxides: number, ...each: string[]) => [...oxidesAt(shortestOf(oxygens(each), metalsAt(each)), each.map((_, k) => k), oxides, hydroxides)];
    // (V-O of 1.60 beside W-O of 2.2 and 2.0, which are single bonds or longer; of 1.75, not so short; one of two)
    expect(marked(1, 0, "W 2.2", "V 1.60", "W 2.0")).toEqual([1]);
    expect(marked(1, 0, "W 2.2", "V 1.75", "W 2.0")).toEqual([]);
    expect(marked(2, 0, "W 2.2", "V 1.60", "W 1.75", "V 2.0")).toEqual([1]);
    // (a lanthanum's bonds are long, a water's of 2.5 a single one: V-O of 1.75 is not so much shorter for its metal)
    expect([marked(1, 0, "La 2.5", "V 1.75"), marked(1, 0, "La 2.5", "V 1.60")]).toEqual([[], [1]]);
    // (a hydroxide's bond between is no water's; with no water, or none at a metal, nothing to hold it against)
    expect([marked(1, 1, "W 1.9", "V 1.60", "W 2.2"), marked(1, 0, "W 1.9", "V 1.60", "W 2.2"), marked(1, 1, "W 1.9", "V 1.60"), marked(1, 0, "V 1.60", "")]).toEqual([[1], [], [], []]);
    expect(marked(0, 0, "V 1.60", "V 2.05")).toEqual([]);
    // (one so marked comes first, whatever the metals' charges)
    const s = sitesOf(oxygens(["V 1.60", "W 2.2"]), metalsAt(["V 1.60", "W 2.2"]), [0, 0], new Set([0])) as number[];
    expect(s[0]).toBeGreaterThan(s[1]);
  });

  it("which of the sites of atoms alike is one for a charge: at metals of one kind by the bonds' lengths and how many they are, at others by the metals", () => {
    const sites = (...each: string[]) => sitesOf(oxygens(each), metalsAt(each), each.map(() => 0));
    const first = (...each: string[]) => {
      const s = sites(...each) as number[];
      return each.map((text, k) => [s[k], text] as const).sort((p, r) => r[0] - p[0]).map(([, text]) => text);
    };
    const [near, far, none] = sites("Zn 1.9", "Zn 2.1", "");
    expect(near! - far!).toBeCloseTo(0.2 / 0.37, 6);
    expect(none).toBeNull();
    const [two, one] = sites("Zn 1.9 Zn 1.9", "Zn 1.9");
    expect(two! - one!).toBeCloseTo(Math.log(2), 6);
    // (the metal's charge, then whether it is an alkali or alkaline earth metal, whatever the lengths; and within each kind the lengths)
    expect(first("K 2.65", "Zn 2.1")).toEqual(["Zn 2.1", "K 2.65"]);
    expect(first("Cs 3.0", "Mg 2.3", "Zn 2.4", "Fe 2.5")).toEqual(["Fe 2.5", "Zn 2.4", "Mg 2.3", "Cs 3.0"]);
    expect(first("K 2.6", "Zn 2.4", "Zn 2.0", "K 2.9")).toEqual(["Zn 2.0", "Zn 2.4", "K 2.6", "K 2.9"]);
    // (a bond far too long is an error of the file, and counts no more than one so weak)
    const [short, long, longer] = sites("Zn 1.9", "Zn 5", "Zn 9");
    expect([short! - long!, short! - longer!]).toEqual([4, 4]);
    // (an atom at two, by the one that comes first, the other's bond besides counting for nothing; two metals alike in charge and kind, each bond measured by its own single bond, and the one at both has more)
    expect(first("K 2.6 K 2.6 K 2.6", "K 2.9 Zn 2.4")).toEqual(["K 2.9 Zn 2.4", "K 2.6 K 2.6 K 2.6"]);
    expect(first("Zn 2.1 K 2.6", "Zn 2.0")).toEqual(["Zn 2.0", "Zn 2.1 K 2.6"]);
    const [zn, cu, both] = sites("Zn 2.0", "Cu 1.9", "Zn 2.0 Cu 1.9");
    expect(cu! - zn!).toBeCloseTo((0.19 - 0.15) / 0.37, 6);
    expect(first("Cu 1.9", "Zn 1.9")).toEqual(["Zn 1.9", "Cu 1.9"]);
    expect(both).toBeGreaterThan(cu!);
    // (another kind of metal is less than the lengths of a group's own bonds, where they are plain)
    const [k, fe] = sites("K 2.65", "Fe 2.0");
    expect(fe! - k!).toBeGreaterThan(0.2);
    expect(1.25 * (fe! - k!)).toBeLessThan(0.45);
    // (atoms of other kinds have sites of their own)
    expect(sitesOf([{ el: "O", x: 0, y: 0, z: 0 }, { el: "N", x: 0, y: 0, z: 0 }], [{ atom: 0, metal: { el: "K", x: 2.7, y: 0, z: 0 }, charge: 1 }, { atom: 1, metal: { el: "Zn", x: 2.1, y: 0, z: 0 }, charge: 2 }], [0, 1])).toEqual([0, 0]);
  });
});

describe("what a bond of the file to a metal is", () => {
  /** The bonds to the metal that stay and those taken away, by the atoms' numbers, and those the card says the SMILES has no electrons for. */
  const atMetal = (f: File, smiles: string) => {
    const r = ordersFromSmiles(f.atoms, f.bonds, smiles);
    const metalOf = (b: { a1: number; a2: number }) => (METALS.has(f.atoms[b.a1].el) ? b.a2 : METALS.has(f.atoms[b.a2].el) ? b.a1 : null);
    const among = (is: (order: number) => boolean) => r.bonds.flatMap((b) => (metalOf(b) != null && is(b.order) ? [metalOf(b)! + 1] : [])).sort((p, q) => p - q).join(" ");
    return { stay: among((o) => o !== NO_BOND), taken: among((o) => o === NO_BOND), against: r.against.map((x) => x.atom + 1).join(" ") };
  };

  it("H2 beside it: both its atoms' bonds stay, lent from each as an ethene's carbons lend theirs", () => {
    const f = points(["Mo 0 0 0", "H 1.85 0.41 0", "H 1.85 -0.41 0", "H 6 0 0", "H 6.75 0 0"], (a, b) => (a === "Mo" || b === "Mo" ? 2.2 : 1));
    expect(atMetal(f, "[Mo].[H][H].[H][H]")).toEqual({ stay: "2 3", taken: "", against: "" });
    expect(ordersFromSmiles(f.atoms, f.bonds, "[Mo].[H][H].[H][H]").bonds.map((b) => [b.a1, b.a2, b.order].join(" ")).sort()).toEqual(["1 0 9", "1 2 1", "2 0 9", "3 4 1"]);
  });

  it("one of a flat ring's or chain's atoms, that lie over it: bonded, whatever each has of its own", () => {
    const over = (atoms: string, r: number, z: number, el = "Mo") => points([...ring(atoms, r), `${el} 0 0 ${z}`], toMetal(2.6));
    // (tropylium's seven, however it is written; pyridine's six; cyclopentadienide's five)
    const seven = over("C C C C C C C", 1.62, 1.6);
    for (const smiles of ["[Mo].[cH+]1cccccc1", "[Mo].C1=CC=C[CH+]C=C1"]) expect(atMetal(seven, smiles), smiles).toEqual({ stay: "1 2 3 4 5 6 7", taken: "", against: "" });
    for (const smiles of ["[Mo].n1ccccc1", "[Mo].C1=CC=NC=C1"]) expect(atMetal(over("N C C C C C", 1.39, 1.8), smiles), smiles).toEqual({ stay: "1 2 3 4 5 6", taken: "", against: "" });
    expect(atMetal(over("C C C C C", 1.2, 1.95), "[Mo+].[cH-]1cccc1")).toEqual({ stay: "1 2 3 4 5", taken: "", against: "" });
    // (an allyl cation on palladium)
    expect(atMetal(points(["C -1.2 0 0", "C 0 0.7 0", "C 1.2 0 0", "Pd 0 -0.2 1.8"], toMetal(2.3)), "[Pd].[CH2+]C=C")).toEqual({ stay: "1 2 3", taken: "", against: "" });
  });

  it("a C=O side on, and carbon dioxide's: both its ends", () => {
    expect(atMetal(points(["C 0 0 0", "O 1.3 0 0", "Ni 0.6 1.8 0"], toMetal(2.1)), "[Ni].C=O")).toEqual({ stay: "1 2", taken: "", against: "" });
    // (bent on the metal, its second oxygen away from it, all in one plane)
    expect(atMetal(points(["C 0 0 0", "O 1.28 0 0", "O -0.85 -0.85 0", "Ni 0.5 1.8 0"], toMetal(2.0)), "[Ni].O=C=O")).toEqual({ stay: "1 2", taken: "", against: "" });
  });

  it("a carbon between two oxygens that hold a metal in its plane: near it, not bonded", () => {
    const acetate = points(["C -1.51 0 0", "C 0 0 0", "O 0.63 1.09 0", "O 0.63 -1.09 0", "Na 2.65 0 0"], toMetal(2.8));
    expect(atMetal(acetate, "CC(=O)[O-].[Na+]")).toEqual({ stay: "3 4", taken: "2", against: "" });
    // (formaldehyde with its hydrogens, that show its plane: sodium in it, by the oxygen; nickel over it)
    const on = (metalAt: string) => points(["C 0 0 0", "O 1.25 0 0", "H -0.55 0.94 0", "H -0.55 -0.94 0", metalAt], (a, b) => (a === "H" && METALS.has(b) ? 0 : toMetal(2.8)(a, b)));
    expect(atMetal(on("Na 1.6 2.25 0"), "[Na+].C=O")).toEqual({ stay: "2", taken: "1", against: "" });
    expect(atMetal(on("Ni 0.6 0 1.8"), "[Ni].C=O")).toEqual({ stay: "1 2", taken: "", against: "" });
  });

  it("an atom held by itself, for which the SMILES has no electrons: the bond stays, and that is given back", () => {
    // (an iron's CO as formaldehyde's formula, its cyanide as hydrogen cyanide's)
    const carbonyl = points(["Fe 0 0 0", "C 1.8 0 0", "O 2.94 0 0"], toMetal(2.1));
    expect(atMetal(carbonyl, "[Fe+2].C=O")).toEqual({ stay: "2", taken: "", against: "2" });
    expect(atMetal(carbonyl, "[Fe+2].[C-]#[O+]")).toEqual({ stay: "2", taken: "", against: "" });
    const cyanide = points(["Fe 0 0 0", "C 1.9 0 0", "N 3.06 0 0"], toMetal(2.1));
    expect(atMetal(cyanide, "[Fe+2].C#N")).toEqual({ stay: "2", taken: "", against: "2" });
    expect(atMetal(cyanide, "[Fe+2].[C-]#N")).toEqual({ stay: "2", taken: "", against: "" });
    // (a phenylpyridine on iridium as the free one, an acetylide as an acetylene: their carbon has a hydrogen there in the SMILES)
    expect(atMetal(phenylpyridine, "[Ir+3].c1ccccc1-c1ccccn1")).toEqual({ stay: "2 8", taken: "", against: "2" });
    expect(atMetal(phenylpyridine, "[Ir+3].[c-]1ccccc1-c1ccccn1")).toEqual({ stay: "2 8", taken: "", against: "" });
    const acetylide = points(["Ir 0 0 0", "C 2 0 0", "C 3.2 0 0", "C 4.65 0 0"], toMetal(2.2));
    expect(atMetal(acetylide, "[Ir+].C#CC")).toEqual({ stay: "2", taken: "", against: "2" });
    expect(atMetal(acetylide, "[Ir+].[C-]#CC")).toEqual({ stay: "2", taken: "", against: "" });
    // (a methyl at the length of no bond)
    expect(atMetal(points(["Fe 0 0 0", "C 2.6 0 0", "C 4.1 0 0"], toMetal(2.7)), "[Fe+2].CC")).toEqual({ stay: "", taken: "2", against: "" });
  });

  it("by the atom alone: a pair, an unpaired electron, an orbital that faces the metal beside another atom held", () => {
    const atom: Written = { el: "C", charge: 0, hs: 0, lends: false, own: false, open: false, line: false };
    const [o, over, inPlane] = [{ x: 0, y: 0, z: 0 }, { x: 0.3, y: 0, z: 1.9 }, { x: 1.9, y: 0.3, z: 0 }];
    const round = [{ x: -0.7, y: 1.2, z: 0 }, { x: -0.7, y: -1.2, z: 0 }];
    const at = (w: Partial<Written>, metal: typeof o, beside: boolean) => bondAt({ ...atom, ...w }, { ...o }, { el: "Fe", ...metal }, round, beside);
    expect(at({ lends: true, own: true }, inPlane, false)).toBe("lent");
    // (a C=C's: over it, or with its other end)
    expect(at({ lends: true, open: true }, inPlane, true)).toBe("lent");
    expect(at({ lends: true, open: true }, over, false)).toBe("lent");
    expect(at({ lends: true, open: true }, inPlane, false)).toBe("against");
    expect(at({ lends: true, open: true }, { x: 2.9, y: 0.3, z: 0 }, false)).toBe("lent");
    expect(at({ radical: "doublet" }, inPlane, true)).toBe("lent");
    expect(at({ open: true }, over, true)).toBe("lent");
    expect(at({ open: true }, inPlane, true)).toBe("near");
    expect(at({}, over, true)).toBe("near");
    expect(at({ open: true }, inPlane, false)).toBe("against");
    expect(at({ el: "B", charge: -1, hs: 4 }, over, false)).toBe("near");
  });
});
