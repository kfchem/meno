import type { TextItem } from "../../../../lib/chem/layout2d";

/** The atom a label, or a charge set beside one, belongs to. */
export const atomOf = <A>(t: TextItem, atoms: readonly A[]): A | undefined => atoms[(t.beside ? t.markOf : t.atom) ?? -1];

/** The atom by which a text is a structure's: its label's or its charge's, the first made of its group's, or of what is said of it. */
export const partAtomOf = <A>(t: TextItem, atoms: readonly A[]): A | undefined => atomOf(t, atoms) ?? atoms[(t.by ?? t.about)?.atom ?? -1];

/**
 * What each of a layout's texts is drawn by from one frame to the next (components/Labels2D), whatever place it has among them: its atom, or
 * the atom whose mark it is; one written at a bracket, or a group's data, by its group, the first of the group's atoms and which of the
 * group's it is; what is said beside an atom, a bond or a structure by that. No two of a layout are drawn by the same.
 */
export function textNames(texts: readonly TextItem[], atoms: readonly { id: number }[]): string[] {
  const nth = new Map<string, number>();
  const counted = (name: string) => {
    const n = nth.get(name) ?? 0;
    nth.set(name, n + 1);
    return n;
  };
  return texts.map((t, i) => {
    const id = atomOf(t, atoms)?.id;
    if (id != null) return `${t.beside ? "mark" : "atom"}-${id}`;
    const first = partAtomOf(t, atoms)?.id;
    if (first == null) return `txt-${i}`;
    if (t.by) {
      const group = `group-${first}-${t.by.group}`;
      return `${group}-${counted(group)}`;
    }
    const { what, to } = t.about!;
    const other = to == null ? undefined : atoms[to]?.id;
    // (a bond by its two atoms, whichever way round it was drawn)
    const name = what === "atom" ? `note-${first}` : what === "bond" && other != null ? `bond-${Math.min(first, other)}-${Math.max(first, other)}` : `whole-${first}`;
    const n = counted(name);
    return n ? `${name}-${n}` : name;
  });
}

/** Whether what is drawn by `name` (`textNames`) is an atom's label or its charge, not said of a group, an atom, a bond or a structure beside it. */
export const isLabel = (name: string) => /^(?:atom|mark)-/.test(name);

/** The atom whose structure a text drawn by `name` (`textNames`) is part of, by id: how strong and how large it is drawn is told by that. */
export const partOf = (name: string): number | undefined => {
  const id = /^(?:atom|mark|group|note|bond|whole)-(-?\d+)/.exec(name)?.[1];
  return id == null ? undefined : Number(id);
};
