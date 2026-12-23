/**
 * An arrow's atom map as a file or a copy's record holds it, set right where it is another arrow's (docs/ATOM-MAPPING.md, *A mapped
 * reaction copied*): a release's paste put a mapped arrow down with the map of the reaction it was copied from, on that reaction's atoms.
 * Opened so, the copy read as mapped, took the first one's numbers off with its own, and was written in 3D as the first. The numbers the
 * copy itself shows say which atom of it each of the map's is - of the atoms it pairs with none, which show no number, the page's order
 * says which to try (`pairedWith`): where one is found for every one, and the structures are the map's own in each label, charge, mass, bond
 * and configuration, the map is given the copy's atoms. Which structures are the arrow's, where the first and its copies lie close, is said by how they lie: a
 * paste moves a reaction as one (`placedAlike`); else by which are at the arrow's ends. Where neither says it, the map is left out, and
 * said, with the numbers it had put on the copy: a wrong map is worse than none, and *Atom map* makes the arrow's own.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import type { Arrow, ArrowAtomMap, Drawn, Model } from "../store/types";
import { atomSaid, mapRelinked, pageIndex, renumbered, signatureOf, signatureRead } from "../utils/drawnLink";
import { withoutMapsLeft } from "../utils/mapsCopied";
import { leftOut } from "../utils/readNotes";
import { mapAtoms, mapShows, mapStanding, reactionOf } from "./atomMap";
import { labelsDrawnOut } from "./identityOf";
import { aloneNumbers, schemeNumbers } from "./schemeNumbers";
import { molecules3dOf, pairsHeld } from "./structureMaps";

type Mapped = Arrow & { atomMap: ArrowAtomMap };
/** The structures an arrow takes on a side, each by its atoms, and the end of the arrow they are at. */
type Taken = { pieces: number[][]; end: { x: number; y: number } };
/** The number each drawn atom of a map shows, by its id. */
type Shown = ReadonlyMap<number, number>;

/** How much nearer an arrow's end one of two structures numbered alike has to be, to be the arrow's own: half a bond. */
const NEARER = NOMINAL_BOND_LENGTH / 2;
/** How near two structures alike lie on one another, so that which is nearer an arrow says nothing: as near as two are read as one compound's (reactionRoles). */
const ON_ONE = NOMINAL_BOND_LENGTH;
/** How exactly a copy lies as the first does, each from its own arrow: a paste moves them as one, and a file keeps their places to less than this. */
const PLACED = NOMINAL_BOND_LENGTH / 100;

const idsOf = (side: ArrowAtomMap["reactant"]) => side.drawnFrom.filter((id): id is number => id != null);

/**
 * A structure of a map as it was drawn: its atoms, each by its id and what it is (`atomSaid`), in the order the page held them; the plain
 * hydrogens drawn on them; and its bonds. A ring's star, and a label bound to a metal as a ring is, are among them: of the drawing, and no
 * atoms of the map (utils/drawnLink `signatureOf`).
 */
type Piece = { k: 0 | 1; atoms: { id: number; said: string }[]; hydrogens: { id: number; on: number }[]; bonds: { a: number; b: number; said: string; binds: number[] }[] };
const pieces = new WeakMap<ArrowAtomMap, Piece[]>();
/** A map's structures as they were drawn, by what it was made of (`drawnAs`) - by its own atoms and bonds where that is not to be read. */
function piecesOf(map: ArrowAtomMap): Piece[] {
  const known = pieces.get(map);
  if (known) return known;
  const sides = [map.reactant, map.product];
  const read = signatureRead(map.drawnAs) ?? {
    atoms: new Map(sides.flatMap((side) => side.atoms.flatMap((a, i) => (side.drawnFrom[i] == null ? [] : [[side.drawnFrom[i], atomSaid(a)] as const])))),
    bonds: sides.flatMap((side) => side.bonds.flatMap((b) => (side.drawnFrom[b.a1] == null || side.drawnFrom[b.a2] == null ? [] : [{ a: side.drawnFrom[b.a1]!, b: side.drawnFrom[b.a2]!, said: String(b.order), binds: [] }]))),
  };
  const near = new Map<number, Set<number>>();
  const join = (p: number, q: number) => near.set(p, (near.get(p) ?? new Set()).add(q));
  for (const { a, b, binds } of read.bonds) for (const p of [a, b]) for (const q of [a, b, ...binds]) if (p !== q) for (const [x, y] of [[p, q], [q, p]]) join(x, y);
  const left = new Set(read.atoms.keys());
  const out = ([0, 1] as const).flatMap((k) =>
    idsOf(sides[k]).flatMap((from): Piece[] => {
      if (!left.delete(from)) return [];
      const one = [from];
      for (const id of one) for (const next of near.get(id) ?? []) if (left.delete(next)) one.push(next);
      const has = new Set(one);
      const plain = new Map(one.flatMap((id) => (read.atoms.get(id) === PLAIN_H && near.get(id)?.size === 1 && read.atoms.get([...near.get(id)!][0]) !== PLAIN_H ? [[id, [...near.get(id)!][0]] as const] : [])));
      // (its own in the map's order, that of the page it was made on; then those the map does not name)
      const ordered = [...idsOf(sides[k]).filter((id) => has.has(id)), ...one.filter((id) => !idsOf(sides[k]).includes(id)).sort((p, q) => p - q)];
      return [{
        k,
        atoms: ordered.flatMap((id) => (plain.has(id) ? [] : [{ id, said: read.atoms.get(id)! }])),
        hydrogens: [...plain].map(([id, on]) => ({ id, on })),
        bonds: read.bonds.filter((b) => has.has(b.a) && !plain.has(b.a) && !plain.has(b.b)),
      }];
    }),
  );
  pieces.set(map, out);
  return out;
}
/** A hydrogen of no charge or mass, as `atomSaid` says it. */
const PLAIN_H = "H:0:";
/** The atoms drawn that a side of a map is of, its stars and the labels bound as a ring is among them. */
const drawnOf = (map: ArrowAtomMap, k: 0 | 1): number[] => piecesOf(map).flatMap((p) => (p.k === k ? [...p.atoms.map((a) => a.id), ...p.hydrogens.map((h) => h.id)] : []));
/** The number a map shows on each of its drawn atoms, by id: none on one it does not pair, nor on a hydrogen. */
const shownOf = (map: ArrowAtomMap, { before, after }: { before: readonly number[]; after: readonly number[] }): Shown =>
  new Map([map.reactant, map.product].flatMap((side, k) => side.drawnFrom.flatMap((id, i) => { const n = (k ? after : before)[i]; return id != null && n && side.atoms[i].el !== "H" ? [[id, n] as const] : []; })));

