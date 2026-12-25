/**
 * A macrolide laid with its ring's ester on the left (docs/LAYOUT-2D.md, *Macrocycles*): its carbonyl carbon C-1 and its ring O each to
 * the left of the ring's middle. Which way up - the ester at the upper or the lower left - is not set here: the score chooses it by what
 * else the drawing holds (a glycoside's aglycone at the upper left and its sugars at the lower right, among the rest). Only where two
 * drawings score alike - a drawing and the same turned over top to bottom do - is the one whose ring runs counterclockwise from C-1
 * round to the ring O taken first (`lactonesCounterclockwise`, engine `bestFirst`): never weighed against the score. The ring and its
 * ester are the core's (`Molecule.macrolactones`): here only which way round the ring lies, its turn and its mirror, never its outline.
 *
 * Which rings: a ring of twelve or more with an ester in it that the layout draws as a macrolide's (`ringClass`): a cyclic peptide's
 * ring, a depsipeptide's with its esters too, is laid by its own class first. Not a macrolide whose ring carries rings joined to one
 * another - two of its other rings sharing an atom, fused or spiro, as a hexahydrobenzofuran and a spiroketal on one ring: such a
 * ring lies as those rings' drawing sets it. Where its ring has several esters (a macrodiolide's), the ester
 * laid on the left is the one the core's locants number the ring from (`lactoneNamedFrom`: its ring O 1, its carbonyl carbon 2), and
 * where they number none so, the first by structure (`byStructure`: by what the atoms are, then by their canonical rank) - so that the
 * order of the atoms never decides it.
 *
 * Of the ways a piece is grown, only those that lay each such ring so go on - or, where none lays every one so, those that breach it
 * least: the frame is chosen by the ester before the score orders the rest (`lactonesLaid`).
 */
import { lactoneNamedFrom } from "../chem/perception/macrolactones";
import type { Grown } from "./assemble";
import type { Point } from "./geometry";
import type { Molecule } from "./perceive";
import { byStructure } from "./ranks";
import { ringClass } from "./ringClasses";
import { middleOf } from "./ringRows";

/** How far, in bond lengths, C-1 and the ring O must each be to the left of the ring's middle: a quarter of a bond, as a class statement reads left. */
const QUARTER_BY = 0.25;

/** A macrolide's ring as laid by its ester: its atoms numbered from C-1 (the carbonyl carbon) round to the ring O, C-1, the ring O. */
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

/** The macrolides of a piece laid by their ester (`LaidLactone`): each ring once, numbered from the ester its name numbers it from, else from its ester first by structure. */
export function lactonesIn(mol: Molecule, piece: readonly number[]): LaidLactone[] {
  const here = new Set(piece);
  // (the atoms' order by structure asked only where a ring's lactone is not otherwise told: most structures have none to tell apart)
  let order: ((p: number, q: number) => number) | undefined;
  return mol.macrolactones
    .filter((m) => here.has(m.ring[0]) && ringClass(mol, m.ring) === "macrolide" && !ringsJoinedOn(mol, m.ring))
    .map((m) => lactoneNamedFrom(mol.input, m) ?? [...m.lactones].sort((p, q) => (order ??= byStructure(mol))(p.carbonyl, q.carbonyl))[0])
    .map((l) => ({ numbered: l.numbered, carbonyl: l.carbonyl, oxygen: l.oxygen }));
}

/** Whether a ring's ester lies on its left: C-1 and the ring O each left of the ring's middle - `L` the bond length. */
export function esterOnLeft(l: LaidLactone, at: (a: number) => Point, L = 1): boolean {
  const mid = middleOf(l.numbered, at);
  return [l.carbonyl, l.oxygen].every((a) => at(a).x < mid.x - QUARTER_BY * L);
}

/** How many of the rings have their ester not on the left (`esterOnLeft`). */
export function lactoneBreaches(lactones: readonly LaidLactone[], pos: Grown): number {
  const at = (a: number) => pos.get(a)!;
  return lactones.reduce((k, l) => k + Number(!esterOnLeft(l, at)), 0);
}

/** Whether a ring runs counterclockwise from its ester: C-1, C-2 and on round to the ring O, counterclockwise on the page. */
export function numberedCounterclockwise(l: LaidLactone, at: (a: number) => Point): boolean {
  let twice = 0;
  for (let i = 0; i < l.numbered.length; i++) {
    const [p, q] = [at(l.numbered[i]), at(l.numbered[(i + 1) % l.numbered.length])];
    twice += p.x * q.y - q.x * p.y;
  }
  return twice > 0;
}

/**
 * How many of the rings run counterclockwise from their ester (`numberedCounterclockwise`): asked only of drawings that score alike, to
 * take the one with more first (engine `bestFirst`) - never weighed against the score, so it chooses only where nothing else does.
 */
export function lactonesCounterclockwise(lactones: readonly LaidLactone[], pos: Grown): number {
  const at = (a: number) => pos.get(a)!;
  return lactones.reduce((k, l) => k + Number(numberedCounterclockwise(l, at)), 0);
}

/**
 * How well the rings lie by where their esters are, and by nothing else: two for each with its C-1 and its ring O below its middle, one
 * more for a C=O pointing left of it, not down - the ring O over the C=O, as erythromycin is drawn.
 */
export function lactonesLow(lactones: readonly LaidLactone[], at: (a: number) => Point): number {
  return lactones.reduce((k, l) => {
    const n = l.numbered.length;
    const i = l.numbered.indexOf(l.carbonyl);
    const [c, p, q] = [l.numbered[i], l.numbered[(i + 1) % n], l.numbered[(i + n - 1) % n]].map(at);
    const low = [l.carbonyl, l.oxygen].every((a) => at(a).y < middleOf(l.numbered, at).y);
    return k + (low ? 2 + Number(c.x - (p.x + q.x) / 2 < -0.25) : 0);
  }, 0);
}

/** Of drawings of a piece, those with the fewest rings whose ester is not on the left (`lactoneBreaches`), in the order given: all of them, where they are alike. */
export function lactonesLaid<T extends { pos: Grown }>(lactones: readonly LaidLactone[], drawings: T[]): T[] {
  if (!lactones.length) return drawings;
  const breaches = drawings.map((c) => lactoneBreaches(lactones, c.pos));
  const least = Math.min(...breaches);
  return breaches.every((b) => b === least) ? drawings : drawings.filter((_, i) => breaches[i] === least);
}
