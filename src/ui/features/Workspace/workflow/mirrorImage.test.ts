import { describe, expect, it } from "vitest";
import { rmsd } from "../../../../lib/chem/rigidFit";
import { setEntries, type SetEntry } from "./entries";
import { runMeno } from "./meno";

type V = [number, number, number];
type Mol = { atoms: { el: string; charge?: number }[]; bonds: { a1: number; a2: number; order: number }[] };
type Shape = Mol & { xyz: V[] };

const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const d = Math.hypot(...a);
  return [a[0] / d, a[1] / d, a[2] / d];
};
const rad = (deg: number) => (deg * Math.PI) / 180;

/** A molecule put together by hand, an atom at a time, from plain bond lengths, angles and torsions (degrees). */
class Build {
  readonly atoms: { el: string; charge?: number }[] = [];
  readonly bonds: { a1: number; a2: number; order: number }[] = [];
  readonly xyz: V[] = [];
  at(el: string, p: V, on: number[] = [], order = 1): number {
    this.atoms.push({ el });
    this.xyz.push(p);
    for (const o of on) this.bonds.push({ a1: o, a2: this.atoms.length - 1, order });
    return this.atoms.length - 1;
  }
  /** An atom on `a`, at `angle` from `b`, turned `torsion` about a-b from `c`. */
  turned(el: string, a: number, b: number, c: number, torsion: number, long = 1.09, angle = 109.5, order = 1): number {
    const u = unit(add(this.xyz[a], this.xyz[b], -1));
    const n = unit(cross(add(this.xyz[b], this.xyz[c], -1), u));
    const m = cross(n, u);
    const [t, w] = [rad(180 - angle), rad(torsion)];
    const v = add(add([u[0] * Math.cos(t), u[1] * Math.cos(t), u[2] * Math.cos(t)], m, Math.sin(t) * Math.cos(w)), n, Math.sin(t) * Math.sin(w));
    return this.at(el, add(this.xyz[a], v, long), [a], order);
  }
  /** The two groups that fill a carbon of two bonds, the first over the plane of i, a and j, the second under it. */
  two(a: number, i: number, j: number, els: [string, string] = ["H", "H"], longs: [number, number] = [1.09, 1.09]): number[] {
    const [u, w] = [unit(add(this.xyz[i], this.xyz[a], -1)), unit(add(this.xyz[j], this.xyz[a], -1))];
    const out = unit([-u[0] - w[0], -u[1] - w[1], -u[2] - w[2]]);
    const n = unit(cross(u, w));
    return ([1, -1] as const).map((s, k) => this.at(els[k], add(this.xyz[a], add([out[0] * Math.cos(rad(54.75)), out[1] * Math.cos(rad(54.75)), out[2] * Math.cos(rad(54.75))], n, s * Math.sin(rad(54.75))), longs[k]), [a]));
  }
  methyl(a: number, b: number, c: number, from = 180): number[] {
    return [0, 120, 240].map((t) => this.turned("H", a, b, c, from + t));
  }
}
/** Two atoms bonded, and a third at 112 degrees on the second: a chain begun. */
function chain(els: [string, string, string], longs = [1.53, 1.53]): Build {
  const b = new Build();
  b.at(els[0], [0, 0, 0]);
  b.at(els[1], [longs[0], 0, 0], [0]);
  b.at(els[2], [longs[0] - longs[1] * Math.cos(rad(112)), longs[1] * Math.sin(rad(112)), 0], [1]);
  return b;
}
/** Butane, its four carbons turned by `w`. */
function butane(w: number): Shape {
  const b = chain(["C", "C", "C"]);
  b.turned("C", 2, 1, 0, w, 1.53, 112);
  b.two(1, 0, 2);
  b.two(2, 1, 3);
  b.methyl(0, 1, 2);
  b.methyl(3, 2, 1);
  return b;
}
/** Ethanol, H-O-C-C turned by `w`: C, C, O, then CH2's two H, the methyl's three, the OH's. */
function ethanol(w: number): Shape {
  const b = chain(["C", "C", "O"], [1.53, 1.42]);
  b.two(1, 0, 2);
  b.methyl(0, 1, 2);
  b.turned("H", 2, 1, 0, w, 0.96, 108);
  return b;
}
/** 1,2-dichloroethane, its two chlorines turned by `w`. */
function dichloroethane(w: number): Shape {
  const b = chain(["Cl", "C", "C"], [1.78, 1.53]);
  b.turned("Cl", 2, 1, 0, w, 1.78, 112);
  b.two(1, 0, 2);
  b.two(2, 1, 3);
  return b;
}
/** Propane-1,3-diol: O, C, C, C, O, turned about its two C-C bonds by `c` and `d`, its two OH by `a` and `e`. */
function diol(a: number, c: number, d: number, e: number): Shape {
  const b = chain(["O", "C", "C"], [1.42, 1.53]);
  b.turned("C", 2, 1, 0, c, 1.53, 112);
  b.turned("O", 3, 2, 1, d, 1.42, 112);
  b.two(1, 0, 2);
  b.two(2, 1, 3);
  b.two(3, 2, 4);
  b.turned("H", 0, 1, 2, a, 0.96, 108);
  b.turned("H", 4, 3, 2, e, 0.96, 108);
  return b;
}
const peroxide = (w: number): Shape => {
  const b = new Build();
  b.at("H", [-0.17, 0.95, 0]);
  b.at("O", [0, 0, 0], [0]);
  b.at("O", [1.47, 0, 0], [1]);
  b.turned("H", 2, 1, 0, w, 0.97, 100);
  return b;
};
/** A ring of six carbons, each so far over its mean plane; `on` puts a group other than H on a carbon, over the plane of its bonds or under it. */
function ring(z: (k: number) => number, on: Record<number, [string, string]> = {}): Shape {
  const b = new Build();
  for (let k = 0; k < 6; k++) b.at("C", [1.45 * Math.cos(rad(60 * k)), 1.45 * Math.sin(rad(60 * k)), z(k)], k ? [k - 1] : []);
  b.bonds.push({ a1: 5, a2: 0, order: 1 });
  for (let k = 0; k < 6; k++) {
    const els = on[k] ?? ["H", "H"];
    const [over, under] = b.two(k, (k + 5) % 6, (k + 1) % 6, els, [els[0] === "C" ? 1.53 : 1.09, els[1] === "C" ? 1.53 : 1.09]);
    for (const m of [over, under]) if (b.atoms[m].el === "C") b.methyl(m, k, (k + 1) % 6, 60);
  }
  return b;
}
const chairOver = (k: number) => (k % 2 ? -0.25 : 0.25);
/** The twist-boat's six heights: 0, +, -, 0, +, - (its phase 30 degrees from a boat's). */
const twistOver = (k: number) => 0.43 * Math.cos(rad(30 + 120 * k));
/** Biphenyl, its two rings turned by `w` about the bond between them. */
function biphenyl(w: number): Shape {
  const b = new Build();
  for (const [side, turn] of [[-1, 0], [1, w]] as const) {
    const first = b.atoms.length;
    const p = (r: number, k: number): V => {
      const [x, y] = [0.74 + 1.39 - r * Math.cos(rad(60 * k)), r * Math.sin(rad(60 * k))];
      return [side * x, y * Math.cos(rad(turn)), y * Math.sin(rad(turn))];
    };
    for (let k = 0; k < 6; k++) b.at("C", p(1.39, k), k ? [first + k - 1] : [], k % 2 ? 2 : 1);
    b.bonds.push({ a1: first + 5, a2: first, order: 1 });
    for (const r of b.bonds) if (r.a1 >= first && r.a2 >= first && Math.abs(r.a1 - r.a2) === 5) r.order = 1;
    for (let k = 1; k < 6; k++) b.at("H", p(2.48, k), [first + k]);
  }
  b.bonds.push({ a1: 0, a2: 11, order: 1 });
  return b;
}
/** Butan-2-ol, its C2 one hand (`up`) or the other, its chain turned by `w`. */
function butanol(w: number, up = true): Shape {
  const b = chain(["C", "C", "C"]);
  b.turned("C", 2, 1, 0, w, 1.53, 112);
  const [x] = b.two(1, 0, 2, up ? ["O", "H"] : ["H", "O"], up ? [1.42, 1.09] : [1.09, 1.42]);
  const o = up ? x : x + 1;
  b.two(2, 1, 3);
  b.methyl(0, 1, 2);
  b.methyl(3, 2, 1);
  b.turned("H", o, 1, 0, 60, 0.96, 108);
  return b;
}
/** Penta-2,3-diene, one hand of the two of its axis. */
function pentadiene(): Shape {
  const b = new Build();
  b.at("C", [0, 0, 0]);
  b.at("C", [1.31, 0, 0], [0], 2);
  b.at("C", [2.62, 0, 0], [1], 2);
  const [s, c] = [Math.sin(rad(122)), Math.cos(rad(122))];
  const m = b.at("C", [1.5 * c, 1.5 * s, 0], [0]);
  b.at("H", [1.08 * c, -1.08 * s, 0], [0]);
  const n = b.at("C", [2.62 - 1.5 * c, 0, 1.5 * s], [2]);
  b.at("H", [2.62 - 1.08 * c, 0, -1.08 * s], [2]);
  b.methyl(m, 0, 4);
  b.methyl(n, 2, 6);
  return b;
}
/** Ethyl methyl sulfoxide (`ends` 2 and 1) or diethyl sulfoxide (2 and 2), its first ethyl turned by `w`. */
function sulfoxide(w: number, second: 1 | 2): Shape {
  const b = chain(["C", "S", "C"], [1.8, 1.8]);
  b.two(1, 0, 2, ["O", "O"], [1.5, 1.5]);
  // (one O taken: the lone pair stands where the other was)
  b.atoms.pop();
  b.xyz.pop();
  b.bonds.pop();
  b.bonds[b.bonds.length - 1].order = 2;
  const c = b.turned("C", 0, 1, 2, w, 1.53, 112);
  b.two(0, 1, c);
  b.methyl(c, 0, 1);
  if (second === 1) b.methyl(2, 1, 0);
  else {
    const d = b.turned("C", 2, 1, 0, 170, 1.53, 112);
    b.two(2, 1, d);
    b.methyl(d, 2, 1);
  }
  return b;
}

