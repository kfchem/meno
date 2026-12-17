/**
 * One numbering along a whole scheme (docs/ATOM-MAPPING.md, *Along a
 * scheme*): the maps on a page that hold the same drawn atoms - a side of one
 * and a side of another, the same atom ids - are one scheme, and its atoms
 * are numbered once, from the maps alone, never from where they were written
 * last.
 * - **One function** (`schemeNumbers`): every number shown on a drawing or a
 *   molecule in 3D, or written in a file of one step, is read from it.
 * - **The same atom, the same number**: two atoms a map pairs, and a drawn
 *   atom in every map that holds it. Hydrogens, which are not drawn, are tied
 *   between two maps' copies of a structure by where they stand
 *   (lib/chem/referenceNumbering `numberedLike`); where that cannot be
 *   resolved, those of the later copy and the atoms its map pairs them with
 *   have none.
 * - **Different atoms, different numbers**: no number on two atoms of one
 *   side, and none given again - a number whose atom left in a by-product is
 *   not used for another.
 * - **Numbered where first met**: the maps are walked in the scheme's order -
 *   a map whose reactants no map left to walk makes first, those in the
 *   page's reading order where several are; a ring with no start from the
 *   first in that order - each next map's atoms numbered already keeping
 *   their numbers and giving them to the atoms it pairs them with, those met
 *   for the first time (a reagent that joins) taking numbers not used yet.
 *   The heavy atoms of the whole scheme first, its hydrogens after them.
 * - **A partial map** numbers the atoms it pairs; its Before's other atoms
 *   are counted, as they stand, so that a number is the same in every map of
 *   one Before.
 * - **Back at a structure numbered already**: a map both of whose sides are
 *   numbered already keeps them; the numbers of the heavy atoms on its After
 *   that its pairs set against others are said (`closing`), nothing else -
 *   a change among hydrogens alone is not said. Whether the map closes a
 *   ring - maps lead from its After round to its Before (`ring`) - or reaches
 *   a structure another route numbered decides the words (chem/atomMap
 *   `closingSaid`).
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Molecule } from "../../../../lib/chem/molecule";
import { inReadingOrder } from "../../../../lib/chem/reactionScheme";
import { numberedLike } from "../../../../lib/chem/referenceNumbering";
import type { ArrowAtomMap } from "../store/types";

/** A map as a scheme takes it: the map, and where it stands on the page - its arrow's middle, or its Before's - for the reading order. */
export type SchemeMap = { map: ArrowAtomMap; at: { x: number; y: number } };

/** What a scheme's numbering gives one of its maps. */
export type MapNumbers = {
  /** Each of Before's atoms' number, by atom, where the map pairs it: what it shows. 0 for none. */
  before: number[];
  /** Each of After's atoms' number, by atom, where the map pairs it: what it shows. 0 for none. */
  after: number[];
  /**
   * The step as its own file writes it: Before's atoms' numbers, and each of After's atoms its Before atom's - the same as those shown,
   * but where a ring closes, there each atom given the number of the atom it is made from.
   */
  file: { before: number[]; after: number[] };
  /**
   * The numbers of After's heavy atoms that the map's pairs set against another number - where the scheme comes back to a structure
   * numbered already: ascending. Hydrogens are not among them: a change among them alone is not said.
   */
  closing: number[];
  /** Whether the map closes a ring: maps lead from its After round to its Before. Where it comes back to a structure numbered already, that is the ring's start; else another route reached it. */
  ring: boolean;
  /** The elements of each side's atoms that the map pairs but that have no number: hydrogens not tied to another map's copy of their structure. */
  notNumbered: { before: string[]; after: string[] };
  /** Its scheme, by its place in `schemes`. */
  scheme: number;
};

/** The schemes of a page's maps: each map's numbers, by its place in what was given, and each scheme's maps in the order walked. */
export type Schemes = {
  maps: MapNumbers[];
  schemes: {
    maps: number[];
    /**
     * The numbers whose order is Meno's own (*Renumber atoms*, chem/atomMap `numberingSaid`), where every map that numbers atoms first was
     * renumbered - each of their atoms that it numbers first; null where one was not.
     */
    own: number[] | null;
  }[];
};

