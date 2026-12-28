/**
 * *Clean up with options*, *Reaction*, *Alike across the arrow* (docs/EDITOR-2D.md, *Clean up with options*; lib/chem/cleanUpOptions
 * `reaction`): the structures of a reaction step drawn alike. Every structure of the step is cleaned up through the one door as the other
 * options ask (chem/cleanUp `drawnAfresh`); then each structure after the arrow is set the way round - by a step of the lattice, and
 * turned over where that lies nearer - that puts its mapped atoms nearest where their partners lie in the structure before the arrow it
 * shares most mapped atoms with (chem/wayRound `nearestWay`), about its own middle, so that it stays where it stands. Turned over, every
 * wedge and hash on it is exchanged, as *Turn over* exchanges them (chem/drawing `wedgesExchanged`): the same compound, seen from its
 * other side. The structure before the arrow is always the one followed, whichever was asked about; in a scheme of several steps each
 * step follows the structure before its own arrow, set first, so the whole scheme follows its first starting material.
 *
 * Where the skeleton the two share still lies otherwise - a chain bent the other way, a group on the other side - it is held where it
 * lies in the structure before the arrow, and only what the reaction changed is laid out round it (`skeletonHeld`): never where that
 * would be the worse drawing, would bring it onto an arrow or words, or would hold less than half of it.
 *
 * Which atoms are which: the atom map kept on the step's arrow (*Atom map*, chem/atomMap `mapStanding`), where it stands for the drawing
 * as it is - a partial map by the atoms it pairs. Where none is kept, there is no step to draw alike.
 */
import type { Cycle } from "../../../../lib/chem/cycle";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { arrowEnds, inReadingOrder } from "../../../../lib/chem/reactionScheme";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { AT_STANDARD_LENGTH } from "../../../../lib/layout/around";
import { hydrogensWhereUnread } from "../../../../lib/layout/wedgesForFlat";
import { measureLaidOut, type Layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { bisectorMisses, readingsChosen, trigonalBends, type LayoutMetrics } from "../../../../lib/layout/metrics";
import type { LabelSide } from "../../../../lib/layout/names";
import { perceive } from "../../../../lib/layout/perceive";
import { axisWedge, placeStereo, type Tetrahedral } from "../../../../lib/layout/stereo";
import * as ownMath from "../../../../lib/ownMath";
import type { KeptCentre } from "../configuration/kept";
import { emptyWorkspaceDocument } from "../emptyDocument";
import { relayout, type Relayout } from "./relayout";
import type { Arrow, Model, Plus } from "../store/types";
import { mapShows, mapStanding, reactionOf } from "./atomMap";
import { reachesMore, type Beside } from "./besides";
import { readAs, wedgesExchanged } from "./drawing";
import { layoutJob, nextFree, relayoutFrom, stereoAgainst, stereoOf, type LayoutJob } from "./engineLayout";
import { withHydrogensAsAsked } from "./hydrogensAsked";
import { layOutAround } from "./layOut";
import { atomsInDepth, heldInDepth, middleOf, nearestWay, placesAfter, relayoutTurned, whereItLay } from "./wayRound";

type Pt = { x: number; y: number };

/** Said where a structure after the arrow and the one before it share too few mapped atoms to say a way round. */
export const SHARE_TOO_LITTLE = "These structures share too little to be drawn alike.";

/** Said where a structure after the arrow holds a ring system drawn in perspective, which is never turned. */
export const ALIKE_NOT_TURNED = "A structure that holds a ring system drawn in perspective is never turned, so it was not drawn alike.";

/** Points within this of one line, in bonds (their spread across the line that fits them best), are in one line: they say no way round. */
const IN_LINE = 0.05;

/**
 * A step of a drawn reaction whose atom map stands for the drawing: its arrow (by id), its structures before the arrow and after it -
 * each by its atoms' ids, in the order drawn along the arrow (chem/atomMap `reactionOf`) - and each heavy atom after the arrow its map
 * pairs with one of its own element before it, by id (after to before).
 */
export type MappedStep = { arrow: number; before: number[][]; after: number[][]; pairs: ReadonlyMap<number, number> };

/** The steps on the page whose arrows keep an atom map standing for the drawing as it is (`MappedStep`), in reading order. */
export function mappedSteps(model: Model, arrows: readonly Arrow[], pluses: readonly Plus[], cycles?: readonly Cycle[]): MappedStep[] {
  const steps = arrows.flatMap((arrow): (MappedStep & { at: Pt })[] => {
    const map = arrow.atomMap;
    if (!map || !mapShows(mapStanding(arrow, model))) return [];
    const { reactants, products } = reactionOf(model, arrow, pluses, arrows, cycles);
    if (!reactants.length || !products.length) return [];
    const [before, after] = [new Set(reactants.flat()), new Set(products.flat())];
    const mapping = map.maps[map.chosen] ?? map.maps[0] ?? [];
    const pairs = new Map<number, number>();
    mapping.forEach((r, j) => {
      const [p, q] = [map.product.atoms[j], map.reactant.atoms[r]];
      if (r < 0 || !p || !q || p.el !== q.el || p.el === "H") return;
      const [to, from] = [map.product.drawnFrom[j], map.reactant.drawnFrom[r]];
      if (to != null && from != null && after.has(to) && before.has(from)) pairs.set(to, from);
    });
    const { from, to } = arrowEnds(arrow);
    return [{ arrow: arrow.id, before: reactants, after: products, pairs, at: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } }];
  });
  return inReadingOrder(steps, (s) => s.at, NOMINAL_BOND_LENGTH / 2).map(({ at: _at, ...s }) => s);
}

