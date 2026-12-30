/**
 * Which structures of a page are one to whatever takes them as compounds - a set, what comes into a step, a table's rows, a file of several
 * records (docs/WORKFLOWS.md, *A salt is one structure*): the ions of a salt nobody made one (`Atom.joined`), told by their charges and by
 * how near they stand (lib/chem/salts), as a scheme's are (lib/chem/arrowSides); and what one record of a file holds (`Atom.stack`), a
 * hydrate's water too. Nothing is written on the drawing: it is read as it stands.
 *
 * Pure: no DOM, no store.
 */
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { gap, plusJoins, standsBetween, type Box } from "../../../../lib/chem/arrowSides";
import { betweenStructures } from "../../../../lib/chem/reactionScheme";
import { SALT_APART_BONDS, saltsTold } from "../../../../lib/chem/salts";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Arrow, Atom, Model, Plus } from "../store/types";
import { partOf } from "./structuresIn";
import { labelsDrawnOut, structureInputOf } from "./identityOf";
import { identityKnown } from "./identityOff";

/** A page as its salts are read from it: its drawing, and the arrows and pluses that keep two structures apart. */
export type SaltPage = { model: Model; arrows?: readonly Arrow[]; pluses?: readonly Plus[] };

/** Structures read together, by their places among those asked of: the ones that are one, two or more each; and the ions that could be paired in more than one way, each left by itself. */
export type Together = { one: number[][]; untold: number[] };

const NOTHING: Together = { one: [], untold: [] };

/** A structure as it is read here: the room its atoms take, its charge, and the record of a file it is of. */
type Piece = { ids: readonly number[]; box: Box; charge: number; record: string | null };

const atomsById = new WeakMap<Model, ReadonlyMap<number, Atom>>();
const byIdOf = (model: Model): ReadonlyMap<number, Atom> => {
  let found = atomsById.get(model);
  if (!found) atomsById.set(model, (found = new Map(model.atoms.map((a) => [a.id, a]))));
  return found;
};

/** Each structure read (`Piece`), by its first atom, for one drawing: an edit makes another. */
const read = new WeakMap<Model, Map<number, Piece>>();

function pieceOf(model: Model, ids: readonly number[]): Piece {
  let of = read.get(model);
  if (!of) read.set(model, (of = new Map()));
  const had = of.get(ids[0]);
  if (had && had.ids.length === ids.length) return had;
  const byId = byIdOf(model);
  const atoms = ids.map((id) => byId.get(id)!);
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const { x, y } of atoms) {
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y);
    box.y1 = Math.max(box.y1, y);
  }
  const stack = atoms.find((a) => a.stack)?.stack;
  const piece = { ids, box, charge: chargeOf(model, atoms), record: stack ? `${stack.id} ${stack.record}` : null };
  of.set(ids[0], piece);
  return piece;
}

/** A structure's charge: its atoms' together, a label's as it is written (PF6-). */
function chargeOf(model: Model, atoms: readonly Atom[]): number {
  if (!atoms.some((a) => a.charge || /[+-]/.test(a.el))) return 0;
  const plain = atoms.every((a) => !a.abbrev && isElementSymbol(a.el));
  const written = plain ? atoms : labelsDrawnOut(partOf(model, new Set(atoms.map((a) => a.id)))).atoms;
  return written.reduce((sum, a) => sum + (a.charge ?? 0), 0);
}

/** How far one structure's middle is over or under the room of the other, whichever is the less: none, in one row. */
const offRow = (p: Box, q: Box): number => {
  const past = (a: Box, b: Box) => Math.max(0, b.y0 - (a.y0 + a.y1) / 2, (a.y0 + a.y1) / 2 - b.y1);
  return Math.min(past(p, q), past(q, p));
};

/**
 * Which of a page's `structures` (each its atoms' ids, as chem/pieces `structuresOf` has them) are one: those of one record of a file, and the ions of
 * one salt - near one another, no plus and no arrow between them, their charges together nothing. How far apart two ions stand is
 * measured along the row they are written in: one a row up or down is as much farther. What a hydrogen bond drawn alone joins stays two
 * (docs/CTFILE.md, *Drawing*).
 *
 * `asOne`: the structures are what one entry of a set was given as, so that its ions are one salt where they all stand near one another,
 * however they could be paired.
 */
