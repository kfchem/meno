/**
 * Which bond is in front where two bonds of a drawing cross (docs/EDITOR-2D.md, *A bond in front of another*): a look, as a bond's wedge or
 * colour is. The bond behind keeps the ids of the bonds it passes behind (`Bond.behind`) and is drawn with a gap there (lib/chem/layout2d
 * `brokenBehind`; Brecher 2006, ST-3.1: which of two crossing bonds is in front is shown by a small break in the one behind). Where all four
 * atoms of the two bonds carry a depth, the depth says it and nothing is asked: a cage as Clean-up draws it, a tool's projection.
 *
 * Said by one of two:
 *
 * - **Clean-up**, from the configuration, where it lays a structure out with a bond across another (./engineLayout `relayoutFrom`; which is
 *   behind: lib/chem/perception/projection/crossed). Such a gap is marked as laid (`Bond.behindLaid`): the next Clean-up lays it again, or none
 *   (`gapsLaid`), and an edit that changes the configuration at the crossing takes it away in its own step (`gapsLetGo`: configuration/watch) -
 *   it says nothing of the new one.
 * - **the chemist**, from the bond's menu (`orderedCrossing`): one in front, or no gap (`Bond.noGap`, kept so that Clean-up lays none). It wins over
 *   Clean-up's and stays through every Clean-up.
 *
 * Kept by bond id, so it holds while the atoms move. Nothing silent ever says it again where nobody said it: an edit that takes the two from
 * crossing to not crossing takes it away in its own step (`crossingsHeld`: Clean-up, a command that sets places, an end given another atom) - a
 * drag or a turn as it ENDS (`crossingsApart`, by the move's own step; while it goes on, `whileMoving`, it is kept and draws nothing) - and so
 * does an edit that gives all four atoms a depth (the depth says it from then on, and the mark does not come back if the depth goes).
 * Where only some of the four carry a depth, the mark says it. It never runs both ways, and it names no bond that is gone.
 */
import { CAGE_MOST_RING } from "../../../../lib/chem/perception/cages";
import { smallestRings } from "../../../../lib/chem/perception/rings";
import type { Atom, Bond, Model } from "../store/types";

type Pt = { x: number; y: number };

/** What a bond keeps of the bonds it crosses, each a list of their ids: those it passes behind, those of them Clean-up laid, those it crosses with no gap by the chemist's word. */
const MARKS = ["behind", "behindLaid", "noGap"] as const;
export type CrossingMarks = Partial<Pick<Bond, (typeof MARKS)[number]>>;

const isMarked = (b: CrossingMarks) => MARKS.some((k) => b[k]);

/** `b` with its lists as `to` gives them - one not given left as it is, an empty one no field at all; the same bond where none changes. */
export function withMarks<T extends CrossingMarks>(b: T, to: CrossingMarks): T {
  let out = b;
  for (const k of MARKS) {
    const [was, now] = [b[k], to[k]];
    if (!now || (was ? was.length === now.length && now.every((id) => was.includes(id)) && now.length > 0 : !now.length)) continue;
    const { [k]: _was, ...rest } = out;
    out = (now.length ? { ...rest, [k]: [...now] } : rest) as T;
  }
  return out;
}

const without = (list: readonly number[] | undefined, id: number) => (list ?? []).filter((x) => x !== id);

/** How many moves are going on, each a drag's or a turn's frame being put (`whileMoving`): while one is, a mark between bonds left apart is kept. */
let moving = 0;

/** Whether a move goes on now - a drag's or a turn's frame being put (`whileMoving`). */
export function movingNow(): boolean {
  return moving > 0;
}

/**
 * `edit` run as a frame of a move that goes on - a drag's, a turn's: a mark between two bonds it leaves apart is kept for now, to be drawn again
 * if they cross again before the move ends (its end: `crossingsApart`).
 */
export function whileMoving<T>(edit: () => T): T {
  moving++;
  try {
    return edit();
  } finally {
    moving--;
  }
}

/** The order said between two bonds: "behind" where the first passes behind the second, "front" where in front of it, none where nothing is said. */
export function orderBetween(model: Model, bondId: number, otherId: number): "front" | "behind" | null {
  const bond = model.bonds.find((b) => b.id === bondId);
  const other = model.bonds.find((b) => b.id === otherId);
  if (bond?.behind?.includes(otherId)) return "behind";
  if (other?.behind?.includes(bondId)) return "front";
  return null;
}

