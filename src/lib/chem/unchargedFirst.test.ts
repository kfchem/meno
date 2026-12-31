/**
 * A file's bond orders where lengths alone would give charges (./drawingFrom3d): the neutral molecule of the same atoms and hydrogens before
 * an ion; a pair lent to a boron; and a calculation's charge, which says how many electrons there are. Places written here by hand, from
 * usual lengths and angles.
 */
import { describe, expect, it } from "vitest";
import { drawingFrom3d, type Run } from "./drawingFrom3d";

type Solid = { atoms: { el: string; x: number; y: number; z: number }[]; bonds: { a1: number; a2: number; order: number }[] };
/** An atom: its element, the one it is bonded to (-1, none: another molecule's first), how far, the angle at that one to `of`, and its turn about their bond from `from` (of the first three, what there is). */
type Row = [el: string, to?: number, d?: number, of?: number, angle?: number, from?: number, turn?: number];

/** Atoms placed one from the others, each bonded to the one it is placed from; `closed`, the bonds that close rings. */
function solid(rows: Row[], closed: [number, number][] = []): Solid {
  type V = [number, number, number];
  const p: V[] = [];
  const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const [, to = 0, d = 0, of, angle = 0, from, turn = 0] of rows) {
    if (!p.length || to < 0) { p.push([0, 0, 0]); continue; }
    if (of == null) { p.push([p[to][0] + d, p[to][1], p[to][2]]); continue; }
    const back = unit(sub(p[of], p[to]));
    const side = from == null ? ([0, 1, 0] as V) : sub(p[from], p[of]);
    if (Math.hypot(...cross(back, side)) < 0.01) throw new Error(`atom ${p.length} is placed from atoms in a line`);
    const n = unit(cross(back, side));
    const m = cross(n, back);
    const [a, t] = [(angle * Math.PI) / 180, (turn * Math.PI) / 180];
    p.push([0, 1, 2].map((k) => p[to][k] + d * (back[k] * Math.cos(a) + Math.sin(a) * (m[k] * Math.cos(t) + n[k] * Math.sin(t)))) as V);
  }
  return {
    atoms: rows.map(([el], i) => ({ el, x: p[i][0], y: p[i][1], z: p[i][2] })),
    bonds: [...rows.flatMap(([, to], i) => (i && to != null && to >= 0 ? [[to, i]] : [])), ...closed].map(([a1, a2]) => ({ a1, a2, order: 1 })),
  };
}
const read = ({ atoms, bonds }: Solid, run?: Run) => drawingFrom3d(atoms, bonds, atoms.flatMap((a) => [a.x, a.y, a.z]), false, run);
/** What was read: the bonds beyond single, by their atoms' numbers in the file; the charges; and whether it may be taken for the molecule's own. */
const said = (s: Solid, run?: Run) => {
  const r = read(s, run);
  if (r.ordersUnknown) return "unknown";
  const name = (i: number) => `${r.atoms[i].el}${r.atoms[i].from}`;
  const more = r.bonds.flatMap((b) => (b.order > 1 ? [[name(b.a), name(b.b)].sort().join(b.order === 2 ? "=" : "#")] : []));
  const charged = r.atoms.flatMap((a) => (a.charge ? [`${a.el}${a.from}${a.charge > 0 ? "+" : "-"}`] : []));
  return [...more.sort(), ...charged, ...(r.clear ? [] : ["not certain"])].join(" ");
};
const methyl = (on: number, of: number, from: number, d = 1.09): Row[] => [60, 180, 300].map((t) => ["H", on, d, of, 110, from, t]);

/** N-nitrosodimethylamine, its N-N as short as a double bond nearly and its N=O long, as they are. */
const nitrosamine = solid([["N"], ["N", 0, 1.3], ["O", 1, 1.25, 0, 114], ["C", 0, 1.45, 1, 120, 2, 0], ["C", 0, 1.45, 1, 120, 2, 180], ...methyl(3, 0, 1), ...methyl(4, 0, 1)]);

