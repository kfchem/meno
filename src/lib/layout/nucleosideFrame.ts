/**
 * A nucleoside laid as its furanose is drawn (docs/LAYOUT-2D.md, *Sugars and nucleosides*): the ring O at the apex, C-1' to the right
 * with the base on it to the right, C-4' to the left with C-5' up and to its left - the phosphates of a nucleotide off it to the left.
 * Which atoms are C-1', C-4', C-5' and the base's N is the core's (`Molecule.nucleosides`); here only where they lie.
 *
 * The furanose's frame is set before its base is: each piece with a nucleoside is grown as well from the furanose's ring system with
 * its ring O straight up from the ring's middle, both ways round (`apexFrames`) - a ring of five lies on the lattice no way round, and
 * of the frames that set an atom with bonds out of it straight up none puts the O at the apex. Of the ways a piece is grown and set
 * right, only those that lay the most of its nucleosides so go on (`nucleosidesLaid`) - within a larger molecule as on its own.
 */
import { sideAtoms, type Frame, type Grown } from "./assemble";
import { add, dir, dist, rad, type Point } from "./geometry";
import { orderOf, type Molecule } from "./perceive";
import { MACROCYCLE } from "./ringSystem";
import type { Dinucleotide, Nucleoside } from "../chem/perception/sugars";

/** How far one atom must lie above, or right of, another to count so, in bond lengths: a quarter of a bond. */
const BY = 0.25;

/**
 * The nucleosides of a piece - none in a piece with a ring of nine or more: such a piece lies as its macrocycle's drawing sets it
 * (cyanocobalamin's nucleotide, on the side chain of its corrin and bound back to its Co, is left as that drawing lays it).
 */
export function nucleosidesIn(mol: Molecule, piece: readonly number[]): Nucleoside[] {
  if (piece.some((v) => mol.ringsOf[v].some((r) => mol.rings[r].length >= MACROCYCLE))) return [];
  const here = new Set(piece);
  return mol.nucleosides.filter((s) => here.has(s.c1));
}

/**
 * Whether a nucleoside lies as its furanose is drawn: its ring O above every other ring atom; C-1' right of the ring's middle and the
 * base's N right of C-1'; C-5', where it has one, above C-4' and left of it - each by a quarter of a bond.
 */
export function liesAsNucleoside(s: Nucleoside, pos: Grown): boolean {
  const at = (a: number) => pos.get(a)!;
  const middle = s.atoms.reduce((m, a) => m + at(a).x, 0) / s.atoms.length;
  const top = s.atoms.every((a) => a === s.o || at(s.o).y > at(a).y + BY);
  const right = at(s.c1).x > middle + BY && at(s.base).x > at(s.c1).x + BY;
  const left = s.c5 < 0 || (at(s.c5).y > at(s.c4).y + BY && at(s.c4).x > at(s.c5).x + BY);
  return top && right && left;
}

/**
 * Of drawings of a piece, those that lay the most of its nucleosides as their furanoses are drawn, each dinucleotide among them
 * stacked counted as well (`liesStacked`) - all of them, where none does.
 */
export function nucleosidesLaid<T extends { pos: Grown }>(mol: Molecule, nucleosides: readonly Nucleoside[], drawings: T[]): T[] {
  if (!nucleosides.length || !drawings.length) return drawings;
  const pairs = dinucleotidesAmong(mol, nucleosides);
  const counts = drawings.map((c) => nucleosides.filter((s) => liesAsNucleoside(s, c.pos)).length + pairs.filter((d) => liesStacked(mol, d, c.pos)).length);
  const most = Math.max(...counts);
  return most ? drawings.filter((_, k) => counts[k] === most) : drawings;
}

/** The dinucleotides of a molecule whose nucleosides are among `nucleosides`. */
function dinucleotidesAmong(mol: Molecule, nucleosides: readonly Nucleoside[]): Dinucleotide[] {
  return mol.dinucleotides.filter((d) => nucleosides.includes(mol.nucleosides[d.one]));
}

/**
 * The atoms of a piece's nucleosides held where their frame sets them: each furanose's ring, its C-5' and its base's N - and of a
 * dinucleotide stacked, the diphosphate's upright: each O5', each P and the O between them.
 */
export function furanoseHeld(mol: Molecule, nucleosides: readonly Nucleoside[]): Set<number> {
  const own = nucleosides.flatMap((s) => [...s.atoms, s.c5, s.base]);
  const upright = dinucleotidesAmong(mol, nucleosides).flatMap((d) => [mol.nucleosides[d.one], mol.nucleosides[d.other]].flatMap((n) => [n.o5, n.p]).concat(d.bridge));
  return new Set([...own, ...upright].filter((a) => a >= 0));
}

/**
 * The frames that grow a piece from each of its nucleosides' furanoses, its ring O straight up from the ring's middle, both ways round
 * - and turned a tenth of a half turn, 18 degrees, either way: the bond from C-1' to the base then level, a pyrimidine's ring square
 * on it with no bond bent, the O still above every other ring atom.
 */
export function apexFrames(mol: Molecule, piece: readonly number[]): Frame[] {
  return nucleosidesIn(mol, piece).flatMap((s) => apexFramesOf(mol, s));
}

/** The frames that grow a piece from one nucleoside's furanose (`apexFrames`). */
function apexFramesOf(mol: Molecule, s: Nucleoside): Frame[] {
  return [false, true].flatMap((mirrored) => APEX_TURNS.map((turn): Frame => ({ turn, mirrored, root: mol.systemOf[s.o], ref: s.o, about: s.atoms })));
}

