/**
 * The steroid's parent a structure has, for its name (P-101, and the steroid recommendations of 1989, 3S): which of ./table/stereoparents,
 * which atom is which of its places, and what stands between the groups and the parent's word. The skeleton and its numbers are found by
 * ../perception/classLocants; the name is put together by ./write.
 *
 * The parent is the one with most of the side chain (3S-2.7), made with the fewest changes (3S-6.3 (a)), "nor" before a group where both are as
 * few (3S-6.3 (b)); gonane and estrane are parents, no nor-androstanes (3S-6.2). A steroid is looked for as it is, and with a methyl put on 10,
 * on 13 or on both where there is none: found with a longer chain so, it is that parent's 19-nor, 18-nor or 18,19-dinor.
 *
 * A parent can often be laid on a structure in several ways: tropane from either side, a pregnane's 21 on either of two groups at 20, carane's 10
 * on either at 3. Every way is given on, those with the fewest changes first, and ./write takes the one whose name has the lowest locants.
 */
import type { IdentityInput } from "../identity";
import { classNumbers, threeFirst } from "../perception/classLocants";
import { handOfSide, letterIsOf, stereoparentOf, type Stereoparent } from "./stereoparents";
import { HAND_ALWAYS_SAID } from "./table/naturalParents";
import { LATER_AT_24, SIDES, STEREOPARENTS, TAKEN_OUT } from "./table/stereoparents";
import * as say from "./refusals";

export type Steroid = {
  word: string;
  /** What ends the parent's word whatever is before it: "olide", nothing for a spirostan; undefined for a hydrocarbon. */
  tail?: string;
  /** The molecule's atom at each place of the parent, and the place's locant ("" where it has none). */
  atoms: number[];
  locants: string[];
  /** "19-nor-17α-": atoms taken out, and the hands of the parent's own that the name must say. */
  before: string;
  /** The place a group on an atom has, with its side where it is the group's to say. */
  place: (atom: number, to: number) => string;
  /** The places in no ring of A to D whose hand is not the one the parent implies: said by R and S (P-101.2.6.1.3). */
  spoken: number[];
  /** Its own ending has the saturated word in it, and its double bonds stand in `before`. */
  dehydro?: true;
  /** How many changes of the parent's skeleton the name holds (P-101.3, P-101.4); of them only the atoms taken out, "nor", are written, each of them one. */
  operations: number;
  /** The places of the double bonds that are said before the parent's word, "didehydro". */
  more?: string[];
  /** A terpene or an alkaloid (./writeNaturalParents). */
  natural?: true;
};
/** A way a parent is laid on a structure: the structure as the name has it, its double bonds placed, or its mirror image (`turned`, "ent-"). */
export type Way = { m: IdentityInput; s: Steroid; turned?: true };

export type Laid = { row: (typeof STEREOPARENTS)[number]; parent: Stereoparent; atoms: number[]; out: string[]; unlike: number };

const around = (bonds: readonly { a: number; b: number }[], i: number) => bonds.flatMap(({ a, b }) => (a === i ? [b] : b === i ? [a] : []));
const without = (locants: readonly string[]) => [...locants].sort((p, q) => Number(p) - Number(q));

/** How a centre stands to what a parent says of it: as it, the other way, or not stated. */
function stands(m: IdentityInput, hand: { atom: number; neighbours: readonly number[]; volume: 1 | -1 }): boolean | null {
  const t = m.atoms[hand.atom].tetra;
  const v = t ? threeFirst(t, hand.neighbours) : null;
  // (the table's volume is seen from outside the centre, a structure's from it)
  return v == null ? null : v === -hand.volume;
}
const handsOn = ({ parent, atoms }: Pick<Laid, "parent" | "atoms">) => parent.hands.map((h) => ({ ...h, atom: atoms[h.atom], neighbours: h.neighbours.map((n) => (n < 0 ? -1 : atoms[n])) }));

/** Whether two atoms bound to each other are so in a ring. */
function closes(bonds: readonly { a: number; b: number }[], i: number, n: number): boolean {
  const reached = [n];
  for (const x of reached) reached.push(...around(bonds, x).filter((y) => !(x === n && y === i) && !reached.includes(y)));
  return reached.includes(i);
}

