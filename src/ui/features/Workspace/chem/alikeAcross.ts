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
 * Which atoms are which: the atom map kept on the step's arrow (*Atom map*, chem/atomMap `mapStanding`), where it stands for the drawing
 * as it is - a partial map by the atoms it pairs. Where none is kept, there is no step to draw alike.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowEnds, inReadingOrder } from "../../../../lib/chem/reactionScheme";
import { emptyWorkspaceDocument, relayout, type Relayout } from "../document";
import type { Arrow, Model, Plus } from "../store/types";
import { mapShows, mapStanding, reactionOf } from "./atomMap";
import { readAs, wedgesExchanged } from "./drawing";
import { nextFree } from "./engineLayout";
import { heldInDepth, middleOf, nearestWay, placesAfter, relayoutTurned, whereItLay } from "./wayRound";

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
export function mappedSteps(model: Model, arrows: readonly Arrow[], pluses: readonly Plus[]): MappedStep[] {
  const steps = arrows.flatMap((arrow): (MappedStep & { at: Pt })[] => {
    const map = arrow.atomMap;
    if (!map || !mapShows(mapStanding(arrow, model))) return [];
    const { reactants, products } = reactionOf(model, arrow, pluses, arrows);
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
  const other = (r: string | undefined): "left" | "right" | undefined => (r === "left" ? "right" : r === "right" ? "left" : undefined);
  const given = new Map(change.atoms.map((a) => [a.id, a]));
  const was = new Map(part.atoms.map((a) => [a.id, a]));
  const atoms = [...after].map(([id, p]) => {
    const a = given.get(id) ?? { id, ...p, ...(was.get(id)!.z != null ? { z: was.get(id)!.z } : {}), ...(was.get(id)!.stereoCentre != null ? { stereoCentre: was.get(id)!.stereoCentre } : {}), reads: was.get(id)!.reads };
    const { reads, ...rest } = flipped(a);
    const r = other(reads);
    return { ...rest, ...(r ? { reads: r } : {}) };
  });
  // (the drawing as the change leaves it: each H it adds one atom and one bond, numbered on from the part's own, as the page numbers them)
  const base = nextFree(part);
  const drawn = relayout({ ...emptyWorkspaceDocument(), model: part, nextId: base }, change).model;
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
export function drawnAlike(steps: readonly MappedStep[], laid: readonly Laid[], page: Model): { changes: (Relayout | null)[]; notAlike: { said: string; atoms: number[] } | null } {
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
      const there = new Map([...new Set([...ref.ids].flatMap((id) => (pieceOf.has(id) ? [pieceOf.get(id)!] : [])))].flatMap((k) => [...placesOf(k)]));
      for (const a of page.atoms) if (ref.ids.has(a.id) && !pieceOf.has(a.id)) there.set(a.id, { x: a.x, y: a.y });
      const pairs = mine.filter(([, r]) => ref.ids.has(r) && there.has(r));
      if (!saysWayRound(pairs.map(([p]) => at.get(p)!)) || !saysWayRound(pairs.map(([, r]) => there.get(r)!))) {
        said.add(SHARE_TOO_LITTLE);
        for (const id of [...at.keys(), ...there.keys()]) about.add(id);
        continue;
      }
      const way = nearestWay(there, at, pairs, true);
      if (way.angle === 0 && !way.over) continue;
      const over = way.over ? relayoutTurnedOver(done.part, changes[i]!) : changes[i]!;
      const turned = way.angle ? relayoutTurned(done.part, over, way.angle) : over;
      if (heldInDepth(done.part, changes[i]!) || heldInDepth(done.part, turned)) {
        said.add(ALIKE_NOT_TURNED);
        for (const id of at.keys()) about.add(id);
        continue;
      }
      changes[i] = whereItLay(done.part, turned);
    }
  }
  return { changes, notAlike: said.size ? { said: [...said].join(" "), atoms: [...about] } : null };
}
