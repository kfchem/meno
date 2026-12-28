/**
 * *As conformers* on records of one molecule whose atoms stand in another
 * order in each (docs/WORKFLOWS.md, *As conformers*): each conformer a frame
 * of the first's atoms, every place that of the record's own atom.
 */
import { describe, expect, it } from "vitest";
import { readStructures } from "../../../../lib/io/structures";
import type { Molecule3D } from "../store/types";
import { frameXyz, setEntries, type SetEntry } from "./entries";
import { runMeno } from "./meno";
import { resultsOf } from "./run";
import { chiral, fluorobenzene, meso, ringFlipped, shuffled } from "../../../../lib/chem/atomOrder.fixtures";
import type { Molecule } from "../../../../lib/chem/molecule";

/** Ethanol, made up: C1 the methyl, C2, O, H on O, the methyl's hydrogens, the CH2's. Its hydroxyl anti (`turned` false) or gauche. */
const ethanol = (turned: boolean): Molecule => ({
  atoms: [
    { el: "C", x: -1.2, y: 0.1, z: 0 },
    { el: "C", x: 0.1, y: -0.7, z: 0 },
    { el: "O", x: 1.2, y: 0.2, z: 0 },
    turned ? { el: "H", x: 1.25, y: 0.75, z: 0.8 } : { el: "H", x: 2.03, y: -0.3, z: 0 },
    { el: "H", x: -2.1, y: -0.55, z: 0 },
    { el: "H", x: -1.25, y: 0.75, z: 0.89 },
    { el: "H", x: -1.25, y: 0.75, z: -0.89 },
    { el: "H", x: 0.15, y: -1.35, z: 0.89 },
    { el: "H", x: 0.15, y: -1.35, z: -0.89 },
  ],
  bonds: [[0, 1], [1, 2], [2, 3], [0, 4], [0, 5], [0, 6], [1, 7], [1, 8]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
});

/** `m` as an SD record, its atoms listed in `order` (the atom each line has). */
function record(title: string, energy: number, m: Molecule, order: readonly number[]): string {
  const n = (v: number) => v.toFixed(4).padStart(10);
  const now = new Map(order.map((a, line) => [a, line + 1]));
  const atoms = order.map((a) => m.atoms[a]).map((a) => `${n(a.x)}${n(a.y)}${n(a.z)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
  const bonds = m.bonds.map((b) => `${String(now.get(b.a1)).padStart(3)}${String(now.get(b.a2)).padStart(3)}${String(b.order).padStart(3)}  0  0  0  0`);
  return [title, "  MadeUp    01012612003D", "", `${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`, ...atoms, ...bonds, "M  END", "> <Energy (Eh)>", String(energy), "", "$$$$", ""].join("\n");
}

const opened = (text: string): Molecule3D[] => readStructures("sdf", "made-up.sdf", text).molecules3d!.map((m, i) => ({ ...(m as unknown as Molecule3D), id: i + 1, at: { x: 0, y: 0 } }));
/** Each told one stereoisomer, as the step asks before it runs. */
const told = (ms: readonly Molecule3D[]): SetEntry[] => setEntries(ms, "molecules").map((e) => ({ ...e, stereo: { perceived: true as const, elements: [], key: "A", by: { plugin: "invented", version: "1.0.0" } } }));

/** The one molecule *As conformers* makes of the records of `text`, opened; its frames, each as the molecule it is. */
function frames(text: string): { molecule: Omit<Molecule3D, "id" | "at">; said: string; at: Molecule[] } {
  const out = runMeno("as-conformers", told(opened(text)), "molecules");
  if (!out.ok) throw new Error(out.said);
  const { molecules } = resultsOf(out, "as-conformers");
  expect(molecules).toHaveLength(1);
  const [molecule] = molecules;
  const at = Array.from({ length: 1 + (molecule.frames?.length ?? 0) }, (_, f) => frameXyz(molecule, f)).map((xyz) => ({
    atoms: molecule.atoms.map((a, i) => ({ el: a.el, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })),
    bonds: molecule.bonds.map(({ a1, a2, order }) => ({ a1, a2, order })),
  }));
  return { molecule, said: out.said, at };
}

/** A molecule's atoms, each its element and its place, to the four decimals an SD file has. */
const places = (m: Molecule) => m.atoms.map((a) => [a.el, ...[a.x, a.y, a.z].map((v) => Number(v.toFixed(4)) + 0)]);
/** The longest bond of a molecule as it stands: where an atom has another's place, a bond is far longer than any is. */
const longest = (m: Molecule) => Math.max(...m.bonds.map((b) => Math.hypot(m.atoms[b.a1].x - m.atoms[b.a2].x, m.atoms[b.a1].y - m.atoms[b.a2].y, m.atoms[b.a1].z - m.atoms[b.a2].z)));
const own = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("As conformers on records whose atoms stand in another order", () => {
  it("two records of ethanol, the second listed otherwise: each atom's place in the second frame is that atom's in its own record", () => {
    const asIs = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const otherwise = [3, 2, 8, 6, 1, 4, 0, 7, 5];
    const [a, b] = opened(record("anti", -154.1, ethanol(false), asIs) + record("gauche", -154.2, ethanol(true), otherwise));
    const out = runMeno("as-conformers", told([a, b]), "molecules");
    if (!out.ok) throw new Error(out.said);
    const { molecules } = resultsOf(out, "as-conformers");
    expect(molecules).toHaveLength(1);
    const xyz = frameXyz(molecules[0], 1);
    const want = ethanol(true).atoms;
    expect(molecules[0].atoms.map((x, i) => [x.el, ...xyz.slice(3 * i, 3 * i + 3)])).toEqual(want.map((x) => [x.el, x.x, x.y, x.z]));
  });

  it("a chiral molecule, a ring flipped, a meso compound: in each of twelve records, each listed in an order of its own, every atom at its own record's place", () => {
    const chains = [60, 180, -60, 75, 170, -70, 50, 190, -50, 65, 175, -65];
    const kinds: [string, Molecule[], number][] = [
      ["one hand, its CH2 and its CF3", chains.map((c, i) => chiral(c, 60 + 4 * i)), 11],
      ["a ring's two chairs, each substituent on its face", chains.map((_, i) => ringFlipped(i % 2 === 1)), 18],
      // (its methyls' hydrogens, turned by up to 100 degrees, are each other's as well: its other eight atoms)
      ["two centres of opposite hands", chains.map((c, i) => meso(c, 60 + 8 * i)), 8],
    ];
    for (const [name, ms, sure] of kinds) {
      const n = ms[0].atoms.length;
      const { at, said } = frames(ms.map((m, i) => record(name, -1 - i / 1000, m, i ? shuffled(n, i) : own(n))).join(""));
      expect(said).toBe("1 compound \u00b7 12 \u00b7 atoms of 11 put in the first's order");
      at.forEach((f, i) => expect([name, i, places(f).slice(0, sure)]).toEqual([name, i, places(ms[i]).slice(0, sure)]));
      expect(Math.max(...at.map(longest))).toBeLessThan(1.6);
    }
  });

  it("a ring written in its other Kekule structure and another order: the first's bonds, each atom at its own", () => {
    // (its plane leaning: one with every z 0 is a flat drawing)
    const leaning = (m: Molecule): Molecule => ({ ...m, atoms: m.atoms.map((x) => ({ ...x, z: 0.2 * x.y })) });
    const [a, b] = [leaning(fluorobenzene(false)), leaning(fluorobenzene(true))];
    const { at, molecule } = frames(record("one", -1, a, own(12)) + record("two", -2, b, shuffled(12, 3)));
    expect(molecule.energies).toEqual([-1, -2]);
    expect(at[1].bonds).toEqual(at[0].bonds);
    // (the fluorine and its carbon; the others each on its own ring neighbour, whichever way round the flat ring is taken)
    expect([places(at[1])[0], places(at[1])[6]]).toEqual([places(b)[0], places(b)[6]]);
    expect(longest(at[1])).toBeLessThan(1.5);
  });
});