/**
 * Each atom of a map's structure to the one of a drawn structure (`ids`) that is its copy: the one that shows its number; of those that
 * show none - a leaving group's, which the map does not pair - the one that stands where it stood in the order of the page, which a paste
 * keeps. That order says only which to try: none where one atom is not what the map's is or shows another number, or where one bond is not
 * the map's.
 */
function pairedWith(piece: Piece, n: Shown, ids: readonly number[], model: Model): Map<number, number> | null {
  const { byId, bondsOf } = pageIndex(model);
  if (ids.length !== piece.atoms.length) return null;
  const place = placesIn(model);
  const its = new Set(n.values());
  const left = new Map<string, number[]>();
  for (const id of [...ids].sort((p, q) => place.get(p)! - place.get(q)!)) {
    const a = byId.get(id)!;
    // (a number that is none of the map's: the step before or after gives it to an atom this one does not pair)
    const key = `${its.has(a.map ?? 0) ? a.map : 0} ${atomSaid(a)}`;
    left.set(key, [...(left.get(key) ?? []), id]);
  }
  const to = new Map<number, number>();
  for (const { id, said } of piece.atoms) {
    const found = left.get(`${n.get(id) ?? 0} ${said}`)?.shift();
    if (found == null) return null;
    to.set(id, found);
  }
  const has = new Set(ids);
  const text = (a: number, b: number, order: string, binds: readonly number[]) => `${Math.min(a, b)}-${Math.max(a, b)}:${order}:${[...binds].sort((p, q) => p - q).join(" ")}`;
  const bonds = piece.bonds.map((b) => text(to.get(b.a)!, to.get(b.b)!, b.said, b.binds.map((id) => to.get(id) ?? -1))).sort();
  const drawn = ids.flatMap((id) => (bondsOf.get(id) ?? []).flatMap((b) => (b.a === id && has.has(b.b) && !b.hydrogen ? [text(b.a, b.b, String(b.order), b.endpoints ?? [])] : []))).sort();
  if (bonds.join() !== drawn.join()) return null;
  for (const { id, on } of piece.hydrogens) {
    const found = (bondsOf.get(to.get(on)!) ?? []).map((b) => (b.a === to.get(on) ? b.b : b.a)).find((h) => plainH(h, model) && ![...to.values()].includes(h));
    if (found == null) return null;
    to.set(id, found);
  }
  return to;
}
const places = new WeakMap<Model, Map<number, number>>();
function placesIn(model: Model): Map<number, number> {
  if (!places.has(model)) places.set(model, new Map(model.atoms.map((a, i) => [a.id, i])));
  return places.get(model)!;
}
/** A plain hydrogen drawn on another atom: folded in with it, drawn or not the structure is the same. */
function plainH(id: number, model: Model): boolean {
  const { byId, bondsOf } = pageIndex(model);
  const bonds = bondsOf.get(id) ?? [];
  return atomSaid(byId.get(id)!) === PLAIN_H && bonds.length === 1 && byId.get(bonds[0].a === id ? bonds[0].b : bonds[0].a)?.el !== "H";
}

