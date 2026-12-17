/**
 * A macrolide laid with its lactone at the lower left (docs/LAYOUT-2D.md, *Reading order*): the ring's ester - its carbonyl carbon C-1
 * and its ring O - in the lower left quarter of the ring, and the ring's numbering from C-1 running counterclockwise round it, as
 * macrolides are drawn (erythromycin's, epothilone's). The ring, its ester and its numbering are the core's (`Molecule.macrolactones`):
 * here only which way round the ring lies, its turn and its mirror, never its outline.
 *
 * Which rings: a ring of twelve or more with an ester in it that the layout draws as a macrolide's (`ringClass`): a cyclic peptide's
 * ring, a depsipeptide's with its esters too, is laid by its own class first. Not a macrolide whose ring carries rings joined to one
 * another - two of its other rings sharing an atom, fused or spiro, as an avermectin's hexahydrobenzofuran and its spiroketal: such a
 * ring lies as those rings' drawing sets it, as ivermectin's is drawn. Where its ring has several esters (a macrodiolide's), the ester
 * the numbering starts from is the one the core's locants number the ring from (`lactoneNamedFrom`: its ring O 1, its carbonyl carbon
 * 2), and where they number none so, the first by structure (`byStructure`: by what the atoms are, then by their canonical rank) - so
 * that the order of the atoms never decides it.
 *
 * Of the ways a piece is grown, only those that lay each such ring so go on - or, where none lays every one so, those that breach it
 * least: the frame is chosen by the lactone before the score orders the rest (`lactonesLaid`).
 */
import { lactoneNamedFrom } from "../chem/perception/macrolactones";
import type { Grown } from "./assemble";
import type { Point } from "./geometry";
import type { Molecule } from "./perceive";
import { byStructure } from "./ranks";
import { ringClass } from "./ringClasses";
import { middleOf } from "./ringRows";

/** How far, in bond lengths, C-1 and the ring O must each be to the left of the ring's middle and below it: a quarter of a bond, as a class statement reads left and below. */
const QUARTER_BY = 0.25;

/** A macrolide's ring as laid by its lactone: its atoms numbered from C-1 (the carbonyl carbon) round to the ring O, C-1, the ring O. */
export type LaidLactone = { readonly numbered: readonly number[]; readonly carbonyl: number; readonly oxygen: number };

/** Whether two of a ring system's rings other than `ring` share an atom: rings joined to one another on it, fused or spiro. */
function ringsJoinedOn(mol: Molecule, ring: readonly number[]): boolean {
  const system = mol.systemOf[ring[0]];
  if (system < 0) return false;
  const own = new Set(ring);
  const same = (r: readonly number[]) => r.length === ring.length && r.every((a) => own.has(a));
  const others = mol.systems[system].rings.map((r) => mol.rings[r]).filter((r) => !same(r));
  return others.some((r, i) => others.some((q, j) => j > i && r.some((a) => q.includes(a))));
}

/** The macrolides of a piece laid by their lactone (`LaidLactone`): each ring once, numbered from the ester its name numbers it from, else from its ester first by structure. */
export function lactonesIn(mol: Molecule, piece: readonly number[]): LaidLactone[] {
  const here = new Set(piece);
  // (the atoms' order by structure asked only where a ring's lactone is not otherwise told: most structures have none to tell apart)
  let order: ((p: number, q: number) => number) | undefined;
  return mol.macrolactones
    .filter((m) => here.has(m.ring[0]) && ringClass(mol, m.ring) === "macrolide" && !ringsJoinedOn(mol, m.ring))
    .map((m) => lactoneNamedFrom(mol.input, m) ?? [...m.lactones].sort((p, q) => (order ??= byStructure(mol))(p.carbonyl, q.carbonyl))[0])
    .map((l) => ({ numbered: l.numbered, carbonyl: l.carbonyl, oxygen: l.oxygen }));
}

/** Whether a ring's ester lies in its lower left quarter: C-1 and the ring O each left of the ring's middle and below it - `L` the bond length. */
export function esterLowerLeft(l: LaidLactone, at: (a: number) => Point, L = 1): boolean {
  const mid = middleOf(l.numbered, at);
  return [l.carbonyl, l.oxygen].every((a) => at(a).x < mid.x - QUARTER_BY * L && at(a).y < mid.y - QUARTER_BY * L);
}

/** Whether a ring's numbering from C-1 runs counterclockwise round it, the page's y up: the ring, taken in that order, encloses its inside on the left. */
export function numberedCounterclockwise(l: LaidLactone, at: (a: number) => Point): boolean {
  let area = 0;
  const n = l.numbered.length;
  for (let i = 0; i < n; i++) {
    const p = at(l.numbered[i]);
    const q = at(l.numbered[(i + 1) % n]);
    area += p.x * q.y - q.x * p.y;
  }
  return area > 0;
}

/** How many breaches of the lactone's way round a drawing has: each ring's ester not at the lower left, its numbering not counterclockwise. */
export function lactoneBreaches(lactones: readonly LaidLactone[], pos: Grown): number {
  const at = (a: number) => pos.get(a)!;
  return lactones.reduce((k, l) => k + Number(!esterLowerLeft(l, at)) + Number(!numberedCounterclockwise(l, at)), 0);
}

/** Of drawings of a piece, those with the fewest breaches of the lactone's way round (`lactoneBreaches`), in the order given: all of them, where they are alike. */
export function lactonesLaid<T extends { pos: Grown }>(lactones: readonly LaidLactone[], drawings: T[]): T[] {
  if (!lactones.length) return drawings;
  const breaches = drawings.map((c) => lactoneBreaches(lactones, c.pos));
  const least = Math.min(...breaches);
  return breaches.every((b) => b === least) ? drawings : drawings.filter((_, i) => breaches[i] === least);
}
