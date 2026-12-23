import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { cageFlat, cageRoundRing, onOneSide } from "./cageFlat";
import { layout2D, measureLaidOut, type Layout2D } from "./engine";
import { segmentsCross } from "./geometry";
import { perceive, type LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

// A cage laid flat, its one-atom bridges inside its outline (cageFlat.ts; docs/LAYOUT-2D.md, *A cage laid flat*). The known answers: the
// configuration given, read from the marks alone by the signed volume of the bonds as they stand on paper (`readFromMarks`, which asks
// nothing of the layout or of Meno's reader); and the shape - regular rings, the bridges inside, one bond over another.

/** The ketal of four rings of the halichondrins with the pyran fused on it, a methyl where the large ring goes on: atoms by their place in it. */
const ketal = "C[C@]45C[C@@H]6[C@H](O4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H]8[C@@H](O7)CC[C@@H](O8)C";
const [K, A, B, O4, C, D, O6, E, O5, F, G] = [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const mirrored = ketal.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));
const eribulin = "C[C@@H]1C[C@@H]2CC[C@H]3C(=C)C[C@@H](O3)CC[C@]45C[C@@H]6[C@H](O4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H]8[C@@H](O7)CC[C@@H](O8)CC(=O)C[C@H]9[C@H](C[C@H](C1=C)O2)O[C@@H]([C@@H]9OC)C[C@@H](CN)O";
const sBridged = "C[C@]45C[C@@H]6[C@H](S4)[C@H]7[C@@H](S6)[C@@H](O5)[C@@H](C)[C@@H](O7)C";
const longer = "C[C@]45CC[C@@H]6[C@H](O4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H](C)[C@@H](O7)C";

const drawn = (smiles: string) => {
  const input = fromSmiles(smiles);
  return { input, d: layout2D(input) };
};
const given = (input: LayoutInput) => input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
const bare = (input: LayoutInput, d: Layout2D) => given(input).filter((a) => !d.wedges.some((w) => w.from === a));
const apart = (d: Layout2D, a: number, b: number) => Math.hypot(d.x[a] - d.x[b], d.y[a] - d.y[b]);
const mark = (d: Layout2D, from: number, to: number) => d.wedges.find((w) => w.from === from && w.to === to)?.stereo;