/** Porphine, flat, from its inner angles and lengths: N 2.05 from the middle, C-N 1.37, C-C 1.44 and 1.36 in the five-rings, 1.39 between them. */
function porphine(): Solid {
  const [atoms, bonds]: [Solid["atoms"], Solid["bonds"]] = [[], []];
  const put = (el: string, x: number, y: number, quarter: number) => { const t = (quarter * Math.PI) / 2; return atoms.push({ el, x: x * Math.cos(t) - y * Math.sin(t), y: x * Math.sin(t) + y * Math.cos(t), z: 0 }) - 1; };
  const bond = (a1: number, a2: number) => bonds.push({ a1, a2, order: 1 });
  const rings = [0, 1, 2, 3].map((q) => [["N", 2.05, 0], ["C", 2.874, -1.094], ["C", 4.253, -0.68], ["C", 4.253, 0.68], ["C", 2.874, 1.094], ["C", 2.401, 2.401]].map(([el, x, y]) => put(el as string, x as number, y as number, q)));
  rings.forEach(([n, a, b, c, d, m], q) => {
    for (const [i, j] of [[n, a], [a, b], [b, c], [c, d], [d, n], [d, m], [m, rings[(q + 1) % 4][1]]]) bond(i, j);
    bond(b, put("H", 4.92, -1.53, q));
    bond(c, put("H", 4.92, 1.53, q));
    bond(m, put("H", 3.165, 3.165, q));
    if (q % 2 === 0) bond(n, put("H", 1.04, 0, q));
  });
  return { atoms, bonds };
}

/** A ketone's oxygen, or methoxide's, on boron trifluoride. */
const onBoron = (carbonyl: boolean) => solid([
  ["C"], ["O", 0, carbonyl ? 1.24 : 1.42], ["B", 1, carbonyl ? 1.62 : 1.45, 0, 122],
  ...(carbonyl ? ([["C", 0, 1.48, 1, 121, 2, 0], ["C", 0, 1.48, 1, 119, 2, 180], ...methyl(3, 0, 1), ...methyl(4, 0, 1)] as Row[]) : methyl(0, 1, 2)),
  ...[60, 180, 300].map((t): Row => ["F", 2, 1.38, 1, 108, 0, t]),
]);

/** A six-ring, flat, from atom `at` on, its first bonded to atom `to` there, across from `of` (`from`, one beside that): its atoms' elements and bonds' lengths in turn. */
const sixRing = (at: number, els: string[], d: number[], to?: number, link = 0, of = 0, from = 0): Row[] => els.map((el, i): Row =>
  i === 0 ? (to == null ? [el] : [el, to, link, of, 120, from, 180]) : i === 1 ? (to == null ? [el, at, d[0]] : [el, at, d[0], to, 120, of, 0]) : [el, at + i - 1, d[i - 1], at + i - 2, 120, i === 2 ? to : at + i - 3, i === 2 && to != null ? 180 : 0]);
/** Methyl viologen, two pyridinium rings with the lengths of one each: a neutral molecule of the same atoms has two electrons more, and another's lengths. */
const viologen = () => {
  const d = [1.4, 1.37, 1.35, 1.35, 1.37, 1.4];
  const els = ["C", "C", "C", "N", "C", "C"];
  const rows: Row[] = [...sixRing(0, els, d), ...sixRing(6, els, d, 0, 1.48, 1, 2), ["C", 3, 1.48, 2, 120, 1, 180], ["C", 9, 1.48, 8, 120, 7, 180], ...[0, 6].flatMap((r) => [[1, 2, 3], [2, 1, 0], [4, 5, 0], [5, 4, 3]].map(([i, j, k]): Row => ["H", r + i, 1.08, r + j, 120, r + k, 180])), ...methyl(12, 3, 2), ...methyl(13, 9, 8)];
  return solid(rows, [[5, 0], [11, 6]]);
};
/** 1,4-Benzoquinone with the lengths of its dianion, a hydroquinone's. */
const quinone = () => solid([...sixRing(0, ["C", "C", "C", "C", "C", "C"], [1.42, 1.39, 1.42, 1.42, 1.39, 1.42]), ["O", 0, 1.29, 1, 120, 2, 180], ["O", 3, 1.29, 2, 120, 1, 180], ...[[1, 2, 3], [2, 1, 0], [4, 5, 0], [5, 4, 3]].map(([i, j, k]): Row => ["H", i, 1.08, j, 120, k, 180])], [[5, 0]]);
/** Octatetraene, flat, every bond of its chain as long as the next. */
const evened = () => solid([["C"], ["C", 0, 1.41], ...[2, 3, 4, 5, 6, 7].map((i): Row => ["C", i - 1, 1.41, i - 2, 124, i === 2 ? undefined : i - 3, i === 2 ? 0 : 180]), ["H", 0, 1.08, 1, 120, 2, 0], ["H", 0, 1.08, 1, 120, 2, 180], ...[1, 2, 3, 4, 5, 6].map((i): Row => ["H", i, 1.08, i + 1, 118, i === 6 ? i - 1 : i + 2, i === 6 ? 180 : 0]), ["H", 7, 1.08, 6, 120, 5, 0], ["H", 7, 1.08, 6, 120, 5, 180]]);

