/**
 * Which words on a page are names that follow their structures (`Caption.name`; docs/EDITOR-2D.md, *Text*), the key of the structure each is
 * the name of, and a page without those that are not its structure's. Pure, and nothing of the store is reached from here: a picture is laid
 * out by it (drawingLayoutReach.test.ts). What puts names down and writes them anew: ./nameFollows.
 */
import { structureInputOf } from "../chem/identityOf";
import { identity, identityUntied } from "../../../../lib/chem/identity";
import type { Caption, Model } from "../store/types";
import { neighbours, structureOf } from "./tiedCaptions";

export type Follows = Caption & { name: NonNullable<Caption["name"]>; of: { atom: number } };
export const isFollowing = (c: Caption): c is Follows => !!c.name && !!c.of && "atom" in c.of;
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

/** Whether a name `of` a structure is that of `part`, whose key is `key`: that one, or the one versions to 0.1.39 gave it, where they gave it another (lib/chem/identity `identityUntied`). */
export function nameOf(of: string, { part, key }: Pick<Followed, "part" | "key">): boolean {
  if (of === key) return true;
  const { input, unread } = structureInputOf(part);
  const was = identityUntied(input);
  return !!was && of === (unread.length ? "? " : "") + was.text;
}

/** The key of the structure the atom `atom` is in. */
export const keyOf = (model: Model, atom: number): string => keyOfPart(partOf(model, atom));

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

/** `page` as it goes out - into a picture, another program, onto paper: without a name that is empty, or not that of its structure as it is now. `page` itself where there is none. */
export function namesSaid<D extends { captions?: Caption[]; model: Model }>(page: D): D {
  const now = followed(page);
  const not = new Set(following(page.captions).flatMap((c) => (c.text && nameOf(c.name.of, now.get(c.id)!) ? [] : [c.id])));
  return not.size ? { ...page, captions: page.captions!.filter((c) => !not.has(c.id)) } : page;
}
