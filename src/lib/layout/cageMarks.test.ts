import { describe, expect, it } from "vitest";
import { factsOf } from "../chem/perception/facts";
import { groupDepths, readStereo, sameConfiguration, type DrawnAtom } from "./drawn";
import { measured } from "../../testing/timeouts";
import { layout2D, type Layout2D } from "./engine";
import type { LayoutInput } from "./perceive";
import { drawnOf, misreadCentres } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import molecules from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";

/**
 * A stereocentre of a cage drawn in perspective, on a ring that looks like a flat hexagon: marked with a wedge or hashes on its bond out of
 * the cage, as on any flat ring, and no longer a centre the drawing itself shows (docs/EDITOR-2D.md, *Drawn in perspective*;
 * lib/chem/perception/projection/cageMarks). Every other centre of the cage stays plain.
 */
const smilesOf = (name: string) => [...molecules.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;
const drawn = (smiles: string) => {
  const input = fromSmiles(smiles);
  return { input, laid: layout2D(input)! };
};
/** Its marks: the centre, what the mark goes to, and which. */
const marks = (laid: Layout2D) => laid.wedges.map((w) => `${w.from}>${w.to < 0 ? "H" : w.to} ${w.stereo}`).sort();
/** Its centres in depth shown by the drawing itself, with no mark. */
const plain = (input: LayoutInput, laid: Layout2D) => input.atoms.flatMap((a, i) => (a.tetra && laid.solid[i] ? [i] : []));
/** Each mark on a centre in depth against the side its end is on, as the reader places a group out of a cage: up nearer, down farther. */
const against = (input: LayoutInput, laid: Layout2D) => {
  const { atoms, bonds } = drawnOf(input, laid);
  const inRing = new Set(factsOf(input).ringSystems.flatMap((s) => s.atoms));
  const asked = atoms.map((a, i): DrawnAtom => ({ ...a, z: inRing.has(i) ? a.z : undefined, centre: inRing.has(i) && a.z != null && !!input.atoms[i]?.tetra }));
  const depths = groupDepths(asked, bonds.map(({ a, b, order }) => ({ a, b, order })));
  return bonds.flatMap(({ a, b, wedge }) => {
    if (!wedge || asked[wedge.narrow].z == null) return [];
    const end = depths.get(a === wedge.narrow ? b : a);
    return end != null && (end - asked[wedge.narrow].z!) * (wedge.stereo === "up" ? 1 : -1) < 0 ? [wedge.narrow] : [];
  });
};

const TTX = smilesOf("Tetrodotoxin");
/** Tetrodotoxin with the `k`-th of its centres, as the SMILES names them, the other way round. */
const epimer = (k: number) => {
  let n = -1;
  return TTX.replace(/@@?/g, (m) => (++n === k ? (m === "@" ? "@@" : "@") : m));
};

describe("a cage's stereocentre on a ring that looks flat", () => {
  it("is marked in tetrodotoxin at one centre alone, its upper right OH; every other stays plain, C4 on the ring neither flat nor a chair too", () => {
    const { input, laid } = drawn(TTX);
    expect(marks(laid)).toEqual(["13>14 up"]);
    expect(laid.solid[13]).toBe(false);
    expect(plain(input, laid)).toEqual(input.atoms.flatMap((a, i) => (a.tetra && i !== 13 ? [i] : [])));
    expect(plain(input, laid)).toContain(4);
    expect(misreadCentres(input, laid)).toEqual([]);
  }, measured(1500));

  it("is marked in 2-methyl-4-adamantanol at the OH's centre, on the flat ring and an upright chair; the methyl's, on a lying chair, is plain", () => {
    const { input, laid } = drawn("C[C@H]1C2CC3C[C@@H]1C[C@@H](C2)[C@H]3O");
    expect(marks(laid)).toEqual(["10>11 up"]);
    expect(plain(input, laid)).toContain(1);
    expect(misreadCentres(input, laid)).toEqual([]);
    // (the OH on its other side: hashes)
    const other = drawn("C[C@H]1C2CC3C[C@@H]1C[C@@H](C2)[C@@H]3O");
    expect(marks(other.laid)).toHaveLength(1);
    expect(misreadCentres(other.input, other.laid)).toEqual([]);
  });

  it("is none in quinine, ibogaine or tropine: their centres in the cage stay plain", () => {
    const quinine = drawn(smilesOf("Quinine"));
    expect(plain(quinine.input, quinine.laid)).toEqual(expect.arrayContaining([13, 20]));
    const ibogaine = drawn(smilesOf("Ibogaine"));
    expect(plain(ibogaine.input, ibogaine.laid)).toContain(2);
    const tropine = drawn("CN1[C@H]2CC[C@@H]1C[C@@H](O)C2");
    expect(tropine.laid.wedges).toEqual([]);
  }, measured(1500));

  it("never points against the side its group is drawn on: the mark goes on the H there, beside the group, and the group's bond is plain", () => {
    // (the epimer of tetrodotoxin where two centres' OHs lie so; its atom 13 is one the solid shows only by a hair, and so says no side of)
    const { input, laid } = drawn(epimer(7));
    expect(against(input, laid).filter((c) => c !== 13)).toEqual([]);
    expect(misreadCentres(input, laid)).toEqual([]);
    expect(marks(laid)).toEqual(expect.arrayContaining(["4>H down", "9>H up"]));
    // (each H beside the group, going round the centre: never alone between its two ring bonds, inside the ring)
    const { around, ringSystems } = factsOf(input);
    for (const on of [4, 9]) {
      const group = around[on].find((n) => !ringSystems.some((s) => s.atoms.includes(n)))!;
      const h = laid.hydrogens.find((q) => q.on === on)!.at;
      const way = (p: { x: number; y: number }) => Math.atan2(p.y - laid.y[on], p.x - laid.x[on]);
      const round = [...around[on].map((n) => ({ n, t: way({ x: laid.x[n], y: laid.y[n] }) })), { n: -1, t: way(h) }].sort((p, q) => p.t - q.t).map((p) => p.n);
      const k = round.indexOf(-1);
      expect([round[(k + 1) % 4], round[(k + 3) % 4]]).toContain(group);
    }
  }, measured(1500));

  it("states nothing by a plain bond: taken off, each mark leaves its centre unread, and only that one", () => {
    const { input, laid } = drawn(TTX);
    const { atoms, bonds } = drawnOf(input, laid);
    const read = (bs: typeof bonds) => readStereo(atoms, bs).tetra;
    const all = read(bonds);
    const bare = read(bonds.map(({ wedge: _wedge, ...b }) => b));
    expect([...all.keys()].filter((c) => !bare.has(c))).toEqual([13]);
    for (const [c, t] of bare) expect(sameConfiguration(t, all.get(c)!)).toBe(true);
  }, measured(1500));

  it("is no centre the drawing itself shows in a drawing by forms either: aconitine's and paeoniflorin's four marked centres each", () => {
    for (const [name, at] of [["Aconitine", [17, 18, 28, 29]], ["Paeoniflorin", [1, 3, 6, 7]]] as const) {
      const { input, laid } = drawn(smilesOf(name));
      const marked = laid.wedges.flatMap((w) => (laid.depth[w.from] != null ? [w.from] : [])).sort((p, q) => p - q);
      expect(marked, name).toEqual([...at]);
      for (const c of marked) expect(laid.solid[c], `${name} ${c}`).toBe(false);
      expect(misreadCentres(input, laid), name).toEqual([]);
    }
  }, measured(2500));
});