/**
 * The model with bond `bondId` said by the chemist to be in front of, or behind, bond `otherId` where they cross - the one way only, the other
 * taken away; said again where it holds already, it is taken away: no gap there, and that kept, so that Clean-up lays none (`Bond.noGap`).
 */
export function orderedCrossing(model: Model, bondId: number, otherId: number, how: "front" | "behind"): Model {
  if (bondId === otherId || !model.bonds.some((b) => b.id === bondId) || !model.bonds.some((b) => b.id === otherId)) return model;
  const holds = orderBetween(model, bondId, otherId) === how;
  const [back, front] = how === "behind" ? [bondId, otherId] : [otherId, bondId];
  const bonds = model.bonds.map((b) => {
    if (b.id !== back && b.id !== front) return b;
    const other = b.id === back ? front : back;
    const [behind, noGap] = [without(b.behind, other), without(b.noGap, other)];
    return withMarks(b, {
      behind: b.id === back && !holds ? [...behind, other] : behind,
      behindLaid: without(b.behindLaid, other),
      noGap: b.id === back && holds ? [...noGap, other] : noGap,
    });
  });
  return { ...model, bonds };
}

/** The gaps a layout has in a structure's crossings: which bond passes behind which, by id, of the bonds `among` - every crossing of two of these it judged, those it says nothing of too. */
export type LaidGaps = { among: readonly number[]; behind: readonly { back: number; front: number }[] };

/**
 * `bonds` with the gaps of a new layout (`gaps`) in place of those an earlier one laid between the bonds it judged - and none where the chemist
 * has said which of the two is in front, or that there is no gap. The same list where nothing changes.
 */
export function gapsLaid(bonds: readonly Bond[], gaps: LaidGaps): readonly Bond[] {
  const among = new Set(gaps.among);
  const byId = new Map(bonds.map((b) => [b.id, b]));
  const chemists = (p: number, q: number) => {
    const [b, o] = [byId.get(p), byId.get(q)];
    const said = (x: Bond | undefined, y: number) => !!x?.noGap?.includes(y) || (!!x?.behind?.includes(y) && !x.behindLaid?.includes(y));
    return said(b, q) || said(o, p);
  };
  const laid = new Map<number, number[]>();
  for (const { back, front } of gaps.behind) if (byId.has(back) && byId.has(front) && !chemists(back, front)) laid.set(back, [...(laid.get(back) ?? []), front]);
  let changed = false;
  const out = bonds.map((b) => {
    if (!among.has(b.id)) return b;
    const goes = new Set((b.behindLaid ?? []).filter((id) => among.has(id)));
    const now = laid.get(b.id) ?? [];
    const next = withMarks(b, {
      behind: [...(b.behind ?? []).filter((id) => !goes.has(id)), ...now],
      behindLaid: [...(b.behindLaid ?? []).filter((id) => !goes.has(id)), ...now],
    });
    if (next !== b) changed = true;
    return next;
  });
  return changed ? out : bonds;
}

/** Several layouts' gaps as one: none given where none gives any. */
export function gapsOfAll(changes: readonly { gaps?: LaidGaps }[]): { gaps?: LaidGaps } {
  const each = changes.flatMap((c) => c.gaps ?? []);
  return each.length ? { gaps: { among: each.flatMap((g) => g.among), behind: each.flatMap((g) => g.behind) } } : {};
}

/** Of `gaps` of `part` laid out, those between two bonds of one of `pieces` (sets of its atoms), each piece put down as it was laid out. */
export function gapsWithin(part: Model, gaps: LaidGaps, pieces: readonly ReadonlySet<number>[]): LaidGaps {
  const pieceOf = new Map(part.bonds.flatMap((b): [number, number][] => pieces.flatMap((p, k): [number, number][] => (p.has(b.a) && p.has(b.b) ? [[b.id, k]] : []))));
  return {
    among: gaps.among.filter((id) => pieceOf.has(id)),
    behind: gaps.behind.filter(({ back, front }) => pieceOf.has(back) && pieceOf.get(back) === pieceOf.get(front)),
  };
}

/** `gaps` of `part` laid out where only the atoms `moved` says are drawn again: a crossing of two bonds that both stay keeps the gap it has, or none. */
export function gapsWhereMoved(part: Model, gaps: LaidGaps, moved: (atom: number) => boolean): LaidGaps {
  const again = new Set(part.bonds.filter((b) => moved(b.a) || moved(b.b)).map((b) => b.id));
  const stays = (back: number, front: number) => !again.has(back) && !again.has(front);
  return {
    among: gaps.among,
    behind: [
      ...gaps.behind.filter(({ back, front }) => !stays(back, front)),
      ...part.bonds.flatMap((b) => (b.behindLaid ?? []).filter((front) => stays(b.id, front)).map((front) => ({ back: b.id, front }))),
    ],
  };
}

