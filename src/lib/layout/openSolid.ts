/**
 * Whether a ring system of a structure typed with no configuration at all would, drawn as a solid, state one (docs/LAYOUT-2D.md,
 * *Cages*). A solid - a whole system projected, a cage core in perspective with rings fused onto it, chairs, a drawing by forms - shows
 * every centre in it by depth alone: drawn so, the centres the text leaves open would read as one stereoisomer. Such a system is drawn
 * flat, its centres plain.
 *
 * A lone cage - camphor, a tropane, a norbornene - is laid flat too, as *Perspective* *Flat* lays it, where any centre in it is open, others
 * given or not (`cageLeavesOpen`). One with every centre given, and one with none to give - adamantane, cubane, norbornane, a tropinone,
 * whose bridgeheads can stand in one way only - is drawn as its solid: its shape is what the drawing is for.
 *
 * Of any other system, a structure with any configuration given - a centre or an axis, anywhere in its piece - keeps its solid: the text
 * has stated its stereo, and a centre it leaves unmarked - one of several, as sources often leave one - is read from the solid as the
 * rest are. Another piece typed beside it - a salt's ion, a second molecule - is a structure of its own.
 */
import * as ownMath from "../ownMath";
import { formFaults } from "./cageForms";
import type { Point } from "./geometry";
import type { Molecule, RingSystem } from "./perceive";
import { placesOf } from "./stereo";

/** Whether `sys` of `mol` holds a centre left open in a structure - its piece - that gives no configuration anywhere (the file's comment). */
export function solidStatesOpen(mol: Molecule, sys: RingSystem): boolean {
  const places = placesOf(mol);
  if (!sys.atoms.some((a) => places.centre(a) === "open")) return false;
  const piece = new Set(mol.pieces.find((p) => p.includes(sys.atoms[0])) ?? sys.atoms);
  if ((mol.input.axes ?? []).some((x) => piece.has(x.atoms[0]))) return false;
  for (const a of piece) if (places.centre(a) === "stated") return false;
  return true;
}

/** Whether a lone cage holds a centre left open, whatever else is given: its solid would show one configuration there (the file's comment). */
export function cageLeavesOpen(mol: Molecule, sys: RingSystem): boolean {
  const places = placesOf(mol);
  return sys.atoms.some((a) => places.centre(a) === "open");
}

/** The kinds of fault formFaults finds that are, in a flat drawing, only a crossing: a flat drawing carries no depth, so no bond is broken. */
const CROSSING_KINDS: ReadonlySet<string> = new Set(["group's bond across a ring bond, no break seen", "group's bond across another group's"]);

/**
 * How a flat drawing of such a system reads, with what hangs from it (bond length 1): its faults - a label on a bond or on a label, two
 * labels too near to read apart, an atom on an atom or on a bond (cageForms `formFaults`) - and how many bonds cross, each crossing
 * plain. Of the flat drawings the system has, the one with the fewest faults is drawn, and of those the one with the fewest crossings.
 */
export function openFlatFaults(mol: Molecule, piece: readonly number[], pos: ReadonlyMap<number, Point>, sysAtoms: readonly number[]): { faults: number; crossings: number } {
  const k = formFaults(mol, piece, pos, sysAtoms);
  return { faults: k.faults.filter((f) => !CROSSING_KINDS.has(f.kind)).length, crossings: k.crossings };
}

/** The flat drawings of a system, each once: two alike in every distance between their atoms - one turned or mirrored - kept as the first. */
export function distinctFlats(flats: readonly Map<number, Point>[], atoms: readonly number[]): Map<number, Point>[] {
  const out: Map<number, Point>[] = [];
  const apart = (pos: ReadonlyMap<number, Point>, a: number, b: number) => ownMath.hypot(pos.get(a)!.x - pos.get(b)!.x, pos.get(a)!.y - pos.get(b)!.y);
  const alike = (p: ReadonlyMap<number, Point>, q: ReadonlyMap<number, Point>) =>
    atoms.every((a, i) => atoms.slice(i + 1).every((b) => Math.abs(apart(p, a, b) - apart(q, a, b)) < 1e-6));
  for (const f of flats) if (!out.some((o) => alike(o, f))) out.push(f);
  return out;
}

