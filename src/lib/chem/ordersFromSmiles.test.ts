import { describe, expect, it } from "vitest";
import { ordersFromSmiles, SmilesNotIts, type OrdersAtom, type OrdersBond, type Round } from "./ordersFromSmiles";
import { SmilesNotRead } from "./smilesWhy";
import { byLengths, placed } from "../../testing/byLengths";
import { measured } from "../../testing/timeouts";
import { disagreement } from "./lengthsOff";

/**
 * A structure written by hand, as a chemist writes it: its atoms, each with its hydrogens and charge ("NH3+", "O-"), and its bonds by
 * their places, - single, = double, # triple, > a pair the first lends the second, and : a ring's bond that is single in one of its
 * Kekulé structures and double in the other.
 */
type Written = { el: string[]; hs: number[]; charge: number[]; bonds: { a: number; b: number; kind: string }[] };

function written(atoms: string, bonds: string): Written {
  const w: Written = { el: [], hs: [], charge: [], bonds: [] };
  for (const t of atoms.split(" ")) {
    const [, el, h, n, sign, by] = /^([A-Z][a-z]?)(?:(H)(\d*))?(?:([+-])(\d*))?$/.exec(t)!;
    w.el.push(el);
    w.hs.push(h ? Number(n || 1) : 0);
    w.charge.push(sign ? Number(`${sign}${by || 1}`) : 0);
  }
  for (const t of bonds.split(" ").filter(Boolean)) {
    const [, a, kind, b] = /^(\d+)([-=#>:])(\d+)$/.exec(t)!;
    w.bonds.push({ a: Number(a), b: Number(b), kind });
  }
  return w;
}

/** The elements' covalent radii, in angstroms (B. Cordero et al., Dalton Trans. 2008, 2832-2838), and about how much shorter a bond of more than one pair is. */
const RADIUS: Record<string, number> = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, P: 1.07, S: 1.05, Cl: 1.02, Fe: 1.32, Ni: 1.24, Zn: 1.22, Pt: 1.36, Mg: 1.41 };
const SHORTER: Record<string, number> = { "-": 0, ">": 0, ":": 0.13, "=": 0.2, "#": 0.34 };

/** `w` as a file of coordinates gives it: its atoms backwards, each bond single and turned round, no charge; its hydrogens as atoms, or left out. `at`, where each of its atoms went. */
function asFile(w: Written, hydrogens: "all" | "polar" | "none"): { atoms: OrdersAtom[]; bonds: OrdersBond[]; at: number[] } {
  const el = [...w.el];
  const bonds: { a: number; b: number; d: number }[] = w.bonds.map(({ a, b, kind }) => ({ a, b, d: RADIUS[w.el[a]] + RADIUS[w.el[b]] - SHORTER[kind] }));
  w.hs.forEach((n, a) => {
    if (hydrogens === "none" || (hydrogens === "polar" && w.el[a] === "C")) return;
    for (let k = 0; k < n; k++) {
      bonds.push({ a, b: el.length, d: RADIUS[w.el[a]] + RADIUS.H });
      el.push("H");
    }
  });
  const xyz = placed(el.length, bonds);
  const last = el.length - 1;
  return {
    atoms: el.map((_, i) => ({ el: el[last - i], ...xyz[last - i] })),
    bonds: bonds.map(({ a, b }) => ({ a1: last - b, a2: last - a, order: 1 })),
    at: w.el.map((_, i) => last - i),
  };
}

/** The bonds an atom makes, its hydrogens counted, by element and charge: the textbook's numbers. */
const VALENCES: Record<string, number[]> = { C: [4], "C-1": [3], N: [3], N1: [4], "N-1": [2], O: [2], O1: [3], "O-1": [1], S: [2, 4, 6], S1: [3] };

/** What a SMILES gives the structure, against how it is written: each bond's order, each charge, and no atom with a bond too few or too many. */
function expectAsWritten(w: Written, smiles: string, hydrogens: "all" | "polar" | "none"): void {
  const file = asFile(w, hydrogens);
  const got = ordersFromSmiles(file.atoms, file.bonds, smiles);
  const where = `${smiles}, hydrogens: ${hydrogens}`;
  expect(
    w.el.map((_, i) => got.charges[file.at[i]]),
    where,
  ).toEqual(w.charge);
  expect(got.bonds.length).toBe(file.bonds.length);
  const total = [...w.hs];
  w.bonds.forEach(({ a, b, kind }, k) => {
    const { a1, a2, order } = got.bonds[k];
    expect([a1, a2].sort((p, q) => p - q), where).toEqual([file.at[a], file.at[b]].sort((p, q) => p - q));
    if (kind === ">") expect({ a1, order }, where).toEqual({ a1: file.at[a], order: 9 });
    else if (kind === ":") expect([1, 2], where).toContain(order);
    else expect(order, `${where}, bond ${a}${kind}${b}`).toBe("-=#".indexOf(kind) + 1);
    if (order <= 3) {
      total[a] += order;
      total[b] += order;
    }
  });
  // (nothing is said against a structure's own SMILES: its lengths, its hydrogens, its metals)
  expect(disagreement(got.lengths), where).toBeNull();
  expect([got.bare, got.states, got.leftOut, got.contacts, got.radicals.filter(Boolean)], where).toEqual([[], [], [], [], []]);
  // (the bonds to hydrogen, after them: single, and no charge on it)
  for (const b of got.bonds.slice(w.bonds.length)) expect(b.order).toBe(1);
  file.atoms.forEach((x, i) => x.el === "H" && expect(got.charges[i]).toBe(0));
  if (w.bonds.some((b) => b.kind === ":")) {
    w.el.forEach((el, i) => {
      const may = VALENCES[`${el}${w.charge[i] || ""}`];
      if (may) expect(may, `${where}, atom ${i}`).toContain(total[i]);
    });
  }
}

const SIX = "0:1 1:2 2:3 3:4 4:5 5:0";

/** Structures whose bonds and charges are certain, and SMILES of them. */
const KNOWN: [string, string, string, string[]][] = [
  // aromatic rings
  ["benzene", "CH CH CH CH CH CH", SIX, ["c1ccccc1", "C1=CC=CC=C1"]],
  ["naphthalene", "CH CH CH CH C CH CH CH CH C", "0:1 1:2 2:3 3:4 4:5 5:6 6:7 7:8 8:9 9:0 4:9", ["c1ccc2ccccc2c1", "C1=CC=C2C=CC=CC2=C1"]],
  ["azulene", "CH CH CH C CH CH CH CH CH C", "0:1 1:2 2:3 3:4 4:5 5:6 6:7 7:8 8:9 9:0 3-9", ["c1cc2cccccc-2c1"]],
  ["pyridine", "CH CH N CH CH CH", SIX, ["c1ccncc1"]],
  ["pyrrole", "NH CH CH CH CH", "0-1 1=2 2-3 3=4 4-0", ["c1cc[nH]c1", "C1=CNC=C1"]],
  ["furan", "O CH CH CH CH", "0-1 1=2 2-3 3=4 4-0", ["c1ccoc1"]],
  ["4-methylimidazole, by its lengths where its hydrogens are left out", "NH CH N C CH CH3", "0-1 1=2 2-3 3=4 4-0 3-5", ["Cc1c[nH]cn1"]],
  ["5-methylimidazole, its tautomer", "N CH NH C CH CH3", "0=1 1-2 2-3 3=4 4-0 3-5", ["Cc1cnc[nH]1"]],
  ["2-pyridone", "NH C O CH CH CH CH", "0-1 1=2 1-3 3=4 4-5 5=6 6-0", ["O=c1cccc[nH]1", "O=C1NC=CC=C1"]],
  ["caffeine", "CH3 N CH N C C N CH3 C O N CH3 C O", "0-1 1-2 2=3 3-4 4=5 5-1 5-12 12=13 12-10 10-11 10-8 8=9 8-6 6-7 6-4", ["Cn1cnc2c1c(=O)n(C)c(=O)n2C", "CN1C=NC2=C1C(=O)N(C)C(=O)N2C"]],
  // amides, acids, ureas
  ["acetamide", "CH3 C O NH2", "0-1 1=2 1-3", ["CC(=O)N", "CC(N)=O"]],
  ["N-methylacetamide", "CH3 C O NH CH3", "0-1 1=2 1-3 3-4", ["CNC(C)=O"]],
  ["acetic acid", "CH3 C O OH", "0-1 1=2 1-3", ["CC(=O)O", "OC(C)=O"]],
  ["methyl acetate", "CH3 C O O CH3", "0-1 1=2 1-3 3-4", ["COC(C)=O"]],
  ["urea", "NH2 C O NH2", "0-1 1=2 1-3", ["NC(=O)N"]],
  // nitro groups, sulfones, phosphates: however they are written
  ["nitromethane", "CH3 N+ O O-", "0-1 1=2 1-3", ["C[N+](=O)[O-]", "CN(=O)=O", "[O-][N+](C)=O"]],
  ["nitrobenzene", "CH CH CH CH CH C N+ O O-", `${SIX} 5-6 6=7 6-8`, ["O=[N+]([O-])c1ccccc1", "O=N(=O)c1ccccc1"]],
  ["dimethyl sulfone", "CH3 S O O CH3", "0-1 1=2 1=3 1-4", ["CS(=O)(=O)C"]],
  ["dimethyl sulfoxide", "CH3 S O CH3", "0-1 1=2 1-3", ["CS(C)=O"]],
  ["methanesulfonamide", "CH3 S O O NH2", "0-1 1=2 1=3 1-4", ["CS(N)(=O)=O"]],
  ["methanesulfonate", "CH3 S O O O-", "0-1 1=2 1=3 1-4", ["CS(=O)(=O)[O-]"]],
  ["methyl phosphate", "CH3 O P O OH O-", "0-1 1-2 2=3 2-4 2-5", ["COP(=O)(O)[O-]"]],
  // zwitterions
  ["glycine as its zwitterion", "NH3+ CH2 C O O-", "0-1 1-2 2=3 2-4", ["[NH3+]CC(=O)[O-]"]],
  ["betaine", "CH3 N+ CH3 CH3 CH2 C O O-", "0-1 1-2 1-3 1-4 4-5 5=6 5-7", ["C[N+](C)(C)CC(=O)[O-]"]],
  ["taurine", "NH3+ CH2 CH2 S O O O-", "0-1 1-2 2-3 3=4 3=5 3-6", ["[NH3+]CCS(=O)(=O)[O-]"]],
  ["trimethylamine oxide", "CH3 N+ CH3 CH3 O-", "0-1 1-2 1-3 1-4", ["C[N+](C)(C)[O-]"]],
  // charged heterocycles and cations
  ["N-methylpyridinium", "CH CH N+ CH CH CH CH3", `${SIX} 2-6`, ["C[n+]1ccccc1"]],
  ["pyridine N-oxide", "CH CH N+ CH CH CH O-", `${SIX} 2-6`, ["[O-][n+]1ccccc1"]],
  ["1,3-dimethylimidazolium, its charge at the shorter C-N", "CH3 N+ CH N CH3 CH CH", "0-1 1=2 2-3 3-4 3-5 5=6 6-1", ["Cn1cc[n+](C)c1"]],
  ["3-methylthiazolium", "S CH N+ CH CH CH3", "0-1 1=2 2-3 3=4 4-0 2-5", ["C[n+]1ccsc1"]],
  ["guanidinium", "NH2 C NH2+ NH2", "0-1 1=2 1-3", ["NC(=[NH2+])N"]],
  // triple bonds, and doubles side by side
  ["acetonitrile", "CH3 C N", "0-1 1#2", ["CC#N"]],
  ["propyne", "CH3 C CH", "0-1 1#2", ["CC#C"]],
  ["methyl isocyanide", "CH3 N+ C-", "0-1 1#2", ["C[N+]#[C-]"]],
  ["methyl azide", "CH3 N N+ N-", "0-1 1=2 2=3", ["CN=[N+]=[N-]"]],
  ["phenyl isocyanate", "CH CH CH CH CH C N C O", `${SIX} 5-6 6=7 7=8`, ["O=C=Nc1ccccc1"]],
  ["butadiene", "CH2 CH CH CH2", "0=1 1-2 2=3", ["C=CC=C"]],
  ["benzoquinone", "O C CH CH C O CH CH", "0=1 1-2 2=3 3-4 4=5 4-6 6=7 7-1", ["O=C1C=CC(=O)C=C1"]],
  // macrocycles and cages
  ["18-crown-6", Array(6).fill("O CH2 CH2").join(" "), Array.from({ length: 18 }, (_, k) => `${k}-${(k + 1) % 18}`).join(" "), ["C1COCCOCCOCCOCCOCCO1"]],
  [
    "cyclo(hexaglycine)",
    Array(6).fill("NH CH2 C O").join(" "),
    Array.from({ length: 6 }, (_, k) => `${4 * k}-${4 * k + 1} ${4 * k + 1}-${4 * k + 2} ${4 * k + 2}=${4 * k + 3} ${4 * k + 2}-${(4 * k + 4) % 24}`).join(" "),
    ["O=C1CNC(=O)CNC(=O)CNC(=O)CNC(=O)CNC(=O)CN1"],
  ],
  ["cubane", Array(8).fill("CH").join(" "), "0-1 1-2 2-3 3-0 4-5 5-6 6-7 7-4 0-4 1-5 2-6 3-7", ["C12C3C4C1C5C2C3C45"]],
  // several molecules in one
  ["acetic acid beside acetate", "CH3 C O OH CH3 C O O-", "0-1 1=2 1-3 4-5 5=6 5-7", ["CC(=O)O.CC(=O)[O-]", "CC(=O)[O-].CC(=O)O"]],
  ["pyridinium chloride", "CH CH NH+ CH CH CH Cl-", SIX, ["c1cc[nH+]cc1.[Cl-]"]],
  ["three waters", "OH2 OH2 OH2", "", ["O.O.O"]],
  ["tetramethylammonium tetrafluoroborate", "B- F F F F N+ CH3 CH3 CH3 CH3", "0-1 0-2 0-3 0-4 5-6 5-7 5-8 5-9", ["F[B-](F)(F)F.C[N+](C)(C)C"]],
  // bonds to a metal
  ["cisplatin, its ammonias lending their pairs", "NH3 NH3 Pt Cl Cl", "0>2 1>2 2-3 2-4", ["N->[Pt](<-N)(Cl)Cl"]],
  ["dimethylzinc", "CH3 Zn CH3", "0-1 1-2", ["C[Zn]C"]],
];

/** Those where, its hydrogens left out, nothing says which of two alike atoms is which. */
const BY_HYDROGENS_ALONE = new Set(["acetic acid beside acetate"]);

describe("a molecule in 3D's bond orders, from a SMILES of it", () => {
  for (const [name, atoms, bonds, smiles] of KNOWN)
    it(name, () => {
      const w = written(atoms, bonds);
      for (const s of smiles) for (const hydrogens of BY_HYDROGENS_ALONE.has(name) ? (["all"] as const) : (["all", "none"] as const)) expectAsWritten(w, s, hydrogens);
    });
});

describe("which of two alike atoms is which", () => {
  /** An acid as a file gives it: C, C, O, O, the two C-O of these lengths, and a hydrogen on one of them where `h` says - and on the methyl, unless `polar`. */
  const acid = (first: number, second: number, h?: 2 | 3, polar = false): [OrdersAtom[], OrdersBond[]] => {
    const atoms: OrdersAtom[] = [
      { el: "C", x: -1.5, y: 0, z: 0 },
      { el: "C", x: 0, y: 0, z: 0 },
      { el: "O", x: first / 2, y: (first * Math.sqrt(3)) / 2, z: 0 },
      { el: "O", x: second / 2, y: (-second * Math.sqrt(3)) / 2, z: 0 },
    ];
    const bonds: OrdersBond[] = [[0, 1], [1, 2], [1, 3]].map(([a1, a2]) => ({ a1, a2, order: 1 }));
    if (h) {
      atoms.push({ ...atoms[h], el: "H", x: atoms[h].x + 0.97 });
      bonds.push({ a1: h, a2: 4, order: 1 });
      // (the methyl's, as it has its hydrogens)
      for (let k = 0; k < (polar ? 0 : 3); k++) {
        atoms.push({ el: "H", x: -1.9, y: Math.cos(k * 2.1), z: Math.sin(k * 2.1) });
        bonds.push({ a1: 0, a2: 5 + k, order: 1 });
      }
    }
    return [atoms, bonds];
  };
  const orders = ([atoms, bonds]: [OrdersAtom[], OrdersBond[]], smiles: string) => ordersFromSmiles(atoms, bonds, smiles).bonds.slice(1, 3).map((b) => b.order);

  it("the shorter C-O is the C=O, however the SMILES is written", () => {
    for (const smiles of ["CC(=O)O", "CC(O)=O", "OC(C)=O", "CC([O-])=O"]) {
      expect(orders(acid(1.21, 1.34), smiles)).toEqual([2, 1]);
      expect(orders(acid(1.34, 1.21), smiles)).toEqual([1, 2]);
    }
    expect(ordersFromSmiles(...acid(1.23, 1.3), "CC(=O)[O-]").charges).toEqual([0, 0, 0, -1]);
  });

  it("the oxygen that has the hydrogen is the OH, whatever the lengths say", () => {
    expect(orders(acid(1.21, 1.34, 2), "CC(=O)O")).toEqual([1, 2]);
    expect(orders(acid(1.21, 1.34, 3), "CC(=O)O")).toEqual([2, 1]);
    // (and in a file that leaves out the hydrogens on carbon)
    expect(orders(acid(1.21, 1.34, 2, true), "CC(=O)O")).toEqual([1, 2]);
    expect(orders(acid(1.21, 1.34, 3, true), "CC(=O)O")).toEqual([2, 1]);
  });

  it("a ring's lengths, uneven as a structure of low resolution has them, do not turn the ring's substituents round", () => {
    // (3-(hydroxymethyl)benzaldehyde: the ring's bonds 1.36 and 1.43 in turn, one way and the other)
    const el = ["C", "C", "C", "C", "C", "C", "C", "O", "C", "O"];
    for (const phase of [0, 1]) {
      const lengths = [0, 1, 2, 3, 4, 5].map((k) => ({ a: k, b: (k + 1) % 6, d: k % 2 === phase ? 1.36 : 1.43 }));
      lengths.push({ a: 1, b: 6, d: 1.47 }, { a: 6, b: 7, d: 1.22 }, { a: 5, b: 8, d: 1.51 }, { a: 8, b: 9, d: 1.42 });
      const atoms = placed(10, lengths).map((at, i) => ({ el: el[i], ...at }));
      const got = ordersFromSmiles(atoms, lengths.map(({ a, b }) => ({ a1: a, a2: b })), "O=Cc1cccc(CO)c1");
      expect(got.bonds.slice(6).map((b) => b.order), `phase ${phase}`).toEqual([1, 2, 1, 1]);
    }
  });

  it("the same each time, where the lengths are alike", () => {
    const [a, b] = [orders(acid(1.26, 1.26), "CC(=O)[O-]"), orders(acid(1.26, 1.26), "CC(=O)[O-]")];
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([1, 2]);
  });
});

describe("bonds to a metal", () => {
  it("written as ions apart: the ligand's atoms lend their pairs to the ion the molecule has bonded to them", () => {
    // (magnesium porphine: two of its nitrogens [N-], each lending as the others do)
    const ring = "0-4 4=5 5-6 6=7 7-0 7-8 8=9 9-1 1=12 9-10 10=11 11-12 12-13 13=14 14-2 14-15 15=16 16-17 17=2 17-18 18=19 19-3 3=22 19-20 20=21 21-22 22-23 23=4";
    const w = written(`N- N N- N C CH CH C CH C CH CH C CH C CH CH C CH C CH CH C CH Mg+2`, `${ring.replace(/[-=]/g, ":")} 0>24 1>24 2>24 3>24`);
    const file = asFile(w, "none");
    const got = ordersFromSmiles(file.atoms, file.bonds, "C1=CC2=CC3=CC=C([N-]3)C=C4C=CC(=N4)C=C5C=CC(=CC1=N2)[N-]5.[Mg+2]", "the ligand");
    const metal = file.at[24];
    const its = got.bonds.filter((b) => b.a2 === metal || b.a1 === metal);
    expect(its.map((b) => b.order)).toEqual([9, 9, 9, 9]);
    expect(its.every((b) => b.a2 === metal && file.atoms[b.a1].el === "N")).toBe(true);
    expect(got.charges[metal]).toBe(2);
    // (two nitrogens charged, across the ring; the whole neutral, and every carbon with its four)
    const charged = [0, 1, 2, 3].filter((i) => got.charges[file.at[i]] === -1);
    expect(charged.length).toBe(2);
    expect((charged[1] - charged[0]) % 2).toBe(0);
    expect(got.charges.reduce((p, q) => p + q, 0)).toBe(0);
    file.atoms.forEach((a, i) => {
      if (a.el !== "C") return;
      const h = w.hs[file.at.indexOf(i)];
      expect(got.bonds.reduce((n, b) => n + (b.a1 === i || b.a2 === i ? b.order : 0), h)).toBe(4);
    });
  });

  it("an ion that no atom is bonded to is an ion", () => {
    const w = written("CH3 C O O- Mg+2", "0-1 1=2 1-3");
    const file = asFile(w, "none");
    const got = ordersFromSmiles(file.atoms, file.bonds, "CC(=O)[O-].[Mg+2]");
    expect(got.charges[file.at[4]]).toBe(2);
    expect(got.bonds.map((b) => b.order)).toEqual([1, 2, 1]);
  });

  it("like metals of different charges, written as ions apart: by the anions bonded to each, and else the first in the molecule, whatever the order of the text", () => {
    const charges = (atoms: string, bonds: string, smiles: string) => {
      const f = byLengths(atoms, bonds);
      const r = ordersFromSmiles(f.atoms, f.bonds, smiles);
      return { charges: r.charges.join(" "), told: r.states.every((x) => x.byAnions) };
    };
    for (const smiles of ["[Fe+2].[Fe+3].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-]", "[Fe+3].[Fe+2].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-]", "[Cl-].[Cl-].[Fe+3].[Cl-].[Fe+2].[Cl-].[Cl-]"]) {
      // (FeCl2 and FeCl3 side by side, either first; one chloride between two irons of two chlorides each; two bare ions)
      expect(charges("Fe Cl Cl Fe Cl Cl Cl", "1-2:2.2 1-3:2.2 4-5:2.2 4-6:2.2 4-7:2.2", smiles), smiles).toEqual({ charges: "2 -1 -1 3 -1 -1 -1", told: true });
      expect(charges("Fe Cl Cl Cl Fe Cl Cl", "1-2:2.2 1-3:2.2 1-4:2.2 5-6:2.2 5-7:2.2", smiles), smiles).toEqual({ charges: "3 -1 -1 -1 2 -1 -1", told: true });
      expect(charges("Fe Cl Cl Cl Fe Cl Cl", "1-2:2.2 1-3:2.2 1-4:2.4 4-5:2.4 5-6:2.2 5-7:2.2", smiles), smiles).toEqual({ charges: "3 -1 -1 -1 2 -1 -1", told: false });
      expect(charges("Cl Cl Fe Fe Cl Cl Cl", "", smiles), smiles).toEqual({ charges: "-1 -1 3 2 -1 -1 -1", told: false });
    }
    // (an acetate on one, two on the other, each by its two oxygens: one anion, two; alike charges, nothing to tell)
    const acetate = (n: number, to: number) => `${n}-${n + 1}:1.51 ${n + 1}-${n + 2}:1.26 ${n + 1}-${n + 3}:1.26 ${n + 2}-${to}:2.0 ${n + 3}-${to}:2.0`;
    const three = ["Cu Cu C C O O C C O O C C O O", [acetate(3, 1), acetate(7, 2), acetate(11, 2)].join(" ")] as const;
    expect(charges(...three, "[Cu+2].[Cu+].CC(=O)[O-].CC(=O)[O-].CC(=O)[O-]")).toMatchObject({ charges: expect.stringMatching(/^1 2 /), told: true });
    expect(charges(...three, "[Cu+].[Cu+2].CC(=O)[O-].CC(=O)[O-].CC(=O)[O-]")).toMatchObject({ charges: expect.stringMatching(/^1 2 /), told: true });
    expect(charges(...three, "[Cu+2].[Cu+2].CC(=O)[O-].CC(=O)[O-].CC(=O)[O-]").told).toBe(true);
    // (CuCl2 beside [Cu2Cl3]-, its three chlorides shared by its two: two whole anions against three halves)
    for (const smiles of ["[Cu+].[Cu+].[Cu+2].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-]", "[Cu+2].[Cu+].[Cu+].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-]"])
      expect(charges("Cu Cu Cu Cl Cl Cl Cl Cl", "1-4:2.3 1-5:2.3 1-6:2.3 2-4:2.3 2-5:2.3 2-6:2.3 3-7:2.2 3-8:2.2", smiles), smiles).toEqual({ charges: "1 1 2 -1 -1 -1 -1 -1", told: true });
    // (two chlorides against one and nitromethane, whose O- is no anion; three against two and nitromethane)
    for (const smiles of ["[Cu+2].[Cu+].[Cl-].[Cl-].[Cl-].C[N+](=O)[O-]", "[Cu+].[Cu+2].[Cl-].[Cl-].[Cl-].C[N+](=O)[O-]"])
      expect(charges("Cu Cl O N O C Cu Cl Cl", "1-2:2.2 1-3:2.0 3-4:1.24 4-5:1.22 4-6:1.49 7-8:2.2 7-9:2.2", smiles), smiles).toEqual({ charges: "1 -1 -1 1 0 0 2 -1 -1", told: true });
    // (FeCl3 beside two FeCl2, which have as many: the two are alike, and nothing is to tell)
    expect(charges("Fe Cl Cl Fe Cl Cl Cl Fe Cl Cl", "1-2:2.2 1-3:2.2 4-5:2.2 4-6:2.2 4-7:2.2 8-9:2.2 8-10:2.2", "[Fe+2].[Fe+2].[Fe+3].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-].[Cl-]")).toEqual({ charges: "2 -1 -1 3 -1 -1 -1 2 -1 -1", told: true });
  });

  it("what an atom near a metal lends it: a lone pair, a double bond's between carbons; one with neither is not bonded", () => {
    const bonds = (atoms: string, given: string, smiles: string) => {
      const f = byLengths(atoms, given);
      const r = ordersFromSmiles(f.atoms, f.bonds, smiles);
      return { orders: r.bonds.map((b) => `${b.a1 + 1}-${b.a2 + 1}:${b.order}`).join(" "), out: r.leftOut.map((x) => `${x.atom + 1} of ${x.metal + 1}`) };
    };
    // (sodium borohydride by its boron; ethene on platinum; a cyclopentadienide's five carbons; an N-heterocyclic carbene; methyllithium; carbon monoxide)
    expect(bonds("Na B H H H H", "1-2:2.6 2-3:1.2 2-4:1.2 2-5:1.2 2-6:1.2", "[Na+].[BH4-]")).toEqual({ orders: "1-2:0 2-3:1 2-4:1 2-5:1 2-6:1", out: ["2 of 1"] });
    expect(bonds("Pt C C", "1-2:2.1 1-3:2.1 2-3:1.40", "[Pt].C=C")).toEqual({ orders: "2-1:9 3-1:9 2-3:2", out: [] });
    expect(bonds("Tl C C C C C", "1-2:2.7 1-3:2.7 1-4:2.7 1-5:2.7 1-6:2.7 2-3:1.41 3-4:1.41 4-5:1.41 5-6:1.41 6-2:1.41", "[Tl+].c1ccc[cH-]1").orders).toMatch(/^2-1:9 3-1:9 4-1:9 5-1:9 6-1:9 /);
    const carbene = byLengths("Ag C N C C N C C", "1-2:2.1 2-3:1.36 3-4:1.39 4-5:1.34 5-6:1.39 6-2:1.36 3-7:1.46 6-8:1.46");
    const silver = ordersFromSmiles(carbene.atoms, carbene.bonds, "[Ag+].[C]1N(C)C=CN1C");
    expect([silver.bonds[0], silver.radicals.filter(Boolean)]).toEqual([{ a1: 1, a2: 0, order: 9 }, []]);
    expect(bonds("Li C", "1-2:2.1", "[Li+].[CH3-]")).toEqual({ orders: "2-1:9", out: [] });
    expect(bonds("Ni C O", "1-2:1.8 2-3:1.14", "[Ni].[C-]#[O+]")).toEqual({ orders: "2-1:9 2-3:3", out: [] });
  });

  it("an unpaired electron on an atom at a metal: shared with it, in a single bond to the nearest; a pair is lent to each", () => {
    const at = (atoms: string, given: string, smiles: string) => {
      const f = byLengths(atoms, given);
      const r = ordersFromSmiles(f.atoms, f.bonds, smiles);
      return { orders: r.bonds.map((b) => `${b.a1 + 1}-${b.a2 + 1}:${b.order}`).join(" "), radicals: r.radicals.flatMap((x, i) => (x ? [i + 1] : [])), shared: r.shared.map((x) => `${x.atom + 1} with ${x.metal + 1}`) };
    };
    // (a methyl on lithium, and one across two aluminiums, nearer the second; as an anion)
    expect(at("Li C", "1-2:2.1", "[Li].[CH3]")).toEqual({ orders: "1-2:1", radicals: [], shared: ["2 with 1"] });
    expect(at("Al C Al", "1-2:2.15 2-3:1.95", "[Al].[Al].[CH3]")).toEqual({ orders: "2-1:9 2-3:1", radicals: [], shared: ["2 with 3"] });
    expect(at("Al C Al", "1-2:2.15 2-3:1.95", "[Al+3].[Al+3].[CH3-]")).toEqual({ orders: "2-1:9 2-3:9", radicals: [], shared: [] });
    // (an electron on an atom at no metal stays unpaired: an ethyl anion's other carbon)
    expect(at("Li C C", "1-2:2.1 2-3:1.50", "[Li+].[CH2-][CH2]")).toEqual({ orders: "2-1:9 2-3:1", radicals: [3], shared: [] });
  });

  it("a bond to a metal in the SMILES that the molecule has not is refused", () => {
    const file = asFile(written("CH3 Zn CH3", "0-1"), "none");
    expect(() => ordersFromSmiles(file.atoms, file.bonds, "C[Zn]C")).toThrow(/joined in another way - by 2 bonds, the molecule's by 1/);
  });
});

describe("a molecule with its hydrogens, or some of them", () => {
  const imidazole = written("NH CH N CH CH", "0-1 1=2 2-3 3=4 4-0");

  it("without those on carbon: taken, and which nitrogen has the hydrogen is as the file has it", () => {
    for (const [atoms, bonds, smiles] of [
      ["NH CH N CH CH", "0-1 1=2 2-3 3=4 4-0", "c1c[nH]cn1"],
      ["CH3 C O OH", "0-1 1=2 1-3", "CC(=O)O"],
      ["NH3+ CH2 C O O-", "0-1 1-2 2=3 2-4", "[NH3+]CC(=O)[O-]"],
      ["NH2 C O NH2", "0-1 1=2 1-3", "NC(N)=O"],
    ])
      expectAsWritten(written(atoms, bonds), smiles, "polar");
  });

  it("hydrogens as atoms in the SMILES are the same hydrogens", () => {
    expectAsWritten(imidazole, "[H]c1c([H])n([H])c([H])n1", "all");
    expectAsWritten(imidazole, "[H]c1c([H])n([H])c([H])n1", "none");
    expectAsWritten(written("OH2", ""), "[2H]O[2H]", "all");
  });

  it("a molecule of hydrogen, a proton and a hydride keep theirs", () => {
    const two = [0, 0.74].map((x) => ({ el: "H", x, y: 0, z: 0 }));
    expect(ordersFromSmiles(two, [{ a1: 0, a2: 1 }], "[H][H]")).toMatchObject({ bonds: [{ a1: 0, a2: 1, order: 1 }], charges: [0, 0], unclear: [], bare: [], lengths: { off: [] } });
    expect(ordersFromSmiles([two[0]], [], "[H+]").charges).toEqual([1]);
  });

  it("other hydrogens than the SMILES's: refused, naming the atom and where it is written", () => {
    const acid = asFile(written("CH3 C O OH", "0-1 1=2 1-3"), "all");
    const acetate = asFile(written("CH3 C O O-", "0-1 1=2 1-3"), "all");
    const refused = (file: ReturnType<typeof asFile>, smiles: string): SmilesNotIts => {
      try {
        ordersFromSmiles(file.atoms, file.bonds, smiles, "the ligand");
      } catch (e) {
        expect(e).toBeInstanceOf(SmilesNotIts);
        return e as SmilesNotIts;
      }
      throw new Error(`${smiles} was taken`);
    };
    // (the acid's SMILES for the acetate, and the other way round)
    expect(refused(acetate, "CC(=O)O").message).toBe("the SMILES has other hydrogens than the ligand: its 4th atom, O, has 1 H in the SMILES and no H in the ligand. Write the SMILES protonated as the ligand is, with its charges");
    expect(refused(acetate, "CC(=O)O")).toMatchObject({ at: 6, length: 1 });
    expect(refused(acid, "CC(=O)[O-]").message).toMatch(/its 4th atom, O, has no H in the SMILES and 1 H in the ligand/);
    expect(refused(acid, "CC(=O)[O-]")).toMatchObject({ at: 6, length: 4 });
    // (the other tautomer; an alkane for an alkene)
    expect(refused(asFile(written("CH3 C OH CH2", "0-1 1-2 1=3"), "all"), "CC(=O)C").message).toMatch(/its 3rd atom, O, has no H in the SMILES and 1 H/);
    expect(refused(asFile(written("CH3 CH CH2", "0-1 1=2"), "all"), "CCC").message).toMatch(/atom, C, has 2 H in the SMILES and 1 H in the ligand/);
    // (with polar hydrogens alone, a missing one on nitrogen is missed as well)
    expect(refused(asFile(written("CH3 NH2", "0-1"), "polar"), "C[NH3+]").message).toMatch(/its 2nd atom, N, has 3 H in the SMILES and 2 H/);
    // (and an atom with none, in such a file, has the hydrogens the SMILES says)
    const alcohol = asFile(written("NH3+ CH2 CH2 OH", "0-1 1-2 2-3"), "polar");
    const oxygen = alcohol.at[3];
    const gone = alcohol.bonds.flatMap((b) => (b.a1 === oxygen && alcohol.atoms[b.a2].el === "H" ? [b.a2] : b.a2 === oxygen && alcohol.atoms[b.a1].el === "H" ? [b.a1] : []))[0];
    const kept = alcohol.atoms.map((_, i) => i).filter((i) => i !== gone);
    const bonds = alcohol.bonds.filter((b) => b.a1 !== gone && b.a2 !== gone).map((b) => ({ ...b, a1: kept.indexOf(b.a1), a2: kept.indexOf(b.a2) }));
    expect(ordersFromSmiles(kept.map((i) => alcohol.atoms[i]), bonds, "[NH3+]CCO").charges.reduce((p, q) => p + q, 0)).toBe(1);
  });
});

/** `file` without the atoms `goes` says, its bonds to them gone too. */
function without<T extends { atoms: OrdersAtom[]; bonds: OrdersBond[] }>(file: T, goes: (i: number) => boolean): { atoms: OrdersAtom[]; bonds: OrdersBond[]; kept: number[] } {
  const kept = file.atoms.map((_, i) => i).filter((i) => !goes(i));
  return { atoms: kept.map((i) => file.atoms[i]), bonds: file.bonds.filter((b) => !goes(b.a1) && !goes(b.a2)).map((b) => ({ ...b, a1: kept.indexOf(b.a1), a2: kept.indexOf(b.a2) })), kept };
}

describe("a molecule with a part of its hydrogens", () => {
  /** What one atom of `file` is bonded to: its hydrogens. */
  const hydrogensOf = (file: { atoms: OrdersAtom[]; bonds: OrdersBond[] }, i: number) => file.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])).filter((k) => file.atoms[k].el === "H");
  /** As one of an entry's, bonded to nothing outside it: its atoms called by element and place, from 1. */
  const entry = (file: { atoms: OrdersAtom[] }, out: Round["out"] = []): Round => ({ out, name: (k) => `${file.atoms[k].el}${k + 1}` });
  const why = (run: () => unknown): string => {
    try {
      run();
    } catch (e) {
      expect(e).toBeInstanceOf(SmilesNotIts);
      return (e as Error).message;
    }
    throw new Error("it was taken");
  };
  // (4-methylcyclohexanol, and 3-aminopropanal)
  const cyclohexanol = asFile(written("CH2 CH2 CH CH2 CH2 CH CH3 OH", `${SIX.replace(/:/g, "-")} 2-6 5-7`), "all");
  const aminopropanal = asFile(written("NH2 CH2 CH2 CH O", "0-1 1-2 2-3 3=4"), "all");

  it("one hydrogen alone, on a carbon, on the oxygen, or any of them: the SMILES's word for the others", () => {
    cyclohexanol.atoms.forEach((a, only) => {
      if (a.el !== "H") return;
      const one = without(cyclohexanol, (i) => i !== only && cyclohexanol.atoms[i].el === "H");
      for (const round of [undefined, entry(one)]) {
        const got = ordersFromSmiles(one.atoms, one.bonds, "CC1CCC(O)CC1", "the ligand", round);
        expect(got.charges.every((q) => q === 0)).toBe(true);
        expect(got.bonds.every((b) => b.order === 1)).toBe(true);
      }
    });
  });

  it("one that the entry lacks: taken for a ligand; a molecule by itself is held to what it has - a carbanion's, a radical's", () => {
    const carbon = aminopropanal.at[1];
    const less = (n: number) => {
      const gone = hydrogensOf(aminopropanal, carbon).slice(0, n);
      return without(aminopropanal, (i) => gone.includes(i));
    };
    const smiles = "NCCC=O";
    expect(ordersFromSmiles(less(1).atoms, less(1).bonds, smiles, "the ligand", entry(less(1))).bonds.filter((b) => b.order === 2)).toHaveLength(1);
    expect(why(() => ordersFromSmiles(less(1).atoms, less(1).bonds, smiles))).toMatch(/its 2nd atom, C, has 2 H in the SMILES and 1 H in the molecule/);
    expect(ordersFromSmiles(less(2).atoms, less(2).bonds, smiles).bonds.filter((b) => b.order === 2)).toHaveLength(1);
  });

  it("one that is not the SMILES's: refused by its name and its carbon's", () => {
    // (one hydrogen, on the carbon that the SMILES gives the C=O)
    const carbon = cyclohexanol.at[5];
    const [only] = hydrogensOf(cyclohexanol, carbon);
    const one = without(cyclohexanol, (i) => i !== only && cyclohexanol.atoms[i].el === "H");
    const [c, h] = [one.kept.indexOf(carbon) + 1, one.kept.indexOf(only) + 1];
    expect(why(() => ordersFromSmiles(one.atoms, one.bonds, "CC1CCC(=O)CC1", "the ligand", entry(one)))).toBe(`the ligand has 1 H on its C${c} (H${h}), and the SMILES no H there, on its 5th atom, C. Write the SMILES with the hydrogens the ligand has`);
    // (a molecule by itself has no names)
    expect(why(() => ordersFromSmiles(one.atoms, one.bonds, "CC1CCC(=O)CC1"))).toMatch(/its 5th atom, C, has no H in the SMILES and 1 H in the molecule/);
  });

  it("a nitrogen that has its hydrogens is protonated as they say, whatever the carbons lack", () => {
    const bare = without(aminopropanal, (i) => aminopropanal.atoms[i].el === "H" && !hydrogensOf(aminopropanal, aminopropanal.at[0]).includes(i) && !hydrogensOf(aminopropanal, aminopropanal.at[1]).slice(1).includes(i));
    expect(bare.atoms.filter((a) => a.el === "H")).toHaveLength(3);
    expect(ordersFromSmiles(bare.atoms, bare.bonds, "NCCC=O", "the ligand", entry(bare)).charges.every((q) => q === 0)).toBe(true);
    expect(why(() => ordersFromSmiles(bare.atoms, bare.bonds, "[NH3+]CCC=O", "the ligand", entry(bare)))).toMatch(/its 1st atom, N, has 3 H in the SMILES and 2 H in the ligand/);
    // (and one hydrogen that the SMILES has not, on another atom: that one is named first)
    const more = without(aminopropanal, (i) => aminopropanal.atoms[i].el === "H" && !hydrogensOf(aminopropanal, aminopropanal.at[0]).includes(i) && !hydrogensOf(aminopropanal, aminopropanal.at[3]).includes(i));
    expect(why(() => ordersFromSmiles(more.atoms, more.bonds, "[NH3+]CC[C]=O", "the ligand", entry(more)))).toMatch(/^the ligand has 1 H on its C\d+ \(H\d+\), and the SMILES no H there, on its 4th atom, C\./);
    // (one with none of its own, in a molecule that has one elsewhere: the SMILES's word, its charge too)
    const amine = asFile(written("CH3 NH+ CH3 CH3", "0-1 1-2 1-3"), "all");
    const [only] = hydrogensOf(amine, amine.at[0]);
    const one = without(amine, (i) => i !== only && amine.atoms[i].el === "H");
    expect(ordersFromSmiles(one.atoms, one.bonds, "C[NH+](C)C", "the ligand", entry(one)).charges[one.kept.indexOf(amine.at[1])]).toBe(1);
    // (one of its two left out: the SMILES's word)
    const half = without(bare, (i) => i === hydrogensOf(bare, bare.kept.indexOf(aminopropanal.at[0]))[0]);
    expect(ordersFromSmiles(half.atoms, half.bonds, "NCCC=O", "the ligand", entry(half)).charges.every((q) => q === 0)).toBe(true);
  });

  it("a whole one is not taken for a part: benzene is not cyclohexane, nor propene propane", () => {
    const flat = (n: number, r: number, el: string) => Array.from({ length: n }, (_, k) => ({ el, x: r * Math.cos((2 * Math.PI * k) / n), y: r * Math.sin((2 * Math.PI * k) / n), z: 0 }));
    const benzene = { atoms: [...flat(6, 1.39, "C"), ...flat(6, 2.48, "H")], bonds: [0, 1, 2, 3, 4, 5].flatMap((k) => [{ a1: k, a2: (k + 1) % 6 }, { a1: k, a2: k + 6 }]) };
    expect(ordersFromSmiles(benzene.atoms, benzene.bonds, "c1ccccc1", "the ligand", entry(benzene)).bonds.filter((b) => b.order === 2)).toHaveLength(3);
    expect(why(() => ordersFromSmiles(benzene.atoms, benzene.bonds, "C1CCCCC1", "the ligand", entry(benzene)))).toMatch(/its 1st atom, C, has 2 H in the SMILES and 1 H in the ligand/);
  });

  it("nor a whole one that lacks a proton alone: an acetate is not acetic acid, bonded to a residue or not", () => {
    const acetate = asFile(written("CH3 C O O-", "0-1 1=2 1-3"), "all");
    const refusal = /its 4th atom, O, has 1 H in the SMILES and no H in the ligand/;
    expect(why(() => ordersFromSmiles(acetate.atoms, acetate.bonds, "CC(=O)O", "the ligand", entry(acetate)))).toMatch(refusal);
    // (by its CH3, one of whose hydrogens that bond is in place of)
    const [gone] = hydrogensOf(acetate, acetate.at[0]);
    const held = without(acetate, (i) => i === gone);
    const round = entry(held, [{ atom: held.kept.indexOf(acetate.at[0]), to: "SG of CYS 7 (A)" }]);
    expect(why(() => ordersFromSmiles(held.atoms, held.bonds, "CC(=O)O", "the ligand", round))).toMatch(refusal);
    expect(ordersFromSmiles(held.atoms, held.bonds, "CC(=O)[O-]", "the ligand", round).charges.reduce((sum, q) => sum + q, 0)).toBe(-1);
  });

  it("which of two carbons alike but for their hydrogens is the CH3: the one whose third the bond to a residue is in place of", () => {
    // (methacrylonitrile, its CH3 and its CH2 as far off the carbon between them, two hydrogens on each)
    const atoms: OrdersAtom[] = [["C", 0, 0, 0], ["C", 1.23, 0.71, 0], ["C", -1.23, 0.71, 0], ["C", 0, -1.45, 0], ["N", 0, -2.6, 0], ["H", 1.6, 1.2, 0.9], ["H", 1.6, 1.2, -0.9], ["H", -1.6, 1.2, 0.9], ["H", -1.6, 1.2, -0.9]].map(([el, x, y, z]) => ({ el, x, y, z }) as OrdersAtom);
    const bonds = [[0, 1], [0, 2], [0, 3], [3, 4], [1, 5], [1, 6], [2, 7], [2, 8]].map(([a1, a2]) => ({ a1, a2, order: 1 }));
    for (const atom of [1, 2]) expect(ordersFromSmiles(atoms, bonds, "CC(=C)C#N", "the ligand", entry({ atoms }, [{ atom, to: "SG of CYS 7 (A)" }])).bonds.map((b) => b.order).slice(0, 4)).toEqual([atom === 1 ? 1 : 2, atom === 1 ? 2 : 1, 1, 3]);
  });

  it("a ring's nitrogen that has a hydrogen in the file and none in the SMILES, its carbon bonded to a residue: named by the hydrogen", () => {
    // (a pyridinium held by its second carbon: its aromatic bonds take no bond's place)
    const f = byLengths("N C C C C C H", "1-2:1.35 2-3:1.38 3-4:1.39 4-5:1.39 5-6:1.38 6-1:1.35 1-7:1.02");
    const held: Round = { out: [{ atom: 1, to: "SG" }], name: (k) => `${f.atoms[k].el}${k + 1}` };
    for (const smiles of ["n1ccccc1", "c1ncccc1", "C1=CC=NC=C1"]) expect(() => ordersFromSmiles(f.atoms, f.bonds, smiles, "the ligand", held), smiles).toThrow(/N1.*hydrogen/);
    expect(ordersFromSmiles(f.atoms, f.bonds, "[nH+]1ccccc1", "the ligand", held).charges).toEqual([1, 0, 0, 0, 0, 0, 0]);
  });

  it("an atom bonded to one outside the ligand: with a hydrogen in place of that bond, or without", () => {
    // (cyclohexanol's ring on the chain by its CH, all its hydrogens in the entry but that one)
    const at = cyclohexanol.at[2];
    const held = without(cyclohexanol, (i) => i === cyclohexanol.at[6] || hydrogensOf(cyclohexanol, cyclohexanol.at[6]).includes(i));
    const k = held.kept.indexOf(at);
    const round = entry(held, [{ atom: k, to: "ND2 of ASN 9 (A)" }]);
    for (const smiles of ["OC1CCCCC1", "OC1CC[CH]CC1"]) expect(ordersFromSmiles(held.atoms, held.bonds, smiles, "the ligand", round).charges.every((q) => q === 0)).toBe(true);
    // (not one more than the bond takes the place of)
    const bare = without(held, (i) => hydrogensOf(held, k).includes(i));
    expect(why(() => ordersFromSmiles(held.atoms, held.bonds, "OC1CC[C]CC1", "the ligand", round))).toMatch(/its 5th atom, C, has no H in the SMILES and 1 H in the ligand/);
    expect(ordersFromSmiles(bare.atoms, bare.bonds, "OC1CC[C]CC1", "the ligand", entry(bare, [{ atom: bare.kept.indexOf(k), to: "ND2 of ASN 9 (A)" }])).bonds).toHaveLength(bare.bonds.length);
  });
});