/** `drawn` with each arrow's atom map of that arrow's own structures: another's given its own, or left out and said (`leftOut`) with the numbers and reacting centres it showed. */
export function mapsOfOwnArrows(drawn: Drawn): Drawn {
  const mapped = (drawn.arrows ?? []).filter((a): a is Mapped => !!a.atomMap);
  if (!mapped.length) return drawn;
  const model: Model = { atoms: drawn.atoms, bonds: drawn.bonds };
  const pluses = drawn.pluses ?? [];
  // (the arrows whose maps are of the same atoms: a copy's and the one it was copied from)
  const named = (a: Mapped) => JSON.stringify([idsOf(a.atomMap.reactant), idsOf(a.atomMap.product)]);
  const names = new Map(mapped.map((a) => [a.id, named(a)]));
  const alike = new Map<string, Mapped[]>();
  for (const a of mapped) alike.set(names.get(a.id)!, [...(alike.get(names.get(a.id)!) ?? []), a]);
  // (the numbers each showed where it was copied from: its scheme's - with those that the step before or after gives an atom this one does
  //  not pair, and without - or, one step of it copied, its own)
  let along: { by: Map<string, Shown>; all: Shown } | null = null;
  const known = new Map<number, Shown[]>();
  const shownBy = (a: Mapped): Shown[] => {
    if (!along) {
      const maps = schemeNumbers([...alike.values()].map(([b]) => ({ map: b.atomMap, at: { x: b.x, y: b.y } }))).maps;
      const by = new Map([...alike].map(([name, [b]], k) => [name, shownOf(b.atomMap, maps[k])]));
      along = { by, all: new Map([...by.values()].flatMap((n) => [...n])) };
    }
    if (!known.has(a.id)) {
      const [own, all] = [along.by.get(names.get(a.id)!)!, along.all];
      const drawn = [...drawnOf(a.atomMap, 0), ...drawnOf(a.atomMap, 1)];
      const both = new Map(drawn.flatMap((id) => { const n = own.get(id) ?? all.get(id); return n ? [[id, n] as const] : []; }));
      known.set(a.id, [both, own, shownOf(a.atomMap, aloneNumbers(a.atomMap))]);
    }
    return known.get(a.id)!;
  };
  const settled = new Map<number, ArrowAtomMap | null>();
  // (the structures of copies settled below, by their side of the arrow: each has its arrow, and no other takes it)
  const taken = [new Set<number>(), new Set<number>()] as const;
  const reads = new Map<number, [Taken, Taken]>();
  const takenBy = (a: Mapped): [Taken, Taken] => {
    const { reactants, products } = reactionOf(model, a, pluses);
    const { from, to } = arrowEnds(a);
    // (each by its bonds: two lying within a bond of one another are read as one compound's, and here may be a structure and its copy)
    const pieces = (side: number[][], k: 0 | 1) => side.flatMap((ids) => bonded(ids, model)).filter((ids) => settled.get(a.id) || !ids.some((id) => taken[k].has(id)));
    return [{ pieces: pieces(reactants, 0), end: from }, { pieces: pieces(products, 1), end: to }];
  };
  const readBy = (a: Mapped): [Taken, Taken] => {
    if (!reads.has(a.id)) reads.set(a.id, takenBy(a));
    return reads.get(a.id)!;
  };
  const page = structuresOn(model);
  // (a map of another page's atoms, their ids other atoms' here, is no map of what they are. It is one where it no longer fits, and most of its
  //  atoms are here another element or show another number than it says; or where each of its structures lies on one its arrow takes, and
  //  those are the map's in every atom and number, under other ids)
  const { byId } = pageIndex(model);
  const ofOther = (a: Mapped) => {
    const its = piecesOf(a.atomMap).flatMap((p) => p.atoms.filter((x) => byId.has(x.id)));
    const is = (n: Shown) => its.filter(({ id, said }) => { const x = byId.get(id)!; return atomSaid(x) === said && (!x.map || x.map === n.get(id)); }).length;
    if (shownBy(a).every((n) => is(n) * 2 < its.length)) return true;
    const read = takenBy(a);
    const own = shownBy(a).reduce<ArrowAtomMap | null>((found, n) => found ?? asCopied(a.atomMap, n, read, new Set(), model), null);
    const under = own ? piecesOf(own).map((p) => new Set(p.atoms.map((x) => x.id))) : [];
    return !!own && piecesOf(a.atomMap).every((p) => under.some((ids) => p.atoms.some((x) => ids.has(x.id)))) && its.filter((x) => under.some((ids) => ids.has(x.id))).length * 2 > its.length;
  };
  const elsewhere = new Set([...alike.values()].flatMap((same) => (mapStanding(same[0], model) === "changed" && same.some(ofOther) ? same.map((a) => a.id) : [])));
  const here = (a: Mapped) => !elsewhere.has(a.id) && [a.atomMap.reactant, a.atomMap.product].every((side) => idsOf(side).some((id) => byId.has(id)));
  const all = new Set(mapped.flatMap((a) => (here(a) ? [...drawnOf(a.atomMap, 0), ...drawnOf(a.atomMap, 1)] : [])));
  const loose = page.filter((s) => !s.ids.some((id) => all.has(id)));
  const lead = new Map(mapped.map((a) => [a.id, elsewhere.has(a.id) ? -Infinity : leadAtEnds(a, model)]));
  const stands = new Set(mapped.flatMap((a) => (lead.get(a.id)! > NEARER ? [a.id] : [])));
  const marks = numbersPlaced(loose, model);
  for (const same of alike.values()) if (same.length > 1) for (const [id, own] of placedAlike(same, shownBy, marks, elsewhere.has(same[0].id) ? new Set() : all, stands, takenBy, model)) settled.set(id, own);
  notTwice(mapped, settled);
  for (const a of mapped) {
    const own = settled.get(a.id);
    if (own && own !== a.atomMap) for (const k of [0, 1] as const) for (const id of drawnOf(own, k)) taken[k].add(id);
  }
  // (whether one that may be its copy - of the same atoms, or numbered, a copy changed since - lies on a structure, but for `but`, of no map as
  //  saved and no other arrow: which of the two is an arrow's, its ends do not say)
  const lyingOn = (part: Placed, k: 0 | 1, but?: ReadonlySet<number>) => loose.filter((s) => (s.elements === part.elements || s.numbered) && !s.ids.some((id) => but?.has(id) || taken[k].has(id)) && gapOf(part, s) < ON_ONE);
  const under = (part: Placed, k: 0 | 1, but?: ReadonlySet<number>) => lyingOn(part, k, but).length > 0;
  // (whether an arrow with this map may have been deleted: more on the page that may be a copy of one of its structures than there are arrows)
  const counted = new Map<string, number>();
  for (const s of page) if (s.numbered) counted.set(s.elements, (counted.get(s.elements) ?? 0) + 1);
  const wanted = new Map<string, number>();
  const pieceIn = new Map<string, { elements: string; arrows: number }>();
  for (const same of alike.values()) for (const p of piecesOf(same[0].atomMap)) {
    const name = p.atoms.map((x) => x.id).sort((x, y) => x - y).join();
    pieceIn.set(name, { elements: saidOf([...p.atoms, ...p.hydrogens.map(() => ({ said: PLAIN_H }))]), arrows: Math.max(same.length, pieceIn.get(name)?.arrows ?? 0) });
  }
  for (const { elements, arrows } of pieceIn.values()) wanted.set(elements, (wanted.get(elements) ?? 0) + arrows);
  const odd = [...counted].reduce((n, [elements, k]) => (wanted.has(elements) ? n : n + k), 0);
  const arrowsGone = (same: readonly Mapped[]) => piecesOf(same[0].atomMap).some((p) => { const e = saidOf([...p.atoms, ...p.hydrogens.map(() => ({ said: PLAIN_H }))]); return (counted.get(e) ?? 0) + odd > wanted.get(e)!; });
  // (led to its structures by how they lie, while others like them, no arrow's, lie on those and nearer its ends: a copy's arrow between
  //  the first's and its own, the first's arrow deleted, says no more which it is of)
  for (const a of mapped) {
    const own = settled.get(a.id);
    if (!own || !arrowsGone(alike.get(names.get(a.id)!)!)) continue;
    const { from, to } = arrowEnds(a);
    const nearer = mapParts(own, model).reduce((sum, part) => {
      const end = part.k ? to : from;
      const lying = lyingOn(part, part.k).map((s) => reach(s.ids, end, model));
      return lying.length ? sum + reach(part.ids, end, model) - Math.min(...lying) : sum;
    }, 0);
    if (nearer > PLACED) settled.set(a.id, null);
  }
  // (one alone with its map, that map's structures at its ends, and nothing on one of them - or it that much nearer: as most are)
  for (const [first, more] of alike.values())
    if (!more && stands.has(first.id) && (!loose.length || (lead.get(first.id)! > ON_ONE && !arrowsGone([first])) || mapParts(first.atomMap, model).some((part) => !under(part, part.k)))) settled.set(first.id, first.atomMap);
  // (nor is one in doubt that lies by a structure and its copy, each in a map of its own: a copy's arrow with the first's map leaves the
  //  copy in none, and here the copy was mapped anew)
  const inMaps = ([0, 1] as const).map((k) => mapped.flatMap((a) => drawnOf(a.atomMap, k)));
  const times = inMaps.map((ids) => ids.reduce((n, id) => n.set(id, (n.get(id) ?? 0) + 1), new Map<number, number>()));
  const eachMapped = (a: Mapped) =>
    !loose.some((s) => s.numbered || mapParts(a.atomMap, model).some((part) => part.elements === s.elements)) &&
    readBy(a).every((side, k) => {
      const own = new Set(drawnOf(a.atomMap, k as 0 | 1));
      return [...own].every((id) => times[k].get(id) === 1) && side.pieces.some((ids) => ids.some((id) => own.has(id))) && side.pieces.every((ids) => ids.every((id) => times[k].has(id)));
    });
  for (const [first, more] of alike.values()) if (!more && !elsewhere.has(first.id) && !settled.has(first.id) && eachMapped(first)) settled.set(first.id, first.atomMap);
  const left = mapped.filter((a) => !settled.has(a.id));
  const twins = (a: Mapped) => alike.get(names.get(a.id)!)!.some((b) => b !== a && (settled.get(b.id) === b.atomMap || (stands.has(b.id) && !settled.has(b.id))));
  const holds = new Map(left.map((a) => [a.id, !elsewhere.has(a.id) && holdsOwn(a, readBy(a), model, twins(a), under)]));
  const held = new Set(mapped.flatMap((a) => (holds.get(a.id) || settled.get(a.id) === a.atomMap ? [names.get(a.id)!] : [])));
  for (const a of left) {
    // (one with no structure at either end is its arrow's still, moved away from them - unless they are another's that has the same map: copied alone)
    if (holds.get(a.id) ?? !held.has(names.get(a.id)!)) {
      settled.set(a.id, a.atomMap);
      continue;
    }
    const same = alike.get(names.get(a.id)!)!;
    const sides = ([0, 1] as const).map((k) => drawnOf(a.atomMap, k));
    const takesOne = here(a) && readBy(a).some((s, k) => s.pieces.flat().some((id) => sides[k].includes(id)));
    const changed = mapStanding(a, model) === "changed";
    const parts = elsewhere.has(a.id) ? [] : mapParts(a.atomMap, model);
    if (takesOne && parts.every((part) => under(part, part.k))) {
      // (one that may be the first's, changed since, is no map of anything as drawn: it says so as it is)
      settled.set(a.id, changed && same[0] === a ? a.atomMap : null);
      continue;
    }
    // (the map's own structures are the nearest: as it was. One of them and one of a copy's: in doubt. A copy's, where this may be the first's
    //  arrow - it takes a structure of the first's too, and is the first drawn of several, or the first's are changed since - or where another
    //  lies on that copy: in doubt)
    const its = shownBy(a).reduce<ArrowAtomMap | null>((found, n) => found ?? asCopied(a.atomMap, n, readBy(a), all, model), null);
    const stay = its && (elsewhere.has(a.id) ? "none" : atomsStaying(a.atomMap, its, model));
    const maybeFirst = same[0] === a && takesOne && (same.length > 1 || changed);
    const clear = () => mapParts(its!, model).every((part) => !under(part, part.k, new Set(part.ids)) && !(here(a) && parts.some((q) => gapOf(part, q) < ON_ONE)));
    settled.set(a.id, stay === "all" ? (twins(a) ? null : a.atomMap) : stay === "none" && !maybeFirst && clear() ? its : null);
  }
  notTwice(mapped, settled);
  // (one map on one reaction's atoms kept by two arrows: right where each takes just those - two arrows drawn between them - else the first drawn's)
  for (const same of alike.values()) {
    const keep = same.filter((a) => settled.get(a.id) === a.atomMap);
    if (keep.length < 2) continue;
    const just = (a: Mapped) => readBy(a).every((x, k) => x.pieces.flat().every((id) => drawnOf(a.atomMap, k as 0 | 1).includes(id)));
    for (const a of keep.slice(1)) if (!just(a)) settled.set(a.id, null);
  }
  const moved = mapped.filter((a) => settled.get(a.id) !== a.atomMap);
  if (!moved.length) return drawn;
  const out = { atoms: new Set<number>(), arrows: new Map<number, ArrowAtomMap | null>() };
  for (const a of moved) {
    const own = settled.get(a.id) ?? null;
    out.arrows.set(a.id, own && pairsHeld(own, (drawn.molecules3d ?? []).map((m, id) => ({ ...m, id })), model));
    if (own) continue;
    leftOut("copiedMap");
    // (its numbers go with it, where every one on the copy is one it gives there - a file's or a hand's among them, none does)
    const sides = readBy(a);
    for (const k of [0, 1] as const) for (const ids of sides[k].pieces) if (shownBy(a).some((n) => givenBy(a.atomMap, n, k, ids, model))) for (const id of ids) out.atoms.add(id);
    // (and off a copy of its structures that lies too far from its arrow to be taken, every atom under the number it gives)
    for (const s of loose) if (s.numbered && shownBy(a).some((n) => piecesOf(a.atomMap).some((p) => pairedWith(p, n, s.ids, model)))) for (const id of s.ids) out.atoms.add(id);
  }
  const arrows = drawn.arrows!.map((a): Arrow => {
    if (!out.arrows.has(a.id)) return a;
    const { atomMap: _map, ...rest } = a;
    const own = out.arrows.get(a.id);
    return (own ? { ...rest, atomMap: own } : rest) as Arrow;
  });
  // (and what it showed on the atoms it named: off them, but where a map that stays holds them)
  for (const a of moved) if (a.atomMap.shown && mapShows(mapStanding(a, model))) for (const id of mapAtoms(a.atomMap)) out.atoms.add(id);
  const stay = arrows.flatMap((a) => (a.atomMap ? [{ map: a.atomMap }] : []));
  for (const { map } of stay) for (const id of mapAtoms(map)) out.atoms.delete(id);
  const solids = (drawn.molecules3d ?? []).map((m, id) => ({ ...m, id }));
  const kept3d = molecules3dOf(stay, solids, model);
  return withoutMapsLeft({
    ...drawn,
    arrows,
    mapsLeft: {
      arrows: new Set(),
      atoms: out.atoms,
      centres: new Map(model.bonds.flatMap((b) => (b.reactingCentre && out.atoms.has(b.a) && out.atoms.has(b.b) ? [[b.id, undefined] as const] : []))),
      molecules3d: new Set(solids.flatMap((m) => (!kept3d.has(m.id) && m.drawnFrom?.some((id) => id != null && out.atoms.has(id)) ? [m.id] : []))),
    },
  });
}

