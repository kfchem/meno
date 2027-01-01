/**
 * A one-atom bridge across a ring of five or six, in a system drawn flat with a ring more, drawn inside the ring it spans
 * (bridgeInside.ts; docs/LAYOUT-2D.md, *A one-atom bridge inside its ring*). Known answers, measured on the drawings as `layout2D`
 * makes them; the drawing without the rule is `layout2DWithoutBridgesInside`.
 */
import { describe, expect, it } from "vitest";
import { forgetLaidOut, layout2D, layout2DWithoutBridgesInside, measureLaidOut } from "./engine";
import { fromSmiles } from "./testdata/fromSmiles";
import { misreadCentres } from "./readBack";
import type { LayoutInput } from "./perceive";
import { measured } from "../../testing/timeouts";

// (the rule's numbers, as the design gives them: the bridge 0.3 of a bond off its bridgeheads' line; its one group 1.3 out, and 0.6 clear
// of the bond it crosses)
const [BRIDGE_IN, GROUP_OUT, GROUP_CLEAR] = [0.3, 1.3, 0.6];

const SOLANOECLEPIN_A = "C[C@@]12CCC3=C([C@@]14[C@H](C[C@@]2(C4=O)[C@@H]5C[C@H]5C(=O)O)O)C(=O)C(=C6[C@@]7([C@H]3O)CC(=O)[C@@H](C6(C)C)O7)OC";
const PART_DEFG = "C[C@@]12CCC(C)=C([C@@]14[C@H](C[C@@]2(C4=O)[C@@H]5C[C@H]5C(=O)O)O)C(=O)C";
const TRICYCLODECANE = "C134CCCCC1C(C4)CC3";
const BENZONORBORNENE = "C1CC2CC1c1ccccc12";
const EPOXYDIHYDRONAPHTHALENE = "C1=CC2OC1c1ccccc12";
const BENZONORBORNENONE = "O=C1C2CCC1c1ccccc12";
const DIMETHYLBENZONORBORNENE = "CC1(C)C2CCC1c1ccccc12";

