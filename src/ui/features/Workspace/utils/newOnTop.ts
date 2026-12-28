import { refAtoms } from "../../../../lib/chem/reference";
import { isFree, type Relation } from "../../../../lib/chem/relation";
import { levelOf, onLevel } from "../../../../lib/doc/level";
import type { WorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { anyLevel, atomLevels, kindOfRelation, listed, nameOf, PAGE_LISTS, structuresHeld } from "./pageOrder";
import { overlap, thingBoxes, type Box } from "./thingBoxes";

/**
 * `doc` with what its edit put on the page - drawn, typed, pasted, dropped,
 * put there in a conversation - on the level of the highest thing it lies
 * on (utils/pageOrder), so that nothing is put down out of sight: over a
 * filled shape brought to the front, words typed on it are seen. Several
 * put down at once keep the order they have among themselves. A structure
 * an edit goes on with - atoms added, two joined - is all on its highest
 * level. The same document where nothing on the page has a level: every
 * page till something is brought to the front or sent to the back. Not of a
 * page all of which is new: a file opened is as it was saved.
 */
export function newOnTop(doc: WorkspaceDocument, before?: WorkspaceDocument, molecule?: (m: Molecule3D) => Box): WorkspaceDocument {
  if (!before || !anyLevel(doc)) return doc;
  const page = structuresLevelled(doc, before);
  const { fresh, old } = freshThings(page, before);
  if (!fresh.size || !old) return page;
  const levels = atomLevels(page.model);
  const boxes = thingBoxes(page, undefined, molecule).map((b) => ({ ...b, name: nameOf(b) }));
  const at = new Map<string, number>(page.model.atoms.map((a) => [`structure:${a.id}`, levels.get(a.id) ?? 0]));
  for (const [list, kindOf] of PAGE_LISTS) for (const x of listed(page, list)) at.set(nameOf({ kind: kindOf(x), id: x.id }), levelOf(x));
  for (const r of lyingApart(page)) at.set(nameOfRelation(r), levelOf(r));
  const mine = boxes.filter((b) => fresh.has(b.name));
  const under = Math.max(0, ...boxes.filter((b) => !fresh.has(b.name) && at.get(b.name)! > 0 && mine.some((m) => overlap(m.box, b.box))).map((b) => at.get(b.name)!));
  // (each of their own levels, closed up over the one they lie on)
  const own = [...new Set([...fresh].map((name) => at.get(name)!))].sort((a, b) => a - b);
  const to = (name: string) => under + own.indexOf(at.get(name)!);
  let out = page;
  for (const [list, kindOf] of PAGE_LISTS) {
    const xs = listed(page, list);
    const next = xs.map((x) => {
      const name = nameOf({ kind: kindOf(x), id: x.id });
      return fresh.has(name) ? onLevel(x, to(name)) : x;
    });
    if (next.some((x, i) => x !== xs[i])) out = { ...out, [list]: next };
  }
  if (lyingApart(page).some((r) => fresh.has(nameOfRelation(r)))) {
    const relations = page.relations!.map((r) => {
      const name = nameOfRelation(r);
      if (!fresh.has(name)) return r;
      // (on an atom or a bond, its level said, 0 as well: none is its structure's)
      return isFree(r) ? onLevel(r, to(name)) : { ...r, level: to(name) };
    });
    out = { ...out, relations };
  }
  const atoms = page.model.atoms.map((a) => (fresh.has(`structure:${a.id}`) ? onLevel(a, to(`structure:${a.id}`)) : a));
  return atoms.some((a, i) => a !== page.model.atoms[i]) ? { ...out, model: { ...out.model, atoms } } : out;
}

/** What of a page's relations lies by itself: an orbital free on the page, and one on a level of its own. Any other lies as its structure does. */
const lyingApart = (page: WorkspaceDocument): readonly Relation[] => (page.relations ?? []).filter((r) => isFree(r) || r.level !== undefined);
const nameOfRelation = (r: Relation) => nameOf({ kind: kindOfRelation(r), id: r.id });

/** The names of the things on the page that were not there before - a structure's, by each of its atoms, where none of them was - and whether any that was there still is. */
function freshThings(page: WorkspaceDocument, before: WorkspaceDocument): { fresh: Set<string>; old: boolean } {
  const fresh = new Set<string>();
  let old = false;
  for (const [list, kindOf] of PAGE_LISTS) {
    const now = listed(page, list);
    if (page[list] === before[list]) {
      old ||= now.length > 0;
      continue;
    }
    const had = new Set(listed(before, list).map((x) => x.id));
    for (const x of now) if (had.has(x.id)) old = true;
      else fresh.add(nameOf({ kind: kindOf(x), id: x.id }));
  }
  // (one taken off its atom or bond too, where it has no level of its own: it lay as its structure did)
  const lying = new Map((before.relations ?? []).map((r) => [r.id, isFree(r)]));
  for (const r of lyingApart(page)) if (lying.get(r.id) || (lying.has(r.id) && r.level !== undefined)) old = true;
    else if (isFree(r)) fresh.add(nameOfRelation(r));
  const { atoms, bonds } = page.model;
  if (atoms === before.model.atoms) return { fresh, old: old || atoms.length > 0 };
  const had = new Set(before.model.atoms.map((a) => a.id));
  if (atoms.every((a) => had.has(a.id))) return { fresh, old: old || atoms.length > 0 };
  for (const s of structuresHeld(atoms, bonds)) if (s.some((i) => had.has(atoms[i].id))) old = true;
    else for (const i of s) fresh.add(`structure:${atoms[i].id}`);
  // (an arrow or an orbital on a level of its own, come with the structures it is on: over them or under them as it was)
  for (const r of lyingApart(page)) {
    if (isFree(r) || lying.has(r.id)) continue;
    const on = r.ends.flatMap((end) => refAtoms(end, { atoms, bonds, structures: [] }) ?? []);
    if (on.length && on.every((id) => fresh.has(`structure:${id}`))) fresh.add(nameOfRelation(r));
  }
  return { fresh, old };
}

/** Each structure all on one level: where an edit joined two or added to one, the highest its atoms that were there had. */
function structuresLevelled(doc: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument {
  if (doc.model === before.model || !doc.model.atoms.some((a) => a.level !== undefined)) return doc;
  const { atoms, bonds } = doc.model;
  const had = new Set(before.model.atoms.map((a) => a.id));
  let next: typeof atoms | null = null;
  for (const s of structuresHeld(atoms, bonds)) {
    if (s.every((i) => levelOf(atoms[i]) === levelOf(atoms[s[0]]))) continue;
    const there = s.filter((i) => had.has(atoms[i].id));
    const level = Math.max(...(there.length ? there : s).map((i) => levelOf(atoms[i])));
    next ??= [...atoms];
    for (const i of s) next[i] = onLevel(atoms[i], level);
  }
  return next ? { ...doc, model: { ...doc.model, atoms: next } } : doc;
}
