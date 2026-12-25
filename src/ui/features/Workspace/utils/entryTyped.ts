/**
 * A part of a PDB entry named in Quick Add's field - a residue by its number,
 * a chain, a ligand, water (docs/WORKSPACE.md, *Selecting in an entry*) - and
 * selected on Enter. The entry is the one aimed at as the field opens by
 * Space pressed twice (`entryAimed`): the one with atoms or bonds selected,
 * the one selected alone, or the one under the pointer; else the only entry
 * on the page. An entry aimed at is what the text is read of first; else its
 * parts come after what else the text is, a structure to draw.
 */
import { partsNamed } from "../../../../lib/chem/entryParts";
import type { PartTyped } from "../quickAddSmiles";
import type { EditorState, Molecule3D } from "../store/types";
import type { FieldAim } from "./fieldAim";
import { atomsSelected } from "./menuOn3d";
import { roomOf } from "./partOf3d";

/** An entry aimed at, and the chain of it that was: its atoms selected, or the one under the pointer. */
export type EntryAim = { id: number; chain?: string };

/** The PDB entry the field is aimed at as it opens (the header says which) - none, where an atom or a bond of the drawing is (`aim`). */
export function entryAimed(st: Pick<EditorState, "chosen3d" | "sel3d" | "hovered3d" | "hoveredAtom3d" | "molecules3d">, aim?: FieldAim): EntryAim | undefined {
  if (aim && !("at" in aim)) return undefined;
  const of = (id: number | undefined, atom: (m: Molecule3D) => number | null | undefined): EntryAim | undefined => {
    const m = st.molecules3d.find((x) => x.id === id);
    if (!m?.biopolymer) return undefined;
    const chain = m.biopolymer.residues[m.biopolymer.residueOf[atom(m) ?? -1]]?.chain;
    return { id: m.id, ...(chain ? { chain } : {}) };
  };
  const pointed = (m: Molecule3D) => (st.hoveredAtom3d?.id === m.id ? st.hoveredAtom3d.atom : null);
  return (
    of(st.chosen3d?.id, (m) => atomsSelected(m, st.chosen3d)[0]) ??
    (st.sel3d.size === 1 ? of([...st.sel3d][0], pointed) : undefined) ??
    of(st.hovered3d?.id, pointed)
  );
}

/** What Quick Add's field does with a part of an entry named in it (../quickAddSmiles `PartTyped`), for the Quick Add it is typed in (`asked`); undefined, where no entry is meant. */
export function partTyped(store: { getState(): EditorState }, asked: NonNullable<EditorState["quickAdd"]>): PartTyped | undefined {
  const { molecules3d } = store.getState();
  const entries = asked.wire || (asked.aim && !("at" in asked.aim)) ? [] : molecules3d.filter((m) => m.biopolymer);
  const aimed = entries.find((m) => m.id === asked.entry?.id);
  const m = aimed ?? (entries.length === 1 ? entries[0] : undefined);
  if (!m) return undefined;
  return {
    read: (text) => ({
      readings: partsNamed(m.biopolymer!, m.atoms, text, asked.entry?.chain).map((p) => ({ typed: text, as: "part", name: p.name, residues: p.residues })),
      // (one letter is an element's before it is a chain's: C is methane, "chain C" the chain)
      first: !!aimed && !/^[a-z]$/i.test(text.trim()),
    }),
    // (selected in the place of what was, and brought into view where it is not seen whole)
    draw: (r) => {
      const st = store.getState();
      const now = st.molecules3d.find((x) => x.id === m.id);
      st.setQuickAdd(null);
      if (now?.biopolymer !== m.biopolymer) return;
      const of = new Set(r.residues);
      const atoms = m.biopolymer!.residueOf.flatMap((res, i) => (of.has(res) ? [i] : []));
      st.chooseAtoms3d(m.id, atoms);
      st.requestShow(roomOf(now!, atoms, st.turns3d[m.id], st.frames3d[m.id] ?? 0));
    },
  };
}
