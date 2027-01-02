/**
 * The terpene's or alkaloid's parent a structure has, for its name (P-101.2.7): which of ./table/naturalParents, its places and hands as
 * ./writeStereoparents has them for a steroid, and what an alkaloid's name has besides: one more bond between two of the parent's atoms is
 * "didehydro" before the parent's word (P-101.6.6), an oxygen between two of its places "epoxy". Of the mirror image `ent-` is said before the whole name
 * (P-101.8.1). A parent whose hands no known compound has proved is not written (UNPROVED).
 */
import type { IdentityInput } from "../identity";
import { laidOn, placedDoubleBonds, said, type Laid, type Steroid } from "./writeStereoparents";
import { DEHYDRO, NATURAL_PARENTS, TRITERPENES, UNPROVED } from "./table/naturalParents";
import * as say from "./refusals";

const WRITTEN = NATURAL_PARENTS.filter((r) => !UNPROVED.includes(r.stereoparent!));
const FIVE_RINGS = WRITTEN.filter((r) => TRITERPENES.includes(r.stereoparent!));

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

/** The triterpenes of five rings this is but for one methyl: the parent's "nor" (P-101.3.1.1), the one with the fewest sides to say first, then the one of the highest locant. */
function withoutOne(m: IdentityInput): Laid[] {
  const near = m.atoms.map((_, i) => m.bonds.filter((b) => b.a === i || b.b === i));
  if (m.bonds.length - m.atoms.length < 4 || m.atoms.filter((a, i) => a.el === "C" && near[i].length === 4).length < 4) return [];
  const bare = m.atoms.flatMap((a, on) => (a.el === "C" && (near[on].length === 3 || near[on].length === 2) ? [on] : []));
  return bare.flatMap((on) => laidOn(m, [{ on }], FIVE_RINGS)).sort((p, q) => p.unlike - q.unlike || Number(q.out[0]) - Number(p.out[0]));
}

/**
 * A parent that can be numbered from either side, as tropane (1 and 5, 2 and 4, 6 and 7), laid the other way round where its groups have the
 * same places so: hyoscyamine and scopolamine are no mirror images of anything because the first of the two ways came out so. Null where
 * there is no such way, or the structure is the mirror image in every one.
 */
function otherWayRound(m: IdentityInput, l: Laid): { laid: Laid; s: Steroid } | null {
  const { els, locants, bonds } = l.parent;
  const near = els.map((_, i) => bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const placesOf = (atoms: readonly number[]) => atoms.flatMap((a, i) => (m.bonds.some((b) => (b.a === a || b.b === a) && (b.order > 1 || !atoms.includes(b.a === a ? b.b : b.a))) ? [locants[i]] : [])).sort().join();
  const own = placesOf(l.atoms);
  const to: number[] = [];
  const lay = (i: number): { laid: Laid; s: Steroid } | null => {
    if (i === els.length) {
      const atoms = to.map((k) => l.atoms[k]);
      const s = placesOf(atoms) === own ? said(m, { ...l, atoms }, true) : null;
      return s && !("none" in s) ? { laid: { ...l, atoms }, s } : null;
    }
    for (let k = 0; k < els.length; k++) {
      if (els[k] !== els[i] || to.includes(k) || near[k].length !== near[i].length || near[i].some((n) => n < i && !near[k].includes(to[n]))) continue;
      to[i] = k;
      const found = lay(i + 1);
      if (found) return found;
      to.length = i;
    }
    return null;
  };
  return lay(0);
}

/** The parent, and the structure with its double bonds where the name has them; or why it has no such name. */
export function naturalOf(m: IdentityInput): { m: IdentityInput; s: Steroid } | { none: string } {
  // (a bond more than the parent has would make one more ring: corynan is no parent of a yohimban)
  const whole = (l: Laid) => m.bonds.filter((b) => l.atoms.includes(b.a) && l.atoms.includes(b.b)).length === l.parent.bonds.length;
  const first = laidOn(m, [], WRITTEN).find(whole) ?? withoutOne(m).find(whole);
  if (!first) return { none: say.noSteroid };
  const one = said(m, first, true);
  const round = "none" in one && one.none === say.mirrored ? otherWayRound(m, first) : null;
  const laid = round?.laid ?? first;
  const s = round?.s ?? one;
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