/**
 * The atoms whose configuration says which of the crossing bonds `four` (their ends) is behind: the four and those bonded to them, and each
 * atom where the small rings holding one of the four meet - a group's centre elsewhere on them turns no ring over.
 */
function depthFrom(four: readonly number[], rings: readonly (readonly number[])[], around: ReadonlyMap<number, readonly number[]>): Set<number> {
  const holding = new Set(rings.filter((r) => four.some((a) => r.includes(a))).flat());
  const junctions = [...holding].filter((a) => around.get(a)!.filter((n) => holding.has(n)).length >= 3);
  return new Set([...four, ...four.flatMap((a) => around.get(a) ?? []), ...junctions]);
}

/**
 * The model without the gaps Clean-up laid from a configuration that is no longer there: those that go by one of `centres` (`depthFrom`), the
 * atoms whose configuration an edit changed. Where `before` is given - the drawing as that edit found it - only a gap that was there then: one
 * the edit itself brought (a structure put down, its configuration new to the page) was laid from the configuration it has. The chemist's own
 * marks stay. The same model where none goes.
 */
export function gapsLetGo(model: Model, centres: ReadonlySet<number>, before?: Model): Model {
  if (!centres.size || !model.bonds.some((b) => b.behindLaid?.length)) return model;
  const had = before && new Map(before.bonds.map((b) => [b.id, b.behindLaid]));
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const around = new Map<number, number[]>(model.atoms.map((a) => [a.id, []]));
  for (const b of model.bonds) {
    around.get(b.a)?.push(b.b);
    around.get(b.b)?.push(b.a);
  }
  const edges = model.bonds.flatMap((b): [number, number][] => (index.has(b.a) && index.has(b.b) ? [[index.get(b.a)!, index.get(b.b)!]] : []));
  const rings = smallestRings(model.atoms.length, edges).flatMap((r) => (r.length <= CAGE_MOST_RING ? [r.map((i) => model.atoms[i].id)] : []));
  const ends = new Map(model.bonds.map((b) => [b.id, [b.a, b.b]]));
  let changed = false;
  const bonds = model.bonds.map((b) => {
    const goes = new Set(
      (b.behindLaid ?? []).filter((id) => (!had || had.get(b.id)?.includes(id)) && [...depthFrom([b.a, b.b, ...(ends.get(id) ?? [])], rings, around)].some((a) => centres.has(a))),
    );
    if (!goes.size) return b;
    changed = true;
    return withMarks(b, { behind: b.behind!.filter((id) => !goes.has(id)), behindLaid: b.behindLaid!.filter((id) => !goes.has(id)) });
  });
  return changed ? { ...model, bonds } : model;
}

/**
 * The model's marks kept whole after an edit: an id of a bond that is gone, of the bond itself or given twice taken away; one between two bonds
 * whose four atoms all carry a depth now taken away (the depth says it); one between two bonds the edit took from crossing to not crossing
 * (`before` says how they were) taken away - unless the edit is a frame of a move that goes on (`whileMoving`); and where two bonds
 * each say they are behind the other, the one said by this edit kept (`before`, the bonds by id, says which is new), else the one on the bond
 * with the smaller id.
 */