/** A step's structures, both sides. */
const structuresOf = (s: MappedStep) => [...s.before, ...s.after];

/**
 * The steps of `steps` that a Clean-up of the structures holding `atoms` draws alike - every step, where none is said: each step one of
 * them lies in, and each step joined to one of those through a structure of both, however far along the scheme. In reading order.
 */
export function stepsHolding(steps: readonly MappedStep[], atoms: Iterable<number> | null): MappedStep[] {
  if (atoms == null) return [...steps];
  const held = new Set(atoms);
  const taken = new Set<MappedStep>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of steps) {
      if (taken.has(s) || !structuresOf(s).some((ids) => ids.some((id) => held.has(id)))) continue;
      taken.add(s);
      for (const id of structuresOf(s).flat()) held.add(id);
      grew = true;
    }
  }
  return steps.filter((s) => taken.has(s));
}

/** The steps in the order they are drawn alike: each after every step that makes a structure before its arrow - in a cycle, the first in reading order. */
function inSchemeOrder(steps: readonly MappedStep[]): MappedStep[] {
  const todo = [...steps];
  const order: MappedStep[] = [];
  while (todo.length) {
    const made = (s: MappedStep, id: number) => todo.some((t) => t !== s && t.after.some((ids) => ids.includes(id)));
    const next = todo.find((s) => !s.before.flat().some((id) => made(s, id))) ?? todo[0];
    order.push(next);
    todo.splice(todo.indexOf(next), 1);
  }
  return order;
}