/** Ethyl(methyl)amine, or N-ethyl-N-methylhydroxylammonium (`acid`): a nitrogen of three or four unlike groups, which turns over. */
function amine(acid: boolean): Shape {
  const b = chain(["C", "N", "C"], [1.46, 1.46]);
  b.two(1, 0, 2, ["H", "O"], [1.01, 1.4]);
  if (acid) {
    b.atoms[1].charge = 1;
    b.turned("H", 4, 1, 0, 60, 0.96, 105);
  } else {
    b.atoms.pop();
    b.xyz.pop();
    b.bonds.pop();
  }
  const c = b.turned("C", 2, 1, 0, 175, 1.53, 112);
  b.two(2, 1, c);
  b.methyl(c, 2, 1);
  b.methyl(0, 1, 2);
  return b;
}
/** 4-methylhepta-2,5-diene, the one double bond cis, the other `second`. */
function heptadiene(second: "cis" | "trans"): Shape {
  const b = chain(["C", "C", "C"], [1.51, 1.51]);
  const [m] = b.two(1, 0, 2, ["C", "H"], [1.53, 1.09]);
  b.methyl(m, 1, 0, 60);
  for (const [k, turn, w] of [[0, 110, 0], [2, 125, second === "cis" ? 0 : 180]] as const) {
    const far = 2 - k;
    const d = b.turned("C", k, 1, far, turn, 1.34, 125, 2);
    b.turned("H", k, 1, far, turn + 180, 1.09, 117);
    const e = b.turned("C", d, k, 1, w, 1.5, 125);
    b.turned("H", d, k, 1, w + 180, 1.09, 118);
    b.methyl(e, d, k);
  }
  return b;
}
/** A metal of three chelates, each across two of an octahedron's neighbouring corners: one hand of the two. */
function trisChelate(): Shape {
  const b = new Build();
  b.at("Co", [0, 0, 0]);
  const corners: [V, V][] = [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]]];
  for (const [p, q] of corners) {
    const [o, x] = [p, q].map((u) => b.at("O", [1.9 * u[0], 1.9 * u[1], 1.9 * u[2]], [0]));
    const [c, d] = ([[p, q, o], [q, p, x]] as const).map(([u, w, on]) => b.at("C", add([2.6 * u[0], 2.6 * u[1], 2.6 * u[2]], w, 1.5), [on]));
    b.bonds.push({ a1: c, a2: d, order: 1 });
  }
  return b;
}
/** Ferrocene - or 1,1'-dichloroferrocene - its one ring turned by `w` against the other. */
function ferrocene(w: number, chloro = false): Shape {
  const b = new Build();
  b.at("Fe", [0, 0, 0]);
  for (const [z, turn] of [[1.65, 0], [-1.65, w]] as const) {
    const first = b.atoms.length;
    const p = (r: number, k: number): V => [r * Math.cos(rad(72 * k + turn)), r * Math.sin(rad(72 * k + turn)), z];
    for (let k = 0; k < 5; k++) b.at("C", p(1.21, k), k ? [0, first + k - 1] : [0]);
    b.bonds.push({ a1: first + 4, a2: first, order: 1 });
    for (let k = 0; k < 5; k++) b.at(chloro && !k ? "Cl" : "H", p(chloro && !k ? 2.94 : 2.29, k), [first + k]);
  }
  return b;
}

