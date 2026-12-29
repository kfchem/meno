/**
 * A part of a structure drawn afresh between neighbours that stay where the
 * chemist drew them (docs/LAYOUT-2D.md, *A part between fixed neighbours*):
 * the new scaffold of a scaffold swap, its substituents as they were.
 *
 * The part is laid out by the engine as it would draw it on its own
 * (`layout2D`), each bond to the rest a stub, and set down onto the rest:
 * on one bond, exactly; on two or more, by the rigid motion that best puts
 * its stubs where the rest's atoms are, each branch of the rest then moved
 * rigidly onto its new bond, keeping its own drawing and, as near as that
 * bond allows, its direction (the maintainer's rulings, 2026-10-23). The
 * part is never bent to meet the rest. Where the drawing cannot be made so
 * - a part joined to the rest through a ring that is not taken whole, by a
 * double bond, a metal complex or a cage in it, its stubs too far from
 * where the rest's atoms are - nothing is drawn, and why is said, in a
 * chemist's words: Clean-up of a part then moves nothing (the maintainer,
 * 2026-12-02).
 */
import { onLongChain } from "./assemble";
import { restored, symmetryOrbits } from "./canonical";
import { notAsGiven } from "./readBack";
import { layout2D, measureLaidOut, type Layout2D } from "./engine";
import { angleOf, cross, dist, rotate, sub, wrap, type Point } from "./geometry";
import { nearest, waysHeld } from "./heldRest";
import { inOneForm } from "./oneForm";
import { isMetal, key, perceive, type LayoutAtom, type LayoutBond, type LayoutInput, type Molecule } from "./perceive";
import { placeStereo, type Stereo, type Tetrahedral, type Wedge } from "./stereo";
import * as ownMath from "../ownMath";

/**
 * The rest of a structure as the chemist drew it: where each atom not in the part is (any unit; the part's own are not read), and its
 * wedges and drawn H's; `unit`, how long the standard bond is in that unit - by default the rest's bonds' middle length, so that the
 * part is drawn at the rest's size.
 */
export type FixedDrawing = {
  at: readonly (Point | null | undefined)[];
  stereo?: Stereo;
  unit?: number;
  /**
   * The rest held as it is drawn: no branch is moved onto a new bond, the part only set down between the rest's atoms - and a centre
   * beside the part keeps its wedges on its own bonds, one on its bond to the part turned to hashes and back where only that keeps its
   * configuration (Clean-up of a part: the maintainer, 2026-12-02, nothing outside the part moves).
   */
  held?: true;
  /** Of a rest held, the atoms drawn in perspective - a chair's, a solid's: a bond from one to the part keeps the way it was drawn, which says where its group stands. */
  deep?: readonly number[];
};

/**
 * A part drawn between the rest's atoms: the whole structure's drawing, in
 * the rest's unit; the atoms drawn afresh (`part`), those of them taken in
 * because a ring system cannot be cut (`taken`), each branch of the rest
 * moved onto its new bond (`moved`), how far the part's stubs were from
 * the rest's atoms, in bonds (`mismatch`), and where the drawing is
 * crowded (`crowded`, in words); the atoms of the branches turned over
 * their new bond (`flipped`). Or why it cannot be drawn so (`refused`),
 * said of the part as a chemist would say it.
 */
export type Around = { layout: Layout2D; part: number[]; taken: number[]; moved: number[][]; flipped: number[]; mismatch: number; crowded: string[] } | { refused: string };

/** How far, in bonds, the part's stubs may be from the rest's atoms they stand for: past it the substituents would end up elsewhere than drawn. */
export const MISMATCH_LIMIT = 1;

/** How many ways of pairing the part's stubs with the rest's atoms its symmetries give are tried. */
const PAIRINGS_TRIED = 96;

/** How many times each moved branch is tried flipped over its bond while the drawing has faults. */
const BRANCH_ROUNDS = 3;

/**
 * The part a selection of atoms makes: those atoms and every ring system a bond of a ring crossing out of them is in, until none does -
 * a cut through a ring system would leave half its rings to bend. It then ends only at bonds in no ring (`layoutAround` draws it
 * where those are single). Sorted.
 */
export function partWidened(input: LayoutInput, part: Iterable<number>): number[] {
  const mol = perceive(input);
  return [...widenedIn(input, mol, new Set(part))].sort((p, q) => p - q);
}

/** `asked` widened to whole ring systems (`partWidened`), in the molecule `mol` perceived from `input`. */
function widenedIn(input: LayoutInput, mol: Molecule, asked: ReadonlySet<number>): Set<number> {
  const part = new Set(asked);
  for (let grew = true; grew; ) {
    grew = false;
    for (const b of input.bonds) {
      if (part.has(b.a) === part.has(b.b) || !mol.ringBonds.has(key(b.a, b.b))) continue;
      for (const a of mol.systems[mol.systemOf[b.a]].atoms) part.add(a);
      grew = true;
    }
  }
  return part;
}