/** The centres given whose marks do not say what is given, by the signed volume of each one's bonds: a wedge from it up, hashes down, an H not drawn opposite the rest. */
function readFromMarks(input: LayoutInput, d: Layout2D): number[] {
  return given(input).filter((c) => {
    const { neighbours, volume } = input.atoms[c].tetra!;
    const way = (x: number, y: number, to: number) => {
      const l = Math.hypot(x - d.x[c], y - d.y[c]);
      const stereo = d.wedges.find((w) => w.from === c && (to < 0 ? w.to < 0 : w.to === to))?.stereo;
      return [(x - d.x[c]) / l, (y - d.y[c]) / l, stereo === "up" ? 1 : stereo === "down" ? -1 : 0];
    };
    const bonds = neighbours.filter((n) => n >= 0).map((n) => way(d.x[n], d.y[n], n));
    const h = d.hydrogens.find((q) => q.on === c);
    const rest = [0, 1, 2].map((k) => -bonds.reduce((s, b) => s + b[k], 0));
    const own = neighbours.map((n) => (n >= 0 ? bonds[neighbours.filter((m) => m >= 0).indexOf(n)] : h ? way(h.at.x, h.at.y, -1) : rest));
    const [u, v, w] = [1, 2, 3].map((i) => own[i].map((q, k) => q - own[0][k]));
    const says = u[0] * (v[1] * w[2] - v[2] * w[1]) + u[1] * (v[2] * w[0] - v[0] * w[2]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
    return Math.sign(says) !== -volume;
  });
}
const at = (d: Layout2D, a: number) => ({ x: d.x[a], y: d.y[a] });

/** Every two bonds that cross as drawn. */
const crossingsOf = ({ bonds }: LayoutInput, d: Layout2D) =>
  bonds.flatMap((p, i) =>
    bonds.slice(i + 1).filter((q) => p.a !== q.a && p.a !== q.b && p.b !== q.a && p.b !== q.b && segmentsCross(at(d, p.a), at(d, p.b), at(d, q.a), at(d, q.b))).map((q) => [p, q]),
  );
const NONE = { overlaps: 0, crossings: 0, clashes: 0, misshapenRings: 0 };

describe("a cage laid flat", () => {
  it("is read by marks alone as such drawings are: alanine and cholesterol, one centre and eight", () => {
    for (const [smiles, n] of [["C[C@@H](C(=O)O)N", 1], ["C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C", 8]] as const) {
      const { input, d } = drawn(smiles);
      expect(given(input).length).toBe(n);
      expect(readFromMarks(input, d)).toEqual([]);
    }
  }, measured(1500));

  it.each(Object.entries({ ketal, mirrored, eribulin, sBridged, longer }))("has a mark at every centre given, each saying what is given, and no fault: %s", (_name, smiles) => {
    const { input, d } = drawn(smiles);
    expect(d.solid.some(Boolean)).toBe(false);
    expect(bare(input, d)).toEqual([]);
    expect(readFromMarks(input, d)).toEqual([]);
    expect(notAsGiven(input, d)).toEqual([]);
    expect(measureLaidOut(input, d)).toMatchObject(NONE);
  }, measured(4000));

  it("has the six that takes the fused ring, and that ring, regular and edge to edge", () => {
    const { input, d } = drawn(ketal);
    const sixes = perceive(input).rings.filter((r) => r.length === 6 && [F, G].every((a) => r.includes(a)));
    expect(sixes.length).toBe(2);
    for (const r of sixes) {
      const [x, y] = [d.x, d.y].map((v) => r.reduce((s, a) => s + v[a], 0) / 6);
      for (const [i, a] of r.entries()) {
        expect(Math.hypot(d.x[a] - x, d.y[a] - y)).toBeCloseTo(1, 2);
        expect(apart(d, a, r[(i + 1) % 6])).toBeCloseTo(1, 2);
      }
    }
  }, measured(1500));

  it("has two of its O's inside its outline, each marked from both ends, the ketal's two bonds one up and one down", () => {
    const { d } = drawn(ketal);
    expect([mark(d, B, O4), mark(d, K, O4)]).toEqual(["up", "up"]);
    expect([mark(d, D, O6), mark(d, A, O6)]).toEqual(["up", "down"]);
    expect([mark(d, E, O5), mark(d, K, O5)]).toEqual(["up", "down"]);
    // (and the centre between the outline and the base, and the two of the fusion, by an H)
    expect([C, F, G].map((a) => d.hydrogens.some((h) => h.on === a))).toEqual([true, true, true]);
    // (no mark on a bond between two centres)
    for (const w of d.wedges) expect([K, A, B, C, D, E, F, G]).not.toContain(w.to);
  }, measured(1500));

  it("has one bond over another and no more, the one in front a wedge", () => {
    for (const smiles of [ketal, mirrored, eribulin]) {
      const { input, d } = drawn(smiles);
      const crossing = crossingsOf(input, d);
      expect(crossing.length).toBe(1);
      const high = crossing[0].map((b) => (d.depth[b.a] ?? 0) + (d.depth[b.b] ?? 0));
      const front = crossing[0][high[0] > high[1] ? 0 : 1];
      if (smiles !== eribulin) expect([front.a, front.b].sort((p, q) => p - q)).toEqual([B, O4]);
      // (in eribulin, the side the cage is seen from is chosen with the large ring closed round it)
      expect(mark(d, front.a, front.b) ?? mark(d, front.b, front.a)).toBe("up");
    }
  }, measured(6000));

  it("leaves a centre not given without a mark, the others marked", () => {
    const { input, d } = drawn(ketal.replace("[C@@H](O6)", "C(O6)"));
    expect(d.solid.some(Boolean)).toBe(false);
    expect(given(input)).not.toContain(D);
    expect(d.wedges.filter((w) => w.from === D)).toEqual([]);
    expect(bare(input, d)).toEqual([]);
    expect(readFromMarks(input, d)).toEqual([]);
  }, measured(2500));

  it("has no two bonds at an atom closer than 41 degrees, and no letter within 0.7 of the crossing", () => {
    const { input, d } = drawn(ketal);
    const way = (from: number, to: number) => Math.atan2(d.y[to] - d.y[from], d.x[to] - d.x[from]);
    const between = input.atoms.flatMap((_, a) => {
      const ways = input.bonds.flatMap((b) => (b.a === a ? [way(a, b.b)] : b.b === a ? [way(a, b.a)] : [])).sort((p, q) => p - q);
      return ways.slice(1).map((w, i) => w - ways[i]).concat(ways.length > 1 ? [ways[0] + 2 * Math.PI - ways[ways.length - 1]] : []);
    });
    expect((Math.min(...between) * 180) / Math.PI).toBeGreaterThan(41);
    const [p, q, r, s] = crossingsOf(input, d)[0].flatMap((b) => [at(d, b.a), at(d, b.b)]);
    const along = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / ((q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x));
    const place = { x: p.x + along * (q.x - p.x), y: p.y + along * (q.y - p.y) };
    const letters = input.atoms.flatMap((a, i) => (a.el === "C" ? [] : [Math.hypot(d.x[i] - place.x, d.y[i] - place.y)]));
    expect(Math.min(...letters)).toBeGreaterThan(0.7);
  }, measured(1500));

  it("has its marks with no H drawn as well, where none are asked", () => {
    for (const smiles of [ketal, eribulin]) {
      const input: LayoutInput = { ...fromSmiles(smiles), stereoHydrogens: "none" };
      const d = layout2D(input);
      expect(d.hydrogens).toEqual([]);
      expect(d.solid.some(Boolean)).toBe(false);
      expect(bare(input, d)).toEqual([]);
      expect(readFromMarks(input, d)).toEqual([]);
      expect(measureLaidOut(input, d)).toMatchObject(NONE);
    }
  }, measured(5000));

  it("is the same drawing whatever order the atoms come in", () => {
    const { input, d } = drawn(ketal);
    for (const seed of SHUFFLE_SEEDS.slice(0, 3)) {
      const other = shuffled(input, seed);
      expect(asSeen(other, layout2D(other))).toEqual(asSeen(input, d));
    }
  }, measured(4000));
});

describe("a flat cage's places", () => {
  // (asked of the cage itself: a whole molecule is put into an order of its own before it is laid out, a cage in a large ring into the
  // one its molecule has)
  it("are the same to the last digits whatever order its atoms come in", () => {
    const between = (input: LayoutInput) => {
      const mol = perceive(input);
      const at = [...cageFlat(mol, mol.systems[0])!.pos.values()];
      return at.flatMap((p, i) => at.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y))).sort((p, q) => p - q);
    };
    for (const smiles of [ketal, longer, sBridged]) {
      const input = fromSmiles(smiles);
      const known = between(input);
      for (const seed of SHUFFLE_SEEDS.slice(0, 3)) between(shuffled(input, seed)).forEach((v, i) => expect(v).toBeCloseTo(known[i], 9));
    }
  }, measured(6000));
});

