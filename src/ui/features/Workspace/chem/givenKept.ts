/**
 * What a drawing kept as it came was given (docs/LAYOUT-2D.md, *When the layout cannot draw it right*): a plugin's drawing that the
 * layout refused at placement keeps, for as long as Meno is open, the configuration the plugin gave beside it (chem/fromSmiles
 * `drawingOf`), so that Clean-up of it starts from what was given (chem/cleanUp `cleanUp`) - not from its wedges, which it has just been
 * found not to keep - and asks the same as the placement did. Held by what the drawing looks like (`lookOf`): its copy put down is the
 * same drawing, wherever it is put and at whatever bond length; a drawing changed - an atom moved, a bond added or wedged - is the
 * chemist's, read from itself alone. Nothing of it is saved with the file. Pure but for that memory.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { orderSaid } from "../../../../lib/chem/perception/graph";
import * as ownMath from "../../../../lib/ownMath";
import type { Model } from "../store/types";
import type { Given } from "./givenConfiguration";

/** How many drawings kept as they came are held: the latest, as a chemist puts down and cleans up one structure at a time. */
const HELD = 32;

/** The configuration each drawing kept as it came was given, by its look (`lookOf`); the oldest let go first. */
const held = new Map<string, Given>();

/**
 * A drawing's look, as a key: each atom in its order - its element, charge and where it is from the first atom, in its own middle bond
 * to a hundredth - and each bond - its atoms by their places, its order, wedge and narrow end. None for a drawing with no bond.
 */
function lookOf(m: Pick<Model, "atoms" | "bonds">): string | null {
  if (!m.atoms.length || !m.bonds.length) return null;
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  const lengths = m.bonds
    .map((b) => [m.atoms[at.get(b.a) ?? -1], m.atoms[at.get(b.b) ?? -1]] as const)
    .map(([p, q]) => (p && q ? ownMath.hypot(p.x - q.x, p.y - q.y) : 0))
    .filter((l) => l > 0)
    .sort((p, q) => p - q);
  const bond = lengths[lengths.length >> 1] || NOMINAL_BOND_LENGTH;
  const [x0, y0] = [m.atoms[0].x, m.atoms[0].y];
  const place = (v: number) => Math.round((100 * v) / bond);
  const atoms = m.atoms.map((a) => `${a.el}${a.charge ?? 0}@${place(a.x - x0)},${place(a.y - y0)}`);
  const bonds = m.bonds.map((b) => `${at.get(b.a)}-${at.get(b.b)}:${orderSaid(b)}${b.stereo ?? "none"}${b.narrow === b.a ? "a" : b.narrow === b.b ? "b" : ""}`);
  return `${atoms.join(";")}|${bonds.join(";")}`;
}

/** `drawing`, kept as it came, held with the configuration it was `given` (by its atoms' and bonds' places, as `given` is). */
export function keepGiven(drawing: Pick<Model, "atoms" | "bonds">, given: Given): void {
  const look = lookOf(drawing);
  if (look == null) return;
  held.delete(look);
  held.set(look, given);
  while (held.size > HELD) held.delete(held.keys().next().value!);
}

/** What `part` was given where it is a drawing kept as it came, unchanged (`keepGiven`), by its atoms' places; else none. */
export function givenKept(part: Pick<Model, "atoms" | "bonds">): Given | undefined {
  const look = held.size ? lookOf(part) : null;
  return look == null ? undefined : held.get(look);
}
