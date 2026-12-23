import { describe, expect, it } from "vitest";
import heldout from "../../../../../scripts/layout/heldout.json";
import molecules from "../../../../../scripts/layout/molecules.json";
import { cipInput, cipSaid } from "../../../../lib/chem/cip/testdata/cipFrom";
import { cageFits } from "../../../../lib/chem/perception/projection/cageFit";
import { freeCorners } from "../../../../lib/chem/perception/stereo/senses";
import { fitsRead, sameConfiguration } from "../../../../lib/chem/perception/stereo/from2d";
import type { Tetrahedral } from "../../../../lib/chem/perception/stereo/types";
import { writeSmiles } from "../../../../lib/chem/smiles";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import { readStereo } from "../../../../lib/layout/drawn";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";

// A cage drawn in space, read by the solid the drawing shows (lib/chem/perception/projection/drawnSolid). The known answers are compounds whose
// configuration every textbook gives, by name: each drawn from its SMILES and read back, and its epimer read as its epimer; the descriptors of the
// name (borneol 1R,2S,4R; isoborneol 1R,2R,4R; tropine 3r, pseudotropine 3s); and the side the name says the OH is on, by the drawing's own places,
// which no reader is asked. Then what a chemist does to such a drawing: a methyl more, a group dragged to its atom's other place.

type V3 = [number, number, number];
const less = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const volume = (p: V3, q: V3, r: V3) => p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);

const centresOf = (m: Model) => {
  const d = drawingOf(m);
  return readStereo(d.atoms, d.bonds).tetra;
};
/** Atom `c` turned over in a SMILES: its epimer there; or all of them, its mirror image. */
function epimer(smiles: string, c: number | "all"): string {
  const g = smilesInput(smiles);
  return writeSmiles(
    g.atoms.map(({ tetra, ...a }, i) => ({
      ...a,
      hs: a.hs ?? 0,
      ...(tetra ? { tetra: { neighbours: [...tetra.neighbours], volume: (c === "all" || i === c ? -tetra.volume : tetra.volume) as 1 | -1 } } : {}),
    })),
    g.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order, ...(b.stereo ? { cisTrans: b.stereo } : {}) })),
  );
}
/** The centres of a SMILES whose own drawing does not read as they are given: "3 other" or "3 open". */
function unlike(smiles: string): string[] {
  const { atoms } = smilesInput(smiles);
  const read = centresOf(drawnFromSmiles(smiles));
  return atoms.flatMap((a, i) => {
    if (!a.tetra) return [];
    const r = read.get(i);
    if (!r) return [`${i} open`];
    const own: Tetrahedral = { ...r, neighbours: r.neighbours.map((n) => (n >= atoms.length ? -1 : n)) };
    return sameConfiguration(own, a.tetra) ? [] : [`${i} other`];
  });
}
/** What the CIP says of the centres as they are read from the drawing of a SMILES, in the order of its atoms. */
function descriptors(smiles: string): string[] {
  const input = cipInput(smiles);
  const read = centresOf(drawnFromSmiles(smiles));
  const n = input.atoms.length;
  const atoms = input.atoms.map(({ tetra: _, ...a }, i) => {
    const r = read.get(i);
    return r ? { ...a, tetra: { ...r, neighbours: r.neighbours.map((q) => (q >= n ? -1 : q)) } } : a;
  });
  return cipSaid({ ...input, atoms });
}

