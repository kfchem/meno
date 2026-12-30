/**
 * How the label of an atom written with what it carries - CHPh, NBoc - is set while its structure is on its way from one shape to another:
 * a row, or its rest on a line over or under its symbol (lib/chem/layout2d `LabelRows`). Each frame of the way is laid out where its atoms
 * are then, and between the two ends the bonds beside a label may ask for a third way of setting it, for a frame or a few: a row between
 * under and over. The label stays as it was drawn till the bonds beside it no longer have it so, and is from then on as it is at the end: one
 * change on the way, or none.
 */
import { rowsOf, type Atom, type Bond, type LabelRows, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { labelRows } from "../../../../lib/chem/layoutStructures";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { LaidDrawing } from "./layoutOnWay";

/** Each such label of a way, by its atom's id: how it is set now, and at the end. */
export type RowsOnWay = Map<number, { now: LabelRows; end: LabelRows }>;

/** The labels of a way as it begins: `atoms` as they are drawn at its first step and `ends` where they go, the same atoms in the same order; as each was set in `last`, the drawing it leaves. */
export function rowsBegun(last: LaidDrawing, atoms: readonly Atom[], ends: readonly Atom[], bonds: readonly Bond[], opts: LayoutOptions): RowsOnWay {
  const out: RowsOnWay = new Map();
  // (most pages have none, or none that is near what moves: by its own bonds and those that go on from them)
  const named = ends.flatMap((a, i) => (a.el.length > 1 && !isElementSymbol(a.el) ? [i] : []));
  if (!named.length) return out;
  let near = new Set(ends.flatMap((a, i) => (a !== atoms[i] ? [i] : [])));
  for (let k = 0; k < 2; k++) near = new Set([...near, ...bonds.flatMap((b) => (near.has(b.a1) ? [b.a2] : near.has(b.a2) ? [b.a1] : []))]);
  const end = labelRows(ends, bonds, opts, named.filter((i) => near.has(i)));
  if (!end.size) return out;
  const was = new Map(last.layout.texts.flatMap((t) => (t.atom != null && last.atoms[t.atom] ? [[last.atoms[t.atom].id, rowsOf(t)] as const] : [])));
  for (const [i, rows] of end) {
    const now = was.get(ends[i].id);
    if (now) out.set(ends[i].id, { now, end: rows });
  }
  return out;
}

/** The line the rest of a label is on, whichever side of its symbol an H of its own is. */
const lineOf = (rows: LabelRows) => rows.split(",")[0];

/** Whether a label set `now` is so no longer where the bonds beside it have it `asked`: its rest on another line - or, on the one line from beginning to `end`, its H on the other side. */
const over = (asked: LabelRows, now: LabelRows, end: LabelRows) => (lineOf(now) === lineOf(end) ? asked !== now : lineOf(asked) !== lineOf(now));

/** `atoms`, a step of the way, each label of `way` set as it stays or, its bonds having it so no longer, as it is at the end. */
export function rowsKept(way: RowsOnWay, atoms: readonly Atom[], bonds: readonly Bond[], opts: LayoutOptions): Atom[] {
  const at = new Map(atoms.flatMap((a, i) => (way.has(a.id) ? [[a.id, i] as const] : [])));
  const open = [...way].filter(([id, r]) => r.now !== r.end && at.has(id));
  const asked = open.length ? labelRows(atoms, bonds, opts, open.map(([id]) => at.get(id)!)) : null;
  for (const [id, r] of open) if (over(asked!.get(at.get(id)!)!, r.now, r.end)) r.now = r.end;
  const out = atoms.slice();
  for (const [id, i] of at) out[i] = { ...atoms[i], rows: way.get(id)!.now };
  return out;
}
