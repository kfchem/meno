/**
 * A warning in the line over the canvas about a structure, tied to it as it
 * was when the warning was said: shown while the structure is just so, out
 * of sight once it is not - taken away by an undo, deleted, or changed by
 * any edit to its atoms or their bonds - and shown again as an undo or a
 * redo brings it back as it was, with nothing said of its own about either.
 * A warning about a molecule in 3D (a formula of it refused) is shown while
 * the molecule is on the page (`aboutMolecule`), and one about an arrow, a
 * picture or a PDF likewise. One that only tells what was done (`tells`)
 * goes by itself after a while, as a notice in the corner does (ui/notices).
 * One said of a step - a Clean-up, of what it left as drawn - goes as that
 * step is undone too, though what it is about is then as it was (`of`).
 *
 * A warning about nothing on the page is of one of two kinds. What was asked
 * and could not be done - a name not found, a text with no structure in it -
 * is let go of by the next thing asked (`asked`). What Meno itself, or a
 * program it runs, failed at - a save, a print, a render - has a line of its
 * own and stays until the same works, or it is put away (`useFailedSaying`).
 * Plain, to be tested without a page; the line itself is utils/alerts.
 *
 * "As it was" is told by the very atoms and bonds of the drawing as it was
 * said - the document's edits make anew what they change and keep what
 * they leave, and an undo or a redo brings back the drawing it held - so it
 * is a look-up by id and a comparison of objects, as the document changes,
 * and no chemistry.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { DocumentStore } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import { NOTICE_MS } from "../../../notices";

type Drawn = { atoms: readonly { id: number }[]; bonds: readonly { id?: number; a: number; b: number }[] };

/** A step a warning is said of: one atom or bond it made anew, as it was before it and as the step left it - which of the two is on the page tells whether the step is undone. */
export type StepSaid = { list: "atoms" | "bonds"; id: number; at: number; before: object; after: object | undefined };

/** The step that made `after` of `before`; none, where it made nothing of it anew. */
export function stepSaid(before: Drawn, after: Drawn): StepSaid | undefined {
  for (const list of ["atoms", "bonds"] as const) {
    if (before[list] === after[list]) continue;
    const now = new Map<number | undefined, object>(after[list].map((x) => [x.id, x]));
    const at = before[list].findIndex((x) => x.id != null && now.get(x.id) !== x);
    if (at < 0) continue;
    const was = before[list][at];
    return { list, id: was.id!, at, before: was, after: now.get(was.id) };
  }
  return undefined;
}

/** How words are said of the step named `label` that is made from now on: asked once it is over, the step on top where it is that one - none, where the page is as it was, or another step is on top. */
export function stepWatched(doc: DocumentStore<WorkspaceDocument> | undefined, label: string): () => How {
  const was = doc?.getState().model;
  return () => {
    const now = doc?.getState().model;
    const before = now && now !== was && doc!.history().undoLabel === label ? doc!.peek("undo")?.model : undefined;
    const of = before && now ? stepSaid(before, now) : undefined;
    return of ? { of } : {};
  };
}

/** Whether `s` is undone on `model`: `was`, as it was known before, where what tells it has been changed since. */
function stepUndone(s: StepSaid | undefined, model: Drawn, was: boolean): boolean {
  if (!s) return false;
  const now = model[s.list][s.at]?.id === s.id ? model[s.list][s.at] : model[s.list].find((x) => x.id === s.id);
  return now === s.before ? true : now === s.after ? false : was;
}

/**
 * A warning's words; the atoms of what it is about (by id, in order), and where each lay in the drawing's list of atoms
 * (`atomAt`); its bonds - every bond at those atoms - as they were; the lists last looked at (`seenAtoms`, `seenBonds`); and
 * whether what it is about is not as it was now.
 */
export type Tied = {
  text: string;
  ids: readonly number[];
  /** The same ids, to be asked of each bond's ends. */
  idSet: ReadonlySet<number>;
  atoms: readonly object[];
  atomAt: readonly number[];
  bonds: ReadonlySet<object>;
  seenAtoms: Drawn["atoms"];
  seenBonds: Drawn["bonds"];
  hidden: boolean;
  /** Whether the step it is said of is undone. */
  undone: boolean;
} & How;

/** How a warning is said: the atoms lit while the pointer rests on it, where they are not all it is about; whether it only tells what was done - no warning, and gone by itself after a while; and the step it is said of, undone with which it goes (`stepSaid`). */
export type How = { lit?: readonly number[]; tells?: boolean; of?: StepSaid };