describe("bond orders of a file, where lengths alone would give charges", () => {
  it("are the neutral molecule's: a nitrosamine's N-N=O, not a cation of the same atoms", () => {
    expect(said(nitrosamine)).toBe("N1=O2");
  });
  it("are the neutral molecule's: a porphine's, eleven double bonds, two N with a hydrogen and no charge", () => {
    const r = read(porphine());
    expect([r.clear, r.bonds.filter((b) => b.order === 2).length, r.atoms.filter((a) => a.charge).length, r.atoms.filter((a) => a.el === "N").map((a) => a.hs)]).toEqual([true, 11, 0, [1, 0, 1, 0]]);
  });
  it("are the ion's where the lengths are: methyl viologen's two charges, and they are said", () => {
    const r = read(viologen());
    expect([r.ordersUnknown, r.unsaid.charge?.read, r.atoms.flatMap((a) => (a.charge ? [`${a.el}${a.from}`] : []))]).toEqual([false, 2, ["N3", "N9"]]);
  });
  it("give sulfur and phosphorus a higher valence to any neighbour: a sulfur diimide, two ylides, a phosphazene's P=N", () => {
    expect(said(solid([["S"], ["N", 0, 1.54], ["N", 0, 1.54, 1, 115], ["C", 1, 1.45, 0, 120, 2, 180], ["C", 2, 1.45, 0, 120, 1, 180], ...methyl(3, 1, 0), ...methyl(4, 2, 0)]))).toBe("N1=S0 N2=S0");
    const onto = (el: string, end: Row, rest: Row[]): Solid => solid([[el], ["C", 0, 1.68], ["C", 0, 1.81, 1, 112], end, ["C", 0, 1.81, 1, 112, 2, 240], ["H", 1, 1.08, 0, 120, 2, 90], ["H", 1, 1.08, 0, 120, 2, 270], ...methyl(2, 0, 1), ...methyl(4, 0, 1), ...rest]);
    expect(said(onto("S", ["O", 0, 1.46, 1, 114, 2, 120], []))).toBe("C1=S0 O3=S0");
    expect(said(onto("P", ["C", 0, 1.81, 1, 112, 2, 120], methyl(3, 0, 1)))).toBe("C1=P0");
  });
  it("tell sulfur trioxide, flat, from a sulfite's three oxygens, which are a pyramid", () => {
    const ethene: Row[] = [["C", -1, 0, 0, 0], ["C", 4, 1.33], ["H", 4, 1.08, 5, 121], ["H", 4, 1.08, 5, 121, 6, 180], ["H", 5, 1.08, 4, 121, 6, 0], ["H", 5, 1.08, 4, 121, 6, 180]];
    const beside = (o: Row[]) => { const s = solid([["S"], ...o, ...ethene]); s.atoms.forEach((a, i) => { if (i > 3) a.z += 5; }); return s; };
    expect(said(beside([["O", 0, 1.43], ["O", 0, 1.43, 1, 120], ["O", 0, 1.43, 1, 120, 2, 180]]))).toBe("C4=C5 O1=S0 O2=S0 O3=S0");
    expect(said(beside([["O", 0, 1.52], ["O", 0, 1.52, 1, 106], ["O", 0, 1.52, 1, 106, 2, 113]]))).toMatch(/^C4=C5 O\d=S0 O\d- O\d-$/);
    // (drawn a little out of its plane by the ethene, 347 degrees about its S)
    expect(said(beside([["O", 0, 1.43], ["O", 0, 1.43, 1, 111], ["O", 0, 1.43, 1, 111, 2, 143]]))).toBe("C4=C5 O1=S0 O2=S0 O3=S0");
  });
  it("leave a pair of charges as it is written where no uncharged molecule has the atoms: nitrous oxide's", () => {
    expect(said(solid([["N"], ["N", 0, 1.13], ["O", 1, 1.18, 0, 179.9]]))).toBe("N0=N1 N1=O2 N0- N1+");
  });
  it("have a carbonyl's C=O kept where it lends a boron a pair, and an alkoxide's oxygen single there", () => {
    expect(said(onBoron(true))).toBe("C0=O1 O1+ B2-");
    expect(said(onBoron(false))).toMatch(/^B2-/);
  });
});

