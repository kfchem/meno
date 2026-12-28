/**
 * Which atoms of a drawing are stereocentres as it stands (docs/EDITOR-2D.md, *Selecting*): those that state a configuration - kept on
 * them (./kept), or read off the drawing where nothing is kept yet, as in a file just opened - those a wavy bond says is not known, and
 * those whose marks are drawn but cannot be read. Told by how its bonds are drawn alone: whether two of its groups are alike is not asked.
 * Pure: no DOM, no store.
 */
import { degrees, narrowEnd } from "../chem/drawing";
import { fragmentsHolding } from "../chem/cleanUp";
import type { Model } from "../store/types";
import { readingOf } from "./changes";

type Drawing = Pick<Model, "atoms" | "bonds">;

/** What was read of a drawing, by its list of atoms: each atom of the structures asked about, and whether it is a stereocentre, and an end of a double bond drawn cis or trans. */
const readOf = new WeakMap<Drawing["atoms"], { bonds: Drawing["bonds"]; centre: Map<number, boolean>; ends: Set<number> }>();

/** What is read of `model`, the structures holding the atoms `ids` among it: each structure read once for a drawing. */
function readHolding(model: Drawing, ids: readonly number[]) {
  let read = readOf.get(model.atoms);
  if (read?.bonds !== model.bonds) readOf.set(model.atoms, (read = { bonds: model.bonds, centre: new Map(), ends: new Set() }));
  const { centre, ends } = read;
  for (const held of fragmentsHolding(model, ids.filter((id) => !centre.has(id)))) {
    const part = { atoms: model.atoms.filter((a) => held.has(a.id)), bonds: model.bonds.filter((b) => held.has(b.a) && held.has(b.b)) };
    const { said, unread } = readingOf(part);
    const degree = degrees(part.bonds);
    const open = new Set(part.bonds.flatMap((b) => (b.stereo === "wavy" ? [narrowEnd(b, degree)] : [])));
    for (const id of held) centre.set(id, said.centres.has(id) || unread.has(id) || open.has(id));
    for (const pair of said.doubles.keys()) for (const id of pair.split(",")) ends.add(Number(id));
    // (an allene's axis: its ends, not bonded to each other - a biaryl's are)
    for (const pair of said.axes.keys()) {
      const [p, q] = pair.split(",").map(Number);
      if (!part.bonds.some((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p))) ends.add(p).add(q);
    }
  }
  return read;
}

/**
 * Those of the atoms `asked` that are stereocentres of `model`. Where an atom keeps its configuration it is asked of the atom alone; else
 * its structure is read, once for a drawing.
 */
export function stereocentresAmong(model: Drawing, asked: ReadonlySet<number>): Set<number> {
  const out = new Set<number>();
  const toRead: number[] = [];
  for (const a of model.atoms) {
    if (!asked.has(a.id)) continue;
    if (a.config != null) out.add(a.id);
    else toRead.push(a.id);
  }
  if (!toRead.length) return out;
  const { centre } = readHolding(model, toRead);
  for (const id of toRead) if (centre.get(id)) out.add(id);
  return out;
}

/**
 * Those of the atoms `asked` that are an end of a double bond of `model` drawn cis or trans, as it is read - none of one in a small ring, of
 * one ending in CH2, nor of one drawn "either" - or an end of an allene whose axis the drawing says.
 */
export function doubleEndsAmong(model: Drawing, asked: readonly number[]): Set<number> {
  const { ends } = readHolding(model, asked);
  return new Set(asked.filter((id) => ends.has(id)));
}