/** Every way a parent can be laid on `bonds` with its rings on the atoms they are on in `image`. */
function everyWay(els: readonly string[], bonds: readonly { a: number; b: number }[], whole: Stereoparent, image: readonly number[]): number[][] {
  const ring = new Set(whole.els.flatMap((_, i) => (around(whole.bonds, i).some((n) => closes(whole.bonds, i, n)) ? [i] : [])));
  const rings = new Set([...ring].map((i) => image[i]));
  // (an atom of a ring first, then always one beside those before it)
  const walk = [...ring].slice(0, 1);
  for (const i of walk) walk.push(...around(whole.bonds, i).filter((n) => !walk.includes(n)));
  const next = els.map((_, a) => around(bonds, a));
  const out: number[][] = [];
  const to = whole.els.map(() => -1);
  const lay = (k: number): void => {
    if (k === walk.length) { out.push([...to]); return; }
    const i = walk[k];
    const held = around(whole.bonds, i).flatMap((n) => (to[n] < 0 ? [] : [to[n]]));
    for (const a of held.length ? next[held[0]] : rings) {
      if (to.includes(a) || els[a] !== whole.els[i] || rings.has(a) !== ring.has(i) || !held.every((h) => next[a].includes(h))) continue;
      to[i] = a;
      lay(k + 1);
      to[i] = -1;
    }
  };
  lay(0);
  return out;
}

/** The parents whose places are those numbered, each with its atoms in every way it can be laid, the fewest changes of its hands first; `put`: methyls that are not there, by their locants where these are known. */
export function laidOn(m: IdentityInput, put: readonly { on: number; locant?: string }[], rows: typeof STEREOPARENTS = STEREOPARENTS): Laid[] {
  const size = m.atoms.length;
  const atoms = [...m.atoms, ...put.map(() => ({ el: "C", hs: 3 }))];
  const bonds = [...m.bonds, ...put.map((p, i) => ({ a: p.on, b: size + i, order: 1 }))];
  const hands = new Map(m.atoms.flatMap((a, i) => (a.tetra ? [[i, a.tetra] as const] : [])));
  const numbers = classNumbers({ atoms, bonds }, hands);
  if (!numbers) return [];
  const at = new Map<string, number>();
  const open: number[] = [];
  for (const [a, l] of numbers) if (l) at.set(l.base + (l.sup ? `^${l.sup}` : ""), a); else open.push(a);
  return rows.filter((r) => r.status !== "read").flatMap((row) => {
    const whole = stereoparentOf(row.stereoparent!, [])!;
    if (whole.els.length !== numbers.size || [...at.keys()].some((l) => !whole.locants.includes(l))) return [];
    // (atoms without a number, or alike: laid by their bonds)
    const image = whole.locants.map((l) => (l ? at.get(l) ?? -1 : -1));
    const left = image.flatMap((x, i) => (x < 0 ? [i] : []));
    const lay = (k: number, free: readonly number[]): boolean => {
      if (k === left.length) return true;
      for (const a of free) {
        if (atoms[a].el !== whole.els[left[k]] || !around(whole.bonds, left[k]).every((n) => image[n] < 0 || around(bonds, a).includes(image[n]))) continue;
        image[left[k]] = a;
        if (lay(k + 1, free.filter((x) => x !== a))) return true;
        image[left[k]] = -1;
      }
      return false;
    };
    if (!lay(0, open) || whole.bonds.some((b) => !around(bonds, image[b.a]).includes(image[b.b]))) return [];
    // (a bond more between two of its places stays one in every way: corynan is no parent of a yohimban, whichever arm of the ring is left out)
    const within = (way: readonly number[]) => bonds.filter((b) => way.includes(b.a) && way.includes(b.b)).length;
    const own = within(image);
    return everyWay(atoms.map((a) => a.el), bonds, whole, image).filter((way) => within(way) === own).flatMap((way) => {
      if (put.some((p, i) => !way.includes(size + i) || (p.locant && whole.locants[way.indexOf(size + i)] !== p.locant))) return [];
      const out = without(put.map((_, i) => whole.locants[way.indexOf(size + i)]));
      if (out.includes("")) return [];
      const parent = out.length ? stereoparentOf(row.stereoparent!, out.map((l) => ({ out: l })))! : whole;
      const held = way.filter((a) => a < size);
      return [{ row, parent, atoms: held, out, unlike: handsOn({ parent, atoms: held }).filter((h) => stands(m, h) === false).length }];
    });
  }).sort((p, q) => p.unlike - q.unlike || LATER_AT_24.indexOf(p.row.stereoparent!) - LATER_AT_24.indexOf(q.row.stereoparent!));
}