/** How far some points lie from the line that fits them best, at most - the root of the least spread across a line: 0 for one or two. */
function offLine(ps: readonly Pt[]): number {
  if (ps.length < 3) return 0;
  const m = middleOf(ps);
  let [xx, xy, yy] = [0, 0, 0];
  for (const p of ps) {
    const [dx, dy] = [p.x - m.x, p.y - m.y];
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }
  // (the smaller eigenvalue of their spread, over how many they are)
  const least = (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  return Math.sqrt(Math.max(0, least) / ps.length);
}

/** Whether some points say a way round: not in one line (`IN_LINE`) - so three or more, as one or two always lie in one. */
export const saysWayRound = (ps: readonly Pt[]) => offLine(ps) > IN_LINE * NOMINAL_BOND_LENGTH;

/**
 * `change`, made to `part`, with the whole of `part` turned over, left for right, about the upright line through the middle of its atoms
 * as the change leaves them - as *Turn over* turns a structure over (utils/selection `turnedOver`): every atom, each H it adds and each
 * star it puts, mirrored; each wedge and hash on it - an H's added for it too - exchanged so that it states the same centre the other way
 * (chem/drawing `wedgesExchanged`); of two bonds that cross, the one behind in front; a label reading left reading right. The same compound,
 * seen from its other side.
 */
export function relayoutTurnedOver(part: Model, change: Relayout): Relayout {
  const after = placesAfter(part, change);
  const mid = middleOf(after.values());
  const flipped = <T extends Pt>(p: T): T => ({ ...p, x: 2 * mid.x - p.x });
  const other = (r: LabelSide | undefined): LabelSide | undefined => (r === "left" ? "right" : r === "right" ? "left" : r);
  const given = new Map(change.atoms.map((a) => [a.id, a]));
  const was = new Map(part.atoms.map((a) => [a.id, a]));
  const atoms = [...after].map(([id, p]) => {
    const a = given.get(id) ?? { id, ...p, ...(was.get(id)!.z != null ? { z: was.get(id)!.z } : {}), ...(was.get(id)!.stereoCentre != null ? { stereoCentre: was.get(id)!.stereoCentre } : {}), reads: was.get(id)!.reads };
    const { reads, ...rest } = flipped(a);
    const r = other(reads);
    // (a flat drawing's bridge in front is behind from the other side: wayRound `atomsInDepth`)
    return { ...rest, ...(rest.z != null ? { z: -rest.z } : {}), ...(r ? { reads: r } : {}) };
  });
  // (the drawing as the change leaves it: each H it adds one atom and one bond, numbered on from the part's own, as the page numbers them)
  const base = nextFree(part);
  const drawn = drawnBy(part, change);
  const addedBond = (i: number) => base + 2 * i + 1;
  const ids = new Set(drawn.bonds.map((b) => b.id));
  const exchanged = new Map(wedgesExchanged(drawn, ids).map((w) => [w.id, w]));
  const now = new Map(drawn.bonds.map((b) => [b.id, b]));
  const patched = (id: number) => {
    const [w, b] = [exchanged.get(id)!, now.get(id)!];
    return { stereo: w.stereo ?? b.stereo, narrow: "narrow" in w ? w.narrow : b.narrow, display: "display" in w ? w.display : b.display };
  };
  const kept = new Set(part.bonds.map((b) => b.id));
  const bonds = [
    ...change.bonds.map((b) => (exchanged.has(b.id) ? { id: b.id, ...patched(b.id) } : b)),
    ...[...exchanged.keys()].filter((id) => kept.has(id) && !change.bonds.some((b) => b.id === id)).map((id) => ({ id, ...patched(id) })),
  ];
  return {
    ...change,
    atoms,
    bonds,
    ...(change.added
      ? {
          added: change.added.map((h, i) => {
            const w = exchanged.get(addedBond(i));
            if (!w) return flipped(h);
            const p = patched(addedBond(i));
            const { narrow: _narrow, ...rest } = flipped(h);
            return { ...rest, stereo: p.stereo ?? h.stereo, ...(p.narrow === h.on ? { narrow: h.on } : {}) };
          }),
        }
      : {}),
    ...(change.eta ? { eta: change.eta.map(flipped) } : {}),
    // (and what passed behind passes in front, as in *Turn over*: chem/crossings)
    ...(change.gaps ? { gaps: { ...change.gaps, behind: change.gaps.behind.map(({ back, front }) => ({ back: front, front: back })) } } : {}),
  };
}

/** `part` with `change` made to it: each H it adds one atom and one bond, numbered on from the part's own. */
const drawnBy = (part: Model, change: Relayout): Model => relayout({ ...emptyWorkspaceDocument(), model: part, nextId: nextFree(part) }, change).model;

/**
 * How the Clean-up under way draws: in the page's style, the H's something on the page refers to drawn (chem/cleanUp `hydrogensReferredTo`),
 * as its options ask, beside the arrows, "+" signs and words the page has (`beside`: chem/besides). `signal`: ended once nobody waits for
 * it any more; what is asked of the engine is let go of, and it is refused.
 */
export type AsAsked = { style?: DrawingStyle; referred?: ReadonlySet<number>; options?: Pick<CleanUpOptions, "hydrogens" | "chairs">; beside?: Beside; signal?: AbortSignal };

/** A structure a Clean-up asked about, as it is on the page (`part`), and as it was laid out (`done`: its edits) - none where it was left as drawn. */
export type Laid = { part: Model; done: { part: Model; change: Relayout } | null };

/**
 * The steps `steps` drawn alike (`inSchemeOrder`), each structure of `laid` laid out already: each laid out after an arrow, the first
 * time a step's map pairs atoms of it, set the way round that puts its mapped atoms nearest their partners in the structure before
 * that arrow it shares most with - as that one lies now, set itself where a step before made it. A structure not laid out stays as it
 * is, and is followed as it is on the page (`page`), as is one not asked about. Left as laid out, and said (`notAlike`): one whose
 * mapped atoms with that structure are fewer than three not in one line; one that holds a ring system in perspective, where it would be
 * turned: as it lies, or as it would lie once turned (`heldInDepth`). One with no way round of its own - an atom, atoms in a line - or no
 * atom mapped by any step, left as laid out, nothing said. The edits of each (`changes`, by `laid`; none for one not laid out).
 */
export async function drawnAlike(steps: readonly MappedStep[], laid: readonly Laid[], page: Model, asked: AsAsked = {}): Promise<{ changes: (Relayout | null)[]; notAlike: { said: string; atoms: number[] } | null }> {
  const pieceOf = new Map<number, number>();
  laid.forEach((l, i) => l.part.atoms.forEach((a) => pieceOf.set(a.id, i)));
  const changes = laid.map((l) => l.done?.change ?? null);
  const placesOf = (i: number) => {
    const d = laid[i].done;
    return d ? placesAfter(d.part, changes[i]!) : new Map(laid[i].part.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
  };
  const set = new Set<number>();
  const said = new Set<string>();
  const about = new Set<number>();
  for (const step of inSchemeOrder(steps)) {
    for (const i of new Set(step.after.flat().flatMap((id) => (pieceOf.has(id) ? [pieceOf.get(id)!] : [])))) {
      if (set.has(i)) continue;
      const at = placesOf(i);
      const mine = [...step.pairs].filter(([p]) => at.has(p));
      // (one the step's map pairs no atom of - one read beside its products, but made by a later step - is left to the step that does)
      if (!mine.length) continue;
      set.add(i);
      const done = laid[i].done;
      if (!done) continue;
      const heavy = done.part.atoms.filter((a) => readAs(a) !== "H" && at.has(a.id)).map((a) => at.get(a.id)!);
      if (!saysWayRound(heavy)) continue;
      // (the structure before the arrow it shares most mapped atoms with - on a tie, the first along the arrow - as it lies now)
      const shared = step.before.map((ids) => new Set(ids)).map((ids) => ({ ids, n: mine.filter(([, r]) => ids.has(r)).length }));
      const ref = shared.reduce((best, s) => (s.n > best.n ? s : best));
      const theirs = [...new Set([...ref.ids].flatMap((id) => (pieceOf.has(id) ? [pieceOf.get(id)!] : [])))];
      const there = new Map(theirs.flatMap((k) => [...placesOf(k)]));
      for (const a of page.atoms) if (ref.ids.has(a.id) && !pieceOf.has(a.id)) there.set(a.id, { x: a.x, y: a.y });
      const pairs = mine.filter(([, r]) => ref.ids.has(r) && there.has(r));
      if (!saysWayRound(pairs.map(([p]) => at.get(p)!)) || !saysWayRound(pairs.map(([, r]) => there.get(r)!))) {
        said.add(SHARE_TOO_LITTLE);
        for (const id of [...at.keys(), ...there.keys()]) about.add(id);
        continue;
      }
      const way = nearestWay(there, at, pairs, true);
      const turning = way.angle !== 0 || way.over;
      const over = way.over ? relayoutTurnedOver(done.part, changes[i]!) : changes[i]!;
      const turned = way.angle ? relayoutTurned(done.part, over, way.angle) : over;
      if (heldInDepth(done.part, changes[i]!) || (turning && heldInDepth(done.part, turned))) {
        if (!turning) continue;
        said.add(ALIKE_NOT_TURNED);
        for (const id of at.keys()) about.add(id);
        continue;
      }
      if (turning) changes[i] = whereItLay(done.part, turned);
      // (and where the skeleton they share still lies otherwise, held where it lies in that structure, the rest laid out round it)
      // (as each structure before the arrow lies now: a chair this Clean-up made among them)
      const inDepth = () => {
        const asItLies = [...theirs.map((k) => (laid[k].done ? drawnBy(laid[k].done!.part, changes[k]!) : laid[k].part)), pagePart(page, (id) => ref.ids.has(id) && !pieceOf.has(id))];
        const deep = new Set(asItLies.flatMap((m) => [...atomsInDepth(m)]));
        return pairs.some(([, r]) => deep.has(r));
      };
      changes[i] = (await skeletonHeld(done.part, changes[i]!, there, pairs, page, inDepth, asked)) ?? changes[i];
    }
  }
  return { changes, notAlike: said.size ? { said: [...said].join(" "), atoms: [...about] } : null };
}

/** The atoms of `page` that `of` takes, and the bonds between them. */
const pagePart = (page: Model, of: (id: number) => boolean): Model => ({ ...page, atoms: page.atoms.filter((a) => of(a.id)), bonds: page.bonds.filter((b) => of(b.a) && of(b.b)) });

/** Within this of its partner's place, in bonds, a mapped atom lies as it does: a twentieth of a bond, no difference an eye finds. */
const LIES_ALIKE = 0.05;

/** How much a drawing with its skeleton held may lose to the drawing without, on each measure that is an average (lib/layout/metrics): nothing an eye finds. */
const NO_WORSE = { ringError: 0.01, angleError: 2, macroAngleError: 3 } as const;

/**
 * How much further off its place, in degrees, a bond may stand with the skeleton held than without (`bondsOff`): the third of a step of
 * the lattice. Beside a chair or a five-membered ring bonds stand off the lattice; held so where that ring is gone, they look bent.
 */
const BENT = 10;

/**
 * The most bonds a changed part may have to what is held: as many as one atom has. It is set down by every two of them
 * (lib/layout/around `setDown`), each way measured, so that more of them cost seconds in a large structure; and a part with
 * more is hardly what one reaction changed.
 */
const MOST_JOINS = 4;

/**
 * How many times a changed part is tried at most: one that would not read as the structure does while another is still to be set down may
 * once it is. Which is set down first is the atoms' numbering, and the drawing is not to hang on it.
 */
const MOST_TRIES = 3;

/** What a reader cannot miss, each counted: a drawing with its skeleton held has no more of any than the drawing without. */
const FAULTS = ["overlaps", "crossings", "clashes", "wrongDoubles", "misshapenRings"] as const satisfies readonly (keyof LayoutMetrics)[];

/**
 * How far off its place each atom of `input` that has one has a bond, in degrees, drawn at `at`: a ring's bond out off its line, an acyl's or
 * an alkene's off 120 (lib/layout/metrics), a ring fusion's one bond out, a steroid's methyl, off the middle of the two ring bonds it
 * stands between, and a chain's off 120 - a group turned aside to keep clear, as Clean-up of a part turns one where no way is free.
 */
function bondsOff(input: LayoutInput, at: readonly Pt[]): Map<number, number> {
  const g = { x: at.map((p) => p.x), y: at.map((p) => p.y), edges: input.bonds.map((b) => [b.a, b.b] as const), orders: input.bonds.map((b) => b.order), elements: input.atoms.map((a) => a.el) };
  const misses = new Map([...bisectorMisses(g).atoms, ...trigonalBends(g).atoms].map(({ atom, by }) => [atom, by]));
  const facts = factsOf(input);
  const inRing = new Map<number, Set<number>>();
  for (const ring of facts.rings) ring.forEach((a, i) => { for (const step of [1, ring.length - 1]) inRing.set(a, (inRing.get(a) ?? new Set()).add(ring[(i + step) % ring.length])); });
  for (const [a, inside] of inRing) {
    const outside = facts.around[a].filter((b) => !inside.has(b) && input.atoms[b].el !== "H");
    if (inside.size !== 3 || outside.length !== 1) continue;
    const way = (b: number) => ownMath.atan2(at[b].y - at[a].y, at[b].x - at[a].x);
    const turns = [...inside].map((b) => (way(b) - way(outside[0]) + 4 * Math.PI) % (2 * Math.PI));
    misses.set(a, (Math.abs(Math.min(...turns) + Math.max(...turns) - 2 * Math.PI) * 90) / Math.PI);
  }
  const doubles = input.atoms.map((_, a) => input.bonds.reduce((n, b) => (b.a === a || b.b === a ? n + b.order - 1 : n), 0));
  facts.around.forEach((next, a) => {
    const out = next.filter((b) => input.atoms[b].el !== "H");
    // (not one in a ring or trigonal, read above, nor a linear one, nor one of four bonds, drawn as a cross)
    if (misses.has(a) || inRing.has(a) || doubles[a] > 1 || out.length < 2 || out.length > 3) return;
    const ways = out.map((b) => ownMath.atan2(at[b].y - at[a].y, at[b].x - at[a].x)).sort((p, q) => p - q);
    const gaps = ways.map((w, i) => (((i + 1 < ways.length ? ways[i + 1] : ways[0] + 2 * Math.PI) - w) * 180) / Math.PI);
    misses.set(a, out.length === 3 ? Math.max(...gaps.map((g) => Math.abs(g - 120))) : Math.abs(Math.min(...gaps) - 120));
  });
  return misses;
}

/** How many of `pairs` lie as their partners do, the drawing set down where most do. */
function liesAlike(at: ReadonlyMap<number, Pt>, there: ReadonlyMap<number, Pt>, pairs: readonly (readonly [number, number])[]): number {
  const moves = pairs.map(([p, r]) => ({ x: at.get(p)!.x - there.get(r)!.x, y: at.get(p)!.y - there.get(r)!.y }));
  const near = LIES_ALIKE * NOMINAL_BOND_LENGTH;
  return Math.max(0, ...moves.map((m) => moves.filter((o) => ownMath.hypot(o.x - m.x, o.y - m.y) <= near).length));
}

/** The atoms of `ids` (of `page`) in a ring there, by id. */
function inRings(page: Model, ids: ReadonlySet<number>): Set<number> {
  const atoms = page.atoms.filter((a) => ids.has(a.id));
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const bonds = page.bonds.filter((b) => index.has(b.a) && index.has(b.b)).map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }));
  return new Set(factsOf({ atoms: atoms.map((a) => ({ el: readAs(a) })), bonds }).ringSystems.flatMap((s) => s.atoms.map((i) => atoms[i].id)));
}

