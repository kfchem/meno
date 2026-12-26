/**
 * The notes of structures read from a figure (docs/PDF.md, *Read from a
 * figure*): a structure taken from a PDF's figure, or a picture's, says
 * where it came from by a small mark at its top right, its words in the
 * mark's tip - the grey ring; with parts still unsure, the warning sign,
 * saying so - and to check it - first, until those are put right or the
 * chemist says it was checked. Where it came from is kept with its atoms,
 * and said in its menu too.
 */
import { labelBox, pxToWorld } from "../../../../lib/chem/layout2d";
import { magnifiedOfAtom, structuresOf } from "../../../../lib/chem/magnified2d";
import { layoutOf } from "../../../../utils/importers";
import type { Model } from "../store/types";
import { SET_PAD } from "../workflow/look";
import { atomAs, readMarks } from "./figures";
import { NOTES_MARK_GAP_PX, NOTES_MARK_PX } from "./molecule3d";
import { PAGE_PX } from "./pageScale";
import { bondMark } from "./readMarks";

/** A structure read from a figure: its atoms, where it was read from, how many parts of what is not said to be checked of it are still marked unsure, and whether all of it is said to be checked. */
export type FigureNote = { atoms: ReadonlySet<number>; sha256: string; page?: number; unsure: number; checked: boolean };

/**
 * Each structure of `model` with an atom read from a figure: where it was
 * read from (an atom not said to be checked first - joined by a bond to one
 * that was, its own kept), how many parts of what is unchecked of it are
 * still marked unsure, and whether all of it is said to be checked.
 */
export function figureNotesOf(model: Model): FigureNote[] {
  if (!model.atoms.some((a) => a.seen)) return [];
  const marks = readMarks(model);
  return structuresOf(model.atoms, model.bonds).flatMap((group): FigureNote[] => {
    const atoms = group.map((i) => model.atoms[i]);
    const open = atoms.filter((a) => a.seen && !a.seen.checked);
    const read = open[0] ?? atoms.find((a) => a.seen);
    if (!read?.seen) return [];
    const ids = new Set(atoms.map((a) => a.id));
    const unchecked = new Set(open.map((a) => a.id));
    const unsure = open.filter((a) => marks.atoms.has(a.id)).length + model.bonds.filter((b) => ids.has(b.a) && (unchecked.has(b.a) || unchecked.has(b.b)) && marks.bonds.has(b.id)).length;
    return [{ atoms: ids, sha256: read.seen.sha256, ...(read.seen.page != null ? { page: read.seen.page } : {}), unsure, checked: !open.length }];
  });
}

/**
 * What `figureNotesOf` depends on, as a key: every bond's ends (which atoms
 * make a structure), each atom read from a figure - checked or not - and,
 * of each atom and bond that has a mark, whether it is still as it was read
 * (just what `readMarks` compares). Unchanged, the notes are as they were:
 * an atom dragged, a label typed elsewhere, nothing of them changed, they
 * are not worked out again.
 */
export function figureNotesKey(model: Model): string {
  // (none read from a figure: no notes, whatever else is drawn)
  if (!model.atoms.some((a) => a.seen)) return "";
  const parts: string[] = [`${model.atoms.length}`];
  // (the bonds round each atom with a mark, only: what its mark is compared with)
  const round = new Map<number, Model["bonds"]>();
  for (const a of model.atoms) if (a.unsure) round.set(a.id, []);
  for (const b of model.bonds) {
    parts.push(`${b.id}:${b.a}:${b.b}${b.unsure ? (bondMark(b) ? "u" : "x") : ""}`);
    round.get(b.a)?.push(b);
    round.get(b.b)?.push(b);
  }
  for (const a of model.atoms) {
    if (!a.seen && !a.unsure) continue;
    parts.push(`a${a.id}${a.seen ? (a.seen.checked ? "c" : "s") : ""}${a.unsure ? (a.unsure.as === atomAs(a, round.get(a.id) ?? []) ? "u" : "x") : ""}`);
  }
  return parts.join(",");
}

/** Where a note stands: level with the top of its structure's ink, its labels and all (y up), at the right end of the ink there (`noteCorner`) - its mark beside it. */
export type NotePlace = { x: number; y: number };

/**
 * Where the note of a structure of these atoms and bonds stands: at the top of its ink, by the furthest right the ink reaches beside the
 * mark, down to a little under it. At the corner of the ink's box, a mark by a structure whose top right corner is empty - a label at its
 * top left, another at its lower right - stood by itself in the gap, and read as under the drawing above. One drawn magnified keeps
 * its box's corner, where its magnification is said in one row with it (components/MagnifiedMarks2D).
 */