/** How much nearer the ends of an arrow the atoms of its map are, each on its side, than any other: at the end where that is least. */
function leadAtEnds(arrow: Mapped, model: Model): number {
  const reactant = new Set(drawnOf(arrow.atomMap, 0));
  const product = new Set(drawnOf(arrow.atomMap, 1));
  const { from, to } = arrowEnds(arrow);
  const nearest = (end: { x: number; y: number }, side: ReadonlySet<number>) => {
    let mine = Infinity;
    let others = Infinity;
    for (const a of model.atoms) {
      const d = Math.hypot(a.x - end.x, a.y - end.y);
      if (side.has(a.id)) mine = Math.min(mine, d);
      else if (!plainH(a.id, model)) others = Math.min(others, d);
    }
    return mine === Infinity ? -Infinity : others - mine;
  };
  return Math.min(nearest(from, reactant), nearest(to, product));
}

/**
 * Of the drawn atoms a map holds, whether all, some or none are under `own`, the same map on a copy, the atoms they were. None where a side of
 * it is not on the page: a map of another page's atoms, their ids other atoms' here.
 */
function atomsStaying(map: ArrowAtomMap, own: ArrowAtomMap, model: Model): "all" | "some" | "none" {
  const { byId } = pageIndex(model);
  const sides = [map.reactant, map.product].map((side, k) => side.drawnFrom.flatMap((id, i) => (id == null ? [] : [{ here: byId.has(id), stays: (k ? own.product : own.reactant).drawnFrom[i] === id }])));
  if (sides.some((s) => s.every((a) => !a.here))) return "none";
  const is = sides.flat().map((a) => a.stays);
  return is.every(Boolean) ? "all" : is.some(Boolean) ? "some" : "none";
}

