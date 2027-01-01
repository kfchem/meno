/**
 * A structure's name on the page (docs/EDITOR-2D.md, *Text*): words that belong to it and say its name, `Caption.name`, as it is changed.
 * Which there are, the key of the structure each is the name of, and which are behind; pure. What asks the names: components/useNamesFollowed.
 */
import { structureInputOf } from "../chem/identityOf";
import { identity } from "../../../../lib/chem/identity";
import type { Bond, Caption, Model } from "../store/types";
import { anchorOf, numberPlace } from "./compoundNumbers";
import { neighbours, structureOf } from "./tiedCaptions";

/** A name for the structure of the atom `atom`, which has the key `key`. */
export type NamedHere = { atom: number; name: string; key: string };
type Page = Parameters<typeof numberPlace>[0];
type Follows = Caption & { name: { of: string }; of: { atom: number } };

const isFollowing = (c: Caption): c is Follows => !!c.name && !!c.of && "atom" in c.of;
/** The names on the page that follow their structures. */
export const following = (captions: readonly Caption[] | undefined): Follows[] => (captions ?? []).filter(isFollowing);

/** The structure of `model` the atom `atom` is in, by itself. */
export function partOf(model: Model, atom: number, by?: Map<number, number[]>): Model {
  const ids = structureOf(model.bonds, atom, by);
  return { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a)) };
}

/** What `part` is, whatever way it is drawn: what *Remove duplicates* compares structures by - another where a wedge of it cannot be read, as it has no name then. */
export function keyOfPart(part: Model): string {
  const { input, unread } = structureInputOf(part);
  return (unread.length ? "? " : "") + identity(input).text;
}

/** The key of the structure the atom `atom` is in. */
export const keyOf = (model: Model, atom: number): string => keyOfPart(partOf(model, atom));

/** The name on the page that follows the structure the atom `atom` is in. */
export function nameOn(page: { captions?: readonly Caption[]; model: { bonds: readonly Bond[] } }, atom: number): Follows | undefined {
  const all = following(page.captions);
  if (!all.length) return undefined;
  const ids = structureOf(page.model.bonds, atom);
  return all.find((c) => ids.has(c.of.atom));
}

/** `doc` with each of `names` under its structure, as *Add text* puts words - under its own words where those stand below it -, where it has none yet. */
export function namesAdded<D extends Page & { captions?: Caption[]; nextCaptionId?: number }>(doc: D, names: readonly NamedHere[]): D {
  const by = neighbours(doc.model.bonds);
  return names.reduce((d, { atom, name, key }) => {
    if (!d.model.atoms.some((a) => a.id === atom) || nameOn(d, atom)) return d;
    const ids = structureOf(d.model.bonds, atom, by);
    const tied = (d.captions ?? []).filter((c) => c.of && "atom" in c.of && ids.has(c.of.atom));
    const at = numberPlace(d, ids, tied, name, []);
    if (!at) return d;
    const id = d.nextCaptionId ?? 1;
    return { ...d, captions: [...(d.captions ?? []), { id, ...at, text: name, of: { atom: anchorOf(d.model, [...ids]) }, name: { of: key } }], nextCaptionId: id + 1 };
  }, doc);
}

/** `doc` with the names that follow the structures of `atoms` gone. */
export function namesRemoved<D extends Page & { captions?: Caption[] }>(doc: D, atoms: readonly number[]): D {
  const gone = new Set(atoms.flatMap((a) => nameOn(doc, a)?.id ?? []));
  return gone.size ? { ...doc, captions: doc.captions!.filter((c) => !gone.has(c.id)) } : doc;
}

/** `next` with one name of each structure an edit joined of two that each had one: the one put down first. */
export function namesJoined<D extends { captions?: Caption[]; model: { bonds: Bond[] } }>(next: D, before: D | undefined): D {
  if (!before || (next.model.bonds === before.model.bonds && next.captions === before.captions)) return next;
  const all = following(next.captions);
  if (all.length < 2) return next;
  const by = neighbours(next.model.bonds);
  const had = new Set<number>();
  const gone = new Set<number>();
  for (const c of all)
    if (had.has(c.of.atom)) gone.add(c.id);
    else for (const a of structureOf(next.model.bonds, c.of.atom, by)) had.add(a);
  return gone.size ? { ...next, captions: next.captions!.filter((c) => !gone.has(c.id)) } : next;
}
