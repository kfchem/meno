/**
 * What Quick Add's field adds what is typed in it to (docs/EDITOR-2D.md,
 * *What the field adds to*): read as the field opens by Space pressed twice
 * (hooks/useSpaceTwice) - the one bond selected alone, the one atom selected
 * alone, else the atom or bond under the pointer, else the pointer's point.
 * A ring, a group from the dictionary, a SMILES with its "*" are all put on
 * it by one path (utils/quickAddSmiles `putDownGroup`).
 */

type Pt = { x: number; y: number };

/**
 * Where what is typed in Quick Add's field goes: an atom - a group joined
 * to it, a ring as a cycloalkyl; a bond - a ring fused on it (the
 * maintainer's rule: a bond selected, Space twice, the number, Enter); or a
 * point on the page. `pointer`, on a bond: the side a ring goes where the
 * bond's two sides are alike (utils/ringBySize `ringOnBond`).
 */
export type FieldAim = { atom: number } | { bond: number; pointer?: Pt } | { at: Pt };

/**
 * What the field is aimed at as it opens (`FieldAim`): the one bond selected
 * alone (its two atoms selected with it or not), or the one atom selected
 * alone; else the bond or atom under the pointer; else the point on the page
 * the pointer is at (`pointer`) - none, where it is not over the page, and
 * what is typed goes where Quick Add puts what it draws.
 */
export function fieldAimOf(
  st: { hovered: { atomId: number | null; bondId: number | null }; sel: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> }; model: { atoms: readonly { id: number }[]; bonds: readonly { id: number; a: number; b: number }[] } },
  pointer: Pt | null,
): FieldAim | undefined {
  const { atoms, bonds } = st.sel;
  if (bonds.size === 1) {
    const b = st.model.bonds.find((x) => bonds.has(x.id));
    if (b && [...atoms].every((id) => id === b.a || id === b.b)) return { bond: b.id };
  }
  if (atoms.size === 1 && bonds.size === 0) {
    const [id] = atoms;
    if (st.model.atoms.some((a) => a.id === id)) return { atom: id };
  }
  const { atomId, bondId } = st.hovered;
  if (atomId != null && st.model.atoms.some((a) => a.id === atomId)) return { atom: atomId };
  if (bondId != null && st.model.bonds.some((b) => b.id === bondId)) return pointer ? { bond: bondId, pointer } : { bond: bondId };
  return pointer ? { at: pointer } : undefined;
}

/** What Quick Add was opened with that says where what is typed in its field goes (store `quickAdd`). */
type Opened = { typed?: true; given?: string; aim?: FieldAim };

/** The pointer's point on the page as Space's field opened (`fieldAimOf`): none on an atom or a bond, or off the page. */
export const pointedIn = (asked: Opened): Pt | undefined => (asked.aim && "at" in asked.aim ? asked.aim.at : undefined);

/**
 * Whether nobody pointed at the place what is typed goes to, so that it goes as what comes by itself does (./freePlace `roomByItself`):
 * the middle of the view, in which Space's field stands wherever the pointer is. Not `aimed`, the pointer's point, where a group, a ring,
 * a template and words go; nor the place beside the words the field was opened with; nor where Quick Add was double-clicked open.
 */
export const unpointed = (asked: Opened, aimed?: Pt): boolean => !!asked.typed && asked.given === undefined && !aimed;