export function noteCorner(part: Pick<Model, "atoms" | "bonds">): NotePlace {
  const { layout, fontSize, set } = layoutOf(part);
  const { max } = layout.bounds;
  if (part.atoms.some((a) => magnifiedOfAtom(a) !== 1)) return { x: max.x, y: max.y };
  const foot = max.y - (NOTES_MARK_PX + NOTES_MARK_GAP_PX) * PAGE_PX;
  let x = -Infinity;
  const line = (p: NotePlace, q: NotePlace, half: number) => {
    const [low, high] = p.y < q.y ? [p, q] : [q, p];
    if (high.y + half < foot) return;
    // (of one going on down past the mark, the part beside it)
    const t = low.y - half < foot && high.y > low.y ? Math.min(1, Math.max(0, (foot - half - low.y) / (high.y - low.y))) : 0;
    x = Math.max(x, high.x + half, low.x + t * (high.x - low.x) + half);
  };
  for (const l of layout.lines) line({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }, pxToWorld(l.widthPx, layout.zoom) / 2);
  for (const { points } of layout.polys) points.forEach((p, i) => line(p, points[(i + 1) % points.length], 0));
  for (const { c, r } of [...layout.circles, ...layout.fills]) if (c.y + r >= foot) x = Math.max(x, c.x + r);
  for (const t of layout.texts) {
    const { right, top } = labelBox(t, fontSize, set);
    if (t.y + top >= foot) x = Math.max(x, t.x + right);
  }
  return { x: Number.isFinite(x) ? Math.min(x, max.x) : max.x, y: max.y };
}

/**
 * How much further than a set's padding (look `SET_PAD`) its frame stands
 * off a structure's ink on the right, for the structure's mark to end a
 * quarter of a bond short of it, clear of a port on it: else the two lay on
 * each other wherever a port was at the mark's height. A structure with an
 * atom read from a figure has its mark for good - the sign, then the ring -
 * so its frame is the same once it is checked; any other has none.
 */
export const noteRoom = (atoms: readonly Pick<Model["atoms"][number], "seen">[]): { note?: number } =>
  atoms.some((a) => a.seen) ? { note: (NOTES_MARK_GAP_PX + NOTES_MARK_PX) * PAGE_PX - SET_PAD / 2 } : {};

/** Where notes stood, each with what its place was worked out from: kept between calls of `figureNotePlaces`. */
export type NotePlaces = Map<number, { atoms: Model["atoms"]; bonds: Model["bonds"]; from: string; at: NotePlace }>;

/**
 * Where each note stands (`NotePlace`), by the note's least atom id. Worked
 * out again only for a structure whose atoms have moved or changed since
 * `held` had it: a structure dragged, its note follows it, and only its own;
 * the others stay as they were, not worked out at each frame.
 */
export function figureNotePlaces(model: Model, notes: readonly Pick<FigureNote, "atoms">[], held: NotePlaces): Map<number, NotePlace> {
  const out = new Map<number, NotePlace>();
  if (!notes.length) {
    held.clear();
    return out;
  }
  const noteOf = new Map<number, number>();
  notes.forEach((n, i) => n.atoms.forEach((id) => noteOf.set(id, i)));
  const atoms = notes.map((): Model["atoms"] => []);
  const bonds = notes.map((): Model["bonds"] => []);
  for (const a of model.atoms) {
    const i = noteOf.get(a.id);
    if (i != null) atoms[i].push(a);
  }
  for (const b of model.bonds) {
    const i = noteOf.get(b.a);
    if (i != null && noteOf.get(b.b) === i) bonds[i].push(b);
  }
  notes.forEach((n, i) => {
    const key = Math.min(...n.atoms);
    const was = held.get(key);
    // (the very atoms and bonds it had - an edit elsewhere leaves them be - or, made anew, the same: all of them, as its ink's box is of them all)
    const same = (a: readonly object[], b: readonly object[]) => a.length === b.length && a.every((x, j) => x === b[j]);
    if (was && same(was.atoms, atoms[i]) && same(was.bonds, bonds[i])) return void out.set(key, was.at);
    const from = JSON.stringify([atoms[i], bonds[i]]);
    if (was?.from === from) {
      held.set(key, { ...was, atoms: atoms[i], bonds: bonds[i] });
      return void out.set(key, was.at);
    }
    const at = noteCorner({ atoms: atoms[i], bonds: bonds[i] });
    held.set(key, { atoms: atoms[i], bonds: bonds[i], from, at });
    out.set(key, at);
  });
  for (const key of held.keys()) if (!out.has(key)) held.delete(key);
  return out;
}

/** Whether a structure read from a figure's mark is the warning sign: while parts of it not said to be checked are still unsure. Else it is the grey ring, saying only where it came from. */
export function figureNoteShown(note: FigureNote): boolean {
  return !note.checked && note.unsure > 0;
}

/** What a structure's note says, in its mark's tip, a line to a note (utils/molecule3d `notesTip`): that it was read from a figure, to be checked - and how many of its parts are still unsure. */
export function figureNoteLines(unsure: number): string[] {
  return ["Read from a figure: check it", ...(unsure ? [`${unsure} ${unsure === 1 ? "part" : "parts"} unsure`] : [])];
}

/** Where a structure read from a figure came from, as said in its mark's tip and in its menu. */
export function figureNoteSource(from: string, page?: number): string {
  return `From ${from}${page != null ? `, p. ${page + 1}` : ""}`;
}

/**
 * What a structure read from a figure's mark says (NotesMark3D, utils/molecule3d
 * `noticeOf`): what is wrong - read from a figure, to be checked, and how many
 * parts are unsure - while it is (`figureNoteShown`); and, always, where it
 * came from (`from`, its PDF's or picture's name), which alone is said in grey.
 */
export function figureNoteSays(note: FigureNote, from: string): { warnings: string[]; info: string[] } {
  return { warnings: figureNoteShown(note) ? figureNoteLines(note.unsure) : [], info: [figureNoteSource(from, note.page)] };
}
