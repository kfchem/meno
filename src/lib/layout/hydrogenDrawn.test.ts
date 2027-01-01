import { describe, expect, it } from "vitest";
import { layout2D, type Layout2D } from "./engine";
import type { LayoutInput } from "./perceive";
import { misreadCentres } from "./readBack";
import { smilesInput } from "./smilesInput";

// A centre whose own H is to be drawn whatever shows its configuration - an H something on the page refers to (perceive
// `LayoutAtom.hydrogenDrawn`; docs/LAYOUT-2D.md, *An H the page refers to*): drawn where the layout draws an H at that centre, a bond
// long and clear, wedged only where its wedge is the one that shows the centre, and the centre read back as given. Known answers,
// measured.

/** `input` with the atoms `atoms` (indices) flagged to have their H drawn. */
const flagged = (input: LayoutInput, ...atoms: number[]): LayoutInput => ({
  ...input,
  atoms: input.atoms.map((a, i) => (atoms.includes(i) ? { ...a, hydrogenDrawn: true as const } : a)),
});

/** The drawing's bond: the median length of its bonds. */
function bondOf(input: LayoutInput, out: Layout2D): number {
  const ls = input.bonds.map(({ a, b }) => Math.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b])).sort((p, q) => p - q);
  return ls[ls.length >> 1];
}