export function layoutAround(input: LayoutInput, part: readonly number[], fixed: FixedDrawing): Around {
  const n = input.atoms.length;
  if (!part.length || part.some((a) => !Number.isInteger(a) || a < 0 || a >= n)) return { refused: "no part of the structure was given" };
  // (worked in the molecule's own order, as layout2D is: the same molecule given with its atoms in any order, or its double bonds in
  // another form, comes out the same)
  const { to, own } = inOneForm(input);
  const back = new Array<number>(n);
  to.forEach((t, o) => (back[t] = o));
  const at = new Array<Point | null>(n).fill(null);
  fixed.at.forEach((p, i) => {
    if (p && i < n) at[to[i]] = p;
  });
  const stereo: Stereo | undefined = fixed.stereo && {
    wedges: fixed.stereo.wedges.map((w) => ({ ...w, from: to[w.from], to: w.to < 0 ? w.to : to[w.to] })),
    hydrogens: fixed.stereo.hydrogens.map((h) => ({ on: to[h.on], at: h.at })),
  };
  // (and read back against the structure as given, so that what it says of an atom is said of it as given)
  const readBack = (layout: Layout2D) => notAsGiven(input, restored(layout, to));
  const asked = new Set(part.map((a) => to[a]));
  const given = (a: number) => back[a];
  const r = fixed.held
    ? inPieces(own, asked, at, stereo, fixed.unit, given, readBack, new Set((fixed.deep ?? []).map((a) => to[a])))
    : inOwnOrder(own, asked, at, stereo, fixed.unit, given, readBack);
  if ("refused" in r) return r;
  const named = (atoms: readonly number[]) => atoms.map((a) => back[a]).sort((p, q) => p - q);
  return { ...r, layout: restored(r.layout, to), part: named(r.part), taken: named(r.taken), moved: r.moved.map(named), flipped: named(r.flipped) };
}

/**
 * The part drawn onto the rest as it is held (`FixedDrawing.held`), each of its pieces in turn (`piecesOf`) - two groups selected at
 * once: each drawn as if those after it were not there yet, and those before it drawn as they now are. `inOwnOrder` for the
 * rest of what it takes.
 */
function inPieces(
  input: LayoutInput,
  asked: Set<number>,
  at: (Point | null)[],
  stereo: Stereo | undefined,
  unitGiven: number | undefined,
  given: (a: number) => number,
  readBack: (layout: Layout2D) => string[],
  deep: ReadonlySet<number>,
): Around {
  const mol = perceive(input);
  const part = widenedIn(input, mol, asked);
  // (a ligand bound by its pi system: the metal's bond ends at the middle of that system, which would move with it)
  if (input.atoms.some((atom) => atom.pi?.some((a) => part.has(a)))) return { refused: "it is bound to a metal, whose surroundings are drawn as a whole" };
  const pieces = piecesOf(mol, part);
  if (pieces.length < 2) return inOwnOrder(input, asked, at, stereo, unitGiven, given, readBack, { mol, pending: new Set(), part, deep });
  let [places, shown] = [at, stereo];
  let last: Exclude<Around, { refused: string }> | null = null;
  const crowded: string[] = [];
  for (const [k, piece] of pieces.entries()) {
    const pending = new Set(pieces.slice(k + 1).flat());
    // (read back whole once the last is drawn: until then a centre beside two of them may lie between how it was and how it will be)
    const r = inOwnOrder(input, new Set(piece), places, shown, unitGiven, given, pending.size ? () => [] : readBack, { mol, pending, part, deep });
    if ("refused" in r) return r;
    places = r.layout.x.map((x, a) => ({ x, y: r.layout.y[a] }));
    shown = { wedges: r.layout.wedges, hydrogens: r.layout.hydrogens };
    crowded.push(...r.crowded);
    last = r;
  }
  const atoms = [...part].sort((p, q) => p - q);
  return { ...last!, part: atoms, taken: atoms.filter((a) => !asked.has(a)), crowded: [...new Set(crowded)] };
}

