/** *Add name* and *Remove name* of the menu of structures drawn (docs/EDITOR-2D.md, *Text*): the names had as it opens, put under them in one step. */
import type { NameKind } from "../../../lib/chem/names/write";
import { namesHere, type NamesOfDrawn } from "./chem/namesOfDrawn";
import type { EditorStore } from "./store";
import { nameOn } from "./utils/nameFollows";
import { neighbours, structureOf } from "./utils/tiedCaptions";

/** What the menu offers of names: one of `add` - the first of each structure, or its name of the kind given - and `remove`; and what is said under it, asked. */
export type NameRows = { of?: (signal: AbortSignal) => Promise<NamesOfDrawn>; add?: (kind?: NameKind) => void; remove?: () => void };

/** The atoms whose structures a menu's names are of: everything selected where it was opened on the selection - a press on one of several is of them all, as its title says - else the one pressed, `atom`. */
export const atomsToName = (menu: { selection?: string | null } | null | undefined, atom: number | null | undefined, selected: ReadonlySet<number>): number[] =>
  menu?.selection === "here" && selected.size ? [...selected] : atom != null ? [atom] : [];

/** The rows for the structures of the atoms `atoms`: a name for each that has none on the page, or, where each has one, those taken off - with why, while one is empty. */
export function nameRows(store: Pick<EditorStore, "getState">, atoms: readonly number[]): NameRows | undefined {
  const { model, captions } = store.getState();
  const page = { model, captions };
  const by = neighbours(model.bonds);
  const seen = new Set<number>();
  const each: number[] = [];
  for (const a of atoms)
    if (!seen.has(a)) {
      each.push(a);
      for (const id of structureOf(model.bonds, a, by)) seen.add(id);
    }
  if (!each.length) return undefined;
  const without = each.filter((a) => !nameOn(page, a));
  if (!without.length) {
    const empty = each.filter((a) => !nameOn(page, a)!.text);
    return { ...(empty.length ? { of: (signal: AbortSignal) => namesHere(model, empty, signal) } : {}), remove: () => store.getState().removeNames(each) };
  }
  let had: ReturnType<typeof namesHere> | null = null;
  return {
    of: (signal) => {
      const asked = namesHere(model, without, signal);
      // (let go of, or failed: asked anew where the row is pressed)
      asked.catch(() => had === asked && (had = null));
      return (had = asked);
    },
    add: (kind) =>
      void (had ?? namesHere(model, without)).then(
        ({ names, ...of }) => {
          const other = "each" in of ? of.each?.slice(1).find((o) => o.kind === kind) : undefined;
          if (names.length && store.getState().model === model) store.getState().addNames(other ? [{ ...names[0], name: other.name, kind: other.kind }] : names);
        },
        () => {},
      ),
  };
}
