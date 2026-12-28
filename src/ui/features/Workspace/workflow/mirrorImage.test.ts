import { describe, expect, it } from "vitest";
import { rmsd } from "../../../../lib/chem/rigidFit";
import type { SetEntry } from "./entries";
import { runMeno } from "./meno";
import { add, biphenyl, Build, butane, chain, chairOver, dichloroethane, diol, elsewhere, ethanol, ferrocene, peroxide, rad, reflected, ring, set, type Shape, twistOver, type V } from "./shapes.fixtures";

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