/** How the H drawn on `c` stands, in bonds: its own bond's length, and its nearest other atom and nearest bond not its centre's. */
function standing(input: LayoutInput, out: Layout2D, c: number) {
  const h = out.hydrogens.find((x) => x.on === c)!.at;
  const l = bondOf(input, out);
  const near = Math.min(...input.atoms.flatMap((_, i) => (i === c ? [] : [Math.hypot(out.x[i] - h.x, out.y[i] - h.y)]))) / l;
  const toSegment = (a: number, b: number) => {
    const [dx, dy] = [out.x[b] - out.x[a], out.y[b] - out.y[a]];
    const t = Math.max(0, Math.min(1, ((h.x - out.x[a]) * dx + (h.y - out.y[a]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(h.x - out.x[a] - t * dx, h.y - out.y[a] - t * dy);
  };
  const clear = Math.min(...input.bonds.filter(({ a, b }) => a !== c && b !== c).map(({ a, b }) => toSegment(a, b))) / l;
  return { length: Math.hypot(h.x - out.x[c], h.y - out.y[c]) / l, near, clear, wedged: out.wedges.some((w) => w.from === c && w.to === -1) };
}

describe("an H kept drawn at a centre", () => {
  it("an open chain's centre, its OH wedged: the H drawn plain, a bond long, clear; the heavy atoms where they were, the centre read as given", () => {
    // (atom 2 the centre, 3 its O)
    const input = smilesInput("CC[C@H](O)C");
    const before = layout2D(input);
    expect(before.hydrogens).toEqual([]);
    const out = layout2D(flagged(input, 2));
    expect(out.hydrogens.map((h) => h.on)).toEqual([2]);
    // (measured: a bond long; the nearest atom and the nearest bond each a bond off)
    const s = standing(input, out, 2);
    expect(s.length).toBeCloseTo(1, 6);
    expect(s.near).toBeCloseTo(1, 3);
    expect(s.clear).toBeCloseTo(1, 3);
    expect(s.wedged).toBe(false);
    expect([out.x, out.y]).toEqual([before.x, before.y]);
    // (the mark stays on the OH. Its side is the other one: the H stands across from the OH, and with all four bonds drawn the other
    //  three are met round the centre in the order that asks for it - worked out by hand, and read back below)
    expect(before.wedges).toEqual([{ from: 2, to: 3, stereo: "up" }]);
    expect(out.wedges).toEqual([{ from: 2, to: 3, stereo: "down" }]);
    expect(misreadCentres(flagged(input, 2), out)).toEqual([]);
  });

  it("a ring's centre beside another: the H drawn plain beside the wedge that shows the centre; read as given", () => {
    // (atom 1 the methyl's centre, 6 the OH's)
    const input = smilesInput("C[C@@H]1CCCC[C@H]1O");
    const before = layout2D(input);
    for (const c of [1, 6]) {
      const out = layout2D(flagged(input, c));
      expect(out.hydrogens.map((h) => h.on), `${c}`).toEqual([c]);
      const s = standing(input, out, c);
      expect(s.length, `${c}`).toBeCloseTo(1, 6);
      expect(s.near, `${c}`).toBeGreaterThanOrEqual(0.75);
      expect(s.clear, `${c}`).toBeGreaterThanOrEqual(0.4);
      expect(s.wedged, `${c}`).toBe(false);
      expect(misreadCentres(flagged(input, c), out), `${c}`).toEqual([]);
      // (the H weighed in the drawing's choice as any H the layout draws is: measured, with the OH's centre's H the drawing is the
      //  same one turned over top to bottom - the H then out to the right of the ring, not below it - its wedges turned with it)
      const off = (p: number[], q: number[]) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
      expect(off(out.x, before.x), `${c}`).toBeLessThan(1e-9);
      expect(off(out.y, c === 1 ? before.y : before.y.map((y) => -y)), `${c}`).toBeLessThan(1e-9);
      expect(out.wedges, `${c}`).toEqual(c === 1 ? before.wedges : before.wedges.map((w) => ({ ...w, stereo: w.stereo === "up" ? "down" : "up" })));
    }
  });

  it("a ring fusion's centre, whose H the layout draws and wedges anyway: the flag changes nothing", () => {
    const input = smilesInput("C1CC[C@H]2CCCC[C@@H]2C1");
    const before = layout2D(input);
    expect(before.hydrogens.map((h) => h.on).sort()).toEqual([3, 8]);
    expect(layout2D(flagged(input, 3, 8))).toEqual(before);
  });

  it("a bridged bicycle drawn in perspective, its bridgehead shown by the solid with no H: the H drawn there all the same, plain, a bond long; read as given", () => {
    // (atom 4 the bridgehead with an H)
    const input = smilesInput("C[C@@]12CC[C@@H](C1(C)C)CC2=O");
    const before = layout2D(input);
    expect(before.hydrogens.some((h) => h.on === 4)).toBe(false);
    const out = layout2D(flagged(input, 4));
    expect(out.hydrogens.map((h) => h.on)).toEqual([4]);
    const s = standing(input, out, 4);
    expect(s.length).toBeCloseTo(1, 6);
    expect(s.wedged).toBe(false);
    expect([out.x, out.y, out.depth, out.wedges]).toEqual([before.x, before.y, before.depth, before.wedges]);
    expect(misreadCentres(flagged(input, 4), out)).toEqual([]);
  });

  it("an epoxide's carbon on a macrolide, whose roomiest spot would put all four of its bonds on one side: the H at the roomiest spot where the centre reads", () => {
    // (atom 6 the epoxide's CH: its roomiest spot, between its ring bond and its CH2 with its O across, leaves every bond on one side
    //  of it, which no choice reads surely - measured: unflagged, the layout draws its H itself, wedged, the other side; flagged, the
    //  same drawing, the H where the layout drew it)
    const input = smilesInput("C[C@H]1CCC[C@@]2([C@@H](O2)C[C@H](OC(=O)C[C@@H](C(C(=O)[C@@H]([C@H]1O)C)(C)C)O)/C(=C/C3=CSC(=N3)C)/C)C");
    const before = layout2D(input);
    const out = layout2D(flagged(input, 6));
    expect(misreadCentres(flagged(input, 6), out)).toEqual([]);
    expect(out.hydrogens.filter((h) => h.on === 6)).toEqual(before.hydrogens.filter((h) => h.on === 6));
    expect(out.wedges.filter((w) => w.from === 6)).toEqual(before.wedges.filter((w) => w.from === 6));
    expect(standing(input, out, 6).length).toBeCloseTo(1, 6);
  });

  it("a ring's centre whose mark goes on its chain: the wedge chosen as it reads with the H drawn beside it", () => {
    // (atom 4 the centre, 8 its chain's first atom: the mark goes there, the H drawn plain - measured: a mark chosen as though the
    //  H were not drawn reads, with it drawn, as the other configuration)
    const input = smilesInput("C[C@@H]1CC[C@H]([C@@H](C1)O)C(C)C");
    const out = layout2D(flagged(input, 4));
    expect(out.hydrogens.map((h) => h.on)).toContain(4);
    expect(standing(input, out, 4).wedged).toBe(false);
    expect(out.wedges.filter((w) => w.from === 4).map((w) => w.to)).toEqual([8]);
    expect(misreadCentres(flagged(input, 4), out)).toEqual([]);
  });

  it("an atom that is no centre, or a centre with no H: the flag draws nothing", () => {
    const input = smilesInput("CC[C@](C)(O)CC");
    const before = layout2D(input);
    expect(layout2D(flagged(input, 0, 2))).toEqual(before);
  });
});
