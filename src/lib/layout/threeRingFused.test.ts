import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { insidePolygon, splitOutside, TIP_PAIR_HALF } from "./geometry";
import { perceive, threeRingTip } from "./perceive";
import { notAsGiven } from "./readBack";
import benchmark from "../../../scripts/layout/molecules.json";
import heldOut from "../../../scripts/layout/heldout.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { countedApart, splayed } from "./testdata/splay";
import { measured } from "../../testing/timeouts";

/**
 * A three-membered ring fused on a larger ring (docs/LAYOUT-2D.md, *A three-membered ring fused on another*). Each ring a regular
 * polygon, the two abutting on the bond they share, the triangle outside the larger ring (IUPAC 2008 GR-3.3.1, GR-3.3.3); a
 * fourth bond at a shared atom on the bisector of the sector the rings leave free (GR-4.2.2); a single group on the triangle's tip
 * on its outward bisector (GR-4.2.1), a pair there 90 degrees apart about it, so that neither carries on one of the triangle's
 * sides. The known answers are those of the construction: at a shared atom the two rings' angles add, 60 + 120 = 180 on a
 * six-membered ring, 60 + 128.6 = 188.6 on a seven, read the shorter way round as 171.4 - and such an atom is counted apart from
 * the atoms a drawing opens (`countedApart`), as two six-membered rings sharing two bonds drawn flat are. Atoms by their index in
 * the SMILES.
 */

const smilesOf = (name: string) => [...benchmark.molecules, ...heldOut.molecules].find((m) => m.name === name)!.smiles!;
const deg = (r: number) => (r * 180) / Math.PI;

function laid(smiles: string) {
  const input = fromSmiles(smiles);
  const out = layout2D(input);
  const mol = perceive(input);
  // (the drawing's bond, to measure lengths by)
  const bond = input.bonds.reduce((s, b) => s + Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b]), 0) / input.bonds.length;
  const at = (a: number) => ({ x: out.x[a], y: out.y[a] });
  const length = (a: number, b: number) => Math.hypot(out.x[b] - out.x[a], out.y[b] - out.y[a]) / bond;
  const way = (a: number, b: number) => Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]);
  const turn = (t: number) => Math.atan2(Math.sin(t), Math.cos(t));
  const apart = (a: number, b: number, c: number) => Math.abs(deg(turn(way(a, b) - way(a, c))));
  const heavy = (a: number) =>
    input.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((v) => input.atoms[v].el !== "H");
  const widest = (a: number) => {
    const n = heavy(a);
    return Math.max(...n.flatMap((b, i) => n.slice(i + 1).map((c) => apart(a, b, c))));
  };
  // (how far bond a-c lies off the bisector of the sector between bonds a-p and a-q that holds it, in degrees)
  const offBisector = (a: number, p: number, q: number, c: number) => {
    let span = turn(way(a, q) - way(a, p));
    let to = turn(way(a, c) - way(a, p));
    // (the other way round from p to q where c is not between them the short way)
    if (Math.sign(to) !== Math.sign(span) || Math.abs(to) > Math.abs(span)) {
      span -= Math.sign(span) * 2 * Math.PI;
      if (Math.sign(to) !== Math.sign(span)) to -= Math.sign(to) * 2 * Math.PI;
    }
    return Math.abs(deg(to - span / 2));
  };
  // (each three-membered ring fused on another: its tip and its two shared atoms, the other ring)
  const fused = mol.rings
    .filter((r) => r.length === 3)
    .flatMap((r) => {
      const tip = r.find((a) => threeRingTip(mol, a));
      if (tip === undefined) return [];
      const shared = r.filter((a) => a !== tip);
      const other = mol.rings.find((o) => o !== r && shared.every((a) => o.includes(a)))!;
      return [{ ring: r, tip, shared, other }];
    });
  // (how near a point comes to a bond it is not on, in bonds)
  const nearestBond = (a: number) =>
    Math.min(
      ...input.bonds
        .filter((b) => b.a !== a && b.b !== a)
        .map((b) => {
          const [u, v, p] = [at(b.a), at(b.b), at(a)];
          const [dx, dy] = [v.x - u.x, v.y - u.y];
          const t = Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.y - u.y) * dy) / (dx * dx + dy * dy)));
          return Math.hypot(p.x - u.x - t * dx, p.y - u.y - t * dy) / bond;
        }),
    );
  return { input, out, mol, at, length, apart, widest, heavy, offBisector, fused, nearestBond };
}