export function structuresTogether(page: SaltPage, structures: readonly (readonly number[])[], asOne = false): Together {
  if (structures.length < 2) return NOTHING;
  const { model } = page;
  const pieces = structures.map((ids) => pieceOf(model, ids));
  // (what each record holds, first: a structure as any other from then on, but never of one salt with another record's)
  const records = new Map<string, number[]>();
  pieces.forEach((p, i) => p.record != null && records.set(p.record, [...(records.get(p.record) ?? []), i]));
  const groups = [...records.values(), ...pieces.flatMap((p, i) => (p.record == null ? [[i]] : []))];
  const sum = (of: readonly number[]) => of.reduce((n, i) => n + pieces[i].charge, 0);
  const ions = groups.filter((g) => sum(g) !== 0).sort((p, q) => p[0] - q[0]);
  const one = groups.filter((g) => g.length > 1);
  if (!ions.some((g) => sum(g) > 0) || !ions.some((g) => sum(g) < 0)) return { one, untold: [] };

  const boxes = ions.map((g) => g.map((i) => pieces[i].box).reduce((p, q) => ({ x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1) })));
  const arrows = (page.arrows ?? []).filter(betweenStructures);
  const at = new Map(ions.flatMap((g, k) => g.flatMap((i) => pieces[i].ids.map((id) => [id, k] as const))));
  const held = new Set(model.bonds.flatMap((b) => (b.hydrogen && at.has(b.a) && at.has(b.b) ? [`${at.get(b.a)} ${at.get(b.b)}`, `${at.get(b.b)} ${at.get(b.a)}`] : [])));
  const kept = new Map<number, number | null>();
  /** How far apart two of the ions stand, in bonds: none, two that something drawn keeps apart. */
  const off = (i: number, j: number): number | null => {
    const key = Math.min(i, j) * ions.length + Math.max(i, j);
    let d = kept.get(key);
    if (d === undefined) {
      const [p, q] = [boxes[i], boxes[j]];
      const apart =
        (ions[i].some((k) => pieces[k].record != null) && ions[j].some((k) => pieces[k].record != null)) ||
        held.has(`${i} ${j}`) ||
        (!!page.pluses?.length && plusJoins(p, q, page.pluses, pieces)) ||
        arrows.some((a) => standsBetween(a, p, q));
      kept.set(key, (d = apart ? null : (gap(p, q) + offRow(p, q)) / L));
    }
    return d;
  };
  const near = (i: number, j: number) => gap(boxes[i], boxes[j]) < SALT_APART_BONDS * L && off(i, j) != null;
  const flat = (of: readonly number[]) => of.flatMap((k) => ions[k]).sort((i, j) => i - j);
  const withRecords = (salts: number[][]) => {
    const inSalt = new Set(salts.flat());
    return [...one.filter((g) => !inSalt.has(g[0])), ...salts];
  };
  if (asOne && sum(ions.flat()) === 0 && allReached(ions.length, near)) return { one: withRecords([flat(ions.map((_, k) => k))]), untold: [] };
  const told = saltsTold(ions.map(sum), off, near, (i, j) => sameCompound(model, flat([i]).flatMap((k) => pieces[k].ids), flat([j]).flatMap((k) => pieces[k].ids)));
  return { one: withRecords(told.salts.map(flat)), untold: flat(told.untold) };
}

/** Whether each of `n` things is reached from the first by going from one to another `near` it. */
function allReached(n: number, near: (i: number, j: number) => boolean): boolean {
  const reached = [0];
  const left = new Set(Array.from({ length: n - 1 }, (_, i) => i + 1));
  for (const i of reached)
    for (const j of left)
      if (near(i, j)) {
        left.delete(j);
        reached.push(j);
      }
  return !left.size;
}

/** Whether two structures drawn are one compound, by Meno's identity; one too large to be worked out here at once, by its atoms alone. */
function sameCompound(model: Model, p: readonly number[], q: readonly number[]): boolean {
  if (p.length !== q.length) return false;
  const [one, other] = [p, q].map((ids) => partOf(model, new Set(ids)));
  const atoms = (m: Model) => m.atoms.map((a) => `${a.el}${a.charge ?? ""}`).sort().join();
  if (atoms(one) !== atoms(other)) return false;
  const [a, b] = [one, other].map((m) => identityKnown(structureInputOf(m).input));
  return !a || !b || a.text === b.text;
}