/**
 * The atoms of `input` (`ids`, by id) that may stand where their partners stand (`partner`, of `page`), as the pieces they make by the
 * bonds both structures have, the largest first: each mapped atom - a ring's, only where every ring joined to it is there before the
 * arrow with the same atoms and the same bonds, so that a ring made, opened, widened or closed is laid out whole and stays regular, and
 * the atoms of a ring opened, a chain now, are laid out as a chain; not one that is linear on one side of the arrow alone. Of two pieces a new bond joins, the
 * larger: their places are no bond apart.
 */
function sharedSkeleton(input: LayoutInput, ids: readonly number[], partner: ReadonlyMap<number, number>, page: Model, ringed: ReadonlySet<number>): number[][] {
  const pairKey = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const before = new Map(page.bonds.map((b) => [pairKey(b.a, b.b), b]));
  const of = ids.map((id) => partner.get(id));
  const both = (b: { a: number; b: number }) => of[b.a] != null && of[b.b] != null;
  const stays = new Set(ids.flatMap((_, i) => (of[i] != null ? [i] : [])));
  for (const sys of factsOf(input).ringSystems) {
    const inside = new Set(sys.atoms);
    const mine = input.bonds.filter((b) => inside.has(b.a) && inside.has(b.b));
    const theirs = new Set(sys.atoms.map((a) => of[a]));
    const same = mine.every((b) => both(b) && before.has(pairKey(of[b.a]!, of[b.b]!))) && page.bonds.filter((b) => theirs.has(b.a) && theirs.has(b.b)).length === mine.length;
    if (!same) for (const a of sys.atoms) stays.delete(a);
  }
  const inRing = new Set(factsOf(input).ringSystems.flatMap((s) => s.atoms));
  for (const i of [...stays]) if (!inRing.has(i) && ringed.has(of[i]!)) stays.delete(i);
  const straight = (orders: readonly number[]) => orders.includes(3) || orders.filter((o) => o === 2).length > 1;
  for (const i of [...stays]) {
    const now = input.bonds.filter((b) => b.a === i || b.b === i).map((b) => b.order);
    if (straight(now) !== straight(page.bonds.filter((b) => b.a === of[i] || b.b === of[i]).map((b) => b.order))) stays.delete(i);
  }
  const kept = input.bonds.filter((b) => stays.has(b.a) && stays.has(b.b) && before.has(pairKey(of[b.a]!, of[b.b]!)));
  const pieces = piecesBy([...stays], kept).sort((p, q) => q.length - p.length);
  const made = input.bonds.filter((b) => stays.has(b.a) && stays.has(b.b) && !before.has(pairKey(of[b.a]!, of[b.b]!)));
  return pieces.filter((piece, k) => !made.some((b) => pieces.slice(0, k).some((q) => (q.includes(b.a) && piece.includes(b.b)) || (q.includes(b.b) && piece.includes(b.a)))));
}

