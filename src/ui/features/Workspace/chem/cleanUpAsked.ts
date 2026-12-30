import { anySelected } from "../store/slices/selectionSlice";
import type { EditorState } from "../store/types";
import { atomsTaken } from "../utils/selection";
import { setMembers } from "../workflow/entries";
import type { CleanUpAsked } from "./cleanUpSaid";

type Page = Pick<EditorState, "model" | "molecules3d" | "pictures" | "sets" | "sel" | "selFlow" | "chosenSet" | "hoveredSet"> & Parameters<typeof anySelected>[0];

/** The atoms, by id, of every structure drawn that a set holds, in its order (workflow/entries `setMembers`): none of one that holds no structure on the page. */
export function structuresOfSet(st: Pick<Page, "model" | "molecules3d" | "pictures" | "sets">, id: number): number[] {
  const set = st.sets.find((b) => b.id === id);
  return set ? setMembers(st, set).structures.flat() : [];
}

/** The sets selected: those of the selection, and the one a click on its tab chose. */
export const setsSelected = (st: Page): number[] => st.sets.flatMap((b) => (st.selFlow.sets.has(b.id) || b.id === st.chosenSet ? [b.id] : []));

/**
 * What the Clean-up key cleans up (docs/WORKFLOWS.md, *The structures of a set cleaned up*): what is selected - each structure the
 * selection holds only some of by that part (`CleanUpAsked`), and every structure of the sets selected, whole; nothing of these
 * selected, the structure under the pointer (`pointed`, any atom of it), or the structures of the set whose tab the pointer is on;
 * else, with nothing selected at all (`around` null), every structure on the page. With something else selected - a step's card, an
 * arrow, words - none: what is selected holds no structure.
 */
export function askedByKey(st: Page, pointed: number | null): { around: number | Set<number> | null; asked: CleanUpAsked } {
  const sets = setsSelected(st);
  if (sets.length || st.sel.atoms.size || st.sel.bonds.size) {
    const held = sets.flatMap((id) => structuresOfSet(st, id));
    return {
      around: new Set([...atomsTaken(st.model, st.sel), ...held]),
      asked: { part: { atoms: new Set([...st.sel.atoms, ...held]), bonds: st.sel.bonds } },
    };
  }
  if (pointed == null && st.hoveredSet != null) return { around: new Set(structuresOfSet(st, st.hoveredSet)), asked: {} };
  return { around: pointed == null && anySelected(st) ? new Set() : pointed, asked: {} };
}

/**
 * What the two rows of a right-click menu clean up, *Clean up these structures* and *Clean up with options* alike, each structure whole:
 * the menu opened beside the selection (`selection` "here", `kind` null), what the key does - the structures of a set selected with it
 * too; opened on an atom or a bond of the selection, the structures selected; else the one it was opened on (`at`, any atom of it).
 */
export function askedAtMenu(st: Page, menu: { kind: unknown; selection?: unknown }, at: number | null): number | Set<number> | null {
  if (menu.selection !== "here") return at;
  return menu.kind == null ? askedByKey(st, null).around : new Set(atomsTaken(st.model, st.sel));
}

/** Whether the key, with the pointer on set `id`'s tab, cleans up that set's structures and nothing else: what its menu's row says of the key. */
export const keyCleansSet = (st: Page, id: number): boolean => !st.sel.atoms.size && !st.sel.bonds.size && setsSelected(st).every((b) => b === id);
