import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { perceive } from "./perceive";
import benchmark from "../../../scripts/layout/molecules.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";

/**
 * The glycoside roots of a sugar hung on a macrolide (docs/LAYOUT-2D.md, *Rings hung on a macrocycle*): each root - the
 * macrolide's ring atom and the sugar's anomeric carbon - with its bond to the glycosidic O on its ring bonds' outward bisector,
 * so that its three drawn bonds stand about 120 degrees apart and a wedge on the C-O bond reads by itself, with no H drawn
 * (Brecher 2006, ST-1.2.1); the angle at the O near 120 degrees, and the sugar's ring square on the lattice. The known answers
 * are those of the construction: a root on its bisector is 0 degrees off it, and a sugar set square is 0 degrees off the lattice.
 */

const smilesOf = (name: string) => benchmark.molecules.find((m) => m.name === name)!.smiles!;
const deg = (r: number) => (r * 180) / Math.PI;
const off = (t: number) => Math.abs(deg(Math.atan2(Math.sin(t), Math.cos(t))));

function laid(name: string) {
  const input = fromSmiles(smilesOf(name));
  const mol = perceive(input);
  const { x, y, hydrogens } = layout2D(input);
  const inRing = (a: number, b: number) => mol.ringBonds.has(a < b ? `${a},${b}` : `${b},${a}`);
  // each glycosidic O between a ring atom of the macrolide and a sugar's anomeric carbon
  const links = mol.el.flatMap((e, o) => {
    if (e !== "O" || mol.ringsOf[o].length || mol.neighbours[o].length !== 2) return [];
    const [p, q] = mol.neighbours[o];
    const macro = (a: number) => mol.ringsOf[a].some((r) => mol.rings[r].length >= 12);
    const sugar = (a: number) => mol.sugarRings.some((r) => r.atoms.includes(a));
    if (macro(p) && sugar(q)) return [{ o, ring: p, anomeric: q }];
    if (macro(q) && sugar(p)) return [{ o, ring: q, anomeric: p }];
    return [];
  });
  // a root's bond to the O against its ring bonds' outward bisector
  const rootOff = (c: number, o: number) => {
    const [u, v] = mol.neighbours[c].filter((n) => inRing(c, n)).map((n) => Math.atan2(y[n] - y[c], x[n] - x[c]));
    const out = Math.atan2(Math.sin(u) + Math.sin(v), Math.cos(u) + Math.cos(v)) + Math.PI;
    return off(Math.atan2(y[o] - y[c], x[o] - x[c]) - out);
  };
  const atO = (o: number, a: number, b: number) => off(Math.atan2(y[a] - y[o], x[a] - x[o]) - Math.atan2(y[b] - y[o], x[b] - x[o]));
  return { mol, x, y, hydrogens, links, rootOff, atO };
}

describe("a sugar hung on a macrolide, its glycoside roots on their bisectors", () => {
  it.each([
    ["Erythromycin", 2],
    ["Azithromycin", 2],
    ["Clarithromycin", 2],
  ])("%s: no H drawn at a root, each root within 30 degrees of its bisector, C-O-C within 15 of 120", (name, count) => {
    const { hydrogens, links, rootOff, atO } = laid(name);
    expect(links).toHaveLength(count);
    for (const { o, ring, anomeric } of links) {
      expect(hydrogens.some((h) => h.on === ring || h.on === anomeric)).toBe(false);
      expect(rootOff(ring, o)).toBeLessThanOrEqual(30);
      expect(rootOff(anomeric, o)).toBeLessThanOrEqual(30);
      expect(Math.abs(atO(o, ring, anomeric) - 120)).toBeLessThanOrEqual(15);
    }
  }, measured(6_000));

  it("clarithromycin: its cladinose ring square on the lattice, not tilted", () => {
    const { mol, x, y, links } = laid("Clarithromycin");
    // (the cladinose: the sugar with no N)
    const cladinose = mol.sugarRings.find((r) => links.some((l) => r.atoms.includes(l.anomeric)) && !r.atoms.some((a) => mol.neighbours[a].some((v) => mol.el[v] === "N")))!;
    expect(cladinose).toBeDefined();
    const ring = cladinose.atoms;
    // each ring bond's way off the 60-degree lattice the aglycone's ring is laid on (bonds at 30 degrees and every 60 from it)
    const tilt =
      ring.reduce((sum, a, i) => {
        const b = ring[(i + 1) % ring.length];
        const t = deg(Math.atan2(y[b] - y[a], x[b] - x[a]));
        const r = (((t - 30) % 60) + 60) % 60;
        return sum + (r > 30 ? r - 60 : r);
      }, 0) / ring.length;
    expect(Math.abs(tilt)).toBeLessThan(0.5);
  }, measured(6_000));
});