/** A group on the parent by a carbon, each one change to it. */
const changes = (m: IdentityInput, l: Laid) => l.out.length + l.atoms.reduce((n, a) => n + around(m.bonds, a).filter((x) => !l.atoms.includes(x) && m.atoms[x].el === "C").length, 0);

/** Of ways a parent is laid, those that are the first's but for where its atoms are. */
export const ofOne = (all: readonly Laid[]): Laid[] => all.filter((l) => l.row === all[0].row && l.out.join() === all[0].out.join());

/** The steroid a structure is, in each way its parent can be laid, in lists: those with the fewest changes first; or why it has no such name. */
export function steroidOf(m: IdentityInput): Way[][] | { none: string } {
  const plain = laidOn(m, [])[0];
  if (!plain) return { none: say.noSteroid };
  const bare = (["10", "13"] as const).flatMap((l) => {
    const on = plain.atoms[plain.parent.locants.indexOf(l)];
    return around(m.bonds, on).some((x) => !plain.atoms.includes(x) || !plain.parent.rings.some((r) => r.includes(plain.atoms.indexOf(x)))) ? [] : [{ on, locant: l === "10" ? "19" : "18" }];
  });
  const sets = bare.length > 1 ? [[bare[0]], [bare[1]], bare] : bare.length ? [bare] : [];
  const fewest = (all: readonly Laid[]) => Math.min(...all.filter((l) => l.unlike === all[0].unlike).map((l) => changes(m, l)));
  let best = ofOne(laidOn(m, []));
  for (const set of sets) {
    const all = ofOne(laidOn(m, set));
    // (a parent of no more atoms than there are is no gain: estrane, not 19-norandrostane)
    if (all.length && all[0].atoms.length > best[0].atoms.length && fewest(all) <= fewest(best)) best = all;
  }
  return inLists(best.map((l) => ({ ...l, s: said(m, l) })), (l) => l.unlike, ({ s }) => ("none" in s ? s : { m: placedDoubleBonds(m, s), s }));
}

/** The ways made of `all`, in lists by their number of changes, the fewest first; where there is none, why the first is none. */
export function inLists<T>(all: readonly T[], changed: (x: T) => number, made: (x: T) => Way | { none: string }): Way[][] | { none: string } {
  const sorted = [...all].sort((p, q) => changed(p) - changed(q)).map((x) => ({ n: changed(x), way: made(x) }));
  const lists = new Map<number, Way[]>();
  for (const { n, way } of sorted) if (!("none" in way)) lists.set(n, [...(lists.get(n) ?? []), way]);
  return lists.size ? [...lists.values()] : (sorted[0].way as { none: string });
}

/** How many hands of the parent a structure has the other way; `turned`: its mirror image is meant, where every one of the rings' is so. */
export function handsChanged(m: IdentityInput, l: Laid): { n: number; turned: boolean } {
  const all = handsOn(l).map((h) => ({ stands: stands(m, h), ringed: l.parent.rings.some((r) => r.some((x) => l.atoms[x] === h.atom)) })).filter((h) => h.stands != null);
  const nucleus = all.filter((h) => h.ringed);
  const turned = nucleus.length > 1 && nucleus.every((h) => !h.stands);
  return { n: all.filter((h) => h.stands === turned).length, turned };
}

