/**
 * Atom numbers shown on what is asked (docs/WORKSPACE.md, *Atom numbers*),
 * as R and S are (./stereoShown): what "Show" or "Hide" on a menu acts on -
 * right-clicked on an atom or a bond of a molecule in 3D, the atoms selected
 * in it ("this atom's number", "these atoms' numbers"); elsewhere on it, the
 * molecule whole, or the molecules selected with it. In the drawing alike:
 * a structure's menu, the structures selected, all their atoms; an atom's,
 * it or the atoms selected with it. And the kinds of number offered - on a
 * structure's or a molecule's menu, where its group shows some and could
 * show another (utils/drawnNumbers).
 */
import { ATOM_NUMBER_KINDS, numbersShownOn, type AtomNumberKind } from "./atomNumbers";
import { groupsHolding, kindsOffered, kindsShown, type NumbersHeld } from "./drawnNumbers";
import type { MenuOf } from "./menuScope";
import type { Molecule3D } from "../store/types";

/** What atom numbers are shown on or hidden from: molecules in 3D, by id, and their atoms, by index - all of a molecule's, given none. */
export type NumbersOf = { id: number; atoms?: number[] }[];

/** What the menu offers: its words, whether it shows (or hides), and on what - molecules in 3D, and drawn atoms by id; and the kinds of number to choose from, and on which groups, by their members. */
export type NumbersItems = {
  items: { name: string; show: boolean; of: NumbersOf; drawn: number[] }[];
  kinds: { name: string; kind: AtomNumberKind; checked: boolean; molecules: number[]; drawn: number[] }[];
};

/** What a menu was opened on, as far as this looks into it: and what its own rows reach (utils/menuScope `menu`), where it says. */
export type NumbersMenuAt = { kind: string | null; id: number | null; selection: "none" | "elsewhere" | "here"; atom?: number; parts3d?: true; reach?: MenuOf };

type Held = NumbersHeld & {
  molecules3d: readonly Molecule3D[];
  sel: { atoms: ReadonlySet<number> };
  sel3d: ReadonlySet<number>;
  chosen3d: { id: number; atoms: number[]; bonds: number[] } | null;
};

export function numbersItemsFor(st: Held, at: NumbersMenuAt): NumbersItems | null {
  const molecule = (id: number | null) => st.molecules3d.find((m) => m.id === id);
  const of: NumbersOf = [];
  const drawn: number[] = [];
  const c = st.chosen3d;
  const there = new Set(st.model.atoms.map((a) => a.id));
  // (what it is said to be on: the molecules or the structures, or one atom, or the atoms selected; and whether the kinds are offered)
  let said = "atom numbers";
  let whole = true;
  const ofAtoms = (ids: number[]) => {
    drawn.push(...ids.filter((id) => there.has(id)));
    said = drawn.length === 1 ? "this atom's number" : "these atoms' numbers";
    whole = false;
  };
  if (at.parts3d) {
    // (an atom or a bond of it right-clicked: the atoms selected in it)
    const m = molecule(at.id);
    if (m && c && c.id === m.id && c.atoms.length) {
      of.push({ id: m.id, atoms: [...c.atoms] });
      said = c.atoms.length === 1 ? "this atom's number" : "these atoms' numbers";
      whole = false;
    }
  } else if (at.selection === "here" && at.reach === "structure") {
    // (in the drawing: whole structures selected - their menu, or the page's beside them - all their atoms, and the molecules in 3D
    //  selected with them)
    drawn.push(...[...st.sel.atoms].filter((id) => there.has(id)));
    for (const id of st.sel3d) if (molecule(id)) of.push({ id });
  } else if (at.selection === "here" && (at.reach === "kind" || at.reach === "parts" || at.reach === "selection") && at.kind !== "molecule3d") {
    // (atoms selected, less than whole structures: those - bonds alone, none)
    if (st.sel.atoms.size) ofAtoms([...st.sel.atoms]);
  } else if (at.kind === "atom" && at.id != null && (at.selection !== "here" || at.reach === "thing")) {
    // (an atom right-clicked alone: it)
    ofAtoms([at.id]);
  } else if (at.selection === "here") {
    // (a selection of several kinds: its molecules in 3D and its drawn atoms)
    for (const id of st.sel3d) if (molecule(id)) of.push({ id });
    drawn.push(...[...st.sel.atoms].filter((id) => there.has(id)));
  } else if (at.kind === "molecule3d" && molecule(at.id)) of.push({ id: at.id! });
  if (!of.length && !drawn.length) return null;
  const shown = (g: { id: number; atoms?: number[] }) => {
    const m = molecule(g.id);
    if (!m) return true;
    const on = numbersShownOn(m);
    return (g.atoms ?? m.atoms.map((_, i) => i)).every((i) => on[i] === 1);
  };
  const shownDrawn = new Set(st.model.atoms.flatMap((a) => (a.numberShown ? [a.id] : [])));
  const all = of.every(shown) && drawn.every((id) => shownDrawn.has(id));
  const items: NumbersItems["items"] = [{ name: `${all ? "Hide" : "Show"} ${said}`, show: !all, of, drawn }];
  // (the kinds, on a structure's or a molecule's menu: where its groups show numbers and could show another kind)
  if (!whole) return { items, kinds: [] };
  const groups = groupsHolding(st, drawn, of.map((g) => g.id));
  const showing = groups.flatMap((g) => kindsShown(st, g));
  const offeredKinds = new Set(groups.flatMap((g) => kindsOffered(st, g)));
  const offered = ATOM_NUMBER_KINDS.filter((k) => offeredKinds.has(k.kind));
  const molecules = groups.flatMap((g) => g.molecules);
  const atoms = groups.flatMap((g) => g.atoms);
  const kinds =
    showing.length && offered.length > 1
      ? offered.map((k) => ({ name: k.name, kind: k.kind, checked: showing.every((s) => s === k.kind), molecules, drawn: atoms }))
      : [];
  return { items, kinds };
}