/** Benzene, its bonds long and short in turn, by `shift` either way: 0.13 is more than a benzene's ever are. */
const ring = (shift: number): Solid => {
  const s = solid([["C"], ["C", 0, 1.4 + shift], ["C", 1, 1.4 - shift, 0, 120], ["C", 2, 1.4 + shift, 1, 120, 0, 0], ["C", 3, 1.4 - shift, 2, 120, 1, 0], ["C", 4, 1.4 + shift, 3, 120, 2, 0], ...[0, 1, 2, 3, 4, 5].map((i): Row => ["H", i, 1.08, (i + 1) % 6, 120, (i + 2) % 6, 180])], [[5, 0]]);
  return s;
};

describe("bond orders of a calculation's structure, its charge and spin said", () => {
  it("are not doubted for lengths far from their bonds': how many electrons it has is known", () => {
    const poor = ring(0.13);
    expect(said(poor)).toMatch(/not certain$/);
    expect(said(poor, { charge: 0, multiplicity: 1 })).not.toMatch(/not certain$/);
    expect(read(poor, { charge: 0, multiplicity: 1 }).clear).toBe(true);
  });
  it("are not asked whether it has two electrons more: a chain of evened lengths, a quinone with its dianion's", () => {
    for (const s of [evened(), quinone()]) expect([read(s).clear, read(s, { charge: 0, multiplicity: 1 }).clear, read(s, { charge: 0, multiplicity: 1 }).unsaid.ran]).toEqual([false, true, null]);
  });
  it("are asked so still where the file holds two molecules: the charge is of both together", () => {
    const [one, other] = [quinone(), evened()];
    const n = one.atoms.length;
    const both: Solid = { atoms: [...one.atoms, ...other.atoms.map((a) => ({ ...a, z: a.z + 5 }))], bonds: [...one.bonds, ...other.bonds.map((b) => ({ ...b, a1: b.a1 + n, a2: b.a2 + n }))] };
    expect(read(both, { charge: 0, multiplicity: 1 }).clear).toBe(false);
  });
  it("are held to the calculation where they need another charge, or it has unpaired electrons", () => {
    expect(read(nitrosamine, { charge: 1, multiplicity: 1 }).unsaid.ran).toEqual({ charge: 1, multiplicity: 1 });
    expect(read(ring(0.13), { charge: 0, multiplicity: 3 }).clear).toBe(false);
  });
});

/** The hydrogens of a flat ring's atoms `at`, each in the ring's plane, away from it: the ring from atom `r` on, of six. */
const ringH = (r: number, at: number[]): Row[] => at.map((i): Row => ["H", r + i, 1.08, r + ((i + 1) % 6), 120, r + ((i + 2) % 6), 180]);
/** A phenyl's six carbons from atom `at` on, its first on atom `to`, `link` long, and its lengths. */
const phenyl = (at: number, to: number, link: number, of: number, from: number, d = [1.4, 1.385, 1.39, 1.39, 1.385]) => sixRing(at, ["C", "C", "C", "C", "C", "C"], d, to, link, of, from);