describe("a cage that is not laid flat", () => {
  it.each([
    ["with an NH for a bridge, its H on the bonds beside it", "C[C@]45C[C@@H]6[C@H](N4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H](C)[C@@H](O7)C"],
    ["with a CH2 for a bridge, a bend in one bond to a reader", "C[C@]45C[C@@H]6[C@H](C4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H](C)[C@@H](O7)C"],
    ["adamantane", "C1C2CC3CC1CC(C2)C3"],
    ["tetrodotoxin's", "[C@@H]1([C@@H]2[C@@H]3[C@H](NC(=N)N[C@]34[C@@H]([C@H]1O[C@@]([C@H]4O)(O2)O)O)O)O"],
  ])("is drawn as its solid: %s", (_name, smiles) => {
    expect(drawn(smiles).d.solid.some(Boolean)).toBe(true);
  }, measured(2500));

  it("is one with none of its centres given: there is no mark to make room for, and it stays as its solid", () => {
    const { input, d } = drawn(longer.replace(/\[(C)@+H?\]/g, "$1"));
    expect(given(input)).toEqual([]);
    expect(d.solid.some(Boolean)).toBe(true);
    expect(drawn(longer).d.solid.some(Boolean)).toBe(false);
  }, measured(2500));
});

// A cage laid flat round a three-membered ring on its one-atom bridge (docs/LAYOUT-2D.md, *A cage opened round its epoxide*): the
// nucleus of the trichothecenes. The known answers: the configuration given, from the marks alone (`readFromMarks`), and the shape.
const nucleus = "CC(=O)O[C@@H]2C[C@@H]3[C@]4([C@]2([C@]5(CCC(=C[C@H]5O3)C)COC(=O)C)C)CO4";
const [ESTER_C, CH2, O_C, SPIRO, METHYL_C, HEAD, OXANE_C, OXANE_O, EPOXIDE_C, EPOXIDE_O] = [4, 5, 6, 7, 8, 9, 14, 15, 23, 24];
const verrucarin = "C[C@@H]1CCOC(=O)/C=C/C=C\\C(=O)O[C@@H]2C[C@@H]3[C@]4([C@]2([C@]5(CCC(=C[C@H]5O3)C)COC(=O)[C@H]1O)C)CO4";
const other = (smiles: string) => smiles.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));