type Out = ReturnType<typeof layout2D>;
const laid = (smiles: string): { g: LayoutInput; out: Out } => {
  const g = fromSmiles(smiles);
  forgetLaidOut();
  return { g, out: layout2D(g) };
};
const at = (out: Out, a: number) => ({ x: out.x[a], y: out.y[a] });
const dist = (out: Out, a: number, b: number) => Math.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b]);
/** A ring's bonds and its angles' miss from the regular polygon's, in degrees. */
function shape(out: Out, ring: number[]) {
  const n = ring.length;
  const bonds = ring.map((a, k) => dist(out, a, ring[(k + 1) % n]));
  const angles = ring.map((a, k) => {
    const [p, c, q] = [at(out, ring[(k + n - 1) % n]), at(out, a), at(out, ring[(k + 1) % n])];
    const t = Math.abs(Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(q.y - c.y, q.x - c.x)) * (180 / Math.PI);
    return Math.abs((t > 180 ? 360 - t : t) - (180 - 360 / n));
  });
  return { bondsOff: Math.max(...bonds.map((b) => Math.abs(b - 1))), angleOff: Math.max(...angles) };
}
/** Whether atom `a` lies inside the polygon `ring`. */
function inside(out: Out, ring: number[], a: number): boolean {
  const p = at(out, a);
  let wind = false;
  for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
    const [u, v] = [at(out, ring[k]), at(out, ring[j])];
    if (u.y > p.y !== v.y > p.y && p.x < ((v.x - u.x) * (p.y - u.y)) / (v.y - u.y) + u.x) wind = !wind;
  }
  return wind;
}
/** How far the bridge is off the line between its bridgeheads. */
function offLine(out: Out, bridge: number, [h1, h2]: [number, number]): number {
  const [p, q, x] = [at(out, h1), at(out, h2), at(out, bridge)];
  return Math.abs((q.x - p.x) * (x.y - p.y) - (q.y - p.y) * (x.x - p.x)) / Math.hypot(q.x - p.x, q.y - p.y);
}
/** How far atom `a` is from the segment between `u` and `v`. */
function fromBond(out: Out, a: number, u: number, v: number): number {
  const [p, s, t] = [at(out, a), at(out, u), at(out, v)];
  const [vx, vy] = [t.x - s.x, t.y - s.y];
  const k = Math.max(0, Math.min(1, ((p.x - s.x) * vx + (p.y - s.y) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(p.x - s.x - k * vx, p.y - s.y - k * vy);
}
const lattice = (out: Out, ring: number[]) =>
  ring.some((a, k) => {
    const b = ring[(k + 1) % ring.length];
    const t = (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;
    return Math.abs(t - 30 * Math.round(t / 30)) < 0.5;
  });
const faults = (g: LayoutInput, out: Out) => {
  const m = measureLaidOut(g, out);
  return { overlaps: m.overlaps, clashes: m.clashes, crossings: m.crossings };
};

describe("a one-atom bridge drawn inside the ring it spans", () => {
  it("solanoeclepin A: its pentagon 1-6-7-8-9 and hexagon 22-23-26-27-29-30 regular, C10 and O33 inside them 0.3 off their bridgeheads' line; no fault; every centre read", () => {
    const { g, out } = laid(SOLANOECLEPIN_A);
    for (const [ring, bridge, heads] of [
      [[9, 8, 7, 6, 1], 10, [9, 6]],
      [[29, 27, 26, 23, 22, 30], 33, [29, 23]],
    ] as [number[], number, [number, number]][]) {
      const s = shape(out, ring);
      expect(s.bondsOff).toBeLessThan(0.05);
      expect(s.angleOff).toBeLessThan(3);
      expect(inside(out, ring, bridge)).toBe(true);
      expect(offLine(out, bridge, heads)).toBeCloseTo(BRIDGE_IN, 6);
    }
    // (measured: 0 overlaps, 0 clashes, 0 crossings - the C10=O11 over the pentagon's far bond is in front of it - and 9 of 9 centres)
    expect(faults(g, out)).toEqual({ overlaps: 0, clashes: 0, crossings: 0 });
    expect(misreadCentres(g, out)).toEqual([]);
  }, 120000);

  it("solanoeclepin A: the C10=O11 straight out across the pentagon, 1.3 long, its O 0.6 or more clear of the bond it crosses, in front with C10", () => {
    const { out } = laid(SOLANOECLEPIN_A);
    expect(dist(out, 10, 11)).toBeCloseTo(GROUP_OUT, 6);
    // (measured 0.649 from C7-C8)
    expect(fromBond(out, 11, 7, 8)).toBeGreaterThanOrEqual(GROUP_CLEAR);
    // (the bridge and its O in one layer, the pentagon's far bond in the page: the bond behind drawn broken where they cross)
    expect([out.depth[10], out.depth[11], out.depth[7], out.depth[8]]).toEqual([1, 1, 0, 0]);
  }, 120000);

  it("solanoeclepin A: each bridgehead marked on its bond into the bridge, no H drawn at a bridgehead", () => {
    const { out } = laid(SOLANOECLEPIN_A);
    const marks = (h: number) => out.wedges.filter((w) => w.from === h).map((w) => w.to);
    expect([marks(6), marks(9), marks(23), marks(29)]).toEqual([[10], [10], [33], [33]]);
    expect(out.hydrogens.filter((h) => [6, 9, 23, 29].includes(h.on))).toEqual([]);
  }, 120000);

  it("part DEFG of solanoeclepin A: the ketone's O clear of the bond its C=O crosses by 0.6 or more", () => {
    const { g, out } = laid(PART_DEFG);
    expect(dist(out, 11, 12)).toBeCloseTo(GROUP_OUT, 6);
    expect(fromBond(out, 12, 8, 9)).toBeGreaterThanOrEqual(GROUP_CLEAR);
    expect(misreadCentres(g, out)).toEqual([]);
  }, 120000);

  it("tricyclo[5.2.1.0(1,6)]decane: a regular pentagon and hexagon sharing a bond, the CH2 bridge inside the pentagon, no fault", () => {
    const { g, out } = laid(TRICYCLODECANE);
    for (const ring of [[6, 5, 0, 9, 8], [0, 1, 2, 3, 4, 5]]) {
      const s = shape(out, ring);
      expect(s.bondsOff).toBeLessThan(0.05);
      expect(s.angleOff).toBeLessThan(3);
    }
    expect(inside(out, [6, 5, 0, 9, 8], 7)).toBe(true);
    expect(offLine(out, 7, [6, 0])).toBeCloseTo(BRIDGE_IN, 6);
    expect(faults(g, out)).toEqual({ overlaps: 0, clashes: 0, crossings: 0 });
  }, 120000);

  it("benzonorbornene and 1,4-epoxy-1,4-dihydronaphthalene: the hexagon round the bridge regular and square to the page, the bridge inside, no fault", () => {
    for (const smiles of [BENZONORBORNENE, EPOXYDIHYDRONAPHTHALENE]) {
      const { g, out } = laid(smiles);
      const ring = [2, 1, 0, 4, 5, 10];
      const s = shape(out, ring);
      expect(s.bondsOff, smiles).toBeLessThan(0.05);
      expect(s.angleOff, smiles).toBeLessThan(3);
      expect(lattice(out, ring), smiles).toBe(true);
      expect(inside(out, ring, 3), smiles).toBe(true);
      expect(offLine(out, 3, [2, 4]), smiles).toBeCloseTo(BRIDGE_IN, 6);
      expect(faults(g, out), smiles).toEqual({ overlaps: 0, clashes: 0, crossings: 0 });
    }
  }, 120000);

  it("a group on the bridge lies on the bridge's side of the ring, in front with it or behind: benzovindiflupyr's CCl2, the OH of a 3',8-cyclonucleoside, both hands", () => {
    const amide = "Cn1cc(C(=O)Nc2cccc3c2[C@H]2CC[C@@H]3C2=C(Cl)Cl)c(C(F)F)n1", nucleoside = "[H][C@]12Nc3c([nH]c(N)nc3=O)N1[C@@H]1O[C@H](CO)[C@]2(O)[C@H]1O";
    const mirrored = (smiles: string) => smiles.replace(/@@|@/g, (m) => (m === "@@" ? "@" : "@@"));
    for (const smiles of [amide, mirrored(amide), nucleoside, mirrored(nucleoside)]) {
      const { g, out } = laid(smiles);
      const layered = g.atoms.flatMap((_, a) => (out.depth[a] ? [a] : []));
      expect(layered).toHaveLength(2);
      expect(out.depth[layered[1]]).toBe(out.depth[layered[0]]);
      expect(misreadCentres(g, out)).toEqual([]);
    }
  }, measured(1_750));
  it("of two one-atom bridges across one ring, the barer is drawn inside: 5,5-dimethylbenzobicyclo[2.1.1]hexene's CH2, its CMe2 on the pentagon", () => {
    const { g, out } = laid("CC1(C)C2CC1c1ccccc21");
    const ring = [3, 1, 5, 6, 11];
    const s = shape(out, ring);
    expect(s.bondsOff).toBeLessThan(0.05);
    expect(s.angleOff).toBeLessThan(3);
    expect(inside(out, ring, 4)).toBe(true);
    expect(offLine(out, 4, [3, 5])).toBeCloseTo(BRIDGE_IN, 6);
    expect(faults(g, out)).toEqual({ overlaps: 0, clashes: 0, crossings: 0 });
  }, 120000);

  it("no drawing with a bridge inside has more faults than the drawing without, nor reads less: benzonorbornen-7-one, 7,7-dimethylbenzonorbornene", () => {
    for (const smiles of [BENZONORBORNENONE, DIMETHYLBENZONORBORNENE]) {
      const { g, out } = laid(smiles);
      const before = layout2DWithoutBridgesInside(g);
      const [f, b] = [faults(g, out), faults(g, before)];
      expect(f.overlaps + f.clashes + f.crossings, smiles).toBeLessThanOrEqual(b.overlaps + b.clashes + b.crossings);
      expect(misreadCentres(g, out).length, smiles).toBeLessThanOrEqual(misreadCentres(g, before).length);
    }
    // (measured: benzonorbornen-7-one none, its C=O straight out across the hexagon 1.3 long; without, a clash and a crossing)
    const { g, out } = laid(BENZONORBORNENONE);
    expect(faults(g, out)).toEqual({ overlaps: 0, clashes: 0, crossings: 0 });
    expect(dist(out, 1, 0)).toBeCloseTo(GROUP_OUT, 6);
  }, 120000);

  it("a bicycle on its own, a cage, and a bridge of two atoms or more are drawn as before, atom for atom", () => {
    for (const smiles of [
      "C1CC2CC1C2", // bicyclo[2.1.1]hexane
      "C1CC2CCC1C2", // norbornane
      "C1CC2CCC1O2", // 7-oxanorbornane
      "CC1(C)C2CCC1(C)C(=O)C2", // camphor
      "CC1=CCC2CC1C2(C)C", // alpha-pinene
      "C1C2CC3CC1CC(C2)C3", // adamantane
      "CN1C2CCC1C(C(=O)OC)C(OC(=O)c1ccccc1)C2", // cocaine
      "CN1CC[C@]23c4c5ccc(O)c4O[C@H]2[C@@H](O)C=C[C@H]3[C@H]1C5", // morphine
    ]) {
      const { g, out } = laid(smiles);
      const before = layout2DWithoutBridgesInside(g);
      expect([out.x, out.y], smiles).toEqual([before.x, before.y]);
      expect(out.wedges, smiles).toEqual(before.wedges);
    }
  }, 120000);
});