describe("a ligand with fewer atoms than its SMILES", () => {
  // (2-hydroxytetrahydropyran's ring without its hydroxyl, as a sugar on a residue is)
  const ring = asFile(written("CH CH2 CH2 CH2 CH2 O", SIX.replace(/:/g, "-")), "none");
  const says = (smiles: string, out: Round["out"], file: { atoms: OrdersAtom[]; bonds: OrdersBond[] } = ring): string => {
    try {
      ordersFromSmiles(file.atoms, file.bonds, smiles, "the ligand", { out, name: (k) => `${file.atoms[k].el}${k + 1}` });
    } catch (e) {
      expect(e).toBeInstanceOf(SmilesNotIts);
      return (e as Error).message;
    }
    throw new Error(`${smiles} was taken`);
  };
  const [c1, c5, o] = [ring.at[0], ring.at[4], ring.at[5]];

  it("bonded to a residue: the SMILES without the OH that the bond replaced, by the names of the two atoms", () => {
    const held = [{ atom: c1, to: "ND2 of ASN 9 (A)" }];
    expect(says("OC1CCCCO1", held)).toBe(`the SMILES is not the ligand's: it has 2 O, the ligand 1 O. C${c1 + 1} is bonded to ND2 of ASN 9 (A): write the SMILES without the OH that this bond replaced`);
    expect(says("ClC1CCCCO1", held)).toMatch(/it has 1 Cl, the ligand no Cl\. .* without the Cl that this bond replaced$/);
    // (two bonds, one or both of them in place of an OH)
    const two = [...held, { atom: c5, to: "OG of SER 4 (A)" }];
    expect(says("OC1CCCCO1", two)).toMatch(new RegExp(`C${c1 + 1} is bonded to ND2 of ASN 9 \\(A\\) and C${c5 + 1} is bonded to OG of SER 4 \\(A\\): write the SMILES without the OH that one of these bonds replaced$`));
    expect(says("OC1CCCC(O)O1", two)).toMatch(/without the OH that these bonds replaced$/);
    // (two groups of two kinds: which bond took the place of which, nothing says)
    expect(says("OC1CCCC(Cl)O1", two)).toMatch(/The entry may lack atoms of the ligand: write the SMILES of those it has$/);
    expect(ordersFromSmiles(ring.atoms, ring.bonds, "C1CCCCO1", "the ligand", { out: held, name: String }).charges.every((q) => q === 0)).toBe(true);
    // (written with a hydrogen fewer there, where the bond to the residue is: no electron unpaired, two fewer: one; without that bond: one, at either end)
    const radicals = (smiles: string, out?: typeof held) => ordersFromSmiles(ring.atoms, ring.bonds, smiles, "the ligand", out && { out, name: String }).radicals.flatMap((r, i) => (r ? [[i, r]] : []));
    expect(radicals("[CH]1CCCCO1", held)).toEqual([]);
    expect(radicals("C1CCC[CH]O1", held)).toEqual([]);
    expect(radicals("[C]1CCCCO1", held)).toEqual([[c1, "doublet"]]);
    expect(radicals("[CH]1CCCCO1").map(([, r]) => r)).toEqual(["doublet"]);
    // (a phosphate's P, or a sulfonyl's S, on a serine: as a carbon)
    const ser = [{ atom: 0, to: "OG of SER 195 (A)" }];
    expect(says("OP(=O)(O)OCC", ser, byLengths("P O O O C C", "1-2:1.48 1-3:1.50 1-4:1.60 4-5:1.43 5-6:1.52"))).toBe("the SMILES is not the ligand's: it has 4 O, the ligand 3 O. P1 is bonded to OG of SER 195 (A): write the SMILES without the OH that this bond replaced");
    expect(says("CS(=O)(=O)F", ser, byLengths("S O O C", "1-2:1.44 1-3:1.44 1-4:1.77"))).toMatch(/S1 is bonded to OG of SER 195 \(A\): write the SMILES without the F that this bond replaced$/);
  });

  it("else that the entry may lack atoms - but not where the ligand has some that the SMILES has not", () => {
    const lacks = ". The entry may lack atoms of the ligand: write the SMILES of those it has";
    expect(says("OC1CCCCO1", [])).toBe(`the SMILES is not the ligand's: it has 2 O, the ligand 1 O${lacks}`);
    // (more than its one bond accounts for; one on an oxygen, which takes no OH's place; an atom that leaves with no such bond)
    for (const [smiles, atom] of [["OCC1CCCCO1", c1], ["OC1CCCC(O)O1", c1], ["OC1CCCCO1", o], ["CC1CCCCO1", c1]] as const) expect(says(smiles, [{ atom, to: "ND2 of ASN 9 (A)" }]).endsWith(lacks), smiles).toBe(true);
    expect(says("C1CCCO1", [])).toBe("the SMILES is not the ligand's: it has 4 C, the ligand 5 C");
    expect(says("OC1CCCO1", [{ atom: c1, to: "ND2 of ASN 9 (A)" }])).toBe("the SMILES is not the ligand's: it has 2 O and 4 C, the ligand 1 O and 5 C");
  });
});