/**
 * Whether `t`'s atoms are in `atoms` as they were, and where (null: one is not). Looked at where they lay - what the structure
 * warned of costs, not the page - and the whole list looked through only where it moved under them (something taken away or
 * put in before them).
 */
function atomsAsTheyWere(t: Tied, atoms: Drawn["atoms"]): readonly number[] | null {
  let moved = false;
  for (let i = 0; i < t.ids.length; i++) {
    const a = atoms[t.atomAt[i]];
    if (a === t.atoms[i]) continue;
    // (the atom itself changed - moved, given another element: not as it was)
    if (a?.id === t.ids[i]) return null;
    moved = true;
    break;
  }
  if (!moved) return t.atomAt;
  const slot = new Map(t.ids.map((id, i) => [id, i]));
  const at = t.ids.map(() => -1);
  atoms.forEach((a, i) => {
    const k = slot.get(a.id);
    if (k != null && a === t.atoms[k]) at[k] = i;
  });
  return at.some((i) => i < 0) ? null : at;
}

/**
 * Whether the bonds at `t`'s atoms in `bonds` are its own bonds, all of them: one plain pass, nothing made - every edit
 * that puts a bond at them, takes one away or makes one anew, wherever in the list, is seen.
 */
function bondsAsTheyWere(t: Tied, bonds: Drawn["bonds"]): boolean {
  let n = 0;
  for (let i = 0; i < bonds.length; i++) {
    const b = bonds[i];
    if (!t.idSet.has(b.a) && !t.idSet.has(b.b)) continue;
    if (!t.bonds.has(b)) return false;
    n++;
  }
  return n === t.bonds.size;
}

/** A warning about `atoms` of `model` as it is: null where there are none - a warning about nothing in particular, shown as it is. */
export function tiedTo(text: string, atoms: Iterable<number>, model: Drawn, how: How = {}): Tied | null {
  const ids = [...new Set(atoms)];
  if (!ids.length) return null;
  const at = new Map(model.atoms.map((a, i) => [a.id, i]));
  const atomAt = ids.map((id) => at.get(id) ?? -1);
  const set = new Set(ids);
  const undone = stepUndone(how.of, model, false);
  return {
    ...how,
    undone,
    text,
    ids,
    idSet: set,
    atoms: atomAt.map((i) => (i < 0 ? {} : model.atoms[i])),
    atomAt,
    bonds: new Set<object>(model.bonds.filter((b) => set.has(b.a) || set.has(b.b))),
    seenAtoms: model.atoms,
    seenBonds: model.bonds,
    // (one of them gone already - said after an undo took it away: out of sight from the first)
    hidden: undone || atomAt.some((i) => i < 0),
  };
}

/**
 * What `t` is once the document has changed to `model`: shown only while what it is about is as it was. Lists already looked at
 * are not looked at again: the same two, `t` as it is; the same bonds, its atoms alone; the same atoms, its bonds alone.
 */
export function tiedAfter(t: Tied, model: Drawn): Tied {
  const sameAtoms = model.atoms === t.seenAtoms;
  const sameBonds = model.bonds === t.seenBonds;
  if (sameAtoms && sameBonds) return t;
  // (what was seen not as it was, looked at again whole: an undo or a redo may bring it back)
  const atomAt = sameAtoms && !t.hidden ? t.atomAt : atomsAsTheyWere(t, model.atoms);
  const bondsKept = sameBonds && !t.hidden ? true : atomAt != null && bondsAsTheyWere(t, model.bonds);
  const undone = stepUndone(t.of, model, t.undone);
  const hidden = atomAt == null || !bondsKept || undone;
  return { ...t, atomAt: atomAt ?? t.atomAt, seenAtoms: model.atoms, seenBonds: model.bonds, hidden, undone };
}

/** What a warning may be about that is no structure drawn, by the page's list that holds it. */
export type Among = "molecules3d" | "arrows" | "pictures" | "pdfs";

/** A warning about molecules in 3D (or others of the page's things, `among`), by their ids, and whether one of them is off the page now. */
type AboutMolecule = { text: string; molecules: readonly number[]; among: Among; hidden: boolean };