/** `atoms` by the pieces their own bonds make of them, each sorted: those between two atoms of the rest or more first, which have the fewest ways to lie, then the largest, then by their first atom. */
function piecesOf(mol: Molecule, atoms: ReadonlySet<number>): number[][] {
  const left = new Set([...atoms].sort((p, q) => p - q));
  const out: number[][] = [];
  for (const first of left) {
    const piece = [first];
    left.delete(first);
    for (let h = 0; h < piece.length; h++) {
      for (const m of mol.neighbours[piece[h]]) if (left.delete(m)) piece.push(m);
    }
    out.push(piece.sort((p, q) => p - q));
  }
  const between = (piece: readonly number[]) => (piece.flatMap((a) => mol.neighbours[a].filter((m) => !atoms.has(m))).length > 1 ? 1 : 0);
  return out.sort((p, q) => between(q) - between(p) || q.length - p.length || p[0] - q[0]);
}

/**
 * The part drawn, with the atoms in the molecule's own order; `given`,
 * each atom's index as given, by which words name it (as readBack.ts
 * does);
 * `readBack`, what a drawing does not show as given (readBack.ts
 * `notAsGiven`, against the structure as given). `given`'s unit, where the
 * caller says it (`FixedDrawing.unit`). `held`, the rest held as it is
 * drawn: the molecule as read, the atoms of the part's other pieces not
 * drawn yet, those of all its pieces, and the rest's drawn in
 * perspective (`inPieces`).
 */
function inOwnOrder(
  input: LayoutInput,
  asked: Set<number>,
  at: (Point | null)[],
  stereo: Stereo | undefined,
  unitGiven: number | undefined,
  given: (a: number) => number,
  readBack: (layout: Layout2D) => string[],
  held?: { mol: Molecule; pending: ReadonlySet<number>; part: ReadonlySet<number>; deep: ReadonlySet<number> },
): Around {
  const n = input.atoms.length;
  const mol = held?.mol ?? perceive(input);
  // (a cut through a ring system would leave half its rings to bend: the system is taken whole)
  const part = widenedIn(input, mol, asked);
  const inPart = [...part].sort((p, q) => p - q);
  const taken = inPart.filter((a) => !asked.has(a));
  // (each said as a chemist would say it of the part: what is in the way, never how it is drawn)
  if (part.size === n) return { refused: "it takes in the whole structure" };
  if (inPart.some((a) => isMetal(input.atoms[a].el) || input.atoms[a].el === "*" || input.atoms[a].pi)) return { refused: "it holds a metal, whose surroundings are drawn as a whole" };
  if (input.axes?.some((x) => x.atoms.some((a) => part.has(a)))) return { refused: "an axis of chirality runs through it" };
  const joins = input.bonds.filter((b) => part.has(b.a) !== part.has(b.b));
  const multiple = joins.find((b) => b.order !== 1);
  if (multiple) return { refused: `it is joined to the rest by a ${multiple.order === 2 ? "double" : multiple.order === 3 ? "triple" : "multiple"} bond` };
  if (!joins.length) return { refused: "it is not bonded to the rest" };
  if (piecesOf(mol, part).length > 1) return { refused: "it is in pieces, not bonded together" };
  if (input.atoms.some((_, a) => !part.has(a) && !at[a])) return { refused: "the rest of the structure is not all drawn" };

  // (worked at the engine's unit, a bond of length 1: the caller's, or the rest's bonds' middle length)
  const lengths = input.bonds.filter((b) => !part.has(b.a) && !part.has(b.b)).map((b) => dist(at[b.a]!, at[b.b]!)).filter((l) => l > 1e-9).sort((p, q) => p - q);
  const unit = unitGiven ?? (lengths.length ? lengths[lengths.length >> 1] : 1);
  const rest = at.map((p) => (p ? { x: p.x / unit, y: p.y / unit } : null));

  // (each bond to the rest, by the rest's atom: one at most to each, as each is a bridge)
  const attachments = joins.map((b) => (part.has(b.a) ? { a: b.a, f: b.b } : { a: b.b, f: b.a })).sort((p, q) => p.f - q.f);
  const branches = attachments.map(({ a, f }) => branchOf(mol, f, a, part));

  // the part on its own, each bond to the rest a stub: the rest's atom, standing for all the rest holds past it - a tert-butyl on it a
  // group on a skeleton, a chain through the part straight on from one stub to the other
  const sub2 = new Map(inPart.map((a, k) => [a, k]));
  attachments.forEach(({ f }, k) => sub2.set(f, inPart.length + k));
  const subAtoms: LayoutAtom[] = [
    ...inPart.map((a) => {
      // (the chain through an atom of four bonds as the whole structure has it: its length is not all seen in the part)
      const atom = { ...input.atoms[a], ...(mol.neighbours[a].length === 4 ? { longChain: onLongChain(mol, a) } : {}) };
      if (!atom.tetra) return atom;
      return { ...atom, tetra: { neighbours: atom.tetra.neighbours.map((m) => (m < 0 ? m : sub2.get(m)!)), volume: atom.tetra.volume } };
    }),
    ...attachments.map(({ f }, k): LayoutAtom => ({
      el: input.atoms[f].el,
      ...(input.atoms[f].hs != null ? { hs: input.atoms[f].hs } : {}),
      ...(branches[k].length > 1 ? { onward: true, beyond: branches[k].length - 1 } : {}),
    })),
  ];
  const subBonds: LayoutBond[] = input.bonds
    .filter((b) => part.has(b.a) || part.has(b.b))
    .map((b) => ({ ...b, a: sub2.get(b.a)!, b: sub2.get(b.b)!, ...(b.stereo ? { stereo: { ...b.stereo, refs: [sub2.get(b.stereo.refs[0])!, sub2.get(b.stereo.refs[1])!] as [number, number] } } : {}) }));
  // (its sugars flat: a part is drawn flat between the rest's atoms, and a sugar unit cut from its aglycone is no free chain to lay as chairs)
  const subInput: LayoutInput = { atoms: subAtoms, bonds: subBonds, sugarsFlat: true };
  // (every way of pairing stubs alike with the rest's atoms is compared, or none: a few of them would go by the order of the atoms)
  const pairings = pairingsOf(subInput, inPart.length);
  if ("why" in pairings) return { refused: pairings.why };
  const laid = layout2D(subInput);
  if (laid.depth.some((d) => d != null) || laid.solid.some(Boolean)) return { refused: "it holds a cage, which is drawn in perspective with the whole structure" };

  // the part's drawing as each of its symmetries has it - its stubs alike paired with the rest's atoms each way, not only as the order of the atoms pairs them - and each mirrored
  const drawings: Point[][] = [];
  for (const g of pairings) {
    const p = subAtoms.map((_, k) => ({ x: laid.x[g[k]], y: laid.y[g[k]] }));
    drawings.push(p, p.map((q) => ({ x: -q.x, y: q.y })));
  }
  const kept = keptStereo(input, stereo, part, attachments, !!held);
  const candidates = held
    ? onHeld(input, mol, perceive(subInput), inPart, attachments, rest, held.pending, held.deep, kept, drawings)
    : withBranches(input, mol, part, inPart, attachments, branches, rest, kept, drawings);
  if (!candidates.length) {
    return { refused: "drawn as it should be, it does not fit between the atoms it is bonded to" };
  }
  // (a wedge kept at a centre beside the part on its bond to the part: as drawn, or turned to hashes and back where the bond's new
  //  direction turns what it says - each way tried, the fewest turned first)
  const edge = kept.wedges.flatMap((w, k) => (w.to >= 0 && (held?.part ?? part).has(w.to) ? [k] : []));
  const turned = Array.from({ length: 1 << Math.min(edge.length, 4) }, (_, m) => m).sort((p, q) => bits(p) - bits(q) || p - q);
  for (const drawnBy of candidates) {
    const c = drawnBy();
    for (const m of turned) {
      const flip = new Set(edge.filter((_, j) => m & (1 << j)).map((k) => kept.wedges[k]));
      const wedges = c.layout.wedges.map((w) => (flip.has(w) || [...flip].some((f) => f.from === w.from && f.to === w.to) ? { ...w, stereo: w.stereo === "up" ? ("down" as const) : ("up" as const) } : w));
      const drawn = m ? { ...c.layout, wedges } : c.layout;
      if (readBack(drawn).length) continue;
      const layout = inUnit(drawn, unit, at, part, c.moved);
      return { layout, part: inPart, taken, moved: c.moved, flipped: c.flipped, mismatch: c.mismatch, crowded: crowding(input, drawn, part, c.moved, given) };
    }
  }
  return { refused: "drawn alone, it would not show the structure's stereochemistry as it is" };
}