const reflected = (s: Shape): Shape => ({ ...s, atoms: s.atoms, bonds: s.bonds, xyz: s.xyz.map(([x, y, z]): V => [-x, y, z]) });
/** `s` turned and moved: another copy of it, as a search puts it anywhere. */
const elsewhere = (s: Shape): Shape => ({ ...s, atoms: s.atoms, bonds: s.bonds, xyz: s.xyz.map(([x, y, z]): V => [Math.cos(1) * x - Math.sin(1) * y + 2, Math.sin(1) * x + Math.cos(1) * y - 1, z + 0.5]) });

/** Conformers of one compound as a conformer set gives them, each known to be the stereoisomer `key` says. */
function set(shapes: readonly Shape[], energies: readonly number[] = shapes.map(() => 0), key: (k: number) => string = () => "one"): SetEntry[] {
  const [first, ...rest] = shapes;
  const m = {
    id: 1,
    at: { x: 0, y: 0 },
    atoms: first.atoms.map((a, i) => ({ ...a, x: first.xyz[i][0], y: first.xyz[i][1], z: first.xyz[i][2] })),
    bonds: first.bonds,
    frames: rest.map((s) => s.xyz.flat()),
    energies: [...energies],
    conformerSet: true as const,
  };
  return setEntries([m], "conformers").map((e, k) => ({ ...e, stereo: { perceived: true as const, elements: [], key: key(k), by: { plugin: "p", version: "1" } } }));
}
const counted = (entries: readonly SetEntry[]) => {
  const out = runMeno("duplicates", entries, "conformers", { mirrors: "counted" });
  if (!out.ok || !("holds" in out)) throw new Error(out.said);
  return out as Extract<typeof out, { kept: SetEntry[] }> & { kept: SetEntry[] };
};
const forms = (entries: readonly SetEntry[]) => counted(entries).kept.map((e) => e.degeneracy);