/** Each atom's next ones in its structure: those it is bonded to, and of a haptic bond the metal, its star and what it binds. A hydrogen bond makes no one structure of two. */
const nexts = new WeakMap<Model, Map<number, Set<number>>>();
function nextTo(model: Model): Map<number, Set<number>> {
  const known = nexts.get(model);
  if (known) return known;
  const next = new Map(model.atoms.map((a) => [a.id, new Set<number>()]));
  for (const { a, b, endpoints, hydrogen } of model.bonds)
    if (!hydrogen) for (const [p, q] of [[a, b], ...(endpoints ?? []).map((e) => [b, e])]) {
      next.get(p)?.add(q);
      next.get(q)?.add(p);
    }
  nexts.set(model, next);
  return next;
}

/** The atoms of the structures `ids` are of. */
function wholeOf(ids: Iterable<number>, model: Model): Set<number> {
  const next = nextTo(model);
  const whole = new Set(ids);
  for (const id of whole) for (const to of next.get(id) ?? []) whole.add(to);
  return whole;
}

/** Drawn atoms by the structures they are of: those bonded to one another, a haptic bond's atoms with its star - but the plain hydrogens drawn on them, which are none of what a structure is known by. */
function bonded(all: readonly number[], model: Model): number[][] {
  const next = nextTo(model);
  const ids = all.filter((id) => !plainH(id, model));
  const left = new Set(ids);
  return ids.flatMap((from) => {
    if (!left.delete(from)) return [];
    const one = [from];
    for (const id of one) for (const to of next.get(id) ?? []) if (left.delete(to)) one.push(to);
    return [one];
  });
}