/** How far apart in height two maps may stand and still be read as one row: half a bond, as *Number compounds* reads a scheme (utils/compoundNumbers). */
const ROW = NOMINAL_BOND_LENGTH / 2;

type Side = ArrowAtomMap["reactant"];

/** The map in use. */
const mappingOf = (map: ArrowAtomMap): readonly number[] | null => map.maps[map.chosen] ?? map.maps[0] ?? null;

/** Whether a map pairs After's atom `j` with Before's atom `r`: one of its own element (chem/atomMap). */
const pairs = (map: ArrowAtomMap, r: number, j: number) => r >= 0 && map.reactant.atoms[r]?.el === map.product.atoms[j]?.el;

/** Each atom's neighbours on a side. */
const around = new WeakMap<Side, number[][]>();
function neighbours(side: Side): number[][] {
  let out = around.get(side);
  if (out) return out;
  out = side.atoms.map(() => []);
  for (const b of side.bonds) {
    out[b.a1]?.push(b.a2);
    out[b.a2]?.push(b.a1);
  }
  around.set(side, out);
  return out;
}

/** A side's molecules - its connected pieces - each by its atoms, ascending. */
function piecesOf(side: Side): number[][] {
  const near = neighbours(side);
  const seen = new Uint8Array(side.atoms.length);
  const out: number[][] = [];
  for (let i = 0; i < side.atoms.length; i++) {
    if (seen[i]) continue;
    seen[i] = 1;
    const piece = [i];
    for (let k = 0; k < piece.length; k++)
      for (const j of near[piece[k]])
        if (!seen[j]) {
          seen[j] = 1;
          piece.push(j);
        }
    out.push(piece.sort((p, q) => p - q));
  }
  return out;
}

/** The drawn atom an atom that is not drawn (a hydrogen made for the map) is on: the first neighbour that is drawn, or none. */
const drawnOn = (side: Side, i: number) => {
  for (const j of neighbours(side)[i]) if (side.drawnFrom[j] != null) return side.drawnFrom[j]!;
  return null;
};

/** Ties already worked out, by the two maps: kept while both are the same objects. */
const ties = new WeakMap<ArrowAtomMap, WeakMap<ArrowAtomMap, Map<string, Map<number, number> | null>>>();

/**
 * Which atom of a structure's first copy each atom not drawn of another copy is - the same structure, both drawn atoms the same atom ids,
 * each in its own map's geometry: by `numberedLike` on the two, the drawn atoms made each one of its own (so that only the hydrogens of
 * one atom are alike, never two branches turned), the second's hydrogens set where the first has them. By its index on its side, the
 * first's index on its side; null where the two are not one structure or a centre is not resolved.
 */
function tied(first: { map: ArrowAtomMap; side: 0 | 1; piece: readonly number[] }, other: { map: ArrowAtomMap; side: 0 | 1; piece: readonly number[] }): Map<number, number> | null {
  let byOther = ties.get(first.map);
  if (!byOther) ties.set(first.map, (byOther = new WeakMap()));
  let kept = byOther.get(other.map);
  if (!kept) byOther.set(other.map, (kept = new Map()));
  const key = `${first.side}:${first.piece.join(",")}|${other.side}:${other.piece.join(",")}`;
  if (kept.has(key)) return kept.get(key)!;
  const found = tieOf(first, other);
  kept.set(key, found);
  return found;
}