/** `atoms` as the pieces `bonds` join them in. */
function piecesBy(atoms: readonly number[], bonds: readonly { a: number; b: number }[]): number[][] {
  const next = new Map<number, number[]>(atoms.map((a) => [a, []]));
  for (const b of bonds) {
    if (!next.has(b.a) || !next.has(b.b)) continue;
    next.get(b.a)!.push(b.b);
    next.get(b.b)!.push(b.a);
  }
  const seen = new Set<number>();
  return atoms.flatMap((a) => {
    if (seen.has(a)) return [];
    const piece = new Set([a]);
    for (const u of piece) for (const v of next.get(u)!) piece.add(v);
    for (const u of piece) seen.add(u);
    return [[...piece]];
  });
}

/**
 * `input` with every atom where `at` puts it, flat: its centres' wedges and H's as the layout places them - an H drawn where a wedge alone
 * would not be read (lib/layout/stereo `placeStereo`, lib/layout/wedgesForFlat `hydrogensWhereUnread`) - its axes' wedges, and each label on an
 * upright bond read the way that runs into less (lib/layout/metrics `readingsChosen`).
 */
function drawnThere(input: LayoutInput, at: readonly Pt[]): Layout2D {
  const n = input.atoms.length;
  const mol = perceive(input);
  const pos = new Map(at.map((p, i) => [i, p]));
  const tetra = new Map<number, Tetrahedral>(input.atoms.flatMap((a, c) => (a.tetra ? [[c, a.tetra] as const] : [])));
  const atoms = input.atoms.map((a, i) => ({ ...at[i], el: a.el, hs: mol.hs[i], ...(a.charge ? { charge: a.charge } : {}) }));
  const { wedges, hydrogens } = hydrogensWhereUnread(atoms, input.bonds.map(({ a, b, order }) => ({ a, b, order })), tetra, placeStereo(mol, pos, tetra), 1);
  const axes = (input.axes ?? []).flatMap((x) => axisWedge(mol, pos, x) ?? []);
  const reads = readingsChosen({
    x: at.map((p) => p.x),
    y: at.map((p) => p.y),
    edges: input.bonds.map((b) => [b.a, b.b]),
    elements: input.atoms.map((a) => a.el),
    hydrogens: input.atoms.map((_, i) => mol.hs[i] - (hydrogens.some((h) => h.on === i) ? 1 : 0)),
    labelled: input.atoms.map((a) => (a.el !== "C" && a.el !== "*") || !!a.charge),
    sides: input.atoms.map((a) => a.labelSide),
  });
  return { x: at.map((p) => p.x), y: at.map((p) => p.y), depth: new Array(n).fill(null), solid: new Array(n).fill(false), bold: [], toward: [], dashed: [], wedges: [...wedges, ...axes], hydrogens, reads };
}

