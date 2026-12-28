import { describe, expect, it, vi } from "vitest";
import type { Model } from "../store/types";
import { measured } from "../../../../testing/timeouts";

// (identity's writings of a structure, counted: lib/chem/identity writes each through its fill, `filledIn`)
const writings = vi.hoisted(() => ({ n: 0 }));
vi.mock("../../../../lib/chem/perception/stereo/units", async (actual) => {
  const real = await actual<typeof import("../../../../lib/chem/perception/stereo/units")>();
  return {
    ...real,
    filledIn: (...a: Parameters<typeof real.filledIn>) => {
      writings.n++;
      return real.filledIn(...a);
    },
  };
});

const { drawnFromSmiles } = await import("../chem/testdata/identityCases");
const { linkOf, signatureOf } = await import("./drawnLink");
const { drawingKey } = await import("../workflow/entries");

const PACLITAXEL =
  "CC1=C2[C@H](C(=O)[C@@]3([C@H](C[C@@H]4[C@]([C@H]3[C@@H]([C@@](C2(C)C)(C[C@@H]1OC(=O)[C@@H]([C@H](C5=CC=CC=C5)NC(=O)C6=CC=CC=C6)O)O)OC(=O)C7=CC=CC=C7)(CO4)OC(=O)C)O)C)OC(=O)C";

/** `m` turned whole by `deg` degrees round its middle and moved by `dx`, `dy`: each atom a new object, the drawing a new one, as each step of a turn by the selection's handle leaves it. */
function turned(m: Model, deg: number, dx = 0, dy = 0): Model {
  const t = (deg * Math.PI) / 180;
  const cx = m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length;
  const cy = m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length;
  return {
    ...m,
    atoms: m.atoms.map((a) => ({ ...a, x: cx + (a.x - cx) * Math.cos(t) - (a.y - cy) * Math.sin(t) + dx, y: cy + (a.x - cx) * Math.sin(t) + (a.y - cy) * Math.cos(t) + dy })),
  };
}

describe("a structure a set holds, or a molecule in 3D was made from, turned or moved whole", () => {
  it("is read at each step of the turn without identity writing it again: paclitaxel, still its set's member and its molecule's drawing", () => {
    const drawn = drawnFromSmiles(PACLITAXEL);
    const ids = drawn.atoms.map((a) => a.id);
    const made = { drawnFrom: ids, drawnAs: signatureOf(drawn, ids) };
    const key = drawingKey(drawn, ids);
    // (its eleven centres stated, each read by identity's units)
    expect(made.drawnAs.split(",").filter((s) => /^c\d+:/.test(s))).toHaveLength(11);
    writings.n = 0;
    for (let step = 1; step <= 12; step++) {
      const now = turned(drawn, 3 * step, 0.4 * step, -0.2 * step);
      // (the link of the molecule in 3D, read at each edit: utils/drawnLink `linkOf`; the key a set's member keeps its id by: workflow/entries `memberRecord`)
      expect(linkOf(made, now)).toBe("live");
      expect(drawingKey(now, ids)).toBe(key);
    }
    expect(writings.n).toBe(0);
    // (its first reading - eleven centres, each asked by a writing of the whole structure - takes most of the time)
  }, measured(2000));

  it("of several molecules alike asks each of its own molecule, and like ones once: four are written no more often than one", () => {
    const read = (smiles: string, copies: number) => {
      const drawn = drawnFromSmiles(Array(copies).fill(smiles).join("."));
      writings.n = 0;
      const as = signatureOf(drawn, drawn.atoms.map((a) => a.id));
      return { said: as.split(",").filter((x) => /^c\d+:/.test(x)).length, written: writings.n };
    };
    // (cis-1,4-dimethylcyclohexane: each of its two centres has two groups alike, the ring's two ways round, so what it sets is asked by
    //  writing: the molecule as drawn, once, and with that centre turned over)
    const cis = "C[C@H]1CC[C@@H](C)CC1";
    expect(read(cis, 4)).toEqual({ said: 8, written: 3 });
    // (and a fifth beside them: known)
    expect(read(cis, 5)).toEqual({ said: 10, written: 0 });
    // (the three centres of threonine's 1-phenylethylamide, no two groups of any alike: told by the constitution, with no writing at all - lib/chem/identity `groupsParted`)
    expect(read("C[C@H](O)[C@@H](N)C(=O)N[C@@H](C)c1ccccc1", 4)).toEqual({ said: 12, written: 0 });
  });

  it("is still read anew where a configuration changes: a centre's wedge turned over is another drawing", () => {
    const drawn = drawnFromSmiles("C[C@H](O)CC");
    const ids = drawn.atoms.map((a) => a.id);
    const made = { drawnFrom: ids, drawnAs: signatureOf(drawn, ids) };
    const wedged = drawn.bonds.find((b) => b.stereo === "up" || b.stereo === "down")!;
    const flipped: Model = { ...turned(drawn, 30), bonds: drawn.bonds.map((b) => (b === wedged ? { ...b, stereo: b.stereo === "up" ? "down" : "up" } : b)) };
    expect(linkOf(made, turned(drawn, 30))).toBe("live");
    expect(linkOf(made, flipped)).toBe("changed");
  });
});
