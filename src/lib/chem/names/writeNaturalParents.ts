/**
 * The terpene's or alkaloid's parent a structure has, for its name (P-101.2.7): which of ./table/naturalParents, its places and hands as
 * ./writeStereoparents has them for a steroid, and what an alkaloid's name has besides: one more bond between two of the parent's atoms is
 * "didehydro" before the parent's word (P-101.6.6), an oxygen between two of its places "epoxy". Of the mirror image `ent-` is said before the whole name
 * (P-101.8.1). A parent whose hands no known compound has proved is not written (UNPROVED).
 */
import type { IdentityInput } from "../identity";
import { laidOn, placedDoubleBonds, said, type Steroid } from "./writeStereoparents";
import { DEHYDRO, NATURAL_PARENTS, UNPROVED } from "./table/naturalParents";
import * as say from "./refusals";

const WRITTEN = NATURAL_PARENTS.filter((r) => !UNPROVED.includes(r.stereoparent!));

/** The mirror image: every centre the other way, the double bonds as they are. */
export const mirrorOf = (m: IdentityInput): IdentityInput => ({ ...m, atoms: m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });

/** The ways the double bonds of its aromatic rings can be drawn. */
function drawings(m: IdentityInput): number[][] {
  const around = m.atoms.map((_, i) => m.bonds.flatMap((b, k) => (b.a === i ? [[b.b, k]] : b.b === i ? [[b.a, k]] : [])));
  const sixes = new Map<string, number[]>();
  const go = (path: number[], via: number[]): void => {
    for (const [to, k] of around[path[path.length - 1]]) {
      if (path.length === 6 && to === path[0]) sixes.set([...via, k].sort((p, q) => p - q).join(), [...via, k]);
      if (path.length < 6 && to > path[0] && !path.includes(to)) go([...path, to], [...via, k]);
    }
  };
  m.atoms.forEach((_, i) => go([i], []));
  const first = m.bonds.map((b) => b.order);
  const seen = new Map([[first.join(), first]]);
  for (const orders of seen.values()) for (const ring of sixes.values()) {
    if (seen.size > 64 || ring.some((b, i) => orders[b] + orders[ring[(i + 1) % 6]] !== 3)) continue;
    const turned = orders.map((o, i) => (ring.includes(i) ? 3 - o : o));
    seen.set(turned.join(), turned);
  }
  return [...seen.values()];
}

/** The parent, and the structure with its double bonds where the name has them; or why it has no such name. */
export function naturalOf(m: IdentityInput): { m: IdentityInput; s: Steroid } | { none: string } {
  // (a bond more than the parent has would make one more ring: corynan is no parent of a yohimban)
  const laid = laidOn(m, [], WRITTEN).find((l) => m.bonds.filter((b) => l.atoms.includes(b.a) && l.atoms.includes(b.b)).length === l.parent.bonds.length);
  if (!laid) return { none: say.noSteroid };
  const s = said(m, laid, true);
  if ("none" in s) return s;
  if (laid.row.tail == null) return { m: placedDoubleBonds(m, s), s };
  const { parent, atoms } = laid;
  const own = m.bonds.flatMap((b, i) => (atoms.includes(b.a) && atoms.includes(b.b) ? [i] : []));
  const inParent = (i: number) => parent.bonds.find((b) => [b.a, b.b].every((x) => atoms[x] === m.bonds[i].a || atoms[x] === m.bonds[i].b))?.order ?? 1;
  const orders = drawings(m).find((d) => own.every((i) => d[i] >= inParent(i)));
  if (!orders) return { none: say.noName };
  const more = own.filter((i) => orders[i] > inParent(i)).map((i) => [m.bonds[i].a, m.bonds[i].b].map((a) => s.locants[atoms.indexOf(a)]).sort((p, q) => parseFloat(p) - parseFloat(q))).sort((p, q) => parseFloat(p[0]) - parseFloat(q[0]));
  const word = Object.entries(DEHYDRO).find(([, n]) => n === 2 * more.length)?.[0];
  if (more.length && (!word || more.some((l) => l.some((x) => !x)))) return { none: say.noName };
  return { m: { ...m, bonds: m.bonds.map((b, i) => ({ ...b, order: orders[i] })) }, s: { ...s, before: (more.length ? `${more.join()}-${word}${s.before && "-"}` : "") + s.before, dehydro: true } };
}