/** A way the part may be drawn: the whole drawing, the branches of the rest moved and flipped, and how far the part's stubs were from the rest's atoms - made when it is asked for. */
type Candidate = () => { layout: Layout2D; moved: number[][]; flipped: number[]; mismatch: number };

/** The ways of the part on a rest held as it is drawn (heldRest.ts `waysHeld`), the best first. */
function onHeld(
  input: LayoutInput,
  mol: Molecule,
  own: Molecule,
  inPart: readonly number[],
  attachments: readonly { a: number; f: number }[],
  rest: readonly (Point | null)[],
  pending: ReadonlySet<number>,
  deep: ReadonlySet<number>,
  kept: Stereo,
  drawings: readonly Point[][],
): Candidate[] {
  const ways = waysHeld({ mol, sub: own, atoms: inPart, joins: attachments, at: rest, pending, deep, hydrogens: kept.hydrogens }, drawings, MISMATCH_LIMIT);
  return ways.map(({ places, mismatch }) => () => {
    const pos = new Map(rest.flatMap((p, a): [number, Point][] => (p ? [[a, p]] : [])));
    inPart.forEach((a, k) => pos.set(a, places[k]));
    return { layout: drawingOf(input, mol, pos, kept, new Map(), new Set()), moved: [], flipped: [], mismatch };
  });
}