describe("a three-membered ring fused on a larger ring", () => {
  it.each(["Phorbol", "Ingenol", "Withaferin A"])("%s: the triangle regular and outside, its tip in no ring and on no bond", (name) => {
    const { mol, at, length, apart, fused, nearestBond } = laid(smilesOf(name));
    expect(fused.length).toBe(1);
    for (const { ring, tip, other } of fused) {
      for (const [k, a] of ring.entries()) {
        const [b, c] = [ring[(k + 1) % 3], ring[(k + 2) % 3]];
        expect(Math.abs(length(a, b) - 1)).toBeLessThanOrEqual(0.03);
        expect(Math.abs(apart(a, b, c) - 60)).toBeLessThanOrEqual(2);
      }
      expect(insidePolygon(at(tip), other.map(at))).toBe(false);
      for (const r of mol.rings.filter((r) => !r.includes(tip))) expect(insidePolygon(at(tip), r.map(at))).toBe(false);
      expect(nearestBond(tip)).toBeGreaterThan(0.5);
    }
  }, measured(1_300)); // (ingenol)

  it.each([
    // (the shared atom, its fourth bond's atom, and the two ring bonds the free sector lies between)
    ["phorbol: C3's OH", smilesOf("Phorbol"), 3, 24, 2, 5],
    ["a norcarane's OH on a shared atom", "OC12CCCCC1C2", 1, 0, 2, 7],
  ])("%s on the bisector of the sector the two rings leave free, within 3 degrees", (_, smiles, a, c, p, q) => {
    const { offBisector, apart } = laid(smiles as string);
    // (the sector 180 degrees, the rings' 120 and 60)
    expect(Math.abs(apart(a as number, p as number, q as number) - 180)).toBeLessThanOrEqual(3);
    expect(offBisector(a as number, p as number, q as number, c as number)).toBeLessThanOrEqual(3);
  });

  it.each([
    // (the tip, its two groups, the shared atoms)
    ["Phorbol", smilesOf("Phorbol"), 5, [6, 7], [3, 4]],
    ["Ingenol", smilesOf("Ingenol"), 5, [6, 7], [3, 4]],
    ["7,7-dimethylnorcarane", "CC1(C)C2CCCCC21", 1, [0, 2], [3, 8]],
  ])("%s: the tip's two groups 90 degrees apart about its outward bisector, neither within 10 of a side's line", (_, smiles, tip, pair, shared) => {
    const { apart, offBisector } = laid(smiles as string);
    const [g, h] = pair as number[];
    const [s, t] = shared as number[];
    expect(Math.abs(apart(tip as number, g, h) - 90)).toBeLessThanOrEqual(3);
    // (each 45 off straight out, which halves the sector between the two sides)
    for (const x of [g, h]) expect(Math.abs(offBisector(tip as number, s, t, x) - 45)).toBeLessThanOrEqual(3);
    // (a side's line, carried on past the tip, lies 180 from that side)
    for (const x of [g, h]) for (const y of [s, t]) expect(apart(tip as number, x, y)).toBeLessThanOrEqual(170);
  });

  it("a single group on the tip on its outward bisector, within 3 degrees", () => {
    const { offBisector } = laid("CC1C2CCCCC21");
    expect(offBisector(1, 2, 7, 0)).toBeLessThanOrEqual(3);
  });

  it.each([
    ["on a cyclopropane fused on nothing", "CC1(C)CC1", 1, [0, 2]],
    ["on a six-membered ring", "CC1(C)CCCCC1", 1, [0, 2]],
  ])("a pair %s stays 60 degrees apart", (_, smiles, a, [g, h]) => {
    const { apart } = laid(smiles as string);
    expect(Math.abs(apart(a as number, g, h) - 60)).toBeLessThanOrEqual(3);
  });

  it.each(["Phorbol", "Ingenol", "Withaferin A"])("%s reads back as the molecule given, its wedges where they now go", (name) => {
    const { input, out } = laid(smilesOf(name));
    expect(notAsGiven(input, out)).toEqual([]);
  });
});

