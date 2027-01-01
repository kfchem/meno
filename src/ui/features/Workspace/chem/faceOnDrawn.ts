/**
 * A ligand drawn with a line from its metal to each of its atoms, as the same drawn with one bond to its middle: what identity reads round
 * the metal - which of its donors lie across from each other, how they stand, its own configuration - it reads of the ligand as one donor,
 * however the ligand is drawn (lib/chem/perception/faceOnForm has the ligand's own form).
 */
import { boundAt, faceOnSystems, type FaceOnBond } from "../../../../lib/chem/perception/faceOn";
import { statedHydrogens } from "../../../../lib/layout/drawingOf";
import type { IdentityInput } from "../../../../lib/chem/identity";
import { greatest } from "../../../../lib/chem/lists";
import type { LayoutInput } from "../../../../lib/layout/perceive";
import type { Model } from "../store/types";
import { readAs } from "./drawing";
import { holdsMetal } from "./facesDrawn";

/** A ligand bound face-on by lines: its metal and its atoms, by their places in the drawing, and those lines, by theirs. */
export type Lined = { metal: number; atoms: number[]; lines: number[] };

/** The ligands of `part` bound face-on with a line to each atom (lib/chem/perception/faceOn `faceOnSystems`): an alkene where the drawing says it is one, as the page's formula and the 3D read it. */
export function linedFaceOn(part: Model): Lined[] {
  if (!holdsMetal(part.atoms)) return [];
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const bonds = part.bonds.map((b): FaceOnBond => ({ ...b, a: index.get(b.a)!, b: index.get(b.b)!, ...boundAt(b, index) }));
  const stated = statedHydrogens(part);
  return faceOnSystems(part.atoms.map((a) => ({ el: readAs(a), x: a.x, y: a.y, ...(stated.has(a.id) ? { hs: stated.get(a.id) } : {}) })), bonds).filter((s) => s.lines.length);
}

/** `part` with each of `lined` bound by one bond to its middle, its lines gone: the drawing's own atoms where they were, a star for each after them. */
export function byMiddles(part: Model, lined: readonly Lined[]): Model {
  const gone = new Set(lined.flatMap((s) => s.lines));
  const atoms = [...part.atoms];
  const bonds = part.bonds.filter((_, k) => !gone.has(k));
  let next = Math.max(greatest(part.atoms.map((a) => a.id)), greatest(part.bonds.map((b) => b.id))) + 1;
  for (const s of lined) {
    const on = s.atoms.map((i) => part.atoms[i]);
    const mean = (of: "x" | "y") => on.reduce((sum, a) => sum + a[of], 0) / on.length;
    const star = next++;
    atoms.push({ id: star, x: mean("x"), y: mean("y"), r: 0.9, el: "*" });
    bonds.push({ id: next++, a: part.atoms[s.metal].id, b: star, order: 1, coordination: true, endpoints: on.map((a) => a.id), attach: "all" });
  }
  return { atoms, bonds };
}

/** A structure read and not drawn yet: its drawing-to-be and what is known of it, atom for atom, bond for bond. */
export type Unplaced = { model: Model; input: LayoutInput & Pick<IdentityInput, "shaped"> };

/**
 * `read`, a structure not drawn yet, with each alkene or chain on a metal that a cis or trans is given of - by lines from the metal to its
 * atoms, as a SMILES says it - bound by its middle: so drawn, its double bond shows the cis or trans, which lines to both its atoms, a ring
 * of three with the metal, leave unsaid. A star for each comes after the atoms; an atom's valence, where it states one, is a line's less. One
 * whose atoms a mark of the metal's or of their own names is left as it is.
 */
export function givenByMiddles(read: Unplaced): Unplaced {
  const { model, input } = read;
  const given = input.bonds.filter((b) => b.stereo && b.order === 2);
  if (!given.length) return read;
  const named = new Set([
    ...[...(input.arrangements ?? []).map((x) => x.pairs), ...(input.shaped ?? []).map((x) => [x.sites])].flat(2),
    ...input.atoms.flatMap((a, i) => (a.tetra ? [i, ...a.tetra.neighbours] : [])),
  ]);
  const lined = linedFaceOn(model).filter((s) => given.some((b) => s.atoms.includes(b.a) && s.atoms.includes(b.b)) && !s.atoms.some((i) => named.has(i)));
  if (!lined.length) return read;
  const lines = new Map<number, number>();
  for (const i of lined.flatMap((s) => s.atoms)) lines.set(i, (lines.get(i) ?? 0) + 1);
  const drawn = byMiddles(model, lined);
  const gone = new Set(lined.flatMap((s) => s.lines));
  return {
    model: { ...drawn, atoms: drawn.atoms.map((a, i) => (a.valence != null && lines.has(i) ? { ...a, valence: a.valence - lines.get(i)! } : a)) },
    input: {
      ...input,
      atoms: [...input.atoms, ...lined.map(() => ({ el: "*", hs: 0 }))],
      bonds: [...input.bonds.filter((_, k) => !gone.has(k)), ...lined.map((s, k) => ({ a: s.metal, b: input.atoms.length + k, order: 1 }))],
    },
  };
}