/** A warning about `molecule`, one or several of a page's `there`: out of sight while one is not among them - taken away by an undo or deleted -, whatever is done to it meanwhile. */
export function aboutMolecule(text: string, molecule: number | readonly number[], there: readonly { id: number }[] | undefined, among: Among = "molecules3d"): AboutMolecule {
  const molecules = typeof molecule === "number" ? [molecule] : molecule;
  return { text, molecules, among, hidden: !molecules.every((id) => there?.some((m) => m.id === id)) };
}

/** No atoms: what a warning is about where it is about none, or is out of sight. */
const NO_ATOMS: readonly number[] = [];

/**
 * The chemistry's line (`said`, `setSaid`) with warnings tied to what they
 * are about (`sayAbout`; `sayAboutMolecule`, one in 3D or another thing of the page): `shown`, what the line shows now - nothing while
 * the one said is out of sight; `about`, the atoms to light for the one shown: those it is about, or fewer (`How.lit`); `tells`,
 * whether it only tells what was done. Any other words put in the line, or none
 * (its X), end the tie. Words tied to nothing are of what was asked and could not
 * be done: `asked`, as the next thing is, lets go of them, and of no others.
 */
export function useTiedSaying(
  doc: DocumentStore<WorkspaceDocument> | undefined,
  said: string | null,
  setSaid: (text: string | null) => void,
): { shown: string | null; sayAbout: (text: string, atoms: Iterable<number>, how?: How) => void; sayAboutMolecule: (text: string, molecule: number | readonly number[], among?: Among) => void; asked: () => void; about: readonly number[]; tells: boolean } {
  const [tied, setTied] = useState<Tied | AboutMolecule | null>(null);
  const held = useRef(tied);
  held.current = tied;
  const sayAbout = useCallback(
    (text: string, atoms: Iterable<number>, how?: How) => {
      setTied(doc ? tiedTo(text, atoms, doc.getState().model, how) : null);
      setSaid(text);
    },
    [doc, setSaid],
  );
  const sayAboutMolecule = useCallback(
    (text: string, molecule: number | readonly number[], among: Among = "molecules3d") => {
      setTied(doc ? aboutMolecule(text, molecule, doc.getState()[among], among) : null);
      setSaid(text);
    },
    [doc, setSaid],
  );
  const live = tied != null && tied.text === said;
  const untied = useRef(false);
  untied.current = said != null && !live;
  const asked = useCallback(() => {
    if (untied.current) setSaid(null);
  }, [setSaid]);
  useEffect(() => {
    if (!doc || !live) return;
    return doc.subscribe(() => {
      const t = held.current;
      if (!t) return;
      const page = doc.getState();
      const next = "molecules" in t ? aboutMolecule(t.text, t.molecules, page[t.among], t.among) : tiedAfter(t, page.model);
      held.current = next;
      if (next.hidden !== t.hidden) setTied(next);
    });
  }, [doc, live]);
  // (what only tells, let go after its while, from when it was said: `atoms` is made as it is said and kept as the drawing changes)
  const telling = live && "ids" in tied && tied.tells ? tied.atoms : null;
  useEffect(() => {
    if (!telling) return;
    const gone = setTimeout(() => setSaid(null), NOTICE_MS);
    return () => clearTimeout(gone);
  }, [telling, setSaid]);
  const shown = live && !tied.hidden;
  return { shown: live && tied.hidden ? null : said, sayAbout, sayAboutMolecule, asked, about: shown && "ids" in tied ? (tied.lit ?? tied.ids) : NO_ATOMS, tells: telling != null };
}

/** One thing that failed: what was done (`at`: "save", "print"), and what is said of it. */
export type FailedSaid = { at: string; text: string };

/**
 * What Meno itself, or a program it runs, failed at - a save, a print, a render, a copy -, each in a line of its own (utils/alerts), the
 * newest first: it stays, whatever is asked or said or fails meanwhile, until the same (`at`) is done again and works (`works`) - or fails
 * again, its new words in its place - or its X puts it away (`dismiss`).
 */
export function useFailedSaying(): { failed: readonly FailedSaid[]; sayFailed: (at: string, text: string) => void; works: (at: string) => void; dismiss: (at: string) => void } {
  const [failed, setFailed] = useState<readonly FailedSaid[]>([]);
  const sayFailed = useCallback((at: string, text: string) => setFailed((all) => [{ at, text }, ...all.filter((f) => f.at !== at)]), []);
  const works = useCallback((at: string) => setFailed((all) => (all.some((f) => f.at === at) ? all.filter((f) => f.at !== at) : all)), []);
  return { failed, sayFailed, works, dismiss: works };
}