/** A structure as it is drawn: its atoms, the box round them, what they are, and whether any shows a map's number. */
type Placed = { ids: number[]; min: { x: number; y: number }; max: { x: number; y: number }; elements: string; numbered: boolean };
function placed(ids: number[], model: Model): Placed {
  const at = ids.map((id) => pageIndex(model).byId.get(id)!);
  const [xs, ys] = [at.map((a) => a.x), at.map((a) => a.y)];
  return { ids, min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) }, elements: elementsOf(at), numbered: at.some((a) => a.map) };
}
/** How near an arrow's end a structure comes. */
function reach(ids: readonly number[], end: { x: number; y: number }, model: Model): number {
  const { byId } = pageIndex(model);
  return Math.min(...ids.map((id) => Math.hypot(byId.get(id)!.x - end.x, byId.get(id)!.y - end.y)));
}
const gapOf = (p: Placed, q: Placed) => Math.hypot(Math.max(0, p.min.x - q.max.x, q.min.x - p.max.x), Math.max(0, p.min.y - q.max.y, q.min.y - p.max.y));
const structuresOn = (model: Model): Placed[] => bonded(model.atoms.map((a) => a.id), model).map((ids) => placed(ids, model));
/** Structures by the numbers their atoms show, and where each atom so numbered is. */
type Mark = { ids: number[]; at: { x: number; y: number } };
type Marks = { of: (n: number) => readonly Mark[]; at: (n: number, p: { x: number; y: number }) => readonly Mark[] };
function numbersPlaced(those: readonly Placed[], model: Model): Marks {
  const { byId } = pageIndex(model);
  const [of, at] = [new Map<number, Mark[]>(), new Map<string, Mark[]>()];
  const cell = (n: number, x: number, y: number) => `${n} ${Math.floor(x / NOMINAL_BOND_LENGTH)} ${Math.floor(y / NOMINAL_BOND_LENGTH)}`;
  for (const { ids } of those)
    for (const id of ids) {
      const a = byId.get(id)!;
      if (!a.map) continue;
      const mark = { ids, at: a };
      for (const [map, key] of [[of, a.map], [at, cell(a.map, a.x, a.y)]] as [Map<number | string, Mark[]>, number | string][]) map.has(key) ? map.get(key)!.push(mark) : map.set(key, [mark]);
    }
  return {
    of: (n) => of.get(n) ?? [],
    at: (n, p) => [...new Set([-PLACED, PLACED].flatMap((dx) => [-PLACED, PLACED].map((dy) => cell(n, p.x + dx, p.y + dy))))].flatMap((key) => at.get(key) ?? []),
  };
}
/** The structures a map holds that are on the page, each with its side. */
const mapParts = (map: ArrowAtomMap, model: Model): (Placed & { k: 0 | 1 })[] =>
  ([0, 1] as const).flatMap((k) => bonded(drawnOf(map, k).filter((id) => pageIndex(model).byId.has(id)), model).map((ids) => ({ ...placed(ids, model), k })));

/**
 * The maps of several arrows that hold one map - a reaction's and its copies' - by how each lies by its structures: a paste moves a
 * reaction as one, so that each arrow's own lie from it just as the first's do from the first. For each structure of the map, those of the
 * page numbered as it is (`copyOf`), and the one way from an arrow to its own, on its side of the arrow, that leads every arrow of them to one: more ways than one, or
 * none - one of them moved since, or changed, or an arrow deleted from among copies set evenly - say nothing. An arrow so led to the map's
 * own is the first's, one led to a copy's at each is that copy's, and the others are not settled here. Two arrows led to one structure, or
 * one to two: the first drawn keeps the map's own, the others' maps are left out. A structure of the map that shows no number, none of its
 * atoms being mapped, leads to nothing: where the rest are found, it is the one the arrow takes (`unnumbered`).
 */
function placedAlike(same: Mapped[], shownBy: (a: Mapped) => Shown[], marks: Marks, all: ReadonlySet<number>, stands: ReadonlySet<number>, takenBy: (a: Mapped) => [Taken, Taken], model: Model): Map<number, ArrowAtomMap | null> {
  const { byId } = pageIndex(model);
  const [first] = same;
  const map = first.atomMap;
  const near = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y) < PLACED;
  type Led = { parts: number; to: Map<number, Map<number, number>>; doubted: Set<number> };
  const led = shownBy(first).map((n, v): Led & { of: number } => {
    const out: Led = { parts: 0, to: new Map(same.map((a) => [a.id, new Map<number, number>()])), doubted: new Set() };
    const parts = piecesOf(map).filter((p) => p.atoms.some((x) => n.has(x.id)));
    for (const piece of parts) {
      const { k, atoms } = piece;
      // (the map's own by its atoms, whatever is changed of it; where it lies, by the first of them that is there and shows its number)
      const marked = atoms.filter((x) => n.has(x.id));
      const mark = marked.find((x) => byId.has(x.id)) ?? marked[0];
      const itself = byId.has(mark.id) && all.has(mark.id) ? { of: new Map([...atoms, ...piece.hydrogens].map((x) => [x.id, x.id])), at: byId.get(mark.id)! } : null;
      // (by the numbers each arrow's own map gives: those of the first may have been changed since it was copied)
      const numbers = new Map(same.map((a) => {
        const by = shownBy(a)[v];
        return [a.id, { by, mark: by.get(mark.id) ?? 0 }];
      }));
      const lies = (a: Mapped, way: { x: number; y: number }) => {
        const at = { x: a.x + way.x, y: a.y + way.y };
        return { own: !!itself && near(itself.at, at), copies: marks.at(numbers.get(a.id)!.mark, at).filter((m) => near(m.at, at)) };
      };
      /** The structures so led to that are the map's: its atoms' ids, each with the one there. */
      const from = (a: Mapped, way: { x: number; y: number }): Map<number, number>[] => {
        const { by } = numbers.get(a.id)!;
        const { own, copies } = lies(a, way);
        const those = copies.flatMap(({ ids }) => pairedWith(piece, by, ids, model) ?? []);
        return own ? [itself!.of, ...those] : those;
      };
      /** Of the structures each arrow is so led to, those drawn alike in more than half of their atoms, only put elsewhere: a paste turns none about. None where one arrow has none. */
      const drawnAlike = (way: { x: number; y: number }): Map<number, Map<number, number>[]> | null => {
        const [ref, ...rest] = same.map((a) => from(a, way));
        const alike = (p: Map<number, number>, q: Map<number, number>) => {
          const [at, to] = [byId.get(p.get(mark.id)!), byId.get(q.get(mark.id)!)];
          const both = [...p].flatMap(([id, found]) => { const [x, y] = [byId.get(found), byId.get(q.get(id)!)]; return x && y ? [[x, y]] : []; });
          return !at || !to || both.filter(([x, y]) => near({ x: x.x - at.x, y: x.y - at.y }, { x: y.x - to.x, y: y.y - to.y })).length * 2 > both.length;
        };
        for (const p of ref) {
          const those = rest.map((of) => of.filter((q) => alike(p, q)));
          if (those.every((of) => of.length)) return new Map(same.map((a, i) => [a.id, i ? those[i - 1] : ref.filter((q) => alike(p, q))]));
        }
        return null;
      };
      const ways: { x: number; y: number }[] = [];
      for (const { at } of [...(itself ? [itself] : []), ...marks.of(numbers.get(first.id)!.mark)]) {
        if (ways.length > 1) break;
        const way = { x: at.x - first.x, y: at.y - first.y };
        const along = way.x * Math.cos(first.angle) + way.y * Math.sin(first.angle);
        if (k ? along <= 0 : along >= 0) continue;
        // (nor one that leads an arrow with the map's own at its ends to others: a starting material and a product may be one skeleton, numbered alike)
        const led = same.every((a) => { const l = lies(a, way); return l.own || (l.copies.length && !(itself && stands.has(a.id))); });
        if (led && !ways.some((w) => near(w, way)) && drawnAlike(way)) ways.push(way);
      }
      if (ways.length !== 1) continue;
      out.parts++;
      const drawn = drawnAlike(ways[0])!;
      for (const a of same) {
        const its = drawn.get(a.id)!;
        if (its.length > 1 || same.some((b) => b !== a && near(a, b))) out.doubted.add(a.id);
        const mine = its.find((of) => [...of].every(([id, found]) => id === found)) ?? its[0];
        for (const [id, found] of mine) out.to.get(a.id)!.set(id, found);
      }
    }
    return { ...out, of: parts.length };
  });
  const best = led.reduce((p, q) => (q.parts > p.parts ? q : p));
  if (!best.parts) return new Map();
  return new Map(
    same.flatMap((a): [number, ArrowAtomMap | null][] => {
      const to = best.to.get(a.id)!;
      const stays = [...to].map(([id, found]) => id === found);
      const doubted = best.doubted.has(a.id);
      if (stays.every(Boolean)) return [[a.id, doubted && a !== first ? null : a.atomMap]];
      if (doubted || stays.some(Boolean)) return [[a.id, null]];
      if (best.parts !== best.of) return [];
      const rest = unnumbered(a.atomMap, shownBy(a)[led.indexOf(best)], takenBy(a), all, model);
      return [[a.id, rest && relinkedTo(a.atomMap, new Map([...to, ...rest]), model)]];
    }),
  );
}
const elementsOf = (atoms: readonly { el: string }[]) => atoms.map((a) => a.el).sort().join(" ");
const saidOf = (atoms: readonly { said: string }[]) => elementsOf(atoms.map(({ said }) => ({ el: said.replace(/:-?\d+:\d*$/, "") })));