/** The ways of the part with each branch of the rest moved onto its new bond, the best first. */
function withBranches(
  input: LayoutInput,
  mol: Molecule,
  part: ReadonlySet<number>,
  inPart: readonly number[],
  attachments: readonly { a: number; f: number }[],
  branches: readonly number[][],
  rest: readonly (Point | null)[],
  kept: Stereo,
  drawings: readonly Point[][],
): Candidate[] {
  const n = input.atoms.length;
  const candidates: { layout: Layout2D; moved: number[][]; flipped: number[]; mismatch: number; exact: number; misfit: number; score: number; seen: string }[] = [];
  for (const p of drawings) {
    for (const placed of setDown(mol, p, attachments, attachments.map(({ a }) => inPart.indexOf(a)), inPart.length, rest, part)) {
      if (placed.mismatch > MISMATCH_LIMIT + 1e-9) continue;
      const base = new Map<number, Point>();
      for (let a = 0; a < n; a++) if (!part.has(a)) base.set(a, rest[a]!);
      inPart.forEach((a, k) => base.set(a, placed.move(p[k])));
      // (each branch of the rest, on two bonds or more: turned about its atom only as far as its new bond needs, its own direction kept as near as that allows)
      const turns = attachments.length > 1 ? attachments.map(({ a, f }, k) => branchTurn(mol, f, a, rest, placed.move(p[inPart.length + k]), base.get(a)!, part)) : [];
      const build = (flips: readonly boolean[]) => {
        const pos = new Map(base);
        const motions = new Map<number, (q: Point) => Point>();
        const flipped = new Set<number>();
        const moved: number[][] = [];
        turns.forEach(({ turn, axis }, k) => {
          const f = attachments[k].f;
          const stub = placed.move(p[inPart.length + k]);
          const motion = (q: Point) => {
            const v = rotate(flips[k] ? reflected(sub(q, rest[f]!), axis) : sub(q, rest[f]!), turn);
            return { x: stub.x + v.x, y: stub.y + v.y };
          };
          for (const b of branches[k]) {
            pos.set(b, motion(rest[b]!));
            motions.set(b, motion);
            if (flips[k]) flipped.add(b);
          }
          moved.push(branches[k]);
        });
        const layout = drawingOf(input, mol, pos, kept, motions, flipped);
        const m = measureLaidOut(input, layout);
        return { layout, moved, flipped: [...flipped], faults: m.overlaps + m.crossings + m.clashes, score: m.score };
      };
      // (a branch that lands on the rest - atoms on atoms, bonds crossing, an atom on a bond - flipped over its new bond, each in turn, where that clears more than it costs: its bond, and so its direction, as before)
      let flips = attachments.map(() => false);
      let best = build(flips);
      for (let round = 0; round < BRANCH_ROUNDS && best.faults > 0; round++) {
        let changed = false;
        turns.forEach((_, k) => {
          const trial = flips.map((x, j) => (j === k ? !x : x));
          const tried = build(trial);
          if (tried.faults < best.faults) [flips, best, changed] = [trial, tried, true];
        });
        if (!changed) break;
      }
      const { layout, moved, flipped, score } = best;
      // (and as a reader sees it, whatever its atoms are numbered: each element where it is, and each bond between two places - a
      //  benzene's double bonds where they are, which its symmetries as perceived may not tell apart)
      const where = (i: number) => `${layout.x[i].toFixed(6)},${layout.y[i].toFixed(6)}`;
      const seen = [...input.atoms.map((atom, i) => `${atom.el}@${where(i)}`).sort(), ...input.bonds.map((b) => `${[where(b.a), where(b.b)].sort().join("-")}:${b.order}`).sort()].join(" ");
      candidates.push({ layout, moved, flipped, mismatch: placed.mismatch, exact: placed.exact, misfit: placed.misfit, score, seen });
    }
  }
  // (most bonds to the rest at the standard first, then the least misfit of the others, then nearest the rest's atoms, then the drawing
  //  that reads best - each to a millionth, so that sums taken in another order do not part them - then by each element where it is: never
  //  by the order the atoms came in)
  const cut = (v: number) => Math.round(v * 1e6);
  candidates.sort((p, q) => q.exact - p.exact || cut(p.misfit) - cut(q.misfit) || cut(p.mismatch) - cut(q.mismatch) || cut(p.score) - cut(q.score) || (p.seen < q.seen ? -1 : p.seen > q.seen ? 1 : 0));
  return candidates.map((c) => () => c);
}