/** The turns of a furanose's frame from its ring O straight up (`apexFrames`). */
const APEX_TURNS = [0, -Math.PI / 10, Math.PI / 10];

/**
 * Whether a dinucleotide lies stacked: its two P one straight above the other, the O between them on that line, both left of each
 * furanose's C-4' by a quarter of a bond.
 */
export function liesStacked(mol: Molecule, d: Dinucleotide, pos: Grown): boolean {
  const [s, t] = [mol.nucleosides[d.one], mol.nucleosides[d.other]];
  const [p, q, o] = [pos.get(s.p)!, pos.get(t.p)!, pos.get(d.bridge)!];
  const left = [s, t].every((n) => [p, q].every((at) => pos.get(n.c4)!.x > at.x + BY));
  return Math.abs(p.x - q.x) < STACKED_WITHIN && Math.abs(o.x - p.x) < STACKED_WITHIN && left;
}

/** How far apart across the two P of a dinucleotide stacked may lie and still be one above the other, in bond lengths. */
const STACKED_WITHIN = 0.05;

/**
 * A piece with a dinucleotide - NAD+'s, its two nucleosides joined 5' to 5' through a diphosphate - drawn with both nucleosides as
 * each is drawn alone (`liesAsNucleoside`), one above the other, and the diphosphate upright on the left: from each C-5' its O down to
 * the left and its P level to the left of that, each P a cross - its O on the other P's side toward it, its =O to the left, its other
 * O away from the other - and the O between them straight between the two P. The two stacked as near as they may be with no atom of
 * one within a bond and a half of an atom of the other - the bonds to the O between the P drawn longer to span it - and a half and a
 * whole bond further apart; each way up, from each way the frames lay each nucleoside (`apexFrames`). `grownIn` grows the piece in a
 * frame. None where the piece has no dinucleotide, or where a P has other than four atoms on it.
 */
export function stackedDinucleotides(mol: Molecule, piece: readonly number[], grownIn: (frame: Frame) => Grown): Grown[] {
  const out: Grown[] = [];
  for (const d of dinucleotidesAmong(mol, nucleosidesIn(mol, piece))) {
    const [s, t] = [mol.nucleosides[d.one], mol.nucleosides[d.other]];
    if ([s.p, t.p].some((p) => mol.neighbours[p].length !== 4)) continue;
    const laid = (n: Nucleoside) => apexFramesOf(mol, n).map(grownIn).filter((pos) => liesAsNucleoside(n, pos));
    const [ofS, ofT] = [laid(s), laid(t)];
    for (const [top, bottom, tops, bottoms] of [
      [s, t, ofS, ofT],
      [t, s, ofT, ofS],
    ] as const) {
      for (const a of tops) for (const b of bottoms) out.push(...stacked(mol, piece, d.bridge, top, a, bottom, b));
    }
  }
  return out;
}

/** How near an atom of one nucleoside of a dinucleotide stacked may come to one of the other, in bond lengths (`stackedDinucleotides`). */
const STACKED_ROOM = 1.5;

/** The gaps tried beyond the least between the two P of a dinucleotide stacked, in bond lengths (`stackedDinucleotides`). */
const STACKED_MORE = [0, 0.5, 1];

/** `top` as `upper` lays it above `bottom` as `lower` lays it, the diphosphate upright between (`stackedDinucleotides`). */
function stacked(mol: Molecule, piece: readonly number[], bridge: number, top: Nucleoside, upper: Grown, bottom: Nucleoside, lower: Grown): Grown[] {
  const above = sideAtoms(mol, top.o5, top.c5);
  const below = sideAtoms(mol, bottom.o5, bottom.c5);
  // (each P as its nucleoside's C-5' sets it: its O down to the left, the P level to the left of that)
  const pOf = (c5: Point) => add(add(c5, dir(rad(210))), dir(Math.PI));
  const p = pOf(upper.get(top.c5)!);
  const q0 = pOf(lower.get(bottom.c5)!);
  const at = (gap: number) => {
    const shift = { x: p.x - q0.x, y: p.y - gap - q0.y };
    return below.map((a) => add(lower.get(a)!, shift));
  };
  const near = (gap: number) => {
    const moved = at(gap);
    return above.some((a) => moved.some((m) => dist(upper.get(a)!, m) < STACKED_ROOM));
  };
  let least = 2;
  while (near(least) && least < STACKED_MOST) least += 0.25;
  const out: Grown[] = [];
  for (const more of STACKED_MORE) {
    const gap = least + more;
    const pos: Grown = new Map();
    above.forEach((a) => pos.set(a, upper.get(a)!));
    const moved = at(gap);
    below.forEach((a, k) => pos.set(a, moved[k]));
    const q = { x: p.x, y: p.y - gap };
    // (each P a cross: its O5' to the right, the O between them toward the other P, its =O to the left, its other O away)
    for (const [n, at, toward] of [
      [top, p, -1],
      [bottom, q, 1],
    ] as const) {
      pos.set(n.p, at);
      pos.set(n.o5, add(at, dir(0)));
      const rest = mol.neighbours[n.p].filter((v) => v !== n.o5 && v !== bridge).sort((u, v) => orderOf(mol, n.p, v) - orderOf(mol, n.p, u));
      pos.set(rest[0], add(at, dir(Math.PI)));
      pos.set(rest[1], add(at, { x: 0, y: -toward }));
    }
    pos.set(bridge, { x: p.x, y: p.y - gap / 2 });
    if (piece.every((a) => pos.has(a))) out.push(pos);
  }
  return out;
}

/** How far apart the two P of a dinucleotide stacked are set at most, in bond lengths (`stackedDinucleotides`). */
const STACKED_MOST = 8;
