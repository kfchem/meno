/**
 * A drawing on other numbers: its atoms, bonds and groups given new ids, and
 * everything in it that names one of them named anew - the one place that
 * does it, for whatever sets a drawing down beside another (a paste, a file,
 * a step's results).
 *
 * What a field of an atom or a bond names is said once, in a table that has
 * to say it of every field there is (`Carried`): a field added to an atom or
 * a bond is a type error here until its table says whether it names
 * anything.
 */
import type { EditorAtom, EditorBond, EditorModel } from "./importers";

/** The new number of each atom, bond and group, by its old one. */
export type Numbers = {
  atoms: ReadonlyMap<number, number>;
  bonds: ReadonlyMap<number, number>;
  groups: ReadonlyMap<number, number>;
};

/** A field that names no atom, bond or group: carried as it is. */
export const SAME = "same";
/** A field whose number only the whole drawing can give anew: the caller's to give, before the rest (Workspace/utils/renumbered). */
export const APART = "apart";

/** Of every field of an atom or a bond, what becomes of it on new numbers: as it is, or as the function has it - none, where that gives none. */
export type Carried<T> = { readonly [K in keyof T]-?: typeof SAME | typeof APART | ((was: NonNullable<T[K]>, to: Numbers) => T[K] | undefined) };

/** The atoms or bonds of a list that came along, by their new numbers: no list where none did. */
export const among = (ids: readonly number[], to: ReadonlyMap<number, number>): number[] | undefined => {
  const now = ids.flatMap((id) => to.get(id) ?? []);
  return now.length ? now : undefined;
};

export const EDITOR_ATOM: Carried<EditorAtom> = {
  id: (id, to) => to.atoms.get(id),
  x: SAME,
  y: SAME,
  r: SAME,
  hChosen: (ids, to) => among(ids, to.atoms) ?? [],
  el: SAME,
  charge: SAME,
  radical: SAME,
  isotope: SAME,
  rgroups: SAME,
  list: SAME,
  valence: SAME,
  hCount: SAME,
  // (its atoms by their place in it, not by id)
  abbrev: SAME,
  map: SAME,
  numberText: SAME,
  invRet: SAME,
  exactChange: SAME,
  // (told apart within a structure)
  stereoGroup: SAME,
  // (a group within one that did not come along is within none)
  sgroups: (groups, to) =>
    groups.map(({ parent, ...g }) => ({ ...g, id: to.groups.get(g.id)!, ...(parent != null && to.groups.has(parent) ? { parent: to.groups.get(parent)! } : {}) })),
  shown: SAME,
};

export const EDITOR_BOND: Carried<EditorBond> = {
  id: (id, to) => to.bonds.get(id),
  a: (id, to) => to.atoms.get(id) ?? id,
  b: (id, to) => to.atoms.get(id) ?? id,
  narrow: (id, to) => to.atoms.get(id) ?? id,
  endpoints: (ids, to) => among(ids, to.atoms),
  order: SAME,
  quadruple: SAME,
  stereo: SAME,
  display: SAME,
  dative: SAME,
  query: SAME,
  hydrogen: SAME,
  coordination: SAME,
  reactingCentre: SAME,
  stereoGroup: SAME,
  attach: SAME,
};

/** An atom, a bond or whatever else a table is of, on new numbers, as its table has each field. */
export function carrying<T extends object>(table: Carried<T>): (it: T, to: Numbers) => T {
  type Key = keyof T;
  const named = (Object.keys(table) as Key[]).filter((k) => typeof table[k] === "function");
  return (it, to) => {
    let out = { ...it };
    for (const k of named) {
      const was = it[k];
      if (was == null) continue;
      const now = (table[k] as (was: T[Key], to: Numbers) => T[Key] | undefined)(was, to);
      if (now !== undefined) out[k] = now;
      else {
        const { [k]: _gone, ...rest } = out;
        out = rest as T;
      }
    }
    return out;
  };
}

/**
 * A drawing whose every bond to several atoms (`endpoints`) has them all: one
 * that came without its whole ring goes, with its star - it would bind the
 * ring it was copied from, and a star alone is no atom (Workspace/chem/eta) -
 * and one between atoms of its own is a plain bond of theirs.
 */
function whole<A extends EditorAtom, B extends EditorBond>(m: { atoms: A[]; bonds: B[] }): { atoms: A[]; bonds: B[] } {
  if (!m.bonds.some((b) => b.endpoints)) return m;
  const here = new Map(m.atoms.map((a) => [a.id, a]));
  const cut = new Set(m.bonds.filter((b) => b.endpoints && (!b.endpoints.length || !b.endpoints.every((e) => here.has(e)))));
  if (!cut.size) return m;
  const stars = new Set([...cut].flatMap((b) => (b.endpoints!.length ? [b.a, b.b] : [])).filter((id) => here.get(id)?.el === "*"));
  return {
    atoms: m.atoms.filter((a) => !stars.has(a.id)),
    bonds: m.bonds.flatMap((b) => {
      if (stars.has(b.a) || stars.has(b.b)) return [];
      if (!cut.has(b)) return [b];
      const { endpoints: _of, attach: _how, ...rest } = b;
      return [rest as B];
    }),
  };
}

/** How a kind of drawing is put on other numbers, by the tables of its atoms' and bonds' fields. */
export function renumbering<A extends EditorAtom, B extends EditorBond>(atom: Carried<A>, bond: Carried<B>) {
  const [atomOn, bondOn] = [carrying(atom), carrying(bond)];
  type Drawing = { atoms: A[]; bonds: B[] };
  /** A drawing on the numbers given. */
  const onto = (m: Drawing, to: Numbers): Drawing => ({ atoms: m.atoms.map((a) => atomOn(a, to)), bonds: m.bonds.map((b) => bondOn(b, to)) });
  /**
   * A drawing numbered from `first` - its atoms, its groups, then its bonds -
   * or, `keep`, on the numbers it has; with the new number of each, and the
   * first free after them.
   */
  const from = (given: Drawing, first: number, keep = false): { model: Drawing; to: Numbers; next: number } => {
    const m = whole(given);
    let next = first;
    const numbered = (ids: Iterable<number>): Map<number, number> => {
      const to = new Map<number, number>();
      for (const id of ids) {
        if (to.has(id)) continue;
        to.set(id, keep ? id : next++);
        if (keep) next = Math.max(next, id + 1);
      }
      return to;
    };
    const atoms = numbered(m.atoms.map((a) => a.id));
    const groups = numbered(m.atoms.flatMap((a) => (a.sgroups ?? []).map((g) => g.id)));
    const to = { atoms, groups, bonds: numbered(m.bonds.map((b) => b.id)) };
    return { model: onto(m, to), to, next };
  };
  return { onto, from };
}

const editor = renumbering(EDITOR_ATOM, EDITOR_BOND);

/** A drawing as a file gives it, numbered from `first`; and the first number free after it. */
export function editorRenumbered(m: EditorModel, first: number): { model: EditorModel; next: number } {
  const { model, next } = editor.from(m, first);
  return { model, next };
}
