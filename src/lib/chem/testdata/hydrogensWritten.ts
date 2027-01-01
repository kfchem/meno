import type { LayoutInput } from "../../layout/perceive";

/** `g` with every hydrogen it counts written as an atom of its own, after the atoms it has; where a centre names its counted one, that one named. */
export function hydrogensWritten(g: LayoutInput): LayoutInput {
  const atoms = g.atoms.map((a) => ({ ...a, hs: 0 }));
  const bonds = [...g.bonds];
  g.atoms.forEach((a, i) => {
    const first = atoms.length;
    for (let k = 0; k < (a.hs ?? 0); k++) {
      bonds.push({ a: i, b: atoms.length, order: 1 });
      atoms.push({ el: "H", hs: 0 });
    }
    if (a.tetra && atoms.length > first) atoms[i] = { ...atoms[i], tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((m) => (m < 0 ? first : m)) as typeof a.tetra.neighbours } };
  });
  return { ...g, atoms, bonds };
}