/** A group of a molecule written as a Fischer projection: its atom, and what is bonded to it, each with its hydrogens and how far off it is. */
const GROUPS: Record<string, { el: string; hs: number; on: [string, number, number][] }> = {
  H: { el: "H", hs: 0, on: [] },
  OH: { el: "O", hs: 1, on: [] },
  NH2: { el: "N", hs: 2, on: [] },
  CH3: { el: "C", hs: 3, on: [] },
  CH2OH: { el: "C", hs: 2, on: [["O", 1, 1.43]] },
  CHO: { el: "C", hs: 1, on: [["O", 0, 1.21]] },
  CO2H: { el: "C", hs: 0, on: [["O", 0, 1.21], ["O", 1, 1.34]] },
};

/**
 * A Fischer projection in space, as it is defined: the chain from the top down, each centre's two neighbours in it away from the viewer
 * (who stands at +z), its groups to the left and the right towards them. `sides`, each centre's: "H/OH", the left and the right.
 * The atoms: the centres in turn, then the others; `at`, the chain's atoms from the top.
 */
function fischer(top: string, sides: readonly string[], bottom: string, hydrogens = true): { atoms: OrdersAtom[]; bonds: OrdersBond[]; at: number[] } {
  type V = [number, number, number];
  const atoms: OrdersAtom[] = [];
  const bonds: OrdersBond[] = [];
  const add = (el: string, [x, y, z]: V, to?: number) => {
    atoms.push({ el, x, y, z });
    if (to != null) bonds.push({ a1: atoms.length - 1, a2: to, order: 1 });
    return atoms.length - 1;
  };
  const off = (p: V, d: V, by: number): V => [p[0] + d[0] * by, p[1] + d[1] * by, p[2] + d[2] * by];
  const group = (name: string, from: V, to: number | undefined, dir: V, far: number): number => {
    const { el, hs, on } = GROUPS[name];
    if (el === "H" && !hydrogens) return -1;
    const p = off(from, dir, far);
    const i = add(el, p, to);
    const hung: [string, number, number][] = [...on, ...Array.from({ length: hydrogens ? hs : 0 }, (): [string, number, number] => ["H", 0, 1])];
    // (round the bond to it, away from it)
    const side: V = Math.abs(dir[0]) < 0.9 ? [0, -dir[2], dir[1]] : [-dir[1], dir[0], 0];
    const size = Math.hypot(...side);
    const u = side.map((x) => x / size) as V;
    const w: V = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]];
    hung.forEach(([e, h, d], k) => {
      const t = (2 * Math.PI * k) / Math.max(3, hung.length);
      const v = [0, 1, 2].map((x) => dir[x] / 3 + 0.943 * (Math.cos(t) * u[x] + Math.sin(t) * w[x])) as V;
      const j = add(e, off(p, v, d), i);
      if (h && hydrogens) add("H", off(atoms[j] && [atoms[j].x, atoms[j].y, atoms[j].z], dir, 0.97), j);
    });
    return i;
  };
  // (the chain bent evenly, 111 degrees at each centre: a circle's arc, the viewer outside it)
  const bend = (69 * Math.PI) / 180;
  const radius = 1.53 / 2 / Math.sin(bend / 2);
  const point = (k: number): V => [0, -radius * Math.sin(k * bend), radius * Math.cos(k * bend)];
  const out = (k: number): V => [0, -Math.sin(k * bend), Math.cos(k * bend)];
  const centres = sides.map((_, k) => add("C", point(k), k ? k - 1 : undefined));
  sides.forEach((lr, k) =>
    lr.split("/").forEach((name, right) => {
      const dir = off([right ? 0.816 : -0.816, 0, 0], out(k), 0.577);
      group(name, point(k), centres[k], dir, name === "H" ? 1.09 : 1.45);
    }),
  );
  const n = sides.length;
  const end = (name: string, k: number, next: number) => {
    const [p, q] = [point(next), point(k)];
    return group(name, p, centres[next], [0, 1, 2].map((x) => (q[x] - p[x]) / 1.53) as V, 1.53);
  };
  return { atoms, bonds, at: [end(top, -1, 0), ...centres, end(bottom, n, n - 1)] };
}