/** How many bits of `m` are set. */
const bits = (m: number): number => (m ? (m & 1) + bits(m >> 1) : 0);

/** The rest's atoms reached from `f` without going through the part (its atom `a` among them). */
function branchOf(mol: Molecule, f: number, a: number, part: ReadonlySet<number>): number[] {
  const seen = new Set([f]);
  const todo = [f];
  while (todo.length) {
    for (const m of mol.neighbours[todo.pop()!]) {
      if (m !== a && !part.has(m) && !seen.has(m)) {
        seen.add(m);
        todo.push(m);
      }
    }
  }
  return [...seen].sort((p, q) => p - q);
}

/**
 * The part's symmetries (its drawing's atoms, its stubs after its own
 * `stubs`), one for each place they take its stubs to, the identity
 * first: stubs alike - a gem-dimethyl's two methyls - paired with the
 * rest's atoms each way. One that moves only the part's own atoms gives
 * the same drawing, element for element, so one of each is enough. Or why
 * not: more of them than are tried, or symmetries left unfound.
 */
function pairingsOf(input: LayoutInput, stubs: number): number[][] | { why: string } {
  const identity = input.atoms.map((_, k) => k);
  const { automorphisms: generators, complete } = symmetryOrbits(input);
  if (!complete) return { why: "it is too symmetric to tell its bonds to the rest apart" };
  const where = (g: readonly number[]) => g.slice(stubs).join(",");
  const found = new Map([[where(identity), identity]]);
  const todo = [identity];
  while (todo.length) {
    const g = todo.shift()!;
    for (const h of generators) {
      const gh = g.map((k) => h[k]);
      if (found.has(where(gh))) continue;
      if (found.size >= PAIRINGS_TRIED) return { why: "too many of its bonds to the rest are alike to tell them apart" };
      found.set(where(gh), gh);
      todo.push(gh);
    }
  }
  return [...found.values()];
}

/**
 * Where the rest leaves room for a bond from `f`: the middle of the widest
 * gap between its bonds to the rest's atoms; on an atom with one such bond,
 * either way at 120 degrees from it, as a chain zigzags; none on an atom
 * bonded to nothing else of the rest.
 */
function openings(mol: Molecule, f: number, a: number, rest: readonly (Point | null)[], part: ReadonlySet<number>): number[] {
  const others = mol.neighbours[f].filter((m) => m !== a && !part.has(m)).map((m) => angleOf(sub(rest[m]!, rest[f]!)));
  if (!others.length) return [];
  if (others.length === 1) return [wrap(others[0] + (2 * Math.PI) / 3), wrap(others[0] - (2 * Math.PI) / 3)];
  const sorted = [...others].sort((p, q) => p - q);
  let best = -1;
  let middle = 0;
  sorted.forEach((t, k) => {
    const next = k + 1 < sorted.length ? sorted[k + 1] : sorted[0] + 2 * Math.PI;
    if (next - t > best + 1e-9) [best, middle] = [next - t, wrap(t + (next - t) / 2)];
  });
  return [middle];
}

/**
 * How near a bond to the rest must be to the standard to count as at it, in length (a share of a bond) and in direction (radians): far
 * below anything an eye tells apart on the page, and far above what sums of floating-point turns and shifts leave of a bond that is at it.
 */
export const AT_STANDARD_LENGTH = 1e-3;
export const AT_STANDARD_ANGLE = (0.5 * Math.PI) / 180;

/** A way of setting the part down: the motion, and how its bonds to the rest come out - the farthest stub from its atom, how many at the standard, the squares of the others' misfits summed. */
type SetDown = { move: (q: Point) => Point; mismatch: number; exact: number; misfit: number };

/**
 * Each way the part's drawing `p` (its stubs after its own atoms, from `stubs`; each bond's own atom in it, `ak`) is set down onto the
 * rest, by a turn and a shift. On one bond, exactly: its stub on the rest's atom, the bond along an opening the rest leaves (or, with
 * none, as the part was drawn). On two or more, as a chemist redrawing it keeps as many of its bonds to the rest as can be at the
 * standard and lets the others be off: for every two of the bonds, the turn and shift that put both stubs on their atoms (or, where
 * the two cannot both be, put them nearest), and the turn and shift that put all the stubs nearest, the squares of the distances
 * summed. The caller chooses among them (`inOwnOrder`): most bonds at the standard first.
 */
