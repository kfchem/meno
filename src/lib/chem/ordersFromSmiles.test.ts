import { describe, expect, it } from "vitest";
import { ordersFromSmiles, SmilesNotIts, type OrdersAtom, type OrdersBond } from "./ordersFromSmiles";
import { SmilesNotRead } from "./smilesWhy";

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

/** Points with these distances between those bonded, the rest kept apart: found from where they are set down, the same each time. */
function placed(n: number, lengths: readonly { a: number; b: number; d: number }[]): { x: number; y: number; z: number }[] {
  const p = Array.from({ length: n }, (_, i) => [Math.cos(i * 2.4) * (1 + i * 0.35), Math.sin(i * 2.4) * (1 + i * 0.35), Math.sin(i * 1.7)]);
  const bonded = new Set(lengths.flatMap(({ a, b }) => [a * n + b, b * n + a]));
  const move = (i: number, j: number, to: number, by: number) => {
    const v = p[i].map((x, k) => x - p[j][k]);
    const d = Math.hypot(...v) || 1e-6;
    v.forEach((x, k) => {
      const step = (by * (to - d) * x) / d;
      p[i][k] += step;
      p[j][k] -= step;
    });
  };
  for (let round = 0; round < 700; round++) {
    if (round < 400) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (!bonded.has(i * n + j) && Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]) < 2.3) move(i, j, 2.3, 0.08);
    for (const { a, b, d } of lengths) move(a, b, d, 0.45);
  }
  return p.map(([x, y, z]) => ({ x, y, z }));
}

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
    expect(ordersFromSmiles(two, [{ a1: 0, a2: 1 }], "[H][H]")).toEqual({ bonds: [{ a1: 0, a2: 1, order: 1 }], charges: [0, 0] });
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