function tieOf(first: { map: ArrowAtomMap; side: 0 | 1; piece: readonly number[] }, other: { map: ArrowAtomMap; side: 0 | 1; piece: readonly number[] }): Map<number, number> | null {
  const a = first.side ? first.map.product : first.map.reactant;
  const b = other.side ? other.map.product : other.map.reactant;
  if (first.piece.length !== other.piece.length) return null;
  // (the other's atoms in the first's order: a drawn atom by its id, a hydrogen made for the map by the drawn atom it is on - of those, the
  //  one nearest where the first's stands, so that two copies of one molecule in 3D are tied atom for atom; else in turn)
  const byId = new Map<number, number>();
  const onAtom = new Map<number | null, number[]>();
  for (const i of other.piece) {
    const id = b.drawnFrom[i];
    if (id != null) byId.set(id, i);
    else {
      const on = drawnOn(b, i);
      onAtom.set(on, [...(onAtom.get(on) ?? []), i]);
    }
  }
  const taken = new Set<number>();
  const aligned: number[] = [];
  const apart = (i: number, k: number) => (a.atoms[i].x - b.atoms[k].x) ** 2 + (a.atoms[i].y - b.atoms[k].y) ** 2 + (a.atoms[i].z - b.atoms[k].z) ** 2;
  for (const i of first.piece) {
    const id = a.drawnFrom[i];
    let k: number | undefined;
    if (id != null) k = byId.get(id);
    else {
      const on = drawnOn(a, i);
      if (on == null) return null;
      for (const c of onAtom.get(on) ?? []) if (!taken.has(c) && b.atoms[c].el === a.atoms[i].el && (k == null || apart(i, c) < apart(i, k))) k = c;
      if (k != null) taken.add(k);
    }
    if (k == null || b.atoms[k].el !== a.atoms[i].el) return null;
    aligned.push(k);
  }
  // (bonded alike: the same pairs of atoms, whatever orders each copy's bonds were given)
  const at = new Map(first.piece.map((i, t) => [i, t]));
  const atOther = new Map(aligned.map((k, t) => [k, t]));
  const pair = (p: number, q: number) => `${Math.min(p, q)}-${Math.max(p, q)}`;
  const firstBonds = a.bonds.filter((x) => at.has(x.a1) && at.has(x.a2));
  const theirs = new Set(firstBonds.map((x) => pair(at.get(x.a1)!, at.get(x.a2)!)));
  const otherBonds = b.bonds.filter((x) => atOther.has(x.a1) && atOther.has(x.a2)).map((x) => pair(atOther.get(x.a1)!, atOther.get(x.a2)!));
  if (otherBonds.length !== theirs.size || otherBonds.some((p) => !theirs.has(p))) return null;
  // (each drawn atom one of its own, by a mass number no atom has: only an atom's own hydrogens are alike, and only they are swapped)
  const label = (i: number, t: number) => (a.drawnFrom[i] != null ? { isotope: 1000 + t } : a.atoms[i].isotope ? { isotope: a.atoms[i].isotope } : {});
  const charge = (i: number) => (a.atoms[i].charge ? { charge: a.atoms[i].charge } : {});
  const bonds = firstBonds.map((x) => ({ a1: at.get(x.a1)!, a2: at.get(x.a2)!, order: x.order }));
  const reference = { atoms: first.piece.map((i, t) => ({ el: a.atoms[i].el, x: a.atoms[i].x, y: a.atoms[i].y, z: a.atoms[i].z, ...label(i, t), ...charge(i) })), bonds } as Molecule;
  const theirsAt = { atoms: aligned.map((k, t) => ({ el: b.atoms[k].el, x: b.atoms[k].x, y: b.atoms[k].y, z: b.atoms[k].z, ...label(first.piece[t], t), ...charge(first.piece[t]) })), bonds } as Molecule;
  const [r] = numberedLike(reference, [theirsAt]);
  if (!("order" in r)) return null;
  const out = new Map<number, number>();
  for (let t = 0; t < first.piece.length; t++) {
    // (a drawn atom is the same atom by its id: never another)
    if (a.drawnFrom[first.piece[t]] != null) {
      if (r.order[t] !== t) return null;
      continue;
    }
    out.set(aligned[r.order[t]], first.piece[t]);
  }
  return out;
}