describe("the configuration a SMILES writes", () => {
  type File = { atoms: OrdersAtom[]; bonds: OrdersBond[] };
  const taken = (file: File, smiles: string) => expect(() => ordersFromSmiles(file.atoms, file.bonds, smiles), smiles).not.toThrow();
  const refused = (file: File, smiles: string): SmilesNotIts => {
    try {
      ordersFromSmiles(file.atoms, file.bonds, smiles);
    } catch (e) {
      expect(e).toBeInstanceOf(SmilesNotIts);
      expect((e as Error).message, smiles).toMatch(/of another stereoisomer/);
      return e as SmilesNotIts;
    }
    throw new Error(`${smiles} was taken`);
  };
  /** A double bond's two ends and a group at each, 120 degrees, the two on one side of it or not; `more`, what else is there. */
  const across = (cis: boolean, [p, a, b, q]: string, more: [el: string, to: number, x: number, y: number][] = []): File => ({
    atoms: [
      { el: p, x: -1.42, y: 1.3, z: 0 },
      { el: a, x: -0.67, y: 0, z: 0 },
      { el: b, x: 0.67, y: 0, z: 0 },
      { el: q, x: 1.42, y: cis ? 1.3 : -1.3, z: 0 },
      ...more.map(([el, , x, y]) => ({ el, x, y, z: 0 })),
    ],
    bonds: [...[0, 1, 2].map((k) => ({ a1: k, a2: k + 1, order: 1 })), ...more.map(([, to], k) => ({ a1: to, a2: 4 + k, order: 1 }))],
  });
  /** As a mirror shows it. */
  const mirrored = (file: File): File => ({ ...file, atoms: file.atoms.map((a) => ({ ...a, x: -a.x })) });

  it("L- and D-alanine, with their hydrogens and without: each its own SMILES's, the other's refused at its centre", () => {
    // (L: the amino group on the left, the acid at the top)
    const l = ["C[C@H](N)C(=O)O", "C[C@@H](C(=O)O)N", "N[C@@H](C)C(O)=O", "OC(=O)[C@H](C)N", "[H][C@@](C)(N)C(=O)O", "C[C@]([H])(N)C(O)=O"];
    const d = l.map((x) => x.replace(/@+/, (m) => (m === "@" ? "@@" : "@")));
    for (const hydrogens of [true, false]) {
      const [L, D] = [fischer("CO2H", ["NH2/H"], "CH3", hydrogens), fischer("CO2H", ["H/NH2"], "CH3", hydrogens)];
      for (const smiles of l) {
        taken(L, smiles);
        refused(D, smiles);
      }
      for (const smiles of d) {
        taken(D, smiles);
        refused(L, smiles);
      }
      taken(L, "CC(N)C(=O)O");
      taken(D, "CC(N)C(=O)O");
    }
    const e = refused(fischer("CO2H", ["H/NH2"], "CH3"), "C[C@H](N)C(=O)O");
    expect(e.message).toBe("the SMILES is of another stereoisomer than the molecule. At its 2nd atom, C, it writes the opposite configuration. To give the bond orders all the same, write it without @");
    expect(e).toMatchObject({ at: 1, length: 5 });
  });

  it("L- by the hydrogen's side too: seen from it, the acid, the methyl and the nitrogen run clockwise", () => {
    const [up, across1, across2] = [1 / 3, 0.943 * Math.cos(Math.PI / 6), 0.943 / 2];
    const at = (el: string, d: number, x: number, y: number, z: number) => ({ el, x: x * d, y: y * d, z: z * d });
    // (the hydrogen towards the viewer, left out of the file; the acid at twelve o'clock, the methyl at four, the nitrogen at eight)
    const atoms = [at("C", 0, 0, 0, 0), at("C", 1.53, 0, 0.943, -up), at("C", 1.53, across1, -across2, -up), at("N", 1.47, -across1, -across2, -up)];
    atoms.push({ ...at("O", 1.21, 0.87, 0.5, 0), y: 1.53 * 0.943 + 0.6 }, { ...at("O", 1.34, -0.87, 0.5, 0), y: 1.53 * 0.943 + 0.67 });
    const file = { atoms, bonds: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5]].map(([a1, a2]) => ({ a1, a2, order: 1 })) };
    taken(file, "C[C@H](N)C(=O)O");
    refused(file, "C[C@@H](N)C(=O)O");
  });

  it("tartaric acid: the meso form, alike from both ends, and its two chiral ones", () => {
    const [rr, ss, meso, other] = ["OC(=O)[C@H](O)[C@@H](O)C(=O)O", "OC(=O)[C@@H](O)[C@H](O)C(=O)O", "OC(=O)[C@H](O)[C@H](O)C(=O)O", "OC(=O)[C@@H](O)[C@@H](O)C(=O)O"];
    for (const hydrogens of [true, false]) {
      const of = (...sides: string[]) => fischer("CO2H", sides, "CO2H", hydrogens);
      // (2R,3R: the first OH on the right, the second on the left; meso: both on one side)
      const forms = [of("H/OH", "OH/H"), of("OH/H", "H/OH"), of("H/OH", "H/OH"), of("OH/H", "OH/H")];
      forms.forEach((form, k) => [rr, ss, meso, other].forEach((smiles, j) => (Math.min(k, 2) === Math.min(j, 2) ? taken : refused)(form, smiles)));
      // (one centre is enough to be another: the fewest that differ are named)
      expect(refused(forms[2], rr).message).toMatch(/At its \d(th|rd) atom, C, it writes/);
      expect(refused(forms[0], ss).message).toMatch(/At its 4th atom, C, and 1 other place, it writes/);
    }
  });

  it("which of two groups alike but for their charge is which: where only one way agrees, that one, whatever comes first", () => {
    // (hydrogen meso-tartrate, no hydrogens in the file: one end's mirror image is the other end's)
    const file = fischer("CO2H", ["H/OH", "H/OH"], "CO2H", false);
    const charged = (smiles: string) => {
      const { charges, elsewhere } = ordersFromSmiles(file.atoms, file.bonds, smiles);
      // (told by the configuration: no other place for the charge is spoken of)
      expect(elsewhere, smiles).toEqual([]);
      const o = charges.indexOf(-1);
      const b = file.bonds.find((x) => x.a1 === o || x.a2 === o)!;
      return [file.at[0], file.at[3]].indexOf(b.a1 === o ? b.a2 : b.a1);
    };
    // (from the top, the first centre: before it the acid, then its H, its OH and the rest of the chain)
    expect(["[O-]C(=O)[C@H](O)[C@H](O)C(=O)O", "[O-]C(=O)[C@@H](O)[C@@H](O)C(=O)O"].map(charged).sort()).toEqual([0, 1]);
    expect(charged("OC(=O)[C@H](O)[C@H](O)C(=O)[O-]")).toBe(charged("[O-]C(=O)[C@@H](O)[C@@H](O)C(=O)O"));
    expect(charged("[O-]C(=O)[C@H](O)[C@H](O)C(=O)O")).toBe(0);
    // (the L-tartrate's two ends are one another's by a half turn: the charge could be at either)
    const l = fischer("CO2H", ["H/OH", "OH/H"], "CO2H", false);
    const told = ["[O-]C(=O)[C@H](O)[C@@H](O)C(=O)O", "[O-]C(=O)[C@@H](O)[C@H](O)C(=O)O"].flatMap((smiles) => {
      try {
        return [ordersFromSmiles(l.atoms, l.bonds, smiles).elsewhere.map((e) => e.has)];
      } catch {
        return [];
      }
    });
    expect(told).toEqual([[-1]]);
  });

  it("where a charge could be as well: in a molecule too large to lay it again for each, by the two atoms; never on an atom that only looks alike", () => {
    // (a chain of 460 atoms, an acid at either end)
    const n = 456;
    const chain = Array.from({ length: n }, (_, i) => ({ el: "C", x: 1.27 * i, y: i % 2 ? 0.85 : 0, z: 0 }));
    const ends = [0, n - 1].flatMap((c) => [1, -1].map((side) => ({ el: "O", x: chain[c].x + (c ? 0.6 : -0.6), y: chain[c].y + 0.2, z: 1.1 * side })));
    const bonds = [...chain.slice(1).map((_, i) => ({ a1: i, a2: i + 1, order: 1 })), ...ends.map((_, k) => ({ a1: k < 2 ? 0 : n - 1, a2: n + k, order: 1 }))];
    const r = ordersFromSmiles([...chain, ...ends], bonds, `OC(=O)${"C".repeat(n - 2)}C(=O)[O-]`);
    expect(r.elsewhere.map((e) => [e.has, [...e.on, ...e.or].some((i) => i < n + 2) && [...e.on, ...e.or].some((i) => i >= n + 2)])).toEqual([[-1, true]]);
    // (a potassium at one of the acid's two oxygens at the one end, a zinc at the other: the charge on the zinc's, and the potassium's is the other place, whichever of its two that is)
    for (const o of [n, n + 1]) {
      const metals = [[o, "K", 2.65], [n + 2, "Zn", 2.1]].map(([i, el, d]) => ({ el: el as string, x: ends[(i as number) - n].x + (i === o ? -1 : 1) * (d as number), y: ends[(i as number) - n].y, z: ends[(i as number) - n].z }));
      const at = [...bonds, { a1: o, a2: n + 4, order: 1 }, { a1: n + 2, a2: n + 5, order: 1 }];
      expect(ordersFromSmiles([...chain, ...ends, ...metals], at, `[K+].[Zn+2].OC(=O)${"C".repeat(n - 2)}C(=O)[O-]`).elsewhere).toEqual([{ has: -1, on: [n + 2], or: [o], metals: [n + 5] }]);
    }
    // (decalin beside two cyclopentyls: each CH has the same round it, and is of another molecule)
    const ring = (from: number, size: number) => Array.from({ length: size }, (_, i) => [from + i, from + ((i + 1) % size)]);
    const pairs = [...ring(1, 6), [1, 7], [7, 8], [8, 9], [9, 10], [10, 2], ...ring(11, 5), ...ring(16, 5), [11, 16]];
    const two = byLengths(Array(20).fill("C").join(" "), pairs.map(([a, b]) => `${a}-${b}:1.53`).join(" "));
    const said = (smiles: string) => ordersFromSmiles(two.atoms, two.bonds, smiles).elsewhere.map((e) => [...e.on, ...e.or].sort((p, q) => p - q));
    expect(said("[C]12CCCCC1CCCC2.C1CCCC1C1CCCC1")).toEqual([[0, 1]]);
    expect(said("[C]12CCCC[C]1CCCC2.C1CCCC1C1CCCC1")).toEqual([]);
  }, measured(1250));

  it("a sugar with one centre turned is another sugar: named, and where", () => {
    // (D-glucose: from the top, OH on the right, the left, the right, the right)
    const sides = ["H/OH", "OH/H", "H/OH", "H/OH"];
    const glucose = "O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO";
    for (const hydrogens of [true, false]) {
      const file = fischer("CHO", sides, "CH2OH", hydrogens);
      taken(file, glucose);
      taken(file, "O=CC(O)C(O)C(O)C(O)CO");
      taken(file, "O=C[C@H](O)C(O)C(O)[C@H](O)CO");
      for (const [smiles, at, atom] of [
        ["O=C[C@@H](O)[C@@H](O)[C@H](O)[C@H](O)CO", 3, "3rd"], // mannose
        ["O=C[C@H](O)[C@H](O)[C@H](O)[C@H](O)CO", 11, "5th"], // allose
        ["O=C[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)CO", 20, "7th"], // galactose
      ] as const) {
        const e = refused(file, smiles);
        expect(e.message).toContain(`At its ${atom} atom, C, it writes`);
        expect(e.at).toBe(at);
        expect(smiles.slice(e.at, e.at! + e.length!)).toMatch(/^\[C@@?H\]$/);
      }
      expect(refused(file, glucose.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"))).message).toMatch(/and 3 other places/);
    }
  });

  it("without hydrogens, a molecule alike from both ends but for its orders: the other hand's SMILES agrees only the wrong way round, which the lengths refuse", () => {
    const d = fischer("CHO", ["H/OH"], "CH2OH", false);
    taken(d, "O=C[C@H](O)CO");
    expect(refused(d, "O=C[C@@H](O)CO")).toMatchObject({ at: 3, length: 6 });
    // (L-gulose is D-glucose with its two ends changed over)
    refused(fischer("CHO", ["H/OH", "OH/H", "H/OH", "H/OH"], "CH2OH", false), "OC[C@H](O)[C@@H](O)[C@H](O)[C@H](O)C=O");
    // (lengths that say little do not outweigh a configuration: the C=O the longer by a hundredth)
    const blurred: File = { ...d, atoms: d.atoms.map((a) => ({ ...a })) };
    const stretch = (c: number, to: number) => {
      const b = d.bonds.find((x) => (x.a1 === c || x.a2 === c) && d.atoms[x.a1 === c ? x.a2 : x.a1].el === "O")!;
      const o = b.a1 === c ? b.a2 : b.a1;
      const [p, q] = [d.atoms[c], d.atoms[o]];
      const by = to / Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      blurred.atoms[o] = { el: "O", x: p.x + (q.x - p.x) * by, y: p.y + (q.y - p.y) * by, z: p.z + (q.z - p.z) * by };
      return d.bonds.indexOf(b);
    };
    const [aldehyde, alcohol] = [stretch(d.at[0], 1.31), stretch(d.at[2], 1.3)];
    const orders = (smiles: string) => {
      const got = ordersFromSmiles(blurred.atoms, blurred.bonds, smiles).bonds;
      return [got[aldehyde].order, got[alcohol].order];
    };
    expect(orders("O=CC(O)CO")).toEqual([1, 2]);
    expect(orders("O=C[C@H](O)CO")).toEqual([2, 1]);
  });

  it("four groups, none a hydrogen; and a sulfoxide's three, its lone pair the fourth", () => {
    // (seen from the methyl at the top, F, Cl and Br run anticlockwise: @)
    const at = (el: string, d: number, turn: number, up = -1 / 3) => ({ el, x: 0.943 * d * Math.cos(turn), y: 0.943 * d * Math.sin(turn), z: up * d });
    const star = (...atoms: OrdersAtom[]): File => ({ atoms, bonds: atoms.slice(1).map((_, k) => ({ a1: 0, a2: k + 1, order: 1 })) });
    const third = (2 * Math.PI) / 3;
    const halothane = star({ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 0, y: 0, z: 1.53 }, at("F", 1.35, 0), at("Cl", 1.77, third), at("Br", 1.94, 2 * third));
    taken(halothane, "C[C@](F)(Cl)Br");
    expect(refused(halothane, "C[C@@](F)(Cl)Br")).toMatchObject({ at: 1, length: 5 });
    taken(mirrored(halothane), "C[C@@](F)(Cl)Br");
    // (fluoromethyl methyl sulfoxide, the lone pair away from the viewer: O, CH2F and CH3 run clockwise)
    const sulfoxide = star({ el: "S", x: 0, y: 0, z: 0 }, at("O", 1.49, 0, 1 / 3), at("C", 1.8, -third, 1 / 3), at("C", 1.8, third, 1 / 3));
    sulfoxide.atoms.push({ el: "F", x: sulfoxide.atoms[2].x * 1.6, y: sulfoxide.atoms[2].y * 1.6, z: 0.6 });
    sulfoxide.bonds.push({ a1: 2, a2: 4, order: 1 });
    // (seen from the CH2F, the lone pair, the methyl and the O run clockwise: @@)
    const [r, s] = ["FC[S@@](C)=O", "FC[S@](C)=O"];
    taken(sulfoxide, r);
    expect(refused(sulfoxide, s).message).toMatch(/At its 3rd atom, S, it writes/);
    taken(mirrored(sulfoxide), s);
    refused(mirrored(sulfoxide), r);
  });

  it("cis- and trans-2-butene, and a C=N", () => {
    const [cis, trans] = [across(true, "CCCC"), across(false, "CCCC")];
    for (const smiles of ["C/C=C\\C", "C\\C=C/C", "[H]/C(C)=C/C", "[H]/C(C)=C(\\[H])C"]) {
      taken(cis, smiles);
      refused(trans, smiles);
    }
    for (const smiles of ["C/C=C/C", "[H]/C(C)=C\\C", "[H]/C(C)=C(/[H])C"]) {
      taken(trans, smiles);
      refused(cis, smiles);
    }
    taken(cis, "CC=CC");
    taken(trans, "CC=CC");
    const e = refused(trans, "C/C=C\\C");
    expect(e.message).toBe("the SMILES is of another stereoisomer than the molecule. At its double bond from its 2nd atom, C, to its 3rd, C, it writes the opposite configuration. To give the bond orders all the same, write it without / and \\");
    expect(e).toMatchObject({ at: 3, length: 1 });
    // (acetaldehyde oxime; and an imine, whose only group beside the bond is its H: asked where the file has it)
    taken(across(false, "CCNO"), "C/C=N/O");
    refused(across(true, "CCNO"), "C/C=N/O");
    const imine = across(false, "CCNH", [["H", 1, -1.2, -0.94], ["H", 0, -2.4, 1.1], ["H", 0, -1.2, 1.9], ["H", 0, -1.1, 1.8]]);
    taken(imine, "[H]/N=C/C");
    refused(imine, "[H]/N=C\\C");
    const bare = { atoms: imine.atoms.slice(0, 3), bonds: imine.bonds.slice(0, 2) };
    taken(bare, "[H]/N=C/C");
    taken(bare, "[H]/N=C\\C");
  });

  it("both kinds in one SMILES: how to leave them out", () => {
    // (4-aminopent-2-ene, its double bond trans, its centre seen with the hydrogen left out)
    const file = across(false, "CCCC", [["C", 3, 2.9, -1.0], ["N", 3, 0.9, -2.5]]);
    file.atoms[3].z = 0.5;
    const marks = ["C/C=C\\[C@H](C)N", "C/C=C\\[C@@H](C)N"].map((x) => refused(file, x).message.replace(/^.*write it without /, ""));
    expect(marks.sort()).toEqual(["/ and \\", "@, / and \\"].sort());
  });

  it("an allene's hand, and the cis or trans of three double bonds in a row", () => {
    // (penta-2,3-diene: seen along it, the near methyl up, the far one to the right)
    const allene: File = {
      atoms: [["C", -2, 1.3, 0], ["C", -1.3, 0, 0], ["C", 0, 0, 0], ["C", 1.3, 0, 0], ["C", 2, 0, 1.3]].map(([el, x, y, z]) => ({ el, x, y, z }) as OrdersAtom),
      bonds: [0, 1, 2, 3].map((k) => ({ a1: k, a2: k + 1, order: 1 })),
    };
    // (seen from the near methyl, the H beside it, the far end's H and its methyl run clockwise: @@)
    taken(allene, "CC=[C@@]=CC");
    expect(refused(allene, "CC=[C@]=CC").message).toMatch(/At its 3rd atom, C, it writes/);
    taken(mirrored(allene), "CC=[C@]=CC");
    refused(mirrored(allene), "CC=[C@@]=CC");
    // (the near end's H written, and before its methyl: the other way round)
    taken(allene, "[H]C(C)=[C@]=CC");
    refused(allene, "[H]C(C)=[C@@]=CC");
    const triene = (cis: boolean): File => ({
      atoms: [["C", -2.7, 1.3], ["C", -1.95, 0], ["C", -0.65, 0], ["C", 0.65, 0], ["C", 1.95, 0], ["C", 2.7, cis ? 1.3 : -1.3]].map(([el, x, y]) => ({ el, x, y, z: 0 }) as OrdersAtom),
      bonds: [0, 1, 2, 3, 4].map((k) => ({ a1: k, a2: k + 1, order: 1 })),
    });
    taken(triene(true), "C/C=C=C=C\\C");
    refused(triene(false), "C/C=C=C=C\\C");
    expect(refused(triene(true), "C/C=C=C=C/C").message).toMatch(/At its double bonds from its 2nd atom, C, to its 5th, C, it writes/);
  });

  it("what the places do not show clearly is taken as the SMILES writes it", () => {
    // (alanine's centre a twentieth of an angstrom off the plane of its three neighbours, and then a quarter of one)
    const l = fischer("CO2H", ["NH2/H"], "CH3", false);
    const round = l.bonds.flatMap((b) => (b.a1 === 0 ? [b.a2] : b.a2 === 0 ? [b.a1] : [])).map((i) => l.atoms[i]);
    const mid = (k: "x" | "y" | "z") => round.reduce((sum, a) => sum + a[k], 0) / 3;
    const height = Math.hypot(l.atoms[0].x - mid("x"), l.atoms[0].y - mid("y"), l.atoms[0].z - mid("z"));
    const lying = (off: number): File => ({ ...l, atoms: l.atoms.map((a, i) => (i ? a : { el: "C", x: mid("x") + ((a.x - mid("x")) * off) / height, y: mid("y") + ((a.y - mid("y")) * off) / height, z: mid("z") + ((a.z - mid("z")) * off) / height })) });
    const [L, D] = ["C[C@H](N)C(=O)O", "C[C@@H](N)C(=O)O"];
    const unclear = (file: File, smiles: string) => ordersFromSmiles(file.atoms, file.bonds, smiles).unclear;
    // (given back with the way it leans: to the one it was, a little past the plane to the other, on it to neither)
    const centre = (leans: string) => [{ kind: "centre", atoms: [0], leans }];
    expect([0.05, -0.05, 0].map((off) => unclear(lying(off), L))).toEqual([centre("written"), centre("opposite"), centre("neither")]);
    expect([0.05, -0.05, 0].map((off) => unclear(lying(off), D))).toEqual([centre("opposite"), centre("written"), centre("neither")]);
    expect(unclear(lying(0.05), "CC(N)C(=O)O")).toEqual([]);
    expect(unclear(lying(0.25), L)).toEqual([]);
    refused(lying(0.25), D);
    // (2-butene turned to a quarter turn)
    const square = across(true, "CCCC");
    const double = (leans: string) => [{ kind: "double", atoms: [1, 2], leans }];
    for (const [y, trans, cis] of [[0.1, "opposite", "written"], [-0.1, "written", "opposite"], [0, "neither", "neither"]] as const) {
      square.atoms[3] = { el: "C", x: 1.42, y, z: 1.3 };
      expect([unclear(square, "C/C=C/C"), unclear(square, "C/C=C\\C")]).toEqual([double(trans), double(cis)]);
    }
    expect(unclear(across(true, "CCCC"), "C/C=C\\C")).toEqual([]);
    // (penta-2,3-diene with its ends all but in one plane)
    const allene: File = {
      atoms: [["C", -2, 1.3, 0], ["C", -1.3, 0, 0], ["C", 0, 0, 0], ["C", 1.3, 0, 0], ["C", 2, 1.3, 0.2]].map(([el, x, y, z]) => ({ el, x, y, z }) as OrdersAtom),
      bonds: [0, 1, 2, 3].map((k) => ({ a1: k, a2: k + 1, order: 1 })),
    };
    expect([unclear(allene, "CC=[C@@]=CC"), unclear(allene, "CC=[C@]=CC")]).toEqual(["written", "opposite"].map((leans) => [{ kind: "allene", atoms: [2], leans }]));
    // (an imine's hydrogen, which the file has not: nothing there to be unclear)
    const imine: File = { atoms: across(false, "CCNO").atoms.slice(0, 3), bonds: [0, 1].map((k) => ({ a1: k, a2: k + 1, order: 1 })) };
    expect(unclear(imine, "[H]/N=C/C")).toEqual([]);
  });

  it("four groups, three of them nearly in the centre's plane: it leans by all four", () => {
    // (fluorine, chlorine and bromine round the carbon, the methyl over it: the first three show too little, the four together enough to say which)
    const round = (el: string, d: number, turn: number) => ({ el, x: d * Math.cos(turn), y: d * Math.sin(turn), z: 0.02 * d });
    const third = (2 * Math.PI) / 3;
    const file: File = { atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 0, y: 0, z: 1.53 }, round("F", 1.35, 0), round("Cl", 1.77, third), round("Br", 1.94, 2 * third)], bonds: [1, 2, 3, 4].map((a2) => ({ a1: 0, a2, order: 1 })) };
    const leans = (smiles: string) => ordersFromSmiles(file.atoms, file.bonds, smiles).unclear.map((x) => x.leans);
    expect([leans("C[C@](F)(Cl)Br"), leans("C[C@@](F)(Cl)Br")]).toEqual([["written"], ["opposite"]]);
  });

  /** `file` with these of its centres each pushed to a twentieth of an angstrom off its three neighbours' plane, on its own side. */
  const pressed = <F extends File>(file: F, centres: readonly number[]): F => {
    const atoms = file.atoms.map((a) => ({ ...a }));
    // (each in turn, a little at a time: one may be among another's neighbours)
    for (let turn = 0; turn < 30 * centres.length; turn++) {
      const c = centres[turn % centres.length];
      const round = file.bonds.flatMap((b) => (b.a1 === c ? [b.a2] : b.a2 === c ? [b.a1] : [])).map((i) => atoms[i]);
      const mid = (["x", "y", "z"] as const).map((k) => round.reduce((sum, a) => sum + a[k], 0) / 3);
      const v = [atoms[c].x - mid[0], atoms[c].y - mid[1], atoms[c].z - mid[2]];
      const far = Math.hypot(...v);
      const by = Math.max(0.05, far * 0.9) / far;
      atoms[c] = { ...atoms[c], x: mid[0] + v[0] * by, y: mid[1] + v[1] * by, z: mid[2] + v[2] * by };
    }
    return { ...file, atoms };
  };

  it("two ends that differ in their lengths, the centre between them nearly flat: not turned round for it to lean as written", () => {
    // (glyceraldehyde: its C=O stays where the lengths have it, and the other hand's SMILES is said to be the other)
    const d = fischer("CHO", ["H/OH"], "CH2OH", false);
    const flat = pressed(d, [d.at[1]]);
    const carbonyl = d.bonds.findIndex((b) => [b.a1, b.a2].includes(d.at[0]) && [b.a1, b.a2].some((i) => d.atoms[i].el === "O"));
    for (const [smiles, leans] of [["O=C[C@H](O)CO", "written"], ["O=C[C@@H](O)CO", "opposite"]] as const) {
      const got = ordersFromSmiles(flat.atoms, flat.bonds, smiles);
      expect(got.unclear, smiles).toEqual([{ kind: "centre", atoms: [d.at[1]], leans }]);
      expect(got.bonds[carbonyl].order, smiles).toBe(2);
    }
  });

  it("two ends alike, their centres nearly flat and the one between them clear: laid as that one has it, however the others lean", () => {
    // (ribitol: turned round, its middle centre is the other way)
    const ribitol = fischer("CH2OH", ["H/OH", "H/OH", "H/OH"], "CH2OH", false);
    const flat = pressed(ribitol, [ribitol.at[1], ribitol.at[3]]);
    const leans = (smiles: string) => ordersFromSmiles(flat.atoms, flat.bonds, smiles).unclear.map((x) => x.leans);
    expect(leans("OC[C@H](O)[C@H](O)[C@H](O)CO")).toEqual(["written", "written"]);
    expect(leans("OC[C@@H](O)[C@@H](O)[C@@H](O)CO")).toEqual(["written", "written"]);
    expect(leans("OC[C@@H](O)[C@H](O)[C@@H](O)CO")).toEqual(["opposite", "opposite"]);
    expect(leans("OC[C@H](O)[C@@H](O)[C@H](O)CO")).toEqual(["opposite", "opposite"]);
  });

  it("two ends alike, both centres nearly flat: laid the way round in which they lean as the SMILES has them", () => {
    // (meso-tartaric acid)
    const acid = fischer("CO2H", ["H/OH", "H/OH"], "CO2H", false);
    const meso = pressed(acid, [acid.at[1], acid.at[2]]);
    for (const smiles of ["OC(=O)[C@H](O)[C@H](O)C(=O)O", "OC(=O)[C@@H](O)[C@@H](O)C(=O)O"]) expect(ordersFromSmiles(meso.atoms, meso.bonds, smiles).unclear.map((x) => x.leans), smiles).toEqual(["written", "written"]);
    // (a chiral one: one of the two leans the other way, whichever way round)
    expect(ordersFromSmiles(meso.atoms, meso.bonds, "OC(=O)[C@H](O)[C@@H](O)C(=O)O").unclear.map((x) => x.leans).sort()).toEqual(["opposite", "written"]);
  });

  it("a mark at an atom with two groups alike says nothing", () => {
    const file = fischer("CH2OH", ["H/OH"], "CH2OH");
    for (const smiles of ["OC[C@H](O)CO", "OC[C@@H](O)CO"]) taken(file, smiles);
    // (propanol with a deuterium: which of its two hydrogens that is, no file says)
    for (const smiles of ["C[C@]([H])([2H])CO", "C[C@@]([H])([2H])CO"]) for (const h of [true, false]) taken(fischer("CH3", ["H/H"], "CH2OH", h), smiles);
    for (const smiles of ["C/C=C(\\C)C", "C/C=C(/C)C"]) taken(across(true, "CCCC", [["C", 2, 1.42, -1.3]]), smiles);
  });
});