export function crossingsHeld(model: Model, before?: Model): Model {
  if ((model.bonds === before?.bonds && model.atoms === before?.atoms) || !model.bonds.some(isMarked)) return model;
  const ids = new Set(model.bonds.map((b) => b.id));
  const atom = new Map(model.atoms.map((a) => [a.id, a]));
  const bondOf = new Map(model.bonds.map((b) => [b.id, b]));
  const deep = (b: Bond, o: Bond) => [b.a, b.b, o.a, o.b].every((id) => atom.get(id)?.z != null);
  // (two bonds this edit took from crossing to not crossing - an atom moved, an end given a new atom or put on another: as they were before it,
  // crossing; now not)
  const wasAtom = new Map((before?.atoms ?? []).map((a) => [a.id, a]));
  const wasBond = new Map((before?.bonds ?? []).map((x) => [x.id, x]));
  const crossesIn = (at: (id: number) => Atom | undefined, b: Bond, o: Bond) => {
    const [p, q, r, s] = [at(b.a), at(b.b), at(o.a), at(o.b)];
    return !!p && !!q && !!r && !!s && crossingPoint(p, q, r, s) != null;
  };
  const apart = (b: Bond, o: Bond) => {
    if (moving || !before) return false;
    const [wb, wo] = [wasBond.get(b.id), wasBond.get(o.id)];
    if (!wb || !wo) return false;
    return crossesIn((id) => wasAtom.get(id), wb, wo) && !crossesIn((id) => atom.get(id), b, o);
  };
  const was = new Map((before?.bonds ?? []).map((b) => [b.id, b]));
  const said = new Map<number, number[]>();
  const holds = (b: Bond, list: readonly number[] | undefined) =>
    [...new Set(list ?? [])].filter((id) => Number.isInteger(id) && id !== b.id && ids.has(id) && !deep(b, bondOf.get(id)!) && !apart(b, bondOf.get(id)!));
  for (const b of model.bonds) if (b.behind) said.set(b.id, holds(b, b.behind));
  // (both ways: the newer kept)
  for (const [a, list] of said) {
    for (const o of [...list]) {
      const back = said.get(o);
      if (!back?.includes(a)) continue;
      const aNew = !was.get(a)?.behind?.includes(o);
      const oNew = !was.get(o)?.behind?.includes(a);
      const keepA = aNew === oNew ? a < o : aNew;
      if (keepA) said.set(o, back.filter((x) => x !== a));
      else said.set(a, (said.get(a) ?? []).filter((x) => x !== o));
    }
  }
  let changed = false;
  const bonds = model.bonds.map((b) => {
    if (!isMarked(b)) return b;
    const kept = said.get(b.id) ?? [];
    const out = withMarks(b, {
      behind: kept,
      behindLaid: [...new Set(b.behindLaid ?? [])].filter((id) => kept.includes(id)),
      // (no gap, and one of the two behind the other: the gap that is drawn stands)
      noGap: holds(b, b.noGap).filter((id) => !kept.includes(id) && !said.get(id)?.includes(b.id)),
    });
    if (out !== b) changed = true;
    return out;
  });
  return changed ? { ...model, bonds } : model;
}

/**
 * The model's marks with those whose two bonds no longer cross on the page taken away - of those between bonds with an atom among `moved`, the
 * atoms a move moved: what a move does as it ENDS (never while it goes on), so that a gap coming back where the bonds are dragged across again
 * later says nothing nobody said again. A mark the move did not touch is left as it is. The same model where none is taken.
 */
export function crossingsApart(model: Model, moved?: ReadonlySet<number>): Model {
  if (!model.bonds.some(isMarked)) return model;
  const atom = new Map(model.atoms.map((a) => [a.id, a]));
  const bondOf = new Map(model.bonds.map((b) => [b.id, b]));
  const cross = (b: Bond, o: Bond) => {
    const [p, q, r, s] = [atom.get(b.a), atom.get(b.b), atom.get(o.a), atom.get(o.b)];
    return !!p && !!q && !!r && !!s && crossingPoint(p, q, r, s) != null;
  };
  let changed = false;
  const bonds = model.bonds.map((b) => {
    if (!isMarked(b)) return b;
    const stands = (id: number) => {
      const o = bondOf.get(id);
      if (!o) return false;
      if (moved && ![b.a, b.b, o.a, o.b].some((a) => moved.has(a))) return true;
      return cross(b, o);
    };
    const out = withMarks(b, { behind: b.behind?.filter(stands), behindLaid: b.behindLaid?.filter(stands), noGap: b.noGap?.filter(stands) });
    if (out !== b) changed = true;
    return out;
  });
  return changed ? { ...model, bonds } : model;
}

/** A bond with its marks on new ids (`to`: old bond id to new), those whose bond did not come with it dropped. */
export function crossingsRemapped<T extends CrossingMarks>(b: T, to: (id: number) => number | undefined): T {
  if (!isMarked(b)) return b;
  const on = (list: readonly number[] | undefined) => (list ?? []).map(to).filter((id): id is number => id != null);
  return withMarks(b, { behind: on(b.behind), behindLaid: on(b.behindLaid), noGap: on(b.noGap) });
}

/** Which bonds a bond passes behind once turned over, and which of these Clean-up laid (`turnedOverCrossings`). */
export type TurnedMarks = { behind: number[]; behindLaid: number[] };

/**
 * The marks of the bonds turned over with `atoms` exchanged: what was in front of the page is behind it now, so a bond that passes behind
 * another is in front of it - as a depth changes sign - whoever said so; no gap stays no gap. Only between two bonds both turned; each bond
 * whose fields change, with its new ones.
 */