/** The maps given, in schemes: maps that hold one drawn atom are one scheme. Each scheme's maps by their place, ascending; the schemes by their first. */
function schemesOf(given: readonly SchemeMap[]): number[][] {
  const root = given.map((_, k) => k);
  const find = (k: number): number => (root[k] === k ? k : (root[k] = find(root[k])));
  const holder = new Map<number, number>();
  given.forEach(({ map }, k) => {
    for (const id of [...map.reactant.drawnFrom, ...map.product.drawnFrom]) {
      if (id == null) continue;
      const h = holder.get(id);
      if (h == null) holder.set(id, k);
      else root[find(k)] = find(h);
    }
  });
  const out = new Map<number, number[]>();
  given.forEach((_, k) => {
    const r = find(k);
    out.set(r, [...(out.get(r) ?? []), k]);
  });
  return [...out.values()].sort((p, q) => p[0] - q[0]);
}

/** A scheme's maps as steps: each map's drawn atoms on either side, and the maps that make its reactants - those it comes after. */
function stepsOf(given: readonly SchemeMap[], scheme: readonly number[]) {
  const ids = (side: Side) => new Set(side.drawnFrom.filter((id): id is number => id != null));
  const reactants = new Map(scheme.map((k) => [k, ids(given[k].map.reactant)]));
  const products = new Map(scheme.map((k) => [k, ids(given[k].map.product)]));
  const makers = new Map<number, number[]>();
  for (const k of scheme) for (const id of products.get(k)!) makers.set(id, [...(makers.get(id) ?? []), k]);
  const after = new Map(scheme.map((k) => [k, new Set([...reactants.get(k)!].flatMap((id) => makers.get(id) ?? []).filter((l) => l !== k))]));
  return { reactants, products, after };
}

/**
 * A scheme's maps that close a ring: those from whose After maps lead round to their own Before - each found again going back from it
 * through the maps that make its reactants. A map that reaches a structure by another route (A -> B -> D beside A -> D) is in none.
 */
function mapsComingRound(given: readonly SchemeMap[], scheme: readonly number[]): Set<number> {
  const { after } = stepsOf(given, scheme);
  const out = new Set<number>();
  for (const k of scheme) {
    const seen = new Set<number>();
    const left = [...after.get(k)!];
    while (left.length) {
      const l = left.pop()!;
      if (l === k) {
        out.add(k);
        break;
      }
      if (seen.has(l)) continue;
      seen.add(l);
      left.push(...after.get(l)!);
    }
  }
  return out;
}

/**
 * A scheme's maps in the order they are numbered: each next a map whose reactants no map left to walk makes - of several, the first in
 * the page's reading order; where none is (a ring), the first in that order whose reactants were met already, else one that shares a
 * structure with those walked, else the first.
 */
function walked(given: readonly SchemeMap[], scheme: readonly number[]): number[] {
  const { reactants, products, after } = stepsOf(given, scheme);
  const rank = new Map(inReadingOrder(scheme, (k) => given[k].at, ROW).map((k, i) => [k, i]));
  const first = (ks: number[]) => (ks.length ? ks.reduce((p, q) => (rank.get(q)! < rank.get(p)! ? q : p)) : null);
  const taken = new Set<number>();
  const met = new Set<number>();
  const out: number[] = [];
  while (out.length < scheme.length) {
    const left = scheme.filter((k) => !taken.has(k));
    const meets = (set: Set<number>) => [...set].some((id) => met.has(id));
    const next =
      first(left.filter((k) => [...after.get(k)!].every((l) => taken.has(l)))) ??
      first(left.filter((k) => meets(reactants.get(k)!))) ??
      first(left.filter((k) => meets(products.get(k)!))) ??
      first(left)!;
    taken.add(next);
    out.push(next);
    for (const id of [...reactants.get(next)!, ...products.get(next)!]) met.add(id);
  }
  return out;
}

/**
 * The schemes of maps on a page, and every map's numbers in its scheme (the rules above). `given`: the maps that stand - of the drawing as
 * it is, their arrows meaning a reaction (chem/atomMap `mapShows`) - shown or hidden, each with where it stands on the page.
 */