function setDown(
  mol: Molecule,
  p: readonly Point[],
  attachments: readonly { a: number; f: number }[],
  ak: readonly number[],
  stubs: number,
  rest: readonly (Point | null)[],
  part: ReadonlySet<number>,
): SetDown[] {
  const motion = (turn: number, from: Point, onto: Point) => (q: Point) => {
    const v = rotate(sub(q, from), turn);
    return { x: onto.x + v.x, y: onto.y + v.y };
  };
  if (attachments.length === 1) {
    const { a, f } = attachments[0];
    const stub = p[stubs];
    const along = angleOf(sub(p[ak[0]], stub));
    const ways = openings(mol, f, a, rest, part);
    if (!ways.length) return [{ move: motion(0, stub, rest[f]!), mismatch: 0, exact: 1, misfit: 0 }];
    return ways.map((w) => ({ move: motion(w - along, stub, rest[f]!), mismatch: 0, exact: 1, misfit: 0 }));
  }
  const from = attachments.map((_, k) => p[stubs + k]);
  const onto = attachments.map(({ f }) => rest[f]!);
  // (the turn and shift that put the stubs `ks` nearest their atoms)
  const fit = (ks: readonly number[]) => nearest(ks.map((k) => from[k]), ks.map((k) => onto[k]));
  // (a bond at the standard: from its part atom, as long as a bond and along the way the part's own drawing has it)
  const judged = (move: (q: Point) => Point): SetDown => {
    let [exact, misfit, mismatch] = [0, 0, 0];
    attachments.forEach((_, k) => {
      const [atA, stub] = [move(p[ak[k]]), move(from[k])];
      const d = dist(stub, onto[k]);
      mismatch = Math.max(mismatch, d);
      const off = Math.abs(wrap(angleOf(sub(onto[k], atA)) - angleOf(sub(stub, atA))));
      if (Math.abs(dist(atA, onto[k]) - 1) <= AT_STANDARD_LENGTH && off <= AT_STANDARD_ANGLE) exact++;
      else misfit += d * d;
    });
    return { move, mismatch, exact, misfit };
  };
  const all = attachments.map((_, k) => k);
  const ways = [judged(fit(all))];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) ways.push(judged(fit([i, j])));
  return ways;
}

/**
 * How far a branch of the rest is turned about its atom `f`, set where the
 * part's stub for it is: its new bond to the part's atom (now at `atA`)
 * where it left room for the old (`axis`, that room's direction as drawn)
 * - of two such ways, the nearer - so that it keeps its direction as near
 * as the new bond allows. None for an atom bonded to nothing else of the
 * rest.
 */
function branchTurn(mol: Molecule, f: number, a: number, rest: readonly (Point | null)[], stub: Point, atA: Point, part: ReadonlySet<number>): { turn: number; axis: number } {
  const bond = angleOf(sub(atA, stub));
  const ways = openings(mol, f, a, rest, part);
  if (!ways.length) return { turn: 0, axis: bond };
  return ways.map((w) => ({ turn: wrap(bond - w), axis: w })).reduce((p, q) => (Math.abs(q.turn) < Math.abs(p.turn) - 1e-9 ? q : p));
}

/** `v` reflected in the line through the origin at angle `axis`. */
function reflected(v: Point, axis: number): Point {
  const [c, s] = [ownMath.cos(2 * axis), ownMath.sin(2 * axis)];
  return { x: c * v.x + s * v.y, y: s * v.x - c * v.y };
}

/**
 * The rest's wedges and drawn H's that are kept: those at a centre that is
 * neither in the part nor bonded to it, on bonds still in the structure.
 * The part's centres, and those beside it, are given theirs afresh - but,
 * the rest `held`, a centre beside the part keeps its own, its bond to the
 * part among them.
 */
function keptStereo(input: LayoutInput, stereo: Stereo | undefined, part: ReadonlySet<number>, attachments: readonly { a: number; f: number }[], held: boolean): Stereo {
  if (!stereo) return { wedges: [], hydrogens: [] };
  const beside = new Set(attachments.map(({ f }) => f));
  const keeps = (c: number) => !part.has(c) && (held || !beside.has(c)) && !!input.atoms[c]?.tetra;
  const bonded = new Set(input.bonds.map((b) => key(b.a, b.b)));
  return {
    wedges: stereo.wedges.filter((w) => keeps(w.from) && (w.to < 0 || ((held || !part.has(w.to)) && bonded.has(key(w.from, w.to))))),
    hydrogens: stereo.hydrogens.filter((h) => keeps(h.on)),
  };
}

/**
 * The whole drawing with every atom where `pos` puts it: the rest's kept
 * wedges and H's (each H moved with its branch, by `motions`; a wedge in a
 * branch flipped over, `flipped`, turned to hashes and back, which keeps
 * its centre as it was), and every
 * other centre's wedges placed afresh by layout2D's own chooser, which is told the kept ones: a centre of the rest is a centre to the
 * part's centres beside it, as in the whole structure. Flat: the
 * rest drawn in perspective is the caller's to keep.
 */