describe("a pair of ring bonds as two regular rings set it, counted apart", () => {
  it.each([
    // (the atom, the angle the two rings' angles add to, the shorter way round)
    ["Phorbol", 4, 180],
    ["Ingenol", 3, 171.4],
    ["Ingenol", 4, 171.4],
    ["Withaferin A", 20, 180],
    ["Picrotoxinin", 13, 168],
    ["Benzylpenicillin", 3, 162],
    ["Benzylpenicillin", 4, 162],
    ["Sparteine", 5, 180],
    ["Sparteine", 7, 180],
  ])("%s, atom %i: %d degrees within 3, and not among the atoms the drawing opens", (name, a, sum) => {
    const { input, out, widest } = laid(smilesOf(name));
    expect(Math.abs(widest(a as number) - (sum as number))).toBeLessThanOrEqual(3);
    expect([...splayed(input, out).keys()]).not.toContain(`${input.atoms[a as number].el}${a}`);
  }, measured(2_300)); // (picrotoxinin)

  it("a pair the two rings' angles do not set is not: the six-membered ring's bond turned 10 degrees", () => {
    // (norcarane: C3 shared, its six-membered ring's bond to C2, the triangle's to its tip C4)
    const { input, out, mol, apart } = laid("C1CCC2CC2C1");
    expect(Math.abs(apart(3, 2, 4) - 180)).toBeLessThanOrEqual(3);
    expect(countedApart(input, mol.rings, out, 3, 2, 4, apart(3, 2, 4))).toBe(true);
    const t = (10 * Math.PI) / 180;
    const [dx, dy] = [out.x[2] - out.x[3], out.y[2] - out.y[3]];
    const turned = { x: [...out.x], y: [...out.y] };
    turned.x[2] = out.x[3] + dx * Math.cos(t) - dy * Math.sin(t);
    turned.y[2] = out.y[3] + dx * Math.sin(t) + dy * Math.cos(t);
    const way = (b: number) => Math.atan2(turned.y[b] - turned.y[3], turned.x[b] - turned.x[3]);
    const opened = Math.abs(deg(Math.atan2(Math.sin(way(2) - way(4)), Math.cos(way(2) - way(4)))));
    expect(Math.abs(opened - 170)).toBeLessThanOrEqual(3);
    expect(countedApart(input, mol.rings, turned, 3, 2, 4, opened)).toBe(false);
  });
});

describe("splitOutside: a pair on one ring atom", () => {
  // (a ring atom with its two ring bonds at 0 and 120 degrees, the ring's centre between them at 60)
  const taken = [0, (2 * Math.PI) / 3];
  const centres = [Math.PI / 3];
  it("60 degrees apart about straight out, as a gem-dimethyl is drawn", () => {
    const [a, b] = splitOutside(taken, centres, 2);
    expect(deg(b - a)).toBeCloseTo(60, 6);
    expect(deg((a + b) / 2)).toBeCloseTo(240, 6);
  });
  it("90 degrees apart about straight out on a three-membered ring's tip", () => {
    const [a, b] = splitOutside(taken, centres, 2, TIP_PAIR_HALF);
    expect(deg(b - a)).toBeCloseTo(90, 6);
    expect(deg((a + b) / 2)).toBeCloseTo(240, 6);
  });
});

describe("threeRingTip", () => {
  it.each([
    ["7,7-dimethylnorcarane's C7", "CC1(C)C2CCCCC21", 1, true],
    ["7,7-dimethylnorcarane's shared atom", "CC1(C)C2CCCCC21", 3, false],
    ["cyclohexene oxide's O", "C1CCC2OC2C1", 4, true],
    ["a cyclopropane fused on nothing", "CC1(C)CC1", 1, false],
    ["spiro[2.5]octane's spiro atom", "C1CCC2(CC2)CC1", 3, false],
  ])("%s: %s", (_, smiles, a, tip) => {
    expect(threeRingTip(perceive(fromSmiles(smiles as string)), a as number)).toBe(tip);
  });
});
