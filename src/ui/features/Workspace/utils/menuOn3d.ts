/**
 * What a right-click on a molecule in 3D opens, and what it selects first (docs/EDITOR-2D.md, *Selecting*). In 3D the thing
 * under the pointer is the atom or the bond, as in 2D (the maintainer, 2026-12-02): on one, the menu is of the atoms and bonds
 * selected in the molecule - that one selected alone first, unless it is among them - and never selects the molecule by
 * itself. On the molecule selected whole, or off its atoms and bonds, the menu is the molecule's, it selected (alone, where it
 * was not).
 */
import type { EditorState, Molecule3D } from "../store/types";
import type { MenuTarget } from "../PartMenu";
import { selectedOf } from "../store/slices/selectionSlice";
import { ligandOf, partOf } from "./completeness";

type Opened = Pick<MenuTarget, "kind" | "id" | "selection" | "drawing" | "atom" | "bond" | "parts3d" | "atoms3d">;

export function menuOn3d(store: { getState: () => EditorState }, id: number): Opened {
  const st = store.getState();
  // (what the press was on - an atom, else a bond - or the atom under the pointer, where no press on it was seen)
  const pressed = st.pressed3d?.id === id ? st.pressed3d : null;
  const atom = pressed ? pressed.atom : st.hoveredAtom3d?.id === id ? st.hoveredAtom3d.atom : null;
  const bond = atom == null ? (pressed?.bond ?? null) : null;
  const on = atom != null ? { atom } : {};
  const whole = (): Opened => ({ ...wholeOn3d(store, id), ...on });
  if (st.sel3d.has(id) || (atom == null && bond == null)) return whole();
  store.getState().selectAlone3d(id, atom != null ? { atom } : { bond: bond! });
  // (an atom or a bond it does not have - gone with an undo - is none: the molecule's menu)
  if (store.getState().chosen3d?.id !== id) return whole();
  const m = store.getState().molecules3d.find((x) => x.id === id)!;
  return { kind: "molecule3d", id, parts3d: true, atoms3d: atomsSelected(m, store.getState().chosen3d), selection: "none", ...(atom != null ? { atom } : { bond: bond! }) };
}

/** The molecule's own menu, it selected - alone, where it was not: as a right-click off its atoms and bonds opens it, or on its mark (NotesMark3D). */
export function wholeOn3d(store: { getState: () => EditorState }, id: number): Opened {
  if (!store.getState().sel3d.has(id)) store.getState().selectAlone("molecule3d", id);
  return { kind: "molecule3d", id, selection: "here", drawing: selectedOf(store.getState()).drawing };
}

/** The molecules whose chip is hidden, of the molecule a menu is on and those selected with it: what *Show chip* shows again. */
export function chipsHiddenWith(st: Pick<EditorState, "sel3d" | "molecules3d">, id: number): number[] {
  return st.molecules3d.filter((m) => m.chipHidden && (m.id === id || (st.sel3d.has(id) && st.sel3d.has(m.id)))).map((m) => m.id);
}

/** The atoms selected in a molecule, those of its bonds selected among them: what the menu on them acts on. */
export function atomsSelected(m: Molecule3D, chosen: EditorState["chosen3d"]): number[] {
  const of = chosen?.id === m.id ? chosen : null;
  return of ? [...of.atoms, ...of.bonds.flatMap((b) => (m.bonds[b] ? [m.bonds[b].a1, m.bonds[b].a2] : []))] : [];
}

/** Whether a molecule is one whose atoms are copied, cut and deleted by themselves: a PDB entry. What any other is made of is its drawing's business (docs/WORKSPACE.md, *Editing in 3D*). */
export const partsTaken = (m: Pick<Molecule3D, "biopolymer"> | undefined): boolean => !!m?.biopolymer;

/** What a copy, a cut or a deletion of the atoms and bonds selected in a PDB entry is of: the entry, those atoms and bonds, and all the atoms a copy takes - a bond's two with it; null, where none is selected in one. */
export function entryPartSelected(st: Pick<EditorState, "chosen3d" | "molecules3d">): { m: Molecule3D; atoms: number[]; bonds: number[]; copied: number[] } | null {
  const c = st.chosen3d;
  const m = c ? st.molecules3d.find((x) => x.id === c.id) : undefined;
  return c && m && partsTaken(m) ? { m, atoms: c.atoms, bonds: c.bonds, copied: [...new Set(atomsSelected(m, c))] } : null;
}

/**
 * What of a molecule its menu can complete - its bond orders given, its hydrogens added - and the atom that says which (chem/bondOrders,
 * chem/protonate). On the menu of the atoms and bonds selected in it, the ligand of a PDB entry that holds them all, and nothing of a
 * molecule that is none: that is its own menu's. On its own, all of it, or the entry's ligand under the pointer - the only one there is,
 * where the pointer is on none (utils/completeness `partOf`).
 */
export function completedFrom(
  m: Molecule3D,
  menu: Pick<MenuTarget, "atom" | "bond" | "parts3d">,
  chosen: EditorState["chosen3d"],
): { atom: number | null; part: number[] | null } {
  // (a bond's first atom, on a bond)
  const atom = menu.atom ?? (menu.bond != null ? (m.bonds[menu.bond]?.a1 ?? null) : null);
  const selected = atomsSelected(m, chosen);
  const part = menu.parts3d ? ligandOf(m, selected) : m.biopolymer && atom != null ? ligandOf(m, [atom]) : partOf(m, atom);
  // (a metal of the ligand's residue that no bond joins to it: an atom of the ligand says which it is, for what is done to it - `partOf`)
  return { atom: part && atom != null && !part.includes(atom) ? part[0] : atom, part };
}

/**
 * Whether a menu on a PDB entry completes what is none of its ligands' - its chains' hydrogens, its waters': the entry's own menu
 * always, as on its ribbon, beside the ligand it may complete too (`part`, of `completedFrom`); that of the atoms selected in it, where
 * they are not a ligand's.
 */
export const completesChains = (menu: Pick<MenuTarget, "parts3d">, part: number[] | null): boolean => !menu.parts3d || !part;

/** What is logged where what a menu completes cannot be worked out, before what was thrown (lib/log). */
export const NOT_COMPLETED = "Meno: what a menu completes could not be worked out.";

/**
 * What the menu open completes (`completedFrom`, `completesChains`), as the canvas asks it while it is drawn: should that fail, the menu
 * offers to complete nothing, it is logged, and the canvas goes on.
 */
export function completedAt(
  m: Molecule3D | undefined,
  menu: Pick<MenuTarget, "atom" | "bond" | "parts3d"> | null,
  chosen: EditorState["chosen3d"],
): { atom: number | null; part: number[] | null; chains: boolean } {
  try {
    const { atom, part } = m && menu ? completedFrom(m, menu, chosen) : { atom: null, part: null };
    return { atom, part, chains: !!menu && completesChains(menu, part) };
  } catch (error) {
    console.error(NOT_COMPLETED, error);
    return { atom: null, part: null, chains: false };
  }
}