/** What `to` makes of the shape's mirror image: its atom to[i] where the shape's atom i, reflected, stands. */
function image(s: Shape, to: readonly number[]): V[] {
  const out: V[] = [];
  reflected(s).xyz.forEach((p, i) => (out[to[i]] = p));
  return out;
}

describe("Mirror images counted in: a conformer counts two where it is not its own mirror image, one where it is", () => {
  const one: [string, Shape][] = [
    ["butane's anti form", butane(180)],
    ["1,2-dichloroethane's anti form", dichloroethane(180)],
    ["ethanol's anti form", ethanol(180)],
    ["hydrogen peroxide, flat", peroxide(180)],
    ["cyclohexane's chair", ring(chairOver)],
    ["methylcyclohexane's chair, the methyl along the axis", ring(chairOver, { 0: ["C", "H"] })],
    ["methylcyclohexane's chair, the methyl about the ring", ring(chairOver, { 0: ["H", "C"] })],
    ["biphenyl, flat", biphenyl(0)],
    ["biphenyl, its rings at a right angle", biphenyl(90)],
    ["propane-1,3-diol, all stretched", diol(180, 180, 180, 180)],
    ["propane-1,3-diol, its two ends each other's mirror image", diol(180, 60, -60, 180)],
    ["ferrocene, its rings one over the other", ferrocene(0)],
    ["ferrocene, its rings staggered", ferrocene(36)],
  ];
  const two: [string, Shape][] = [
    ["butane's gauche form", butane(65)],
    ["1,2-dichloroethane's gauche form", dichloroethane(65)],
    ["ethanol's gauche form", ethanol(60)],
    ["hydrogen peroxide", peroxide(115)],
    ["cyclohexane's twist-boat", ring(twistOver)],
    ["biphenyl, twisted", biphenyl(44)],
    ["propane-1,3-diol, both ends turned one way", diol(180, 60, 60, 180)],
    ["propane-1,3-diol, one end turned", diol(60, 180, 65, 180)],
    // (a compound with a mirror plane whose chair has none: one methyl along the axis, one about the ring; its other chair is its mirror image)
    ["cis-1,2-dimethylcyclohexane's chair", ring(chairOver, { 0: ["C", "H"], 1: ["C", "H"] })],
    ["diethyl sulfoxide, one ethyl turned", sulfoxide(60, 2)],
    // (a nitrogen turns over through the plane - protonated, once it has given its hydrogen up)
    ["ethyl(methyl)amine", amine(false)],
    ["N-ethyl-N-methylhydroxylammonium", amine(true)],
    ["(2Z,5Z)-4-methylhepta-2,5-diene", heptadiene("cis")],
    ["ferrocene, one ring turned by 15 degrees", ferrocene(15)],
    // (its rings turn freely: the chlorine a fifth of a turn on from the other's, or a fifth back)
    ["1,1'-dichloroferrocene, one ring turned by 72 degrees", ferrocene(72, true)],
  ];

  it.each(one)("%s: 1", (_, s) => expect(forms(set([s]))).toEqual([1]));

  it.each(two)("%s: 2, found once, with its mirror image, or with two copies of each", (_, s) => {
    const m = reflected(s);
    for (const found of [[s], [s, m], [m, s], [s, m, elsewhere(m), elsewhere(s)], [s, elsewhere(m), m]]) {
      const out = counted(set(found));
      expect(out.kept.map((e) => e.degeneracy)).toEqual([2]);
      expect(out.said).toContain(`1 of ${found.length} kept`);
      expect(out.said).toContain(" \u00b7 1 mirror image counted in (degeneracy 2)");
      expect(out.aside).toHaveLength(found.length - 1);
    }
  });

  it.each(two)("%s: the atoms its mirror image swaps are each of one kind, bonded as they were", (_, s) => {
    const to = counted(set([s])).kept[0].mirror!;
    expect([...to].sort((p, q) => p - q)).toEqual(s.atoms.map((_a, i) => i));
    expect(to.map((t) => s.atoms[t].el)).toEqual(s.atoms.map((a) => a.el));
    const joined = new Set(s.bonds.flatMap((b) => [`${b.a1},${b.a2}`, `${b.a2},${b.a1}`]));
    expect(s.bonds.every((b) => joined.has(`${to[b.a1]},${to[b.a2]}`))).toBe(true);
  });

  it("numbers the mirror image as the molecule itself is numbered when it turns: a CH2's two hydrogens change places, an ethyl does not become the other", () => {
    // (ethanol turned the other way about its C-O bond, put together atom by atom in the same order: C, C, O, the CH2's two H, and the OH's, the ninth)
    const kept = [0, 1, 2, 3, 4, 8];
    const g = ethanol(60);
    const to = counted(set([g])).kept[0].mirror!;
    expect(to.slice(0, 5)).toEqual([0, 1, 2, 4, 3]);
    const pick = (xyz: readonly V[]) => kept.flatMap((i) => xyz[i]);
    expect(rmsd(pick(image(g, to)), pick(ethanol(-60).xyz))).toBeLessThan(1e-6);
    // (the same for the diol, whose ends both turn: every atom of it is told from every other by where it is)
    const d = diol(60, 180, 65, 170);
    const way = counted(set([d])).kept[0].mirror!;
    expect(rmsd(image(d, way).flat(), diol(-60, 180, -65, -170).xyz.flat())).toBeLessThan(1e-6);
    // (a sulfur keeps its lone pair where it is: its two ethyls change places, as they must)
    const swap = counted(set([sulfoxide(60, 2)])).kept[0].mirror!;
    expect([swap[0], swap[1], swap[2]]).toEqual([2, 1, 0]);
  });
});

