/**
 * An arrow's atom map as a file or a copy's record holds it, set right where it is another arrow's (docs/ATOM-MAPPING.md, *A mapped
 * reaction copied*): a release's paste put a mapped arrow down with the map of the reaction it was copied from, on that reaction's atoms.
 * Opened so, the copy read as mapped, took the first one's numbers off with its own, and was written in 3D as the first. The numbers the
 * copy itself shows say which atom of it each of the map's is: where they do so for every one, and the structures are the map's own, the
 * map is given the copy's atoms. Which structures are the arrow's, where the first and its copies lie close, is said by how they lie: a
 * paste moves a reaction as one (`placedAlike`); else by which are at the arrow's ends. Where neither says it, the map is left out, and
 * said, with the numbers it had put on the copy: a wrong map is worse than none, and *Atom map* makes the arrow's own.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import type { Arrow, ArrowAtomMap, Drawn, Model } from "../store/types";
import { mapRelinked, pageIndex, renumbered, signatureOf } from "../utils/drawnLink";
import { withoutMapsLeft } from "../utils/mapsCopied";
import { leftOut } from "../utils/readNotes";
import { mapAtoms, mapShows, mapStanding, reactionOf } from "./atomMap";
import { aloneNumbers, schemeNumbers } from "./schemeNumbers";
import { molecules3dOf, pairsHeld } from "./structureMaps";

type Mapped = Arrow & { atomMap: ArrowAtomMap };
/** The structures an arrow takes on a side, each by its atoms, and the end of the arrow they are at. */
type Taken = { pieces: number[][]; end: { x: number; y: number } };
/** Both sides' numbers, by the map's own atoms, as a map shows them. */
type Shown = { before: readonly number[]; after: readonly number[] };

/** How much nearer an arrow's end one of two structures numbered alike has to be, to be the arrow's own: half a bond. */
const NEARER = NOMINAL_BOND_LENGTH / 2;
/** How near two structures alike lie on one another, so that which is nearer an arrow says nothing: as near as two are read as one compound's (reactionRoles). */
const ON_ONE = NOMINAL_BOND_LENGTH;
/** How exactly a copy lies as the first does, each from its own arrow: a paste moves them as one, and a file keeps their places to less than this. */
const PLACED = NOMINAL_BOND_LENGTH / 100;