const listed = (name: string) => [...molecules.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;

const BORNEOL = "C[C@@]12CC[C@@H](C1(C)C)C[C@@H]2O";
const ISOBORNEOL = "C[C@@]12CC[C@@H](C1(C)C)C[C@H]2O";
const FENCHOL = "C[C@@]12CC[C@@H](C1)C(C)(C)[C@@H]2O";
const TROPINE = "CN1[C@H]2CC[C@@H]1C[C@H](O)C2";

describe("a cage compound of the textbooks, drawn from its SMILES and read back", () => {
  it("camphor and the two quinuclidin-3-ols, by the descriptors of their names", () => {
    expect(descriptors("C[C@@]12CC[C@@H](C1(C)C)CC2=O")).toEqual(["C1:R", "C4:R"]);
    expect(descriptors("O[C@H]1CN2CCC1CC2")).toEqual(["C1:R"]);
    expect(descriptors("O[C@@H]1CN2CCC1CC2")).toEqual(["C1:S"]);
  }, measured(250));

  // `side`: the plane of the carbon with the OH and its two neighbours in the ring, and an atom on one side of it: C7, the one-carbon bridge, which an
  // exo OH is on the side of and an endo one is not; in the tropanes the N, the far end of the chair, which the axial OH is on the side of
  it.each([
    { name: "borneol, endo, 1R,2S,4R", smiles: BORNEOL, says: ["C1:R", "C4:R", "C9:S"], side: { plane: [9, 1, 8], of: 5, oh: 10, there: false } },
    { name: "isoborneol, exo, 1R,2R,4R", smiles: ISOBORNEOL, says: ["C1:R", "C4:R", "C9:R"], side: { plane: [9, 1, 8], of: 5, oh: 10, there: true } },
    { name: "endo-fenchol, 1R,2R,4S", smiles: FENCHOL, says: ["C1:R", "C4:S", "C9:R"], side: { plane: [9, 1, 6], of: 5, oh: 10, there: false } },
    { name: "exo-norbornan-2-ol, 1S,2S,4R", smiles: "O[C@H]1C[C@@H]2CC[C@H]1C2", says: ["C1:S", "C3:R", "C6:S"], side: { plane: [1, 6, 2], of: 7, oh: 0, there: true } },
    { name: "endo-norbornan-2-ol, 1S,2R,4R", smiles: "O[C@@H]1C[C@@H]2CC[C@H]1C2", says: ["C1:R", "C3:R", "C6:S"], side: { plane: [1, 6, 2], of: 7, oh: 0, there: false } },
    { name: "tropine, its OH axial, 3r", smiles: TROPINE, says: ["C2:S", "C5:R", "C7:r"], side: { plane: [7, 6, 9], of: 1, oh: 8, there: true } },
    { name: "pseudotropine, its OH equatorial, 3s", smiles: epimer(TROPINE, 7), says: ["C2:S", "C5:R", "C7:s"], side: { plane: [7, 6, 9], of: 1, oh: 8, there: false } },
  ])("$name", ({ smiles, says, side }) => {
    expect(descriptors(smiles)).toEqual(says);
    const { atoms } = drawingOf(drawnFromSmiles(smiles));
    const [c, p, q] = side.plane.map((i): V3 => [atoms[i].x, atoms[i].y, atoms[i].z!]);
    const above = (i: number) => volume(less(p, c), less(q, c), less([atoms[i].x, atoms[i].y, atoms[i].z!], c)) > 0;
    expect(above(side.oh) === above(side.of)).toBe(side.there);
  }, measured(250));

  it.each([
    ["camphor", "C[C@@]12CC[C@@H](C1(C)C)CC2=O"],
    ["borneol", BORNEOL],
    ["fenchol", FENCHOL],
    ["norbornan-2-ol", "O[C@H]1C[C@@H]2CC[C@H]1C2"],
    ["quinuclidin-3-ol", "O[C@H]1CN2CCC1CC2"],
    ["tropine", TROPINE],
    ["5-hydroxyadamantan-2-ol", "O[C@H]1C2CC3CC1C[C@](O)(C2)C3"],
    ["bicyclo[3.3.1]nonan-2-ol", "O[C@H]1CC[C@@H]2CCC[C@H]1C2"],
    ["bicyclo[3.2.1]octan-2-ol", "O[C@H]1CC[C@@H]2CC[C@H]1C2"],
    ["bicyclo[3.2.1]octan-3-ol", "O[C@H]1C[C@@H]2CC[C@H](C1)C2"],
    ["bicyclo[3.2.1]octan-6-ol", "O[C@H]1C[C@@H]2CCC[C@H]1C2"],
    ["Morphine", listed("Morphine")],
    ["Cocaine", listed("Cocaine")],
    ["Quinine", listed("Quinine")],
    ["Aconitine", listed("Aconitine")],
  ])("%s, and its epimer at every centre with two bonds in the cage", (name, smiles) => {
    expect(unlike(smiles)).toEqual([]);
    const { atoms, bonds } = smilesInput(smiles);
    const drawn = drawingOf(drawnFromSmiles(smiles));
    const cage = cageFits(drawn.atoms, drawn.bonds);
    expect(cage.size).toBeGreaterThan(0);
    const into = (c: number) => bonds.filter((b) => (b.a === c && cage.has(b.b)) || (b.b === c && cage.has(b.a))).length;
    const turned = atoms.flatMap((a, c) => (a.tetra && cage.has(c) && into(c) === 2 ? [c] : []));
    for (const c of turned) expect(unlike(epimer(smiles, c)), `${name}, atom ${c} turned`).toEqual([]);
  }, measured(20_000));

  it("2-adamantanol, and 2-deuterioadamantane, have no centre to read: C1 and C3 are alike", () => {
    for (const smiles of ["OC1C2CC3CC1CC(C2)C3", "[2H]C1C2CC3CC1CC(C2)C3"]) expect(centresOf(drawnFromSmiles(smiles)).size).toBe(0);
  });

  it("a deuterium and a methyl on one carbon: each of the two epimers as itself", () => {
    expect(unlike("[C@]1(C[C@@H]2OC[C@H](C1)O2)([2H])C")).toEqual([]);
    expect(unlike("[C@@]1(C[C@@H]2OC[C@H](C1)O2)([2H])C")).toEqual([]);
  }, measured(250));
});

/** The length of a drawing's first bond, for a bond more. */
const bondLength = (m: Model) => {
  const [a, b] = [m.bonds[0].a, m.bonds[0].b].map((id) => m.atoms.find((x) => x.id === id)!);
  return Math.hypot(a.x - b.x, a.y - b.y);
};
/** `m` with a methyl bonded to its atom `i` by a plain bond that leaves it at `deg`. */
function withMethyl(m: Model, i: number, deg: number): Model {
  const a = m.atoms[i];
  const [L, id] = [bondLength(m), Math.max(...m.atoms.map((x) => x.id), ...m.bonds.map((b) => b.id)) + 1];
  const methyl = { id, el: "C", r: a.r, x: a.x + L * Math.cos((deg * Math.PI) / 180), y: a.y + L * Math.sin((deg * Math.PI) / 180) };
  return { ...m, atoms: [...m.atoms, methyl], bonds: [...m.bonds, { id: id + 1, a: a.id, b: id, order: 1 as const }] };
}
const near = (m: Model, i: number) => m.bonds.flatMap((b) => (b.a === m.atoms[i].id ? [b.b] : b.b === m.atoms[i].id ? [b.a] : [])).map((id) => m.atoms.findIndex((a) => a.id === id));
/** The way out of the widest gap between an atom's bonds, in degrees: where a chemist puts one more. */
function widest(m: Model, i: number): number {
  const ways = near(m, i).map((n) => (Math.atan2(m.atoms[n].y - m.atoms[i].y, m.atoms[n].x - m.atoms[i].x) * 180) / Math.PI).sort((p, q) => p - q);
  const gaps = ways.map((w, k) => (k + 1 < ways.length ? ways[k + 1] : ways[0] + 360) - w);
  const k = gaps.indexOf(Math.max(...gaps));
  return ways[k] + gaps[k] / 2;
}
/** Where the drawing has the two free places of its cage's atom `i`, in degrees on the page. */
function placesOf(m: Model, i: number): number[] {
  const d = drawingOf(m);
  const { solid, map } = fitsRead(d.atoms, d.bonds, cageFits).get(i)!.drawn!;
  const ways = near(m, i).filter((n) => solid.has(n)).map((n) => less(solid.get(n)!, solid.get(i)!));
  return freeCorners(ways.map((w) => w.map((x) => x / Math.hypot(...w)) as V3)).map((w) => {
    const [x, y] = map(w);
    return (Math.atan2(y, x) * 180) / Math.PI;
  });
}

describe("a cage already drawn, and what a chemist does to it", () => {
  it("2-methylbicyclo[3.2.1]octane: a methyl drawn on C4 turns no other centre", () => {
    const m = drawnFromSmiles("C1[C@H]([C@@H]2CC[C@H](C1)C2)C");
    const before = centresOf(m);
    expect([...before.keys()].sort()).toEqual([1, 2, 5]);
    const after = centresOf(withMethyl(m, 6, widest(m, 6)));
    for (const [c, was] of before) expect(sameConfiguration(after.get(c)!, was), `atom ${c}`).toBe(true);
  }, measured(250));

  it("a methyl drawn on any free atom of twelve such drawings turns no centre that was there, and loses none", () => {
    let asked = 0;
    for (const smiles of [
      "C1[C@H]([C@@H]2CC[C@H](C1)C2)C", "C1[C@@H]([C@@H]2CC[C@H](C1)C2)C", "C1[C@@H]([C@@H]2OC[C@H](C1)O2)C", "C1C[C@H]2CO[C@@H]([C@H]1C)O2",
      BORNEOL, ISOBORNEOL, TROPINE, epimer(TROPINE, 7),
      "O[C@H]1CC[C@@H]2CCC[C@H]1C2", "O[C@@H]1CC[C@@H]2CCC[C@H]1C2", "O[C@H]1CC[C@@H]2CC[C@H]1C2", "O[C@@H]1CC[C@@H]2CC[C@H]1C2",
    ]) {
      const m = drawnFromSmiles(smiles);
      const before = centresOf(m);
      const { atoms } = drawingOf(m);
      atoms.forEach((a, i) => {
        if (!a.hs) return;
        const after = centresOf(withMethyl(m, i, widest(m, i)));
        for (const [c, was] of before) {
          if (c === i) continue;
          asked++;
          expect(after.has(c) && sameConfiguration(after.get(c)!, was), `${smiles}, a methyl on ${i}, atom ${c}`).toBe(true);
        }
      });
    }
    expect(asked).toBeGreaterThan(250);
  }, measured(4000));

  it("a methyl dragged from its atom's one place to the other is the epimer's, and half way between the two it is read as neither", () => {
    for (const [smiles, c] of [["C1[C@@H]([C@@H]2OC[C@H](C1)O2)C", 1], ["C1C[C@H]2CO[C@@H]([C@H]1C)O2", 6]] as const) {
      const m = drawnFromSmiles(smiles);
      const was = centresOf(m).get(c)!;
      const [methyl] = near(m, c).filter((n) => near(m, n).length === 1);
      const L = bondLength(m);
      const led = (deg: number) => centresOf({ ...m, atoms: m.atoms.map((a, i) => (i === methyl ? { ...a, x: m.atoms[c].x + L * Math.cos((deg * Math.PI) / 180), y: m.atoms[c].y + L * Math.sin((deg * Math.PI) / 180) } : a)) }).get(c);
      const [p, q] = placesOf(m, c);
      const reads = [p, q].map((deg) => sameConfiguration(led(deg)!, was));
      expect([...reads].sort()).toEqual([false, true]);
      // (the middle of the two, on the narrower side)
      const mid = p + ((((q - p) % 360) + 540) % 360 - 180) / 2;
      expect(led(mid)).toBeUndefined();
      const toP = Math.sign(Math.sin(((p - mid) * Math.PI) / 180));
      expect(sameConfiguration(led(mid + 3 * toP)!, was)).toBe(reads[0]);
      expect(sameConfiguration(led(mid - 3 * toP)!, was)).toBe(reads[1]);
    }
  }, measured(400));

  it("ibogaine's CH2 beside its N, whose two places are seen in one direction: a methyl on a plain bond is read as neither, on a wedge as drawn", () => {
    const m = drawnFromSmiles(listed("Ibogaine"));
    const centre = { ...m, atoms: m.atoms.map((x, k) => (k === 10 ? { ...x, stereoCentre: true } : x)) };
    const [p, q] = placesOf(m, 10);
    expect(Math.abs(p - q)).toBeLessThan(12);
    const plain = [0, -30, 30, 80].map((off) => withMethyl(centre, 10, p + off));
    for (const drawn of plain) expect(centresOf(drawn).has(10)).toBe(false);
    const [up, down] = (["up", "down"] as const).map((stereo) => centresOf({ ...plain[0], bonds: plain[0].bonds.map((b, k) => (k === plain[0].bonds.length - 1 ? { ...b, stereo } : b)) }).get(10)!);
    expect(sameConfiguration(up, down)).toBe(false);
  }, measured(500));

  it("bicyclo[4.3.1]decane and 6,8-dioxabicyclo[3.2.1]octane: a methyl led to either place of a CH2 is one epimer, led to the other the other", () => {
    let asked = 0;
    for (const smiles of ["C1CCC2CCCC(C1)C2", "C1CC2COC(C1)O2"]) {
      const m = drawnFromSmiles(smiles);
      const { atoms } = drawingOf(m);
      atoms.forEach((a, i) => {
        if (a.hs !== 2) return;
        const centre = { ...m, atoms: m.atoms.map((x, k) => (k === i ? { ...x, stereoCentre: true } : x)) };
        const [p, q] = placesOf(m, i).map((deg) => centresOf(withMethyl(centre, i, deg)).get(i));
        if (!p || !q) return;
        asked++;
        expect(sameConfiguration(p, q), `${smiles}, atom ${i}`).toBe(false);
      });
    }
    expect(asked).toBeGreaterThan(6);
  }, measured(500));
});