describe("bond orders of a conjugated molecule whose electrons are shared unevenly", () => {
  it("are given to a donor and an acceptor across a ring: a dimethylaminobenzylidene malononitrile, quinoid but whole", () => {
    // N-ring-CH=C(CN)2: every bond of the way between lies between a double's length and a single's
    const s = solid([
      ...sixRing(0, ["C", "C", "C", "C", "C", "C"], [1.417, 1.37, 1.412, 1.412, 1.37]), ["N", 0, 1.35, 1, 120, 2, 180], ["C", 6, 1.455, 0, 120, 1, 0], ["C", 6, 1.455, 0, 120, 1, 180],
      ["C", 3, 1.42, 2, 120, 1, 180], ["C", 9, 1.37, 3, 128, 2, 0], ["C", 10, 1.415, 9, 120, 3, 0], ["C", 10, 1.415, 9, 120, 3, 180], ["N", 11, 1.16, 10, 179, 9, 0], ["N", 12, 1.16, 10, 179, 9, 0],
      ...ringH(0, [1, 2, 4, 5]), ["H", 9, 1.09, 3, 116, 2, 180], ...methyl(7, 6, 0), ...methyl(8, 6, 0),
    ], [[5, 0]]);
    expect(said(s)).toBe("C0=C5 C10=C9 C1=C2 C3=C4 C11#N13 C12#N14".split(" ").sort().join(" "));
  });
  it("are given to a molecule whose rings share a donor's pair: isobenzofuran's four double bonds, two of them outside its six-ring", () => {
    // (its places for C-O 1.34, C=C 1.38 and 1.36, C-C 1.44, 1.41 and 1.42; the other half is its mirror image)
    const half: [string, number, number][] = [["C", -0.7215, 0], ["C", -1.42, -1.229], ["C", -0.71, -2.39], ["C", -1.078, 1.331], ["H", -2.5, -1.2], ["H", -1.24, -3.33], ["H", -2.1, 1.69]];
    const atoms = [...half, ...half.map(([el, x, y]) => [el, -x, y] as const), ["O", 0, 2.127] as const].map(([el, x, y]) => ({ el, x, y, z: 0 }));
    const bonds = [...[[0, 1], [1, 2], [0, 3], [1, 4], [2, 5], [3, 6]].flatMap(([a, b]) => [[a, b], [a + 7, b + 7]]), [0, 7], [2, 9], [3, 14], [10, 14]].map(([a1, a2]) => ({ a1, a2, order: 1 }));
    expect(said({ atoms, bonds })).toBe("C0=C3 C10=C7 C1=C2 C8=C9");
  });
  it("are given to a zwitterion as it is written: 3-hydroxypyridine's, its hydrogen on the nitrogen", () => {
    const s = solid([...sixRing(0, ["C", "C", "C", "C", "N", "C"], [1.44, 1.375, 1.395, 1.34, 1.335]), ["O", 0, 1.26, 1, 120, 2, 180], ...ringH(0, [1, 2, 3, 5]), ["H", 4, 1.01, 5, 120, 0, 180]], [[5, 0]]);
    expect(said(s)).toMatch(/ N4\+ O6-$/);
  });
  it("count a cumulated group's electrons as they are: a ketene's four, a sulfinylamine's four", () => {
    const ketene = solid([["C"], ["C", 0, 1.32], ["O", 1, 1.17, 0, 179.9], ["C", 0, 1.47, 1, 121], ...phenyl(3, 0, 1.47, 1, 2).slice(1), ...phenyl(9, 0, 1.48, 1, 3).map((r, i): Row => (i ? r : ["C", 0, 1.48, 1, 119, 3, 180])), ...ringH(3, [1, 2, 3, 4, 5]), ...ringH(9, [1, 2, 3, 4, 5])], [[8, 3], [14, 9]]);
    expect([read(ketene).clear, said(ketene).split(" ").length, said(ketene).startsWith("C0=C1 "), said(ketene).includes("C1=O2")]).toEqual([true, 8, true, true]);
    const sulfinyl = solid([["O"], ["S", 0, 1.47], ["N", 1, 1.53, 0, 118], ...phenyl(3, 2, 1.385, 1, 0), ...ringH(3, [1, 2, 3, 4, 5])], [[8, 3]]);
    expect(said(sulfinyl)).toMatch(/N2=S1 O0=S1$/);
  });
  it("leave a ring of four its long and its short bonds: cyclobutadiene", () => {
    expect(said(solid([["C"], ["C", 0, 1.34], ["C", 1, 1.56, 0, 90], ["C", 2, 1.34, 1, 90, 0, 0], ["H", 0, 1.08, 1, 135, 2, 180], ["H", 1, 1.08, 0, 135, 3, 180], ["H", 2, 1.08, 3, 135, 0, 180], ["H", 3, 1.08, 2, 135, 1, 180]], [[3, 0]]))).toBe("C0=C1 C2=C3");
  });
  it("are not given silently to a radical whose lengths they are not: phenoxyl's, read as a phenolate", () => {
    // (its C-O 1.25, then 1.45, 1.37 and 1.40 round the ring; a phenolate's are 1.27, 1.44, 1.38 and 1.40)
    const at: [string, number, number][] = [["C", 0, 0], ["C", 1.234, 0.759], ["C", 1.215, 2.126], ["C", 0, 2.819], ["C", -1.215, 2.126], ["C", -1.234, 0.759], ["O", 0, -1.25], ["H", 2.18, 0.24], ["H", 2.15, 2.66], ["H", 0, 3.9], ["H", -2.15, 2.66], ["H", -2.18, 0.24]];
    const s: Solid = { atoms: at.map(([el, x, y]) => ({ el, x, y, z: 0 })), bonds: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]].map(([a1, a2]) => ({ a1, a2, order: 1 })) };
    expect(said(s)).toMatch(/O6- not certain$/);
  });
});