export function turnedOverCrossings(model: Model, atoms: ReadonlySet<number>): ({ id: number } & TurnedMarks)[] {
  const turned = new Set(model.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id));
  const byId = new Map(model.bonds.map((b) => [b.id, b]));
  const next = new Map<number, TurnedMarks>();
  const of = (id: number) => next.get(id) ?? { behind: byId.get(id)?.behind ?? [], behindLaid: byId.get(id)?.behindLaid ?? [] };
  for (const b of model.bonds) {
    if (!turned.has(b.id) || !b.behind) continue;
    for (const o of b.behind) {
      if (!turned.has(o)) continue;
      const [mine, theirs] = [of(b.id), of(o)];
      next.set(b.id, { behind: without(mine.behind, o), behindLaid: without(mine.behindLaid, o) });
      const laid = without(theirs.behindLaid, b.id);
      next.set(o, { behind: [...without(theirs.behind, b.id), b.id], behindLaid: b.behindLaid?.includes(o) ? [...laid, b.id] : laid });
    }
  }
  return [...next].map(([id, marks]) => ({ id, ...marks }));
}

/** Where two segments cross, away from their ends: the point, or none. */
function crossingPoint(p: Pt, q: Pt, r: Pt, s: Pt): Pt | null {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const e = { x: s.x - r.x, y: s.y - r.y };
  const den = d.x * e.y - d.y * e.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((r.x - p.x) * e.y - (r.y - p.y) * e.x) / den;
  const u = ((r.x - p.x) * d.y - (r.y - p.y) * d.x) / den;
  if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) return null;
  return { x: p.x + d.x * t, y: p.y + d.y * t };
}

/** The atoms bonded together with `id`, by the bonds: its structure. */
function structureOf(model: Model, id: number): Set<number> {
  const seen = new Set([id]);
  const todo = [id];
  while (todo.length) {
    const at = todo.pop()!;
    for (const b of model.bonds) {
      const o = b.a === at ? b.b : b.b === at ? b.a : null;
      if (o != null && !seen.has(o)) {
        seen.add(o);
        todo.push(o);
      }
    }
  }
  return seen;
}

/**
 * The bonds of its own structure that bond `bondId` crosses on the page where it can be said which is in front - not where all four atoms of the
 * two carry a depth (the depth says it) - nearest first to `at` (the pointer), each with where they cross. Two structures lying over each other
 * are not one drawing: none of the other's.
 */
export function crossingsOf(model: Model, bondId: number, at?: Pt): { other: number; at: Pt }[] {
  const bond = model.bonds.find((b) => b.id === bondId);
  if (!bond) return [];
  const atom = new Map<number, Atom>(model.atoms.map((a) => [a.id, a]));
  const [p, q] = [atom.get(bond.a), atom.get(bond.b)];
  if (!p || !q) return [];
  const mine = structureOf(model, bond.a);
  const out: { other: number; at: Pt }[] = [];
  for (const o of model.bonds) {
    if (o.id === bond.id || !mine.has(o.a) || o.a === bond.a || o.a === bond.b || o.b === bond.a || o.b === bond.b) continue;
    const [r, s] = [atom.get(o.a), atom.get(o.b)];
    if (!r || !s) continue;
    if ([p, q, r, s].every((x) => x.z != null)) continue;
    const c = crossingPoint(p, q, r, s);
    if (c) out.push({ other: o.id, at: c });
  }
  if (at) out.sort((m, n) => Math.hypot(m.at.x - at.x, m.at.y - at.y) - Math.hypot(n.at.x - at.x, n.at.y - at.y));
  return out;
}

/**
 * A bond's menu's two items where the bond right-clicked crosses another that no depth orders, at the crossing nearest the pointer: which holds
 * now, whoever said it, said of the bond clicked (`front`, `behind`), and choosing either (`order`, the store's `orderCrossing`: chosen again, no gap).
 * None where the bond crosses none.
 */
export function crossingMenu(
  model: Model,
  bondId: number,
  at: Pt | undefined,
  order: (bondId: number, otherId: number, how: "front" | "behind") => void,
): { front: boolean; behind: boolean; onFront: () => void; onBehind: () => void } | undefined {
  const nearest = crossingsOf(model, bondId, at)[0];
  if (!nearest) return undefined;
  const now = orderBetween(model, bondId, nearest.other);
  return {
    front: now === "front",
    behind: now === "behind",
    onFront: () => order(bondId, nearest.other, "front"),
    onBehind: () => order(bondId, nearest.other, "behind"),
  };
}