const idsOf = (side: ArrowAtomMap["reactant"]) => side.drawnFrom.filter((id): id is number => id != null);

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
  // (the numbers each showed where it was copied from: its scheme's, or - one step of it copied - its own)
  let along: Map<string, Shown> | null = null;
  const alone = new Map<number, Shown>();
  const shownBy = (a: Mapped): Shown[] => {
    if (!alone.has(a.id)) alone.set(a.id, aloneNumbers(a.atomMap));
    if (!along) {
      const maps = schemeNumbers([...alike.values()].map(([b]) => ({ map: b.atomMap, at: { x: b.x, y: b.y } }))).maps;
      along = new Map([...alike.keys()].map((name, k) => [name, maps[k]]));
    }
    return [along.get(names.get(a.id)!)!, alone.get(a.id)!];
  };
  const settled = new Map<number, ArrowAtomMap | null>();
  // (the structures of copies settled below, by their side of the arrow: each has its arrow, and no other takes it)
  const taken = [new Set<number>(), new Set<number>()] as const;
  const reads = new Map<number, [Taken, Taken]>();
  const readBy = (a: Mapped): [Taken, Taken] => {
    const known = reads.get(a.id);
    if (known) return known;
    const { reactants, products } = reactionOf(model, a, pluses);
    const { from, to } = arrowEnds(a);
    // (each by its bonds: two lying within a bond of one another are read as one compound's, and here may be a structure and its copy)
    const pieces = (side: number[][], k: 0 | 1) => side.flatMap((ids) => bonded(ids, model)).filter((ids) => settled.get(a.id) || !ids.some((id) => taken[k].has(id)));
    const sides: [Taken, Taken] = [{ pieces: pieces(reactants, 0), end: from }, { pieces: pieces(products, 1), end: to }];
    reads.set(a.id, sides);
    return sides;
  };
  const page = structuresOn(model);
  // (a map of another page's atoms, their ids other atoms' here, is no map of what they are)
  const here = (a: Mapped) => [a.atomMap.reactant, a.atomMap.product].every((side) => idsOf(side).some((id) => pageIndex(model).byId.has(id)));
  const all = new Set(mapped.flatMap((a) => (here(a) ? [...mapAtoms(a.atomMap)] : [])));
  const loose = page.filter((s) => !s.ids.some((id) => all.has(id)));
  const lead = new Map(mapped.map((a) => [a.id, leadAtEnds(a, model)]));
  const stands = new Set(mapped.flatMap((a) => (lead.get(a.id)! > NEARER ? [a.id] : [])));
  const marks = numbersPlaced(loose, model);
  for (const same of alike.values()) if (same.length > 1) for (const [id, own] of placedAlike(same, shownBy, marks, all, stands, model)) settled.set(id, own);
  for (const a of mapped) {
    const own = settled.get(a.id);
    if (own && own !== a.atomMap) for (const k of [0, 1] as const) for (const id of idsOf(k ? own.product : own.reactant)) taken[k].add(id);
  }
  // (whether one that may be its copy - of the same atoms, or numbered, a copy changed since - lies on a structure, but for `but`, of no map as
  //  saved and no other arrow: which of the two is an arrow's, its ends do not say)
  const under = (part: Placed, k: 0 | 1, but?: ReadonlySet<number>) => loose.some((s) => (s.elements === part.elements || s.numbered) && !s.ids.some((id) => but?.has(id) || taken[k].has(id)) && gapOf(part, s) < ON_ONE);
  // (one alone with its map, that map's structures at its ends, and nothing on one of them - or it that much nearer: as most are)
  for (const [first, more] of alike.values())
    if (!more && stands.has(first.id) && (!loose.length || lead.get(first.id)! > ON_ONE || mapParts(first.atomMap, model).some((part) => !under(part, part.k)))) settled.set(first.id, first.atomMap);
  // (nor is one in doubt that lies by a structure and its copy, each in a map of its own: a copy's arrow with the first's map leaves the
  //  copy in none, and here the copy was mapped anew)
  const inMaps = [0, 1].map((k) => mapped.flatMap((a) => [...new Set(idsOf(k ? a.atomMap.product : a.atomMap.reactant))]));
  const times = inMaps.map((ids) => ids.reduce((n, id) => n.set(id, (n.get(id) ?? 0) + 1), new Map<number, number>()));
  const eachMapped = (a: Mapped) =>
    !loose.some((s) => s.numbered || mapParts(a.atomMap, model).some((part) => part.elements === s.elements)) &&
    readBy(a).every((side, k) => {
      const own = new Set(idsOf(k ? a.atomMap.product : a.atomMap.reactant));
      return [...own].every((id) => times[k].get(id) === 1) && side.pieces.some((ids) => ids.some((id) => own.has(id))) && side.pieces.every((ids) => ids.every((id) => times[k].has(id)));
    });
  for (const [first, more] of alike.values()) if (!more && !settled.has(first.id) && eachMapped(first)) settled.set(first.id, first.atomMap);
  const left = mapped.filter((a) => !settled.has(a.id));
  const twins = (a: Mapped) => alike.get(names.get(a.id)!)!.some((b) => b !== a && (settled.get(b.id) === b.atomMap || (stands.has(b.id) && !settled.has(b.id))));
  const holds = new Map(left.map((a) => [a.id, holdsOwn(a, readBy(a), model, twins(a), () => shownBy(a), under)]));
  const held = new Set(mapped.flatMap((a) => (holds.get(a.id) || settled.get(a.id) === a.atomMap ? [names.get(a.id)!] : [])));
  for (const a of left) {
    // (one with no structure at either end is its arrow's still, moved away from them - unless they are another's that has the same map: copied alone)
    if (holds.get(a.id) ?? !held.has(names.get(a.id)!)) {
      settled.set(a.id, a.atomMap);
      continue;
    }
    const same = alike.get(names.get(a.id)!)!;
    const sides = [a.atomMap.reactant, a.atomMap.product].map(idsOf);
    const takesOne = here(a) && readBy(a).some((s, k) => s.pieces.flat().some((id) => sides[k].includes(id)));
    const changed = mapStanding(a, model) === "changed";
    const parts = mapParts(a.atomMap, model);
    if (takesOne && parts.every((part) => under(part, part.k))) {
      // (one that may be the first's, changed since, is no map of anything as drawn: it says so as it is)
      settled.set(a.id, changed && same[0] === a ? a.atomMap : null);
      continue;
    }
    // (the map's own structures are the nearest: as it was. One of them and one of a copy's: in doubt. A copy's, where this may be the first's
    //  arrow - it takes a structure of the first's too, and is the first drawn of several, or the first's are changed since - or where another
    //  lies on that copy: in doubt)
    const its = shownBy(a).reduce<ArrowAtomMap | null>((found, n) => found ?? asCopied(a.atomMap, n, readBy(a), model), null);
    const stay = its ? atomsStaying(a.atomMap, its, model) : null;
    const maybeFirst = same[0] === a && takesOne && (same.length > 1 || changed);
    const clear = () => mapParts(its!, model).every((part) => !under(part, part.k, new Set(part.ids)) && !(here(a) && parts.some((q) => q.elements === part.elements && gapOf(part, q) < ON_ONE)));
    settled.set(a.id, stay === "all" ? (twins(a) ? null : a.atomMap) : stay === "none" && !maybeFirst && clear() ? its : null);
  }
  // (one map on one reaction's atoms kept by two arrows: right where each takes just those - two arrows drawn between them - else the first drawn's)
  for (const same of alike.values()) {
    const keep = same.filter((a) => settled.get(a.id) === a.atomMap);
    if (keep.length < 2) continue;
    const just = (a: Mapped) => readBy(a).every((x, k) => x.pieces.flat().every((id) => idsOf(k ? a.atomMap.product : a.atomMap.reactant).includes(id)));
    for (const a of keep.slice(1)) if (!just(a)) settled.set(a.id, null);
  }
  const others = mapped.filter((a) => settled.get(a.id) !== a.atomMap);
  if (!others.length) return drawn;
  const out = { atoms: new Set<number>(), arrows: new Map<number, ArrowAtomMap | null>() };
  for (const a of others) {
    const own = settled.get(a.id) ?? null;
    out.arrows.set(a.id, own && pairsHeld(own, (drawn.molecules3d ?? []).map((m, id) => ({ ...m, id })), model));
    if (own) continue;
    leftOut("copiedMap");
    // (its numbers go with it, where every one on the copy is one it gives there - a file's or a hand's among them, none does)
    const sides = readBy(a);
    if (shownBy(a).some((n) => givenBy(a.atomMap, n, sides, model))) for (const id of sides.flatMap((x) => x.pieces.flat())) out.atoms.add(id);
  }
  const arrows = drawn.arrows!.map((a): Arrow => {
    if (!out.arrows.has(a.id)) return a;
    const { atomMap: _map, ...rest } = a;
    const own = out.arrows.get(a.id);
    return (own ? { ...rest, atomMap: own } : rest) as Arrow;
  });
  // (and what it showed on the atoms it named: off them, but where a map that stays holds them)
  for (const a of others) if (a.atomMap.shown && mapShows(mapStanding(a, model))) for (const id of mapAtoms(a.atomMap)) out.atoms.add(id);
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
  const reactant = new Set(idsOf(arrow.atomMap.reactant));
  const product = new Set(idsOf(arrow.atomMap.product));
  const { from, to } = arrowEnds(arrow);
  const nearest = (end: { x: number; y: number }, side: ReadonlySet<number>) => {
    let mine = Infinity;
    let others = Infinity;
    for (const a of model.atoms) {
      const d = Math.hypot(a.x - end.x, a.y - end.y);
      if (side.has(a.id)) mine = Math.min(mine, d);
      else others = Math.min(others, d);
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

/** The atoms of the structures `ids` are of. */
function wholeOf(ids: Iterable<number>, model: Model): Set<number> {
  const { bondsOf } = pageIndex(model);
  const whole = new Set(ids);
  for (const id of whole) for (const b of bondsOf.get(id) ?? []) for (const to of [b.a, b.b, ...(b.endpoints ?? [])]) whole.add(to);
  return whole;
}

/** Drawn atoms by the structures they are of: those bonded to one another, a haptic bond's atoms with its star. */
function bonded(ids: readonly number[], model: Model): number[][] {
  const { bondsOf } = pageIndex(model);
  const left = new Set(ids);
  return ids.flatMap((from) => {
    if (!left.delete(from)) return [];
    const one = [from];
    for (const id of one) for (const b of bondsOf.get(id) ?? []) for (const to of [b.a, b.b, ...(b.endpoints ?? [])]) if (left.delete(to)) one.push(to);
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
  ([0, 1] as const).flatMap((k) => bonded(idsOf(k ? map.product : map.reactant).filter((id) => pageIndex(model).byId.has(id)), model).map((ids) => ({ ...placed(ids, model), k })));

/**
 * The maps of several arrows that hold one map - a reaction's and its copies' - by how each lies by its structures: a paste moves a
 * reaction as one, so that each arrow's own lie from it just as the first's do from the first. For each structure of the map, those of the
 * page numbered as it is (`copyOf`), and the one way from an arrow to its own, on its side of the arrow, that leads every arrow of them to one: more ways than one, or
 * none - one of them moved since, or changed, or an arrow deleted from among copies set evenly - say nothing. An arrow so led to the map's
 * own is the first's, one led to a copy's at each is that copy's, and the others are not settled here. Two arrows led to one structure, or
 * one to two: the first drawn keeps the map's own, the others' maps are left out.
 */
function placedAlike(same: Mapped[], shownBy: (a: Mapped) => Shown[], marks: Marks, all: ReadonlySet<number>, stands: ReadonlySet<number>, model: Model): Map<number, ArrowAtomMap | null> {
  const { byId } = pageIndex(model);
  const [first] = same;
  const map = first.atomMap;
  const near = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y) < PLACED;
  type Led = { parts: number; to: Map<number, Map<number, number>>; doubted: Set<number> };
  const led = shownBy(first).map((n, v): Led & { of: number } => {
    const out: Led = { parts: 0, to: new Map(same.map((a) => [a.id, new Map<number, number>()])), doubted: new Set() };
    const parts = ([0, 1] as const).flatMap((k) => mapPieces(map, n, k).map((atoms) => ({ k, atoms })));
    for (const { k, atoms } of parts) {
      const part = new Set(atoms.map((x) => x.id));
      // (the map's own by its atoms, whatever is changed of it; where it lies, by the first of them that is there)
      const mark = atoms.find((x) => byId.has(x.id)) ?? atoms[0];
      const itself = byId.has(mark.id) && all.has(mark.id) ? { of: new Map(atoms.map((x) => [x.id, x.id])), at: byId.get(mark.id)! } : null;
      // (by the numbers each arrow's own map gives: those of the first may have been changed since it was copied)
      const numbers = new Map(same.map((a) => {
        const by = a === first ? n : shownBy(a)[v];
        const its = numbered(a.atomMap, by, k).filter((x) => part.has(x.id));
        return [a.id, { by, its, mark: its.find((x) => x.id === mark.id)!.n }];
      }));
      const lies = (a: Mapped, way: { x: number; y: number }) => {
        const at = { x: a.x + way.x, y: a.y + way.y };
        return { own: !!itself && near(itself.at, at), copies: marks.at(numbers.get(a.id)!.mark, at).filter((m) => near(m.at, at)) };
      };
      /** The structures so led to that are the map's: its atoms' ids, each with the one there. */
      const from = (a: Mapped, way: { x: number; y: number }): Map<number, number>[] => {
        const { by, its } = numbers.get(a.id)!;
        const { own, copies } = lies(a, way);
        const those = copies.flatMap(({ ids }) => {
          if (ids.length !== atoms.length || !copyOf(ids, a.atomMap, by, k, model)) return [];
          const under = new Map(ids.map((id) => [byId.get(id)!.map!, id]));
          const of = new Map(its.flatMap((x) => (under.has(x.n) ? [[x.id, under.get(x.n)!] as const] : [])));
          return of.size === atoms.length ? [of] : [];
        });
        return own ? [itself!.of, ...those] : those;
      };
      const ways: { x: number; y: number }[] = [];
      for (const { at } of [...(itself ? [itself] : []), ...marks.of(numbers.get(first.id)!.mark)]) {
        if (ways.length > 1) break;
        const way = { x: at.x - first.x, y: at.y - first.y };
        const along = way.x * Math.cos(first.angle) + way.y * Math.sin(first.angle);
        if (k ? along <= 0 : along >= 0) continue;
        // (nor one that leads an arrow with the map's own at its ends to others: a starting material and a product may be one skeleton, numbered alike)
        const led = same.every((a) => { const l = lies(a, way); return l.own || (l.copies.length && !(itself && stands.has(a.id))); });
        if (led && !ways.some((w) => near(w, way)) && same.every((a) => from(a, way).length)) ways.push(way);
      }
      if (ways.length !== 1) continue;
      out.parts++;
      for (const a of same) {
        const its = from(a, ways[0]);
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
      return best.parts === best.of ? [[a.id, relinkedTo(a.atomMap, to, model)]] : [];
    }),
  );
}
const elementsOf = (atoms: readonly { el: string }[]) => atoms.map((a) => a.el).sort().join(" ");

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
function holdsOwn(arrow: Mapped, read: [Taken, Taken], model: Model, twins: boolean, shown: () => Shown[], under: (part: Placed, k: 0 | 1) => boolean): boolean | null {
  const { byId } = pageIndex(model);
  const sides = [arrow.atomMap.reactant, arrow.atomMap.product].map((side, k) => ({ named: new Set(idsOf(side)), pieces: read[k].pieces, taken: read[k].pieces.flat() }));
  if (sides.every((s) => !s.taken.length)) return sides.some((s) => [...s.named].some((id) => byId.has(id))) ? null : false;
  if (sides.some((s) => ![...s.named].some((id) => byId.has(id)) && s.taken.some((id) => byId.get(id)?.map))) return false;
  if (!sides.some((s) => s.taken.some((id) => s.named.has(id)))) return false;
  if (sides.every((s) => s.taken.length && s.taken.every((id) => s.named.has(id)))) return true;
  if (twins) return false;
  const elements = (ids: readonly number[]) => elementsOf(ids.map((id) => byId.get(id)!));
  const copies = sides.map((s, k) => {
    const pieces = shown().flatMap((n) => mapPieces(arrow.atomMap, n, k as 0 | 1).map(elementsOf));
    return s.pieces.filter((ids) => !ids.some((id) => s.named.has(id)) && (pieces.includes(elements(ids)) || ids.some((id) => byId.get(id)!.map)));
  });
  if (!copies.flat().length) return true;
  if (sides.some((s) => s.taken.length && [...s.named].some((id) => byId.has(id)) && !s.taken.some((id) => s.named.has(id)))) return false;
  // (one of the map's structures with no copy by it: the arrow is at that one, and a copy's arrow has its own)
  return sides.some((s, k) => s.pieces.some((ids) => ids.every((id) => s.named.has(id)) && !copies[k].length && !under(placed(ids, model), k as 0 | 1)));
}

/** Whether a structure drawn is one of a side of `map` copied: its atoms numbered as that one's, of their elements, and bonded as they are. */
function copyOf(ids: readonly number[], map: ArrowAtomMap, shown: Shown, k: 0 | 1, model: Model): boolean {
  const { byId, bondsOf } = pageIndex(model);
  if (ids.some((id) => !byId.get(id)!.map)) return false;
  const of = new Map(numbered(map, shown, k).map(({ id, el, n }) => [n, { id, el }]));
  const as = new Map(ids.map((id) => [id, of.get(byId.get(id)!.map!)]));
  if (new Set([...as.values()].map((a) => a?.id)).size !== ids.length || [...as].some(([id, a]) => a?.el !== byId.get(id)!.el)) return false;
  const side = k ? map.product : map.reactant;
  const pair = (a: number, b: number) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  const its = new Set([...as.values()].map((a) => a!.id));
  const bonds = side.bonds.flatMap((b) => {
    const [p, q] = [side.drawnFrom[b.a1], side.drawnFrom[b.a2]];
    return p != null && q != null && (its.has(p) || its.has(q)) ? [pair(p, q)] : [];
  });
  const drawn = ids.flatMap((id) => (bondsOf.get(id) ?? []).flatMap((b) => (b.a === id && as.has(b.b) ? [pair(as.get(b.a)!.id, as.get(b.b)!.id)] : [])));
  return drawn.length === bonds.length && drawn.every((b) => bonds.includes(b));
}

/** Of a side of a map, the drawn atoms, each with the number it shows. */
const numbered = (map: ArrowAtomMap, shown: Shown, k: 0 | 1) => {
  const side = k ? map.product : map.reactant;
  return side.atoms.flatMap((a, i) => (side.drawnFrom[i] == null ? [] : [{ id: side.drawnFrom[i], el: a.el, n: (k ? shown.after : shown.before)[i] }]));
};

/** The same, by the structures they are of. */
function mapPieces(map: ArrowAtomMap, shown: Shown, k: 0 | 1): { id: number; el: string; n: number }[][] {
  const side = k ? map.product : map.reactant;
  const atoms = new Map(numbered(map, shown, k).map((a) => [a.id, a]));
  const to = new Map<number, number[]>();
  for (const b of side.bonds) {
    const [p, q] = [side.drawnFrom[b.a1], side.drawnFrom[b.a2]];
    if (p != null && q != null) for (const [x, y] of [[p, q], [q, p]]) to.set(x, [...(to.get(x) ?? []), y]);
  }
  const left = new Set(atoms.keys());
  return [...atoms.keys()].flatMap((from) => {
    if (!left.delete(from)) return [];
    const one = [from];
    for (const id of one) for (const next of to.get(id) ?? []) if (left.delete(next)) one.push(next);
    return [one.map((id) => atoms.get(id)!)];
  });
}

/**
 * `map` on the structures its arrow takes, by the numbers they show: each drawn atom of it the one there that shows its number, on its
 * side and of its element - the nearest structure's to the arrow's end, where one further on shows it too. None where any of them has no
 * such atom, or two as near, or where the structures so found are not the map's, bond for bond (utils/drawnLink `signatureOf`).
 */
function asCopied(map: ArrowAtomMap, shown: Shown, sides: [Taken, Taken], model: Model): ArrowAtomMap | null {
  const { byId } = pageIndex(model);
  const to = new Map<number, number>();
  const elements = (ids: readonly number[]) => elementsOf(ids.map((id) => byId.get(id)!));
  for (const k of [0, 1] as const) {
    const { pieces, end } = sides[k];
    const gap = (ids: number[]) => Math.min(...ids.map((id) => Math.hypot(byId.get(id)!.x - end.x, byId.get(id)!.y - end.y)));
    const at = new Map<number, { id: number; gap: number; of: number[] }>();
    for (const piece of pieces.map((ids) => ({ ids, gap: gap(ids) })).sort((p, q) => p.gap - q.gap))
      for (const id of piece.ids) {
        const n = byId.get(id)!.map;
        const known = n ? at.get(n) : undefined;
        if (known && piece.gap - known.gap < NEARER) return null;
        if (n && !known) at.set(n, { id, gap: piece.gap, of: piece.ids });
      }
    for (const { id, el, n } of numbered(map, shown, k)) {
      const one = n ? at.get(n) : undefined;
      const found = one?.id;
      // (another of the same atoms as near, whatever it shows: the numbers of this one do not say that it is the arrow's)
      if (one && pieces.some((ids) => ids !== one.of && elements(ids) === elements(one.of) && gap(ids) - one.gap < NEARER)) return null;
      if (found == null || byId.get(found)!.el !== el || (to.has(id) && to.get(id) !== found)) return null;
      to.set(id, found);
    }
  }
  return relinkedTo(map, to, model);
}

/** `map` on the atoms each of its own is given in `to`; none where their structures are not the map's, bond for bond (utils/drawnLink `signatureOf`). */
function relinkedTo(map: ArrowAtomMap, to: ReadonlyMap<number, number>, model: Model): ArrowAtomMap | null {
  if (!to.size || new Set(to.values()).size !== to.size) return null;
  // (the copy's structures under the map's ids, an atom that is none of the map's under one no atom has)
  const was = new Map([...to].map(([id, found]) => [found, id]));
  const taken = wholeOf(to.values(), model);
  const renamed = renumbered(
    { atoms: model.atoms.filter((a) => taken.has(a.id)), bonds: model.bonds.filter((b) => taken.has(b.a)) },
    new Map([...taken].map((id) => [id, was.get(id) ?? -1 - id])),
  );
  if (signatureOf(renamed, mapAtoms(map)) !== map.drawnAs) return null;
  return mapRelinked(map, renamed, model, (id) => to.get(id)) ?? null;
}

/** Whether every number on the structures an arrow takes is one `map` gives an atom of that element on that side. */
function givenBy(map: ArrowAtomMap, shown: Shown, sides: [Taken, Taken], model: Model): boolean {
  const { byId } = pageIndex(model);
  return ([0, 1] as const).every((k) => {
    const given = new Set(numbered(map, shown, k).map(({ el, n }) => `${n} ${el}`));
    return sides[k].pieces.flat().every((id) => {
      const a = byId.get(id)!;
      return !a.map || given.has(`${a.map} ${a.el}`);
    });
  });
}
