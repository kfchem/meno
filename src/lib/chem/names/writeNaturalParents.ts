/**
 * The terpene's or alkaloid's parent a structure has, for its name (P-101.2.7): which of ./table/naturalParents, its places and hands as
 * ./writeStereoparents has them for a steroid, and what an alkaloid's name has besides: one more bond between two of the parent's atoms is
 * "didehydro" before the parent's word (P-101.6.6), an oxygen between two of its places "epoxy". Of the mirror image `ent-` is said before the whole name
 * (P-101.8.1). A parent whose hands no known compound has proved is not written (UNPROVED).
 */
import type { IdentityInput } from "../identity";
import { drawings, earlier, handsChanged, inLists, laidOn, ofOne, placedDoubleBonds, said, type Laid, type Way } from "./writeStereoparents";
import { DEHYDRO, NATURAL_PARENTS, TRITERPENES, UNPROVED } from "./table/naturalParents";
import * as say from "./refusals";

const WRITTEN = NATURAL_PARENTS.filter((r) => !UNPROVED.includes(r.stereoparent!));
const FIVE_RINGS = WRITTEN.filter((r) => TRITERPENES.includes(r.stereoparent!));

/** The mirror image: every centre the other way, the double bonds as they are. */
export const mirrorOf = (m: IdentityInput): IdentityInput => ({ ...m, atoms: m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });

/** The triterpenes of five rings this is but for one methyl: the parent's "nor" (P-101.3.1.1), the one with the fewest sides to say first, then the one of the highest locant. */
function withoutOne(m: IdentityInput): Laid[] {
  const near = m.atoms.map((_, i) => m.bonds.filter((b) => b.a === i || b.b === i));
  if (m.bonds.length - m.atoms.length < 4 || m.atoms.filter((a, i) => a.el === "C" && near[i].length === 4).length < 4) return [];
  const bare = m.atoms.flatMap((a, on) => (a.el === "C" && (near[on].length === 3 || near[on].length === 2) ? [on] : []));
  return bare.flatMap((on) => laidOn(m, [{ on }], FIVE_RINGS)).sort((p, q) => p.unlike - q.unlike || Number(q.out[0]) - Number(p.out[0]) || FIVE_RINGS.indexOf(p.row) - FIVE_RINGS.indexOf(q.row));
}

/**
 * The parent, and the structure with its double bonds where the name has them, in each way it can be laid, in lists: those with the fewest
 * changes first; or why it has no such name. `either`: the mirror image is named too. Of hyoscyamine and scopolamine, whose parent can be
 * numbered from either side, one way is the mirror image and the other is not.
 */
export function naturalOf(m: IdentityInput, either: boolean): Way[][] | { none: string } {
  // (a bond more than the parent has would make one more ring: corynan is no parent of a yohimban)
  const whole = (l: Laid) => m.bonds.filter((b) => l.atoms.includes(b.a) && l.atoms.includes(b.b)).length === l.parent.bonds.length;
  const plain = laidOn(m, [], WRITTEN).filter(whole);
  const all = plain.length ? plain : withoutOne(m).filter(whole);
  if (!all.length) return { none: say.noSteroid };
  const changed = (l: Laid) => (either ? handsChanged(m, l) : { n: l.unlike, turned: false });
  const first = ofOne([...all].sort((p, q) => changed(p).n - changed(q).n));
  return inLists(first, (l) => changed(l).n, (l) => {
    if (!changed(l).turned) return laidSo(m, l);
    const way = laidSo(mirrorOf(m), l);
    return "none" in way ? way : { ...way, turned: true };
  });
}

/** The structure as the name on a parent laid one way has it, or why it has none. */
function laidSo(m: IdentityInput, laid: Laid): Way | { none: string } {
  const s = said(m, laid, true);
  if ("none" in s) return s;
  if (laid.row.tail == null) return { m: placedDoubleBonds(m, s), s };
  const { parent, atoms } = laid;
  const own = m.bonds.flatMap((b, i) => (atoms.includes(b.a) && atoms.includes(b.b) ? [i] : []));
  const inParent = (i: number) => parent.bonds.find((b) => [b.a, b.b].every((x) => atoms[x] === m.bonds[i].a || atoms[x] === m.bonds[i].b))?.order ?? 1;
  // (of the arrangements that hold the parent's own double bonds the one with the fewest others, and those at the lowest places)
  const moreOf = (d: readonly number[]) => own.filter((i) => d[i] > inParent(i)).map((i) => [m.bonds[i].a, m.bonds[i].b].map((a) => s.locants[atoms.indexOf(a)]).sort((p, q) => parseFloat(p) - parseFloat(q))).sort((p, q) => parseFloat(p[0]) - parseFloat(q[0]));
  const places = (d: readonly number[]) => moreOf(d).flat().map(parseFloat);
  const orders = drawings(m, atoms).filter((d) => own.every((i) => d[i] >= inParent(i))).sort((p, q) => moreOf(p).length - moreOf(q).length || earlier(places(p), places(q)))[0];
  if (!orders) return { none: say.noName };
  const more = moreOf(orders);
  const word = Object.entries(DEHYDRO).find(([, n]) => n === 2 * more.length)?.[0];
  if (more.length && (!word || more.some((l) => l.some((x) => !x)))) return { none: say.noName };
  return { m: { ...m, bonds: m.bonds.map((b, i) => ({ ...b, order: orders[i] })) }, s: { ...s, more: more.flat(), before: (more.length ? `${more.join()}-${word}${s.before && "-"}` : "") + s.before, dehydro: true } };
}
