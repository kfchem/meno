/**
 * A structure's name on the page (docs/EDITOR-2D.md, *Text*): words that belong to it and say its name, `Caption.name`, as it is changed.
 * Which there are, the key of the structure each is the name of, and which are behind; pure. What asks the names: components/useNamesFollowed.
 */
import { structureInputOf } from "../chem/identityOf";
import { wordsSet } from "../../../../lib/chem/captions";
import { identity } from "../../../../lib/chem/identity";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Bond, Caption, Model } from "../store/types";
import { anchorOf, numberPlace } from "./compoundNumbers";
import { neighbours, structureOf, tiedOpened, writtenPlace } from "./tiedCaptions";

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

/** A name on the page with the structure it follows, by itself, and that one's key. */
export type Followed = { id: number; part: Model; key: string };

/** The structures the names of `page` follow, each with its key: those as they were when last asked, `known`, neither looked for nor worked out again. */
export function followed(page: { captions?: readonly Caption[]; model: Model }, known: ReadonlyMap<number, Followed> = new Map()): Map<number, Followed> {
  const all = following(page.captions);
  if (!all.length) return new Map();
  const { atoms, bonds } = page.model;
  const [atomsNow, bondsNow] = [new Set(atoms), new Set(bonds)];
  // (the bonds there are now at each structure known: one more is another structure)
  const at = new Map([...known.values()].flatMap((f) => f.part.atoms.map((a) => [a.id, f.id] as const)));
  const count = new Map<number, number>();
  for (const b of bonds) for (const id of new Set([at.get(b.a), at.get(b.b)])) if (id != null) count.set(id, (count.get(id) ?? 0) + 1);
  const asItWas = (f: Followed | undefined, atom: number): f is Followed =>
    !!f && f.part.bonds.length === (count.get(f.id) ?? 0) && f.part.atoms.some((a) => a.id === atom) && f.part.atoms.every((a) => atomsNow.has(a)) && f.part.bonds.every((b) => bondsNow.has(b));
  let by: Map<number, number[]> | undefined;
  return new Map(
    all.map((c) => {
      const was = known.get(c.id);
      if (asItWas(was, c.of.atom)) return [c.id, was];
      const part = partOf(page.model, c.of.atom, (by ??= neighbours(bonds)));
      return [c.id, { id: c.id, part, key: keyOfPart(part) }];
    }),
  );
}

/**
 * `doc` with each of the names `names`, by their words' ids, written for the structure of the key `of`: its first line kept where it is towards the structure
 * (./tiedCaptions `writtenPlace`), a look given to all of it kept, one of some of its letters gone with them. `doc` itself where none changes.
 */
export function namesFollowed<D extends Page & { captions?: Caption[] }>(doc: D, names: ReadonlyMap<number, { of: string; text: string }>): D {
  let changed = false;
  const captions = doc.captions?.map((c) => {
    const to = names.get(c.id);
    if (!to || !isFollowing(c) || (c.name.of === to.of && c.text === to.text)) return c;
    changed = true;
    const name = { of: to.of };
    if (c.text === to.text) return { ...c, name };
    const { marks: had, ...rest } = c;
    const marks = to.text ? (had ?? []).flatMap((m) => (m.from === 0 && m.to >= c.text.length ? [{ ...m, to: to.text.length }] : [])) : [];
    const next: Caption = { ...rest, name, text: to.text, ...(marks.length ? { marks } : {}) };
    const opts = editorLayoutOptions(styleOf(doc.style ?? DEFAULT_STYLE_CHOICE));
    const opened = tiedOpened(doc, c, opts);
    // (by its lines, not by what its letters reach: a name that has a p now stands on the line it stood on without)
    const half = (words: Caption) => {
      const { items, halfW } = wordsSet(words, opts, labelSetOf(opts));
      const ys = items.map((t) => t.y);
      return { w: halfW, h: opts.fontPx / 2 + (ys.length ? (Math.max(...ys) - Math.min(...ys)) / 2 : 0) };
    };
    return opened ? { ...next, ...writtenPlace({ ...opened, half: half(c) }, half(next)) } : next;
  });
  return changed ? { ...doc, captions } : doc;
}