/**
 * What a drawing keeps of a centre (`kept`: configuration/kept), said without the H's of it that are taken away (`gone`): such an H is the
 * centre's own again, and named so - last, and by no id - the sense turned where that takes it from another place.
 */
function withOwnH(kept: KeptCentre, gone: ReadonlySet<number>): KeptCentre {
  if (typeof kept !== "object" || !("set" in kept) || kept.set.neighbours.includes(-1)) return kept;
  const i = kept.set.neighbours.findIndex((id) => gone.has(id));
  if (i < 0) return kept;
  const neighbours = [...kept.set.neighbours];
  const last = neighbours.length - 1;
  neighbours[i] = neighbours[last];
  neighbours[last] = -1;
  return { set: { neighbours, sense: i === last ? kept.set.sense : kept.set.sense === 1 ? -1 : 1 } };
}

/**
 * What a skeleton held in `part` is drawn from: `part` as `change` lays it out, read again - what that drawing states of each centre,
 * double bond and axis, whether the page's drawing said it or what a drawing kept as it came was given (chem/givenKept), to be stated by
 * the new one, and none more - with the H's it has drawn and those it takes away its centres' own, *Hydrogens* as asked. None where the
 * drawing holds a ring or a chain bound to its metal by all its atoms: that is drawn as a whole. (One in perspective is never asked about:
 * `heldInDepth`.)
 */
function jobAgain(part: Model, change: Relayout, { referred, options }: AsAsked): LayoutJob | null {
  const gone = new Set(change.removed ?? []);
  const drawn = drawnBy(part, change);
  // (what the page's drawing keeps of a centre names its neighbours: an H of them taken away, no longer there to be named)
  const kept = gone.size ? { ...drawn, atoms: drawn.atoms.map((a) => (a.config ? { ...a, config: withOwnH(a.config, gone) } : a)) } : drawn;
  const says = layoutJob(kept, undefined, false, true, referred);
  const own = new Set(part.atoms.map((a) => a.id));
  if (change.eta?.length || says.bound || says.ids.some((id) => !own.has(id))) return null;
  const folded = new Map([...says.folded].map(([c, hs]) => [c, hs.filter((h) => own.has(h))]));
  for (const b of part.bonds)
    for (const [h, on] of [[b.a, b.b], [b.b, b.a]]) {
      const c = gone.has(h) ? says.ids.indexOf(on) : -1;
      if (c >= 0) folded.set(c, [...(folded.get(c) ?? []), h]);
    }
  if (says.ids.length + [...folded.values()].flat().length !== part.atoms.length) return null;
  // (a depth the page's drawing had, and this one no longer has, keeps no ring: `LayoutJob.depthLost`)
  const deep = part.atoms.flatMap((a) => (a.z != null ? [a.id] : []));
  return withHydrogensAsAsked({ ...says, folded, stated: true, ...(deep.length ? { depthLost: new Set(deep) } : {}), input: { ...says.input, sugarsFlat: true } }, options?.hydrogens ?? "auto");
}