/** The widest angle at an atom with no bond of its own in it, in degrees. */
const widest = (d: Layout2D, a: number, near: readonly number[]) => {
  const ways = near.map((b) => (Math.atan2(d.y[b] - d.y[a], d.x[b] - d.x[a]) * 180) / Math.PI).sort((p, q) => p - q);
  return Math.max(...ways.map((t, k) => (k ? t - ways[k - 1] : t + 360 - ways[ways.length - 1])));
};

describe("a cage opened round its epoxide", () => {
  it("shows every centre given, the epoxide's carbon among them, in either mirror form", () => {
    for (const smiles of [nucleus, other(nucleus)]) {
      const { input, d } = drawn(smiles);
      expect(readFromMarks(input, d)).toEqual([]);
      expect(notAsGiven(input, d)).toEqual([]);
      expect(d.wedges.some((w) => w.from === SPIRO)).toBe(true);
      expect(d.solid.some(Boolean)).toBe(false);
    }
  });

  it("has the ring of six regular, the epoxide out of it with the carbon's four bonds all round, and nothing on anything", () => {
    const { input, d } = drawn(nucleus);
    const six = [SPIRO, METHYL_C, HEAD, OXANE_C, OXANE_O, O_C];
    const side = apart(d, SPIRO, METHYL_C);
    six.forEach((a, k) => expect(apart(d, a, six[(k + 1) % 6])).toBeCloseTo(side, 6));
    six.forEach((a, k) => expect(apart(d, a, six[(k + 2) % 6])).toBeCloseTo(side * Math.sqrt(3), 6));
    const middle = { x: six.reduce((t, a) => t + d.x[a], 0) / 6, y: six.reduce((t, a) => t + d.y[a], 0) / 6 };
    for (const a of [EPOXIDE_C, EPOXIDE_O]) expect(Math.hypot(d.x[a] - middle.x, d.y[a] - middle.y)).toBeGreaterThan(1.5 * side);
    expect(widest(d, SPIRO, [METHYL_C, O_C, EPOXIDE_C, EPOXIDE_O])).toBeLessThan(125);
    // (the five round it: its three bonds of its own near alike, and no longer than the epoxide needs)
    const own = [[METHYL_C, ESTER_C], [ESTER_C, CH2], [CH2, O_C]].map(([a, b]) => apart(d, a, b) / side);
    expect(Math.max(...own) - Math.min(...own)).toBeLessThan(0.25);
    expect(Math.max(...own)).toBeLessThan(1.9);
    const m = measureLaidOut(input, d);
    expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
  });

  it("has the epoxide's O on the side away from the ring's O", () => {
    const { d } = drawn(nucleus);
    expect(apart(d, EPOXIDE_O, OXANE_O)).toBeGreaterThan(apart(d, EPOXIDE_C, OXANE_O));
  });

  it("is the same with no configuration given, where nothing is marked", () => {
    const [marked, plain] = [drawn(nucleus), drawn(nucleus.replace(/\[(C)@+H?\]/g, "$1"))];
    expect(plain.d.wedges).toEqual([]);
    for (const [a, b] of [[SPIRO, EPOXIDE_O], [ESTER_C, CH2], [O_C, EPOXIDE_C], [HEAD, ESTER_C]]) expect(apart(plain.d, a, b)).toBeCloseTo(apart(marked.d, a, b), 6);
  });

  it("is drawn so in a large ring, every centre shown", () => {
    const { input, d } = drawn(verrucarin);
    expect(readFromMarks(input, d)).toEqual([]);
    expect(notAsGiven(input, d)).toEqual([]);
    const m = measureLaidOut(input, d);
    expect([m.overlaps, m.crossings, m.clashes]).toEqual([0, 0, 0]);
  }, measured(30_000));

  it("is the same drawing whatever order the atoms come in", () => {
    const input = fromSmiles(nucleus);
    const as = asSeen(input, layout2D(input));
    for (const seed of SHUFFLE_SEEDS) {
      const s = shuffled(input, seed);
      expect(asSeen(s, layout2D(s))).toEqual(as);
    }
  }, measured(30_000));

  it("is not made for a group on the epoxide, which has no room in it, nor for a cage with none: the first is drawn as its solid, every centre shown", () => {
    const grouped = drawn(nucleus.replace(/CO4$/, "[C@@H](C)O4"));
    const system = (smiles: string) => {
      const mol = perceive(fromSmiles(smiles));
      return { mol, sys: mol.systems[mol.systemOf[SPIRO]] };
    };
    const { mol, sys } = system(nucleus.replace(/CO4$/, "[C@@H](C)O4"));
    expect(cageRoundRing(mol, sys)).toBeNull();
    expect(notAsGiven(grouped.input, grouped.d)).toEqual([]);
    expect(grouped.d.solid.some(Boolean)).toBe(true);
    const plain = system(ketal);
    expect(cageRoundRing(plain.mol, plain.sys)).toBeNull();
  }, measured(30_000));
});

describe("an atom with its ring bonds on one side", () => {
  // (methylenecyclohexane's oxirane, 1-oxaspiro[2.5]octane: the spiro atom has four bonds in its system)
  const mol = perceive(fromSmiles("C1CCCCC12CO2"));
  const sys = mol.systems[0];
  const at = (turn: number) => {
    const p = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
    const pos = new Map(sys.atoms.map((a) => [a, { x: 5, y: a }]));
    pos.set(5, { x: 0, y: 0 });
    [[4, 0], [0, 120], [6, turn], [7, turn + 40]].forEach(([a, t]) => pos.set(a, p(t)));
    return pos;
  };
  it("is one with the four within half a turn, not one with a bond beyond it", () => {
    expect(onOneSide(mol, sys, at(30))).toEqual([5]);
    expect(onOneSide(mol, sys, at(139))).toEqual([5]);
    expect(onOneSide(mol, sys, at(141))).toEqual([]);
    expect(onOneSide(mol, sys, at(220))).toEqual([]);
  });
});