describe("A chiral molecule's mirror image is its enantiomer: never counted in", () => {
  it("(R)-butan-2-ol's conformers count one each, whatever the option - and its enantiomer stays apart", () => {
    const three = [60, 180, -60].map((w) => butanol(w));
    expect(forms(set(three))).toEqual([1, 1, 1]);
    const apart = runMeno("duplicates", set(three), "conformers");
    expect(apart.ok && apart.kept.map((e) => (e as SetEntry).degeneracy ?? 1)).toEqual([1, 1, 1]);
    expect(counted(set(three)).said).toBe("3 of 3 kept");
    expect(forms(set([butanol(180), reflected(butanol(180))], [0, 0], (k) => (k ? "S" : "R")))).toEqual([1, 1]);
  });

  it("nor where the key given does not tell the two apart: an allene's axis, a sulfoxide's sulfur, a carbon between a cis and a trans arm, a tris-chelate", () => {
    for (const s of [pentadiene(), sulfoxide(60, 1), butanol(180), heptadiene("trans"), trisChelate()]) expect(forms(set([s, reflected(s)]))).toEqual([1, 1]);
  });
});

describe("The shares, by hand", () => {
  // (butane, its gauche form 0.9 kcal/mol over the anti: at 298.15 K, RT = 0.0019872043 x 298.15 = 0.592485 kcal/mol, exp(-0.9 / RT) = 0.21892;
  //  anti 1 / (1 + 2 x 0.21892) = 0.69549, gauche, its two hands together, 0.30451)
  const up = 0.9 / 627.5094740631;
  const [a, g] = [butane(180), butane(65)];
  it.each([
    ["the gauche form found once", [a, g], [0, up]],
    ["its two hands found", [a, g, reflected(g)], [0, up, up]],
    ["one hand found once, the other three times", [a, g, reflected(g), elsewhere(reflected(g)), elsewhere(elsewhere(reflected(g)))], [0, up, up, up, up]],
  ])("butane's do not hang on what the search came upon: %s", (_, shapes, energies) => {
    const out = runMeno("populations", counted(set(shapes as Shape[], energies as number[])).kept, "conformers", { temperature: 298.15 });
    if (!out.ok || !("shares" in out)) throw new Error(out.said);
    expect(out.shares!.map((x) => +x.toFixed(4))).toEqual([0.6955, 0.3045]);
  });
});