/**
 * `part`, laid out by `change` the way round of the structure before its arrow, with the skeleton the two share held: each mapped atom the
 * reaction leaves as it is (`sharedSkeleton`) where its partner stands in that structure (`there`; as one, the drawing about its own
 * middle), and only the rest laid out between them (lib/layout/around `layoutAround`). Tried with all of the skeleton held, with its
 * largest piece alone, and with the changed part put in and each piece of the skeleton carried on its new bond as it is drawn; of these,
 * the one that leaves the most mapped atoms as their partners lie. None - the drawing stays as it is - where none leaves more so than
 * `change` does, or fewer than half the structure's atoms other than H - a small group held would turn the rest off its own way round -
 * or where each would be the worse drawing: a fault more (`FAULTS`), rings or angles less regular (`NO_WORSE`), a bond bent (`BENT`) or
 * stretched to hold a place, a centre, a double bond or an axis that would not read as it does (engineLayout `relayoutFrom`), nor as the
 * drawing without states it - or where it would come onto an arrow, a "+" or words that one stands clear of (chem/besides). None either
 * where a mapped atom stands before the arrow in a ring system in perspective, or on one, placed as that drawing has it (`inDepth`).
 */
async function skeletonHeld(part: Model, change: Relayout, there: ReadonlyMap<number, Pt>, pairs: readonly (readonly [number, number])[], page: Model, inDepth: () => boolean, asked: AsAsked): Promise<Relayout | null> {
  const at = placesAfter(part, change);
  const alikeNow = liesAlike(at, there, pairs);
  if (alikeNow === pairs.length) return null;
  const job = jobAgain(part, change, asked);
  if (!job) return null;
  const { input, ids } = job;
  const partner = new Map(pairs);
  const pieces = sharedSkeleton(input, ids, partner, page, inRings(page, new Set(there.keys())));
  if (!pieces.length || pieces[0].length < 3 || inDepth()) return null;
  const k = NOMINAL_BOND_LENGTH;
  const drawnBonds = (c: Relayout) => {
    const now = placesAfter(part, c);
    return ids.map((id) => ({ x: now.get(id)!.x / k, y: now.get(id)!.y / k }));
  };
  const measured = (c: Relayout) => measureLaidOut(input, drawnThere(input, drawnBonds(c)));
  let today: LayoutMetrics | null = null; // (measured once a way is found that would leave more alike)
  let free: Model | null = null; // (the drawing without, as the page would have it: once a way is found no worse)
  const offToday = bondsOff(input, drawnBonds(change));
  const heavy = part.atoms.filter((a) => a.el !== "*" && readAs(a) !== "H").length;
  // (what is marked on the drawing without, marked on this one too: the drawing on the page is what each is about)
  const marks = new Map(change.atoms.map(({ id, arrangementOpen, configurationOpen, unwedged }) => [id, { ...(arrangementOpen ? { arrangementOpen } : {}), ...(configurationOpen ? { configurationOpen } : {}), ...(unwedged ? { unwedged } : {}) }]));
  const marked = (c: Relayout): Relayout => ({ ...c, atoms: c.atoms.map(({ arrangementOpen: _a, configurationOpen: _c, unwedged: _u, ...a }) => ({ ...a, ...marks.get(a.id) })) });
  let best: { change: Relayout; alike: number } | null = null;
  for (const way of [{ pieces, held: true as const }, { pieces: pieces.slice(0, 1), held: true as const }, { pieces, held: undefined }]) {
    if (way.held && way.pieces === pieces && pieces.length === 1) continue;
    // (most of the drawing the changed part's: a small group held would only turn the rest of it off its own way round)
    if (2 * way.pieces.flat().length < heavy) continue;
    if (best && best.alike >= pieces.flat().length) break; // (all of it held already)
    const places = await laidRound(input, ids, at, there, partner, way.pieces, way.held, asked.signal);
    if (!places) continue;
    let tried: Relayout;
    try {
      tried = marked(relayoutFrom(part, part, job, drawnThere(input, places), asked.style, asked.options?.chairs === "flat", true));
    } catch {
      continue; // (it would not read as the structure does, or an atom would lie on another)
    }
    const alike = liesAlike(placesAfter(part, tried), there, pairs);
    if (2 * alike < heavy) continue; // (carried on its new bonds, less of it may lie so than was held)
    if (alike <= Math.max(alikeNow, best?.alike ?? 0)) continue;
    if ([...bondsOff(input, drawnBonds(tried))].some(([i, by]) => by > (offToday.get(i) ?? 0) + BENT)) continue;
    const [without, m] = [(today ??= measured(change)), measured(tried)];
    if (FAULTS.some((f) => m[f] > without[f])) continue;
    if ((Object.keys(NO_WORSE) as (keyof typeof NO_WORSE)[]).some((f) => m[f] > without[f] + NO_WORSE[f])) continue;
    const drawn = drawnBy(part, (tried = whereItLay(part, tried)));
    free ??= drawnBy(part, change);
    if (stereoAgainst(stereoOf(free), stereoOf(drawn))) continue; // (the last word on what is stated, whatever it was laid out from)
    if (asked.beside && asked.style && reachesMore(part, free, drawn, asked.beside, asked.style)) continue;
    best = { change: tried, alike };
  }
  return best?.change ?? null;
}

/** Whether the groups `refs` at the two ends of the bond `b` lie on one side of it. */
function cisNow(b: { a: number; b: number }, refs: readonly [number, number], at: readonly Pt[]): boolean {
  const side = (r: number) => (at[b.b].x - at[b.a].x) * (at[r].y - at[b.a].y) - (at[b.b].y - at[b.a].y) * (at[r].x - at[b.a].x);
  return side(refs[0]) * side(refs[1]) > 0;
}