/**
 * Whether a map is of its arrow's own structures: of one, at least, that the arrow takes on that side. Of those it holds some may be
 * gone, or not its own now - a map kept from before a scheme's arrows took each its own step - and it is its arrow's still. But a copy
 * may lie by the first, its arrow taking structures of both; so it is another's where
 * - on both sides the arrow takes, or has lying on the map's structure (`under`), what may be that one's copy: of the same atoms, or numbered;
 *   or it takes one on a side, and passes by the map's there. With none on one side the arrow is the first's, as a copy's has its own there;
 * - another arrow with the same map stands between its structures (`twins`), and this one takes something else as well, or nothing on a side;
 * - nothing of one side is on the page while the structure the arrow takes there is numbered: a map of another page, its atoms' ids some
 *   other atoms' here.
 * Null where the arrow takes none on either side, and something of the map is on the page.
 */
function holdsOwn(arrow: Mapped, read: [Taken, Taken], model: Model, twins: boolean, under: (part: Placed, k: 0 | 1) => boolean): boolean | null {
  const { byId } = pageIndex(model);
  const sides = ([0, 1] as const).map((k) => ({ named: new Set(drawnOf(arrow.atomMap, k)), pieces: read[k].pieces, taken: read[k].pieces.flat() }));
  if (sides.every((s) => !s.taken.length)) return sides.some((s) => [...s.named].some((id) => byId.has(id))) ? null : false;
  if (sides.some((s) => ![...s.named].some((id) => byId.has(id)) && s.taken.some((id) => byId.get(id)?.map))) return false;
  if (!sides.some((s) => s.taken.some((id) => s.named.has(id)))) return false;
  if (sides.every((s) => s.taken.length && s.taken.every((id) => s.named.has(id)))) return true;
  if (twins) return false;
  const elements = (ids: readonly number[]) => elementsOf(ids.map((id) => byId.get(id)!));
  const copies = sides.map((s, k) => {
    const those = piecesOf(arrow.atomMap).flatMap((p) => (p.k === k ? [saidOf(p.atoms)] : []));
    return s.pieces.filter((ids) => !ids.some((id) => s.named.has(id)) && (those.includes(elements(ids)) || ids.some((id) => byId.get(id)!.map)));
  });
  if (!copies.flat().length) return true;
  if (sides.some((s) => s.taken.length && [...s.named].some((id) => byId.has(id)) && !s.taken.some((id) => s.named.has(id)))) return false;
  // (one of the map's structures with no copy by it: the arrow is at that one, and a copy's arrow has its own)
  return sides.some((s, k) => s.pieces.some((ids) => ids.every((id) => s.named.has(id)) && !copies[k].length && !under(placed(ids, model), k as 0 | 1)));
}

/**
 * The structures of a map that show no number - a leaving group, a salt formed, none of whose atoms is mapped - on what its arrow takes: each
 * atom to its copy. Taken so only beside others of the map that are found by theirs, and only where one structure alone can be meant: one the
 * arrow takes on that side, of no map, showing no number, and the map's in every atom and bond. Null where it is not so of each.
 */