function drawingOf(input: LayoutInput, mol: Molecule, pos: Map<number, Point>, kept: Stereo, motions: ReadonlyMap<number, (q: Point) => Point>, flipped: ReadonlySet<number>): Layout2D {
  const n = input.atoms.length;
  const unit = (q: Point, on: number) => (motions.get(on) ?? ((x: Point) => x))(q);
  const hydrogens = kept.hydrogens.map((h) => ({ on: h.on, at: unit(h.at, h.on) }));
  const wedged = new Set([...kept.wedges.map((w) => w.from), ...kept.hydrogens.map((h) => h.on)]);
  const tetra = new Map<number, Tetrahedral>();
  input.atoms.forEach((a, c) => {
    if (a.tetra && !wedged.has(c)) tetra.set(c, a.tetra);
  });
  const keptWedges = kept.wedges.map((w) => (flipped.has(w.from) ? { ...w, stereo: w.stereo === "up" ? ("down" as const) : ("up" as const) } : w));
  // (by the one chooser the whole structure's layout uses, knowing what the rest shows: its centres there, and their wedges and H's)
  const placed = placeStereo(mol, pos, tetra, new Set(), { stereo: { wedges: keptWedges, hydrogens } });
  const wedges: Wedge[] = [...keptWedges, ...placed.wedges];
  return {
    x: Array.from({ length: n }, (_, a) => pos.get(a)!.x),
    y: Array.from({ length: n }, (_, a) => pos.get(a)!.y),
    depth: new Array(n).fill(null),
    solid: new Array(n).fill(false),
    bold: [],
    toward: [],
    dashed: [],
    wedges,
    hydrogens: [...hydrogens, ...placed.hydrogens],
  };
}

/** The drawing in the rest's own unit, each atom of the rest that did not move exactly where it was given. */
function inUnit(out: Layout2D, unit: number, at: readonly (Point | null)[], part: ReadonlySet<number>, moved: readonly number[][]): Layout2D {
  const still = (a: number) => !part.has(a) && !moved.some((b) => b.includes(a));
  return {
    ...out,
    x: out.x.map((x, a) => (still(a) ? at[a]!.x : x * unit)),
    y: out.y.map((y, a) => (still(a) ? at[a]!.y : y * unit)),
    hydrogens: out.hydrogens.map((h) => ({ on: h.on, at: { x: h.at.x * unit, y: h.at.y * unit } })),
  };
}

/** Where the part, or a branch moved, crowds the drawing: atoms nearer than half a bond, bonds crossing - in words, each atom by its index as given (`given`), in that order. */
function crowding(input: LayoutInput, out: Layout2D, part: ReadonlySet<number>, moved: readonly number[][], given: (a: number) => number): string[] {
  const said = (a: number) => `${input.atoms[a].el}${given(a)}`;
  const n = input.atoms.length;
  const touched = new Set([...part, ...moved.flat()]);
  const p = (a: number) => ({ x: out.x[a], y: out.y[a] });
  const bonded = new Set(input.bonds.map((b) => key(b.a, b.b)));
  // (by their places as given: the same words whatever order the atoms came in)
  const place = given;
  const pair = (u: number, v: number) => (place(u) < place(v) ? [u, v] : [v, u]);
  const words: [number, number, string][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if ((!touched.has(i) && !touched.has(j)) || bonded.has(key(i, j))) continue;
      const [u, v] = pair(i, j);
      if (dist(p(i), p(j)) < 0.5) words.push([place(u), place(v), `${said(u)} and ${said(v)} are on top of each other`]);
    }
  const bonds = input.bonds.map((b) => pair(b.a, b.b));
  for (let i = 0; i < bonds.length; i++)
    for (let j = i + 1; j < bonds.length; j++) {
      const [[a, b], [c, d]] = place(bonds[i][0]) < place(bonds[j][0]) ? [bonds[i], bonds[j]] : [bonds[j], bonds[i]];
      if (![a, b, c, d].some((x) => touched.has(x)) || a === c || a === d || b === c || b === d) continue;
      if (crosses(p(a), p(b), p(c), p(d))) words.push([place(a), place(c), `${said(a)}-${said(b)} crosses ${said(c)}-${said(d)}`]);
    }
  return words.sort((x, y) => x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : 1)).map((w) => w[2]);
}

/** Whether two segments cross, each strictly between its ends. */
function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => cross(sub(q, p), sub(r, p));
  const [d1, d2, d3, d4] = [side(c, d, a), side(c, d, b), side(a, b, c), side(a, b, d)];
  return d1 * d2 < -1e-12 && d3 * d4 < -1e-12;
}
