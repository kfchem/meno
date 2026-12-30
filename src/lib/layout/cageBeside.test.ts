/**
 * A cage drawn in perspective is read with its own structure alone
 * (./drawn): the same beside a page's other structures as by itself, and in
 * a moment beside many - a symmetric cage ordered by its own atoms'
 * symmetry, never by the page's.
 */
import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { groupDepths, readStereo, type DrawnAtom, type DrawnBond } from "./drawn";
import { drawnOf } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";

type Drawing = { atoms: DrawnAtom[]; bonds: DrawnBond[] };

const drawing = (smiles: string): Drawing => {
  const g = fromSmiles(smiles);
  return drawnOf(g, layout2D(g));
};

/** Drawings side by side on one page, their atoms and bonds in one list: and where each one's atoms begin. */
function page(drawings: readonly Drawing[]): Drawing & { from: number[] } {
  const out: Drawing & { from: number[] } = { atoms: [], bonds: [], from: [] };
  drawings.forEach((d, k) => {
    const n = out.atoms.length;
    out.from.push(n);
    out.atoms.push(...d.atoms.map((a) => ({ ...a, x: a.x + 40 * k })));
    out.bonds.push(...d.bonds.map((b) => ({ ...b, a: b.a + n, b: b.b + n, ...(b.wedge ? { wedge: { ...b.wedge, narrow: b.wedge.narrow + n } } : {}) })));
  });
  return out;
}

const COCAINE = "COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C";
const QUININE = "C=C[C@H]1CN2CC[C@H]1C[C@H]2[C@H](O)c1ccnc2ccc(OC)cc12";
const ADAMANTANE = "C1C2CC3CC1CC(C2)C3";

describe("a cage in perspective beside other structures", () => {
  it("shows the configurations and the groups' depths it shows alone", () => {
    const others = ["CC(C)Cc1ccc(cc1)C(C)C(=O)O", "CC(=O)Nc1ccc(O)cc1"].map(drawing);
    for (const smiles of [COCAINE, QUININE]) {
      const alone = drawing(smiles);
      expect(alone.atoms.some((a) => a.z != null), smiles).toBe(true);
      const all = page([others[0], alone, others[1], alone]);
      const read = readStereo(alone.atoms, alone.bonds).tetra;
      expect(read.size, smiles).toBeGreaterThan(3);
      const [readAll, depths, depthsAll] = [readStereo(all.atoms, all.bonds).tetra, groupDepths(alone.atoms, alone.bonds), groupDepths(all.atoms, all.bonds)];
      for (const n of [all.from[1], all.from[3]]) {
        for (const [c, t] of read) expect(readAll.get(c + n), `${smiles} ${c}`).toEqual({ ...t, neighbours: t.neighbours.map((m) => (m < 0 ? m : m + n)) });
        for (const [c, z] of depths) expect(depthsAll.get(c + n), `${smiles} ${c}`).toBeCloseTo(z, 9);
      }
      expect(readAll.size).toBe(2 * read.size);
    }
  }, measured(1_150));

  it("reads an adamantane beside fifty structures without holding what waits for it", () => {
    const cage = drawing(ADAMANTANE);
    expect(cage.atoms.every((a) => a.z != null)).toBe(true);
    const others = ["c1ccccc1C(C)(C)C", "CC(C)Cc1ccc(cc1)C(=O)O", "C1CCCCC1O[Si](C)(C)C(C)(C)C", "CC(=O)Nc1ccc(O)cc1"].map(drawing);
    const all = page([cage, ...Array.from({ length: 50 }, (_, k) => others[k % others.length])]);
    expect(readStereo(all.atoms, all.bonds).tetra.size).toBe(0);
  });
});