describe("A count an entry came with", () => {
  const [a, g] = [butane(180), butane(65)];
  const with_ = (e: SetEntry, more: Partial<SetEntry>): SetEntry => ({ ...e, ...more });
  it("stands where a search counted its forms alike, and is added to where a mirror image came with its own", () => {
    const [x, y] = set([a, g]);
    expect(forms([with_(x, { degeneracy: 1 }), with_(y, { degeneracy: 2 })])).toEqual([1, 2]);
    const [p, q] = set([g, reflected(g)]);
    expect(forms([with_(p, { degeneracy: 3 }), with_(q, { degeneracy: 3 })])).toEqual([6]);
  });

  it("is not doubled by a second step, and is one again where the two have come to be one form", () => {
    const once = counted(set([a, g])).kept;
    const twice = counted(once.map((e) => ({ ...e }))).kept;
    expect(twice.map((e) => [e.degeneracy, e.mirror])).toEqual(once.map((e) => [e.degeneracy, e.mirror]));
    // (a gauche form counted for both hands, then settled into the anti form by a step between)
    const [flat] = set([a]);
    const [after] = counted([with_(flat, { degeneracy: 2, mirror: once[1].mirror })]).kept;
    expect([after.degeneracy, after.mirror]).toEqual([1, undefined]);
  });

  it("kept apart, the default, each hand stays an entry of its own, no count given", () => {
    const out = runMeno("duplicates", set([a, g, reflected(g)]), "conformers");
    expect(out.ok && out.kept.map((e) => (e as SetEntry).degeneracy)).toEqual([undefined, undefined, undefined]);
  });
});