function unnumbered(map: ArrowAtomMap, n: Shown, sides: [Taken, Taken], all: ReadonlySet<number>, model: Model): Map<number, number> | null {
  const to = new Map<number, number>();
  const used = new Set<number>();
  for (const piece of piecesOf(map)) {
    if (piece.atoms.some((a) => n.has(a.id))) continue;
    const those = sides[piece.k].pieces.flatMap((ids) => (ids.some((id) => all.has(id)) ? [] : (pairedWith(piece, n, ids, model) ?? [])));
    if (those.length !== 1 || [...those[0].values()].some((id) => used.has(id))) return null;
    for (const [id, found] of those[0]) {
      to.set(id, found);
      used.add(found);
    }
  }
  return to;
}

/** Two arrows given one structure on a side by what they take: neither's map is known to be its own there, and both are left out. */
function notTwice(mapped: readonly Mapped[], settled: Map<number, ArrowAtomMap | null>): void {
  const moved = mapped.filter((a) => settled.get(a.id) && settled.get(a.id) !== a.atomMap);
  const own = (a: Mapped, k: 0 | 1) => drawnOf(settled.get(a.id)!, k);
  const times = ([0, 1] as const).map((k) => moved.flatMap((a) => own(a, k)).reduce((n, id) => n.set(id, (n.get(id) ?? 0) + 1), new Map<number, number>()));
  const twice = moved.filter((a) => ([0, 1] as const).some((k) => own(a, k).some((id) => times[k].get(id)! > 1)));
  for (const a of twice) settled.set(a.id, null);
}

/**
 * `map` on the structures its arrow takes, by the numbers they show: each of its structures the one there that shows its numbers, on its
 * side - the nearest to the arrow's end, where one further on shows them too - and one that shows none as `unnumbered` has it. None where
 * any has no such structure, or two as near, or where the structures so found are not the map's (utils/drawnLink `signatureOf`).
 */
function asCopied(map: ArrowAtomMap, n: Shown, sides: [Taken, Taken], all: ReadonlySet<number>, model: Model): ArrowAtomMap | null {
  const { byId } = pageIndex(model);
  const to = new Map<number, number>();
  const elements = (ids: readonly number[]) => elementsOf(ids.map((id) => byId.get(id)!));
  for (const piece of piecesOf(map)) {
    const numbers = new Set(piece.atoms.flatMap((a) => n.get(a.id) ?? []));
    if (!numbers.size) continue;
    const { pieces, end } = sides[piece.k];
    const gap = (ids: number[]) => reach(ids, end, model);
    const [one, next] = pieces.filter((ids) => ids.some((id) => numbers.has(byId.get(id)!.map ?? 0))).sort((p, q) => gap(p) - gap(q));
    if (!one || (next && gap(next) - gap(one) < NEARER)) return null;
    // (another of the same atoms as near, whatever it shows: the numbers of this one do not say that it is the arrow's)
    if (pieces.some((ids) => ids !== one && elements(ids) === elements(one) && gap(ids) - gap(one) < NEARER)) return null;
    const its = pairedWith(piece, n, one, model);
    if (!its) return null;
    for (const [id, found] of its) to.set(id, found);
  }
  if (!to.size) return null;
  // (the map's own by their numbers: the rest its own too, where they are on the page)
  if ([...to].every(([id, found]) => id === found)) {
    for (const id of [...drawnOf(map, 0), ...drawnOf(map, 1)]) if (byId.has(id)) to.set(id, id);
    return relinkedTo(map, to, model);
  }
  const rest = unnumbered(map, n, sides, all, model);
  return rest && relinkedTo(map, new Map([...to, ...rest]), model);
}

/** `map` on the atoms each of its own is given in `to`; none where their structures are not the map's, bond for bond (utils/drawnLink `signatureOf`). */
function relinkedTo(map: ArrowAtomMap, to: ReadonlyMap<number, number>, model: Model): ArrowAtomMap | null {
  if (!to.size || new Set(to.values()).size !== to.size) return null;
  // (the copy's structures under the map's ids, an atom that is none of the map's under one no atom has)
  const was = new Map([...to].map(([id, found]) => [found, id]));
  const taken = wholeOf(to.values(), model);
  const part = renumbered(
    { atoms: model.atoms.filter((a) => taken.has(a.id)), bonds: model.bonds.filter((b) => taken.has(b.a)) },
    new Map([...taken].map((id) => [id, was.get(id) ?? -1 - id])),
  );
  // (a plain bond written from the end the map has it from: two atoms that changed places are bonded the other way round, and no less)
  const from = new Set(signatureRead(map.drawnAs)?.bonds.map((b) => `${b.a}-${b.b}`));
  const renamed = { ...part, bonds: part.bonds.map((b) => (!b.dative && !b.endpoints && (!b.stereo || b.stereo === "none") && from.has(`${b.b}-${b.a}`) ? { ...b, a: b.b, b: b.a } : b)) };
  if (signatureOf(renamed, mapAtoms(map)) !== map.drawnAs) return null;
  // (a label by its name is what it was; what it stands for, drawn out, is what the map was made of)
  const heavy = (atoms: readonly { el: string }[]) => elementsOf(atoms.filter((a) => a.el !== "H" && a.el !== "*"));
  for (const k of [0, 1] as const) {
    const its = new Set(drawnOf(map, k).map((id) => to.get(id)));
    const part = { atoms: model.atoms.filter((a) => its.has(a.id)), bonds: model.bonds.filter((b) => its.has(b.a) && its.has(b.b)) };
    if (heavy(labelsDrawnOut(part).atoms) !== heavy((k ? map.product : map.reactant).atoms)) return null;
  }
  return mapRelinked(map, renamed, model, (id) => to.get(id)) ?? null;
}

/** Whether every number on a structure an arrow takes is one `map` gives such an atom on that side. */
function givenBy(map: ArrowAtomMap, n: Shown, k: 0 | 1, ids: readonly number[], model: Model): boolean {
  const { byId } = pageIndex(model);
  const given = new Set(piecesOf(map).flatMap((p) => (p.k === k ? p.atoms.map(({ id, said }) => `${n.get(id)} ${said}`) : [])));
  return ids.every((id) => {
    const a = byId.get(id)!;
    return !a.map || given.has(`${a.map} ${atomSaid(a)}`);
  });
}