/** `p` turned over the line through `a` and `b`. */
function mirroredAcross(p: Pt, a: Pt, b: Pt): Pt {
  const [ux, uy] = [b.x - a.x, b.y - a.y];
  const t = ((p.x - a.x) * ux + (p.y - a.y) * uy) / (ux * ux + uy * uy);
  return { x: 2 * (a.x + t * ux) - p.x, y: 2 * (a.y + t * uy) - p.y };
}

/**
 * Where each atom of `input` comes to stand, in bonds, with `pieces` where their partners stand and every other laid out between them, a
 * joined part at a time - or, not `held`, each piece carried on its new bond. None where a part has too many bonds to what is held
 * (`MOST_JOINS`), or cannot be laid out so whatever else is set down first (`MOST_TRIES`), or only by a bond stretched to reach or drawn
 * longer to keep clear.
 */
async function laidRound(
  input: LayoutInput,
  ids: readonly number[],
  at: ReadonlyMap<number, Pt>,
  there: ReadonlyMap<number, Pt>,
  partner: ReadonlyMap<number, number>,
  pieces: readonly (readonly number[])[],
  held: true | undefined,
  signal: AbortSignal | undefined,
): Promise<Pt[] | null> {
  const k = NOMINAL_BOND_LENGTH;
  const inRing = new Set(factsOf(input).ringSystems.flatMap((s) => s.atoms));
  const still = new Set(pieces.flat());
  // (a part is joined to what is held by single bonds: a held atom a multiple bond joins to it goes with it - one of a ring held stays, the bond taken as single while the part is laid out, which is then turned over it where it is cis for trans)
  for (let grew = true; grew; ) {
    grew = false;
    for (const b of input.bonds) {
      if (b.order === 1 || still.has(b.a) === still.has(b.b)) continue;
      const f = still.has(b.a) ? b.a : b.b;
      if (inRing.has(f)) continue;
      still.delete(f);
      grew = true;
    }
  }
  if (!still.size) return null;
  const mine = middleOf([...still].map((i) => at.get(ids[i])!));
  const theirs = middleOf([...still].map((i) => there.get(partner.get(ids[i])!)!));
  const places: Pt[] = ids.map((id, i) => {
    const p = still.has(i) ? there.get(partner.get(id)!)! : { x: at.get(id)!.x - mine.x + theirs.x, y: at.get(id)!.y - mine.y + theirs.y };
    return { x: p.x / k, y: p.y / k };
  });
  const rest = ids.flatMap((_, i) => (still.has(i) ? [] : [i]));
  const bonds = input.bonds.map((b) => (b.order !== 1 && still.has(b.a) !== still.has(b.b) ? { a: b.a, b: b.b, order: 1 as const } : b));
  const parts = piecesBy(rest, input.bonds).map((piece) => ({ piece, joins: input.bonds.filter((b) => piece.includes(b.a) !== piece.includes(b.b)) }));
  if (parts.some(({ joins }) => joins.length > MOST_JOINS)) return null;
  if (!held && parts.every(({ joins }) => joins.length < 2)) return null; // (nothing to carry: each is set down as with the rest held)
  // (the wedges and H's of the centres amid what is held, which no way of setting a part down changes: placed once, not for every way tried)
  const amid = new Set(still);
  for (const b of input.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) if (!still.has(q)) amid.delete(p);
  const keptOf = (d: Layout2D) => ({ wedges: d.wedges.filter((w) => amid.has(w.from)), hydrogens: d.hydrogens.filter((h) => amid.has(h.on)) });
  let stereo = keptOf(drawnThere(input, places));
  // (one refused goes to the end: tried again once another is set down, `MOST_TRIES` times at most)
  const queue = parts.map((p) => ({ ...p, tries: 0, seen: -1 }));
  for (let down = 0; queue.length; ) {
    const next = queue.shift()!;
    if (next.seen === down || next.tries === MOST_TRIES) return null; // (nothing set down since it was refused: it would be again)
    const { piece, joins } = next;
    const r = await layOutAround({ ...input, bonds }, piece, { at: places, stereo, unit: 1, ...(held ? { held } : {}) }, signal);
    // (a bond to what is held drawn longer to keep clear, as Clean-up of a part draws one where no way is free: a bond stretched too)
    const stretched = !("refused" in r) && held && joins.some(({ a, b }) => Math.abs(ownMath.hypot(r.layout.x[a] - r.layout.x[b], r.layout.y[a] - r.layout.y[b]) - 1) > AT_STANDARD_LENGTH);
    if ("refused" in r || stretched) {
      queue.push({ ...next, tries: next.tries + 1, seen: down });
      continue;
    }
    if (held && r.mismatch > AT_STANDARD_LENGTH) return null; // (its places do not meet: no other order brings them together)
    down++;
    places.forEach((_, i) => (places[i] = { x: r.layout.x[i], y: r.layout.y[i] }));
    stereo = keptOf(r.layout);
    if (joins.length === 1 && joins[0].stereo && cisNow(joins[0], joins[0].stereo.refs, places) !== joins[0].stereo.cis) {
      const [p, q] = [places[joins[0].a], places[joins[0].b]];
      for (const i of piece) places[i] = mirroredAcross(places[i], p, q);
    }
  }
  return places;
}