describe("a SMILES that is not taken", () => {
  const ethanol = asFile(written("CH3 CH2 OH", "0-1 1-2"), "none");
  const refusal = (smiles: string): Error => {
    try {
      ordersFromSmiles(ethanol.atoms, ethanol.bonds, smiles);
    } catch (e) {
      return e as Error;
    }
    throw new Error(`${smiles} was taken`);
  };

  it("one that cannot be read: why, and where in it", () => {
    for (const [smiles, why, at] of [
      ["C1CO", /a ring is left open/, 1],
      ["CC(O", /could not be read/, 2],
      ["CCO ethanol", /there is a space after character 3/, 3],
      ["CC(C)(C)(C)O", /could not be read/, 1],
    ] as const) {
      const e = refusal(smiles);
      expect(e).toBeInstanceOf(SmilesNotRead);
      expect(e.message).toMatch(why);
      expect((e as SmilesNotRead).at, smiles).toBe(at);
    }
  });

  it("one with other atoms: how many it has of each", () => {
    expect(refusal("CCCO").message).toBe("the SMILES is not the molecule's: it has 3 C, the molecule 2 C");
    expect(refusal("CCN").message).toBe("the SMILES is not the molecule's: it has 1 N and no O, the molecule no N and 1 O");
    expect(refusal("CC(F)(Cl)[Na]").message).toBe("the SMILES is not the molecule's: it has 1 F, 1 Cl, 1 Na and no O, the molecule no F, no Cl, no Na and 1 O");
    expect(refusal("CCO*").message).toMatch(/it has 1 \*, the molecule no \*/);
  });

  it("one that writes a hydrogen where the molecule has none, or cannot write the molecule's", () => {
    const why = (atoms: string, bonds: string, smiles: string) => {
      const f = byLengths(atoms, bonds);
      try {
        ordersFromSmiles(f.atoms, f.bonds, smiles);
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    };
    // (diborane, and the bifluoride ion; water with a hydrogen that has no bond; a hydride of cobalt, written apart from it)
    expect(why("B B H H H H H H", "1-3:1.33 2-3:1.33 1-4:1.33 2-4:1.33 1-5:1.19 1-6:1.19 2-7:1.19 2-8:1.19", "B.B")).toBe("H3 is bonded to B1 and to B2 in the molecule, and a SMILES gives a hydrogen one bond only. If one of them is only a close contact, delete it; if not, no SMILES can give the bond orders of the molecule");
    expect(why("F H F", "1-2:1.14 2-3:1.14", "[F-].F")).toBe("H2 is bonded to F1 and to F3 in the molecule, and a SMILES gives a hydrogen one bond only. If one of them is only a close contact, delete it; if not, no SMILES can give the bond orders of the molecule");
    expect(why("O H H", "1-2:0.96", "O")).toBe("H3 is bonded to nothing in the molecule, and every hydrogen of the SMILES to an atom. Add its bond, or write it apart in the SMILES: [H+], [H-] or [H]");
    expect(why("Co H", "1-2:1.5", "[Co+].[H-]")).toBe("the SMILES has a hydrogen by itself, and the molecule has each on an atom. Write it on the atom it is bonded to: a hydride as [CoH] or [AlH4-]");
    expect(why("Co H", "1-2:1.5", "[CoH]")).toBeNull();
    // (other atoms too: told by those)
    expect(why("Co H", "1-2:1.5", "[Ni+].[H-]")).toMatch(/^the SMILES is not the molecule's: it has 1 Ni/);
  });

  it("a molecule whose coordinates are no numbers: refused at once, by its first atom that has none", () => {
    const at = (x: number) => ({ x, y: x, z: x });
    expect(() => ordersFromSmiles([{ el: "C", ...at(0) }, { el: "O", ...at(Infinity) }], [{ a1: 0, a2: 1 }], "CO")).toThrow("O2 of the molecule has no place: its coordinates are no numbers");
    expect(() => ordersFromSmiles([{ el: "C", ...at(NaN) }, { el: "O", ...at(0) }], [{ a1: 0, a2: 1 }], "CO")).toThrow("C1 of the molecule has no place: its coordinates are no numbers");
  });

  it("very many molecules alike but for their hydrogens, those on carbon left out of the file: each by its own", () => {
    // (as many methylamines as methylammoniums: more than are tried each on each)
    const n = 35;
    const atoms: OrdersAtom[] = [];
    const bonds: OrdersBond[] = [];
    for (let k = 0; k < 2 * n; k++) {
      const c = atoms.push({ el: "C", x: 5 * k, y: 0, z: 0 }) - 1;
      atoms.push({ el: "N", x: 5 * k + 1.47, y: 0, z: 0 });
      bonds.push({ a1: c, a2: c + 1 });
      for (let h = 0; h < (k < n ? 2 : 3); h++) bonds.push({ a1: c + 1, a2: atoms.push({ el: "H", x: 5 * k + 1.8, y: Math.cos(h * 2.1), z: Math.sin(h * 2.1) }) - 1 });
    }
    const smiles = [...Array.from({ length: n }, () => "C[NH3+]"), ...Array.from({ length: n }, () => "CN")].join(".");
    const { charges } = ordersFromSmiles(atoms, bonds, smiles);
    expect(atoms.flatMap((a, i) => (a.el === "N" ? [charges[i]] : []))).toEqual([...Array.from({ length: n }, () => 0), ...Array.from({ length: n }, () => 1)]);
  });

  it("one whose atoms are joined in another way", () => {
    expect(refusal("COC").message).toBe("the SMILES is not the molecule's: its atoms are the same, but joined in another way");
    expect(refusal("CC.O").message).toBe("the SMILES is not the molecule's: its atoms are the same, but joined in another way - by 1 bond, the molecule's by 2");
    expect(refusal("C1CO1").message).toMatch(/by 3 bonds, the molecule's by 2/);
  });
});

it("a hydrogen bond of the file is none of the structure's, and stays one", () => {
  const w = written("OH2 OH2", "");
  const file = asFile(w, "none");
  const got = ordersFromSmiles(file.atoms, [{ a1: 0, a2: 1, order: 10 }], "O.O");
  expect(got.bonds).toEqual([{ a1: 0, a2: 1, order: 10 }]);
});

it("large and much alike - a dendrimer of tert-butyls, buckminsterfullerene - in a moment", () => {
  // (each benzene with two tert-butyls, four of them round a carbon: 6 to the 8th, and more, ways alike)
  const arm = "c1cc(C(C)(C)C)cc(C(C)(C)C)c1";
  const atoms: string[] = ["C"];
  const bonds: string[] = [];
  for (let k = 0; k < 4; k++) {
    const at = atoms.length;
    atoms.push(..."C CH C CH C CH C CH3 CH3 CH3 C CH3 CH3 CH3".split(" "));
    bonds.push(`0-${at}`, ...[0, 1, 2, 3, 4, 5].map((i) => `${at + i}:${at + ((i + 1) % 6)}`), `${at + 2}-${at + 6}`, `${at + 4}-${at + 10}`);
    for (const c of [6, 10]) for (let j = 1; j <= 3; j++) bonds.push(`${at + c}-${at + c + j}`);
  }
  const w = written(atoms.join(" "), bonds.join(" "));
  const flat = { atoms: w.el.map((el, i) => ({ el, x: i, y: 0, z: 0 })), bonds: w.bonds.map(({ a, b }) => ({ a1: b, a2: a, order: 1 })) };
  const start = performance.now();
  const got = ordersFromSmiles(flat.atoms, flat.bonds, `C(${arm})(${arm})(${arm})${arm}`);
  expect(got.bonds.filter((b) => b.order === 2).length).toBe(12);
  const c60 = "c12c3c4c5c1c1c6c7c2c2c8c3c3c9c4c4c%10c5c5c1c1c6c6c%11c7c2c2c7c8c3c3c8c9c4c4c9c%10c5c5c1c1c6c6c%11c2c2c7c3c3c8c4c4c9c5c1c1c6c2c3c41";
  const ball = buckminsterfullerene();
  expect(ordersFromSmiles(ball.atoms, ball.bonds, c60).bonds.filter((b) => b.order === 2).length).toBe(30);
  expect(performance.now() - start).toBeLessThan(3000);
});

/** C60: the truncated icosahedron's sixty corners, the even permutations of (0, 1, 3p), (1, 2 + p, 2p), (p, 2, 2p + 1), p the golden ratio, edge 2 - and its ninety edges. */
function buckminsterfullerene(): { atoms: OrdersAtom[]; bonds: OrdersBond[] } {
  const p = (1 + Math.sqrt(5)) / 2;
  const points: number[][] = [];
  for (const base of [[0, 1, 3 * p], [1, 2 + p, 2 * p], [p, 2, 2 * p + 1]])
    for (let turn = 0; turn < 3; turn++)
      for (let signs = 0; signs < 8; signs++) {
        const q = base.map((x, k) => (signs & (1 << k) ? -x : x));
        const at = [q[turn], q[(turn + 1) % 3], q[(turn + 2) % 3]];
        if (!points.some((o) => o.every((x, k) => Math.abs(x - at[k]) < 1e-9))) points.push(at);
      }
  const scale = 1.42 / 2;
  const atoms = points.map(([x, y, z]) => ({ el: "C", x: x * scale, y: y * scale, z: z * scale }));
  const bonds = points.flatMap((a, i) => points.flatMap((b, j) => (j > i && Math.abs(Math.hypot(...a.map((x, k) => x - b[k])) - 2) < 1e-6 ? [{ a1: i, a2: j, order: 1 }] : [])));
  return { atoms, bonds };
}