export function schemeNumbers(given: readonly SchemeMap[]): Schemes {
  const maps: MapNumbers[] = given.map(() => ({ before: [], after: [], file: { before: [], after: [] }, closing: [], ring: false, notNumbered: { before: [], after: [] }, scheme: 0 }));
  const schemes: Schemes["schemes"] = [];
  for (const scheme of schemesOf(given)) {
    const at = schemes.length;
    const walk = walked(given, scheme);
    const { own } = numbered(given, walk, maps);
    const rings = mapsComingRound(given, scheme);
    for (const k of scheme) {
      maps[k].scheme = at;
      maps[k].ring = rings.has(k);
    }
    schemes.push({ maps: walk, own });
  }
  return { maps, schemes };
}

/** One scheme numbered, its maps in the order walked: each map's numbers set in `out`, by its place. */
function numbered(given: readonly SchemeMap[], walk: readonly number[], out: MapNumbers[]): { own: number[] | null } {
  // (each atom of each side as the atom it is: a drawn atom by its id; a hydrogen made for a map by its structure's first copy met -
  //  tied to it where it is another copy - or none, where that tie is not resolved)
  const who = new Map<number, (string | null)[][]>();
  const firsts = new Map<string, { map: ArrowAtomMap; side: 0 | 1; piece: number[]; k: number }>();
  for (const k of walk) {
    const map = given[k].map;
    const sides: (string | null)[][] = [];
    who.set(k, sides);
    for (const s of [0, 1] as const) {
      const side = s ? map.product : map.reactant;
      const ids = new Array<string | null>(side.atoms.length).fill(null);
      sides.push(ids);
      for (const piece of piecesOf(side)) {
        const drawn = piece.map((i) => side.drawnFrom[i]).filter((id): id is number => id != null);
        for (const i of piece) if (side.drawnFrom[i] != null) ids[i] = `d${side.drawnFrom[i]}`;
        const made = piece.filter((i) => side.drawnFrom[i] == null);
        if (!made.length) continue;
        const key = [...drawn].sort((p, q) => p - q).join(",");
        const first = drawn.length ? firsts.get(key) : undefined;
        if (!first) {
          if (drawn.length) firsts.set(key, { map, side: s, piece, k });
          const count = new Map<number, number>();
          for (const i of made) {
            const on = drawnOn(side, i);
            if (on == null || !drawn.length) ids[i] = `x${k}:${s}:${i}`;
            else {
              const t = count.get(on) ?? 0;
              count.set(on, t + 1);
              ids[i] = `h${on}:${t}`;
            }
          }
          continue;
        }
        const tie = tied(first, { map, side: s, piece });
        const theirs = who.get(first.k)![first.side];
        for (const i of made) {
          const f = tie?.get(i);
          ids[i] = f == null ? null : theirs[f];
        }
      }
    }
  }
  const number = new Map<string, number>();
  const firstIn = new Map<string, number>();
  const none = new Set<string>();
  let next = 1;
  const of = (id: string | null) => (id == null || none.has(id) ? 0 : (number.get(id) ?? 0));
  // (a map's pairs carry numbers across it, either way, to atoms that have none: never one another atom on that side holds)
  const carried = (k: number) => {
    const map = given[k].map;
    const mapping = mappingOf(map);
    if (!mapping) return;
    const [r, p] = who.get(k)!;
    for (const back of [true, false]) {
      const to = back ? r : p;
      const held = new Map<number, string>();
      for (const id of to) if (of(id)) held.set(of(id), id!);
      mapping.forEach((i, j) => {
        if (!pairs(map, i, j)) return;
        const [from, into] = back ? [p[j], r[i]] : [r[i], p[j]];
        if (into == null || none.has(into) || number.has(into)) return;
        if (from == null || none.has(from)) {
          // (paired with an atom that has no number: none either)
          none.add(into);
          return;
        }
        const v = number.get(from);
        if (!v) return;
        const w = held.has(v) && held.get(v) !== into ? next++ : v;
        number.set(into, w);
        if (w !== v) firstIn.set(into, k);
        held.set(w, into);
      });
    }
  };
  // (a map's Before's atoms met for the first time numbered on: in its own order where it was renumbered, else as it holds them)
  const counted = (k: number, heavy: boolean) => {
    const map = given[k].map;
    // (a map that pairs nothing - none of its maps kept - numbers nothing)
    if (!mappingOf(map)) return;
    const n = map.reactant.atoms.length;
    const order = map.reactant.atoms.map((_, i) => i);
    if (map.complete && map.numbers?.length === n) order.sort((p, q) => map.numbers![p] - map.numbers![q] || p - q);
    const r = who.get(k)![0];
    for (const i of order) {
      const isHeavy = map.reactant.atoms[i].el !== "H" && map.reactant.drawnFrom[i] != null;
      const id = r[i];
      if (isHeavy !== heavy || id == null || none.has(id) || number.has(id)) continue;
      number.set(id, next++);
      firstIn.set(id, k);
    }
  };
  // (the heavy atoms of the whole scheme first, in the order they join; its hydrogens after them)
  for (const heavy of [true, false])
    for (const k of walk) {
      carried(k);
      counted(k, heavy);
      carried(k);
    }
  for (const k of walk) {
    const map = given[k].map;
    const mapping = mappingOf(map) ?? [];
    const [r, p] = who.get(k)!;
    const paired = new Set(map.complete ? map.reactant.atoms.map((_, i) => i) : mapping.filter((i, j) => pairs(map, i, j)));
    const o = out[k];
    o.before = r.map((id, i) => (paired.has(i) ? of(id) : 0));
    o.after = p.map((id, j) => (pairs(map, mapping[j] ?? -1, j) ? of(id) : 0));
    o.file.before = map.complete ? r.map(of) : [...o.before];
    o.file.after = p.map((_, j) => (pairs(map, mapping[j] ?? -1, j) ? o.file.before[mapping[j]] : 0));
    const closing = new Set<number>();
    mapping.forEach((i, j) => {
      // (a heavy atom only: hydrogens are not drawn, and a change among them alone is not said)
      if (pairs(map, i, j) && map.product.atoms[j].el !== "H" && of(p[j]) && of(r[i]) && of(p[j]) !== of(r[i])) closing.add(of(p[j]));
    });
    o.closing = [...closing].sort((x, y) => x - y);
    o.notNumbered = {
      before: map.reactant.atoms.flatMap((a, i) => (paired.has(i) && !of(r[i]) ? [a.el] : [])),
      after: map.product.atoms.flatMap((a, j) => (pairs(map, mapping[j] ?? -1, j) && !of(p[j]) ? [a.el] : [])),
    };
  }
  // (Meno's own order: of each map, the atoms it numbers first whose number no rule of IUPAC's decided - where every such map was renumbered)
  const numbering = new Set(firstIn.values());
  const renumbered = [...numbering].every((k) => {
    const m = given[k].map;
    return m.complete && m.numbers?.length === m.reactant.atoms.length && !!m.own;
  });
  if (!renumbered || !numbering.size) return { own: null };
  const own: number[] = [];
  for (const k of numbering) {
    const m = given[k].map;
    const r = who.get(k)![0];
    for (const i of m.own!) if (Number.isInteger(i) && i >= 0 && i < r.length && r[i] != null && firstIn.get(r[i]!) === k && of(r[i])) own.push(of(r[i]));
  }
  return { own: own.sort((x, y) => x - y) };
}

/** The schemes of maps, each its maps by their place in the order walked - no numbers: what decides whether they are numbered again. */
export function schemeWalks(given: readonly SchemeMap[]): number[][] {
  return schemesOf(given).map((scheme) => walked(given, scheme));
}

/** One map numbered alone, as a scheme of its own. */
export function aloneNumbers(map: ArrowAtomMap): MapNumbers {
  return schemeNumbers([{ map, at: { x: 0, y: 0 } }]).maps[0];
}
