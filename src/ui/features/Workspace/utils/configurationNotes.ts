/**
 * The changes of configuration edits made (configuration/watch; docs/EDITOR-2D.md, *When an edit changes a configuration*) as their
 * structures' marks say them (components/FigureNotes2D): each tied to the whole structure it was said of, as the edit left it
 * (utils/tiedSaying), and said while that structure is just so - out of sight once an undo takes the edit back or the structure is
 * edited again, back as an undo or a redo brings that very drawing back. Pure.
 */
import { structuresOf } from "../../../../lib/chem/magnified2d";
import type { ConfigurationNote, Model } from "../store/types";
import { tiedAfter, tiedTo, type Tied } from "./tiedSaying";

/**
 * Each of `notes` tied to the structure of `model` that holds its unit's atoms (`atoms`), all of that structure's atoms and their bonds as
 * they are: none for a note none of whose atoms is in `model`.
 */
export function tiedToStructures(notes: readonly { text: string; atoms: readonly number[] }[], model: Pick<Model, "atoms" | "bonds">): { text: string; tie: Tied }[] {
  if (!notes.length) return [];
  const groups = structuresOf(model.atoms, model.bonds);
  const groupOf = new Map<number, number>();
  groups.forEach((g, k) => g.forEach((i) => groupOf.set(model.atoms[i].id, k)));
  return notes.flatMap((n) => {
    const k = n.atoms.map((id) => groupOf.get(id)).find((g) => g != null);
    const tie = k == null ? null : tiedTo(n.text, groups[k].map((i) => model.atoms[i].id), model);
    return tie ? [{ text: n.text, tie }] : [];
  });
}

/** Each note's tie as last looked at, by the note's id: kept between looks, so that a drawing already looked at is not looked at again. */
export type NotesSeen = Map<number, Tied>;

/**
 * The notes of `notes` whose structure is in `model` as the edit left it, in their order: those its mark says. `seen` holds each note's
 * tie as this last looked at it, and is brought up to `model`.
 */
export function configurationNotesShown(notes: readonly ConfigurationNote[], model: Pick<Model, "atoms" | "bonds">, seen: NotesSeen): ConfigurationNote[] {
  if (!notes.length) {
    seen.clear();
    return [];
  }
  const ids = new Set<number>();
  const shown = notes.filter((n) => {
    ids.add(n.id);
    const t = tiedAfter(seen.get(n.id) ?? n.tie, model);
    seen.set(n.id, t);
    return !t.hidden;
  });
  for (const id of seen.keys()) if (!ids.has(id)) seen.delete(id);
  return shown;
}

/** A structure's changes of configuration as its mark says them: its atoms (the least of them its key), and each change's words. */
export type StructureChanges = { atoms: ReadonlySet<number>; lines: string[] };

/**
 * The notes shown (`configurationNotesShown`) by structure, in the order they came: every change one edit made in a structure, said by
 * its one mark. A note shown is about a structure just as the edit left it, so its tie's atoms are that structure's still.
 */
export function changesByStructure(shown: readonly ConfigurationNote[]): StructureChanges[] {
  const out = new Map<number, StructureChanges>();
  for (const n of shown) {
    const k = Math.min(...n.tie.ids);
    const had = out.get(k);
    if (had) {
      if (!had.lines.includes(n.text)) had.lines.push(n.text);
    } else out.set(k, { atoms: new Set(n.tie.ids), lines: [n.text] });
  }
  return [...out.values()];
}