describe("a file with hydrogens missing", () => {
  /** Two carbons, one bond `d` long, each with two others at a saturated atom's angles: an ethane's with a hydrogen of each left out. */
  const pair = (d: number, angle: number, turn: number) => solid([["C"], ["C", 0, d], ["H", 0, 1.09, 1, angle], ["H", 0, 1.09, 1, angle, 2, turn], ["H", 1, 1.09, 0, angle, 2, 180], ["H", 1, 1.09, 0, angle, 2, 180 + turn]]);
  it("is told by its carbons' angles where a poor length does not tell: no double bond between two that are not flat", () => {
    expect(said(pair(1.41, 110, 120))).toBe("C0=C1 not certain");
    expect(said(pair(1.41, 120, 180))).toBe("C0=C1");
    // (by its length alone, as it is in a good structure)
    expect(said(pair(1.53, 120, 180))).toBe("C0=C1 not certain");
  });
  it("is not told by an ylide's carbon, which is no flatter than an amine's nitrogen", () => {
    const ylide = solid([["P"], ["C", 0, 1.68], ...[0, 120, 240].map((t): Row => ["C", 0, 1.81, 1, 112, t ? 2 : undefined, t]), ["H", 1, 1.09, 0, 110, 2, 60], ["H", 1, 1.09, 0, 110, 2, 180], ...methyl(2, 0, 1), ...methyl(3, 0, 1), ...methyl(4, 0, 1)]);
    expect(said(ylide)).toBe("C1=P0");
  });
  it("is not taken for one by a bond to a carbon that has all four of its own, however short", () => {
    const acetone = (d: number) => solid([["C"], ["O", 0, 1.22], ["C", 0, 1.5, 1, 121], ["C", 0, d, 1, 121, 2, 180], ...methyl(2, 0, 1), ...methyl(3, 0, 1)]);
    expect([said(acetone(1.5)), said(acetone(1.33))]).toEqual(["C0=O1", "C0=O1"]);
  });
  it.each<[string, () => Solid]>([
    ["an alcohol's O-H and C-H", () => solid([["C"], ["O", 0, 1.42], ["C", 0, 1.52, 1, 110], ["H", 0, 1.09, 1, 109, 2, 120], ...methyl(2, 0, 1)])],
    ["an amine's N-H and C-H", () => solid([["C"], ["N", 0, 1.46], ["C", 0, 1.52, 1, 110], ["H", 0, 1.09, 1, 109, 2, 120], ["H", 1, 1.01, 0, 110, 2, 180], ...methyl(2, 0, 1)])],
    ["a methyl's three, but one", () => solid([["C"], ["C", 0, 1.53], ["C", 1, 1.53, 0, 112], ...methyl(0, 1, 2).slice(0, 2), ["H", 1, 1.09, 0, 109, 2, 120], ["H", 1, 1.09, 0, 109, 2, 240], ...methyl(2, 1, 0)])],
    ["a cation's charge, and an anion's", () => solid([["C"], ["O", 0, 1.38], ["C", 0, 1.52, 1, 112], ["H", 0, 1.1, 1, 112, 2, 122], ["H", 0, 1.1, 1, 112, 2, 238], ...methyl(2, 0, 1)])],
  ])("is never given for what it is not: %s", (_, make) => {
    const r = read(make());
    expect(r.clear && !r.unsaid.charge).toBe(false);
  });
});