/** `natural`: the parent states hands at atoms that are no centres too (a gem-dimethyl, a nitrogen); what a structure leaves open is then found by reading the name back. */
export function said(m: IdentityInput, l: Laid, natural = false): Steroid | { none: string } {
  const { parent, atoms, row, out } = l;
  const rings = parent.rings.map((r) => r.map((x) => atoms[x]));
  const ringed = (a: number) => rings.some((r) => r.includes(a));
  const near = (a: number) => around(m.bonds, a);
  const own = (a: number) => near(a).filter((x) => atoms.includes(x));
  const locant = (a: number) => parent.locants[atoms.indexOf(a)];
  const hands = handsOn(l);
  const implied = new Map(hands.map((h) => [h.atom, h]));
  const single = (a: number) => m.bonds.every((b) => (b.a !== a && b.b !== a) || b.order === 1);
  const open = hands.find((h) => single(h.atom) && stands(m, h) == null);
  if (open && !natural) return { none: say.openCentre(locant(open.atom)) };
  const nucleus = hands.filter((h) => ringed(h.atom) && stands(m, h) != null);
  // (one centre alone is said by its side, no mirror image of the whole: 6a of aporphine)
  if (nucleus.length > 1 && nucleus.every((h) => !stands(m, h))) return { none: say.mirrored };

  const sideAt = (a: number, next: number) => {
    const hand = handOfSide(rings, a, next, SIDES.beta, near(a));
    // (this one is seen from the centre)
    const as = hand && stands(m, hand);
    return as == null ? "" : as ? SIDES.alpha : SIDES.beta;
  };
  /** Whether the centre stands as the word has it, and the word is enough to say so. */
  const silent = (a: number) => !!stands(m, implied.get(a)!) && !HAND_ALWAYS_SAID[row.stereoparent!]?.includes(locant(a));
  const faces = atoms.filter((a) => ringed(a) && m.atoms[a].tetra && (implied.has(a) ? !silent(a) : own(a).length > 2)).map((a) => {
    const drawn = implied.get(a)?.side;
    if (drawn) return locant(a) + (stands(m, implied.get(a)!) ? drawn : drawn === SIDES.beta ? SIDES.alpha : SIDES.beta);
    const off = letterIsOf(own(a).filter((x) => !ringed(x)), locant) ?? near(a).find((x) => !atoms.includes(x)) ?? -1;
    return locant(a) + sideAt(a, off);
  }).sort((p, q) => parseInt(p) - parseInt(q));
  return {
    word: row.word,
    operations: out.length,
    tail: row.tail,
    atoms,
    locants: [...parent.locants],
    before: (out.length ? `${out.join(",")}-${out.length > 1 ? "di" : ""}${TAKEN_OUT}${faces.length ? "-" : ""}` : "") + (faces.length ? `${faces.join(",")}-` : ""),
    place: (a, to) => locant(a) + (ringed(a) && !implied.has(a) && own(a).length < 3 ? sideAt(a, to) : ""),
    spoken: atoms.filter((a) => !ringed(a) && m.atoms[a].tetra && !(implied.has(a) && silent(a))),
  };
}

/** Of two lists of places as long, the one that is lower where they first differ. */
export const earlier = (p: readonly number[], q: readonly number[]): number => p.map((x, i) => x - q[i]).find((d) => d) ?? 0;

/** The ways the double bonds of the rings of six among `of` can be drawn: of a parent's own rings alone, so that a phenyl on it takes no part. */
export function drawings(m: IdentityInput, of: readonly number[]): number[][] {
  const inside = new Set(of);
  const around = m.atoms.map((_, i) => (inside.has(i) ? m.bonds.flatMap((b, k) => (b.a === i ? [[b.b, k]] : b.b === i ? [[b.a, k]] : [])).filter(([to]) => inside.has(to)) : []));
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

/**
 * The same structure with its aromatic rings drawn so that the double bonds have the places a name gives them: the fewest with two numbers
 * (P-31.1.4.2 (1)), then the low ones, and one number before two, 1,3,5(10) and 5,7,9 (3S-2.5 and its examples).
 */
export function placedDoubleBonds(m: IdentityInput, s: Steroid): IdentityInput {
  const n = (a: number) => parseFloat(s.locants[s.atoms.indexOf(a)].replace("^", "."));
  const parent = s.atoms.filter((a) => s.locants[s.atoms.indexOf(a)]);
  const list = (orders: readonly number[]) => {
    const said = orders.flatMap((o, i) => {
      const [a, b] = [m.bonds[i].a, m.bonds[i].b];
      if (o !== 2 || !parent.includes(a) || !parent.includes(b)) return [];
      const [low, high] = [Math.min(n(a), n(b)), Math.max(n(a), n(b))];
      return [low * 100 + (high === low + 1 ? 0 : high)];
    }).sort((p, q) => p - q);
    return [said.filter((x) => x % 100).length, ...said];
  };
  const best = drawings(m, parent).sort((p, q) => earlier(list(p), list(q)))[0];
  return { ...m, bonds: m.bonds.map((b, i) => ({ ...b, order: best[i] })) };
}
