/**
 * R and S, E and Z shown on what is asked (docs/EDITOR-2D.md, *R and S*):
 * what "Show" or "Hide" on a menu acts on and what it says, worked out once
 * as the menu opens (Workspace `stereoAtMenu`). In the drawing: the atom or
 * the bond right-clicked, or the selection there - an atom or a bond where
 * a configuration can be and sets something (chem/candidatesDrawn) - "Hide"
 * where all of it is shown, else "Show". On a molecule in 3D: the molecule
 * right-clicked, whole - or, right-clicked on an atom or a bond chosen in
 * it, what is chosen there, its count said; or the selection, right-clicked
 * within it - never the atom under the pointer alone; "Hide" where any of
 * it is shown, so one press clears what shows, else "Show". The words name
 * only the kinds the target has: R/S, E/Z, or both.
 */
import { candidatesDrawn } from "../chem/candidatesDrawn";
import { partOf } from "../chem/cleanUp";
import { stereoShownOf } from "../document";
import type { Model, Molecule3D } from "../store/types";

/** What R and S, E and Z are shown on or hidden from: the drawing's atoms and bonds, by id; molecules in 3D's, by index - all of a molecule's, given none. */
export type StereoOf = { atoms: number[]; bonds: number[]; molecules: { id: number; atoms?: number[]; bonds?: number[] }[] };

/** What the menu offers: its words, whether it shows (or hides), and on what. */
export type StereoItem = { name: string; show: boolean; of: StereoOf };

/** What a menu was opened on, as far as this looks into it. */
export type StereoMenuAt = { kind: string | null; id: number | null; selection: "none" | "elsewhere" | "here"; atom?: number };

type Held = {
  model: Model;
  sel: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> };
  molecules3d: readonly Molecule3D[];
  sel3d: ReadonlySet<number>;
  chosen3d: { id: number; atoms: number[]; bonds: number[] } | null;
};

export function stereoItemFor(st: Held, at: StereoMenuAt): StereoItem | null {
  const atomById = new Map(st.model.atoms.map((a) => [a.id, a]));
  const bondById = new Map(st.model.bonds.map((b) => [b.id, b]));
  // (where a configuration can be and sets something - the core's candidates, then identity's units: chem/candidatesDrawn - each
  //  structure asked of read once, as the menu opens, and only the places asked of)
  const root = new Map<number, number>(st.model.atoms.map((a) => [a.id, a.id]));
  const find = (a: number): number => (root.get(a) === a ? a : (root.set(a, find(root.get(a)!)), root.get(a)!));
  for (const b of st.model.bonds) if (root.has(b.a) && root.has(b.b)) root.set(find(b.a), find(b.b));
  const read = new Map<number, ReturnType<typeof candidatesDrawn>>();
  const candidatesAt = (atom: number) => {
    const r = find(atom);
    let c = read.get(r);
    if (!c) read.set(r, (c = candidatesDrawn(partOf(st.model, new Set(st.model.atoms.filter((a) => find(a.id) === r).map((a) => a.id))))));
    return c;
  };
  const centre = (id: number) => atomById.has(id) && candidatesAt(id).atom(id);
  const double = (id: number) => {
    const b = bondById.get(id);
    return !!b && root.has(b.a) && candidatesAt(b.a).bond(id);
  };
  const of: StereoOf = { atoms: [], bonds: [], molecules: [] };
  // (what is chosen in a molecule in 3D is the target: its count said)
  let chosen = false;
  // (of a molecule in 3D: those given that have labels - all of them, given none)
  const in3d = (m: Molecule3D, atoms?: number[], bonds?: number[]) => {
    const st3 = m.stereo;
    if (!st3) return;
    const all = !atoms?.length && !bonds?.length;
    const a = all ? Object.keys(st3.atoms).map(Number) : (atoms ?? []).filter((i) => i in st3.atoms);
    const b = all ? Object.keys(st3.bonds).map(Number) : (bonds ?? []).filter((i) => i in st3.bonds);
    if (a.length || b.length) of.molecules.push({ id: m.id, atoms: a, bonds: b });
  };
  const molecule = (id: number | null) => st.molecules3d.find((m) => m.id === id);
  // (a molecule in 3D right-clicked on an atom chosen in it - or on either atom of a bond chosen - what is chosen there,
  //  whatever is selected: the right-click keeps the choice in the molecule it selects)
  const m3 = at.kind === "molecule3d" ? molecule(at.id) : undefined;
  const c3 = st.chosen3d;
  const onChosen =
    !!m3?.stereo && !!c3 && c3.id === m3.id && at.atom != null && (c3.atoms.includes(at.atom) || c3.bonds.some((i) => m3.bonds[i]?.a1 === at.atom || m3.bonds[i]?.a2 === at.atom));
  if (onChosen && m3 && c3) {
    in3d(m3, c3.atoms, c3.bonds);
    chosen = true;
  } else if (at.selection === "here") {
    of.atoms = [...st.sel.atoms].filter(centre);
    of.bonds = [...st.sel.bonds].filter(double);
    for (const id of st.sel3d) {
      const m = molecule(id);
      if (m) in3d(m);
    }
    const c = st.chosen3d;
    const cm = c && !st.sel3d.has(c.id) ? molecule(c.id) : undefined;
    if (cm && c && (c.atoms.length || c.bonds.length)) in3d(cm, c.atoms, c.bonds);
  } else if (at.kind === "atom" && at.id != null) {
    if (centre(at.id)) of.atoms = [at.id];
  } else if (at.kind === "bond" && at.id != null) {
    if (double(at.id)) of.bonds = [at.id];
  } else if (at.kind === "molecule3d") {
    // (elsewhere on it: all of it)
    if (m3?.stereo) in3d(m3);
  }
  const atoms = of.atoms.length > 0 || of.molecules.some((g) => g.atoms?.length);
  const bonds = of.bonds.length > 0 || of.molecules.some((g) => g.bonds?.length);
  if (!atoms && !bonds) return null;
  const shown3d = (g: StereoOf["molecules"][number]) => {
    const s = stereoShownOf(molecule(g.id) ?? {}) ?? { atoms: [], bonds: [] };
    return (g.atoms ?? []).every((i) => s.atoms.includes(i)) && (g.bonds ?? []).every((i) => s.bonds.includes(i));
  };
  const allShown =
    of.atoms.every((id) => atomById.get(id)?.stereoShown) && of.bonds.every((id) => bondById.get(id)?.stereoShown) && of.molecules.every(shown3d);
  // (in 3D: any of it shown is hidden at once; the drawing's as before, hidden where all of it is shown)
  const in3dOnly = !of.atoms.length && !of.bonds.length && of.molecules.length > 0;
  const anyShown3d = of.molecules.some((g) => {
    const s = stereoShownOf(molecule(g.id) ?? {}) ?? { atoms: [], bonds: [] };
    return (g.atoms ?? []).some((i) => s.atoms.includes(i)) || (g.bonds ?? []).some((i) => s.bonds.includes(i));
  });
  const hide = in3dOnly ? anyShown3d : allShown;
  const what = atoms && bonds ? "R/S and E/Z" : atoms ? "R/S" : "E/Z";
  // (what is chosen: "of 2 atoms", "of 1 bond", "of 2 atoms and 1 bond" - those of it with a label)
  const count = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);
  const ofChosen = chosen ? ` of ${[...count(of.molecules[0]?.atoms?.length ?? 0, "atom"), ...count(of.molecules[0]?.bonds?.length ?? 0, "bond")].join(" and ")}` : "";
  return { name: `${hide ? "Hide" : "Show"} ${what}${ofChosen}`, show: !hide, of };
}
