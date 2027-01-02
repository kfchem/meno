/**
 * The selection as an input (docs/WORKFLOWS.md, *An input: a set from the
 * selection*): where it holds whole structures or molecules in 3D - a few
 * atoms of a structure make no input - the frame a set round it takes:
 * clear of what it holds as it is drawn, its labels and frames chips
 * included, with room for its name above it.
 */
import type { Style3D } from "../../../../lib/chem/style3d";
import { labelBox, labelSetOf, labelWritten, pxToWorld, type LabelBox, type LabelSet, type Layout, type LayoutOptions, type TextItem } from "../../../../lib/chem/layout2d";
import type { Model, Molecule3D, Turn3D } from "../store/types";
import { chipMarks, lookOf, poseOf, seenBounds, sharesOf, solidOf } from "../utils/molecule3d";
import { framesOf, inside, lyingTogether, placesOf, refinedFrame, structuresOf, type Frame, type Page } from "./entries";
import { symmetryAsKnown } from "./forms";
import { SET_PAD, SET_TOP, CHIP, CHIP_CHAR, CHIP_ROW, CHIP_SIDES } from "./look";
import { chipsBox, chipsPlace, drawnIn } from "../utils/chipsPlace";
import { laidWith } from "../utils/superposition3d";
import { superposedFacts } from "../utils/superposedSaid";
import { greatest, least } from "../../../../lib/chem/lists";
import { aboveSaid, barsAbove } from "../utils/barsAbove";
import { lowestElsewhere } from "../utils/lowest";

/** Whether a molecule in 3D shows a frames chip below it (Molecule3DView): it has frames, or a calculation it was read from - and its chip is not hidden. */
export const hasChip = (m: Pick<Molecule3D, "frames" | "calc"> & Partial<Pick<Molecule3D, "title" | "stack" | "failed" | "conformerSet" | "chipHidden">>) => !m.chipHidden && (setShown(m) || !!m.calc || named3d(m) || !!m.failed?.some(Boolean));
/**
 * Whether a molecule's chip says which of its frames it shows, always - not
 * only while it is pointed at (Frames3D, not `single`): it has several, or
 * it is a compound of a conformer set, though one conformer of it was kept.
 */
const setShown = (m: Pick<Molecule3D, "frames"> & Partial<Pick<Molecule3D, "conformerSet">>) => framesOf(m) > 1 || !!m.conformerSet;
/** A molecule in 3D called by a name of its own - a structure read from coordinates in a text - not one of a stack, whose chip says its record's: its chip says it. */
export const named3d = (m: Partial<Pick<Molecule3D, "title" | "stack">>) => !!m.title && !m.stack;

/**
 * About how wide a molecule's frames chip is, shut, on the page - as
 * Frames3D writes it: "#3 · 4 / 12 · 0.00 kcal/mol · 62%", its widest
 * numbers - where it shows always, a molecule of several frames. A single
 * geometry's shows only while it is pointed at, over what is beside it:
 * none.
 */
export function chipWide(m: Pick<Molecule3D, "frames" | "energies" | "shares" | "numbers" | "conformerSet"> & Partial<Pick<Molecule3D, "title" | "stack" | "partOf" | "degeneracies" | "countsFrom" | "symmetryNumbers" | "failed" | "imaginary" | "calc" | "marksUnread" | "frameNames" | "zero" | "chipHidden">>): number {
  if (m.chipHidden) return 0;
  const n = framesOf(m);
  // (a single geometry called by its name: its name, and its energy where it has one)
  if (!setShown(m)) return named3d(m) ? `${m.title}${m.energies?.length === 1 ? " · -1234.567890" : ""}`.length * CHIP_CHAR + CHIP_SIDES : 0;
  const numbered = m.numbers?.length === n && m.numbers.some((k, i) => k !== i + 1) ? `#${Math.max(...m.numbers)} · ` : "";
  // (room for them already while its conformers' symmetry is still being measured: nothing beside it moves as they come - workflow/forms)
  const shares = sharesOf(symmetryAsKnown(m)) ? " · 100%" : "";
  // (each frame's energy as it says it - its height above the lowest, or why it has none - and what it says of the frame after
  //  that: why it failed, its imaginary frequencies, its warnings. The widest, as any frame may be the one shown)
  const bars = m.energies?.length === n ? barsAbove(m.energies, m.failed, m.marksUnread, lowestElsewhere(m)?.energy) : null;
  // (a path whose highest point was refined says each frame's energy from its start, as Molecule3DView tells its chip)
  const fromStart = refinedFrame(m) != null;
  const said = Math.max(0, greatest(Array.from({ length: n }, (_, k) => {
    const marks = chipMarks({ imaginary: m.imaginary, calc: m.calc, failed: m.failed }, k, n);
    return (bars ? 3 + aboveSaid(bars, k, fromStart).length : 0) + (marks ? 3 + marks.length : 0);
  })));
  // (its frames' own names: the longest, cut at 14rem as the chip cuts it, after a little room)
  const longest = m.frameNames?.length === n ? Math.max(0, ...m.frameNames.map((s) => s.length)) : 0;
  const named = longest ? Math.min(224, 8 + longest * CHIP_CHAR) : 0;
  return (`${numbered}${n} / ${n}${shares}`.length + said) * CHIP_CHAR + named + CHIP_SIDES;
}


/**
 * The chips that hang below a molecule in 3D: how high they stand together, how wide the widest is, and about where across they are
 * centred, on the page. Its own, where it has one; superposed, that of all its superposition (`molecules`, in the frames `frames` shows),
 * which says their names, and in a column under it those of the ones with frames (a single geometry's is seen only while it is pointed at).
 * Hidden, none; of several superposed, the rest keep their places in the column, and there is none once all are hidden.
 */
export function chipsUnder(m: Molecule3D, molecules: readonly Molecule3D[], frames: Readonly<Record<number, number>>): { x: number; high: number; wide: number } {
  const laid = laidWith(molecules, m);
  if (laid.length < 2) return { x: m.at.x, high: hasChip(m) ? CHIP : 0, wide: chipWide(m) };
  if (laid.every((o) => o.chipHidden)) return { x: laid[0].at.x, high: 0, wide: 0 };
  const own = laid.filter(setShown);
  const said = (superposedFacts(laid, frames).title ?? "").length * CHIP_CHAR + CHIP_SIDES;
  return { x: laid[0].at.x, high: CHIP + own.length * CHIP_ROW, wide: Math.max(said, ...own.map(chipWide)) };
}

/** What the page holds that says where a molecule's chips are. */
export type ChipsAround = { molecules: readonly Molecule3D[]; frames: Readonly<Record<number, number>>; turns: Readonly<Record<number, Turn3D>>; drawn: (b: Frame) => boolean };

/**
 * The room the chips of a molecule in 3D take on the page (`chipsUnder`), it being seen in the box `seen`: under it, as wide as it is at
 * least; superposed, under them all - or beside or over them, where a drawing lies there (`around.drawn`; utils/chipsPlace). None, null.
 */
export function chipsRoom(m: Molecule3D, seen: Frame, style: Style3D, around: ChipsAround): Frame | null {
  const chips = chipsUnder(m, around.molecules, around.frames);
  if (!chips.high) return null;
  const laid = laidWith(around.molecules, m);
  if (laid.length < 2) {
    const half = Math.max(chips.wide / 2, (seen.x1 - seen.x0) / 2);
    return { x0: chips.x - half, x1: chips.x + half, y0: seen.y0 - chips.high, y1: seen.y0 };
  }
  const all = laid.map((o) => (o.id === m.id ? seen : seenFrame(o, style, around.turns[o.id], around.frames[o.id])));
  const whole = { x0: least(all.map((b) => b.x0)), x1: greatest(all.map((b) => b.x1)), y0: least(all.map((b) => b.y0)), y1: greatest(all.map((b) => b.y1)) };
  return chipsBox(chipsPlace(whole, chips.x, chips, around.drawn), chips);
}

/** A molecule in 3D's atoms' bounds on the page, turned as it is, in the frame it shows. */
export function seenFrame(m: Molecule3D, style: Style3D, turn?: Turn3D, frame?: number): Frame {
  const b = seenBounds(poseOf(m, solidOf(m, style), lookOf(m), turn, frame));
  return { x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY };
}

/**
 * How far each labelled atom's label reaches on the page, by the atom's id,
 * as the drawing lays it out (`layout`, from `atoms` in that order, under
 * `opts`): OH hangs well to the right of its O.
 */
export function labelReach(layout: Pick<Layout, "texts" | "zoom">, atoms: readonly { id: number }[], opts: LayoutOptions): Map<number, Frame> {
  const size = opts.units === "world" ? opts.fontPx : pxToWorld(opts.fontPx, layout.zoom);
  const set = labelSetOf(opts);
  const out = new Map<number, Frame>();
  for (const t of layout.texts) {
    const id = t.atom != null ? atoms[t.atom]?.id : undefined;
    if (id == null) continue;
    // (a label the layout kept - its structure not laid out again - reaches where it did)
    const was = reached.get(t);
    if (was && was.opts === opts && was.size === size) {
      out.set(id, was.frame);
      continue;
    }
    const b = boxOf(t, size, set, opts);
    const frame = { x0: t.x - b.left, x1: t.x + b.right, y0: t.y - b.bottom, y1: t.y + b.top };
    reached.set(t, { opts, size, frame });
    out.set(id, frame);
  }
  return out;
}

/** How far each label reached, as last worked out, and under what. */
const reached = new WeakMap<TextItem, { opts: LayoutOptions; size: number; frame: Frame }>();

/**
 * How far a label reaches from its atom (layout2d `labelBox`), by what it writes: a drawing has few labels unlike one another, and one turned
 * or dragged has them made anew at every frame, the same but for where they stand.
 */
function boxOf(t: TextItem, size: number, set: LabelSet, opts: LayoutOptions): LabelBox {
  let kept = boxes.get(opts);
  // (at one size: another zoom begins them again)
  if (!kept || kept.size !== size) boxes.set(opts, (kept = { size, by: new Map() }));
  const key = labelWritten(t);
  let box = kept.by.get(key);
  if (!box) kept.by.set(key, (box = labelBox(t, size, set)));
  return box;
}

const boxes = new WeakMap<LayoutOptions, { size: number; by: Map<string, LabelBox> }>();

export function selectionFrame(
  model: Model,
  atoms: ReadonlySet<number>,
  molecules: readonly Molecule3D[],
  sel3d: ReadonlySet<number>,
  style: Style3D,
  turns: Record<number, Turn3D>,
  frames: Record<number, number>,
  labels: ReadonlyMap<number, Frame> = new Map(),
): Frame | null {
  if (!atoms.size && !sel3d.size) return null;
  const xs: number[] = [];
  const ys: number[] = [];
  if (atoms.size) {
    const byId = new Map(model.atoms.map((a) => [a.id, a]));
    for (const part of structuresOf(model)) {
      const n = part.filter((id) => atoms.has(id)).length;
      if (n === 0) continue;
      if (n < part.length) return null;
      for (const id of part) {
        const a = byId.get(id)!;
        const l = labels.get(id);
        xs.push(Math.min(a.x, l?.x0 ?? a.x) - SET_PAD, Math.max(a.x, l?.x1 ?? a.x) + SET_PAD);
        ys.push(Math.min(a.y, l?.y0 ?? a.y) - SET_PAD, Math.max(a.y, l?.y1 ?? a.y) + SET_PAD);
      }
    }
  }
  const around: ChipsAround = { molecules, frames, turns, drawn: drawnIn(model, labels.values()) };
  for (const m of molecules) {
    if (!sel3d.has(m.id)) continue;
    const b = seenFrame(m, style, turns[m.id], frames[m.id]);
    // (and its frames chip, where it has one - as wide as it is, centred under it: "4 / 4 · 0.00 kcal/mol" is
    //  wider than an HCN, as a result set makes room for it: run `roomOf`)
    const chips = chipsRoom(m, b, style, around) ?? b;
    xs.push(Math.min(b.x0, chips.x0) - SET_PAD, Math.max(b.x1, chips.x1) + SET_PAD);
    ys.push(Math.min(b.y0, chips.y0) - SET_PAD, Math.max(b.y1, chips.y1) + SET_PAD);
  }
  if (!xs.length) return null;
  return { x0: least(xs), x1: greatest(xs), y0: least(ys), y1: greatest(ys) + SET_TOP - SET_PAD };
}

/**
 * Whether a set made of the selection's `frame` (`selectionFrame`) reads as a table of it: two compounds or more - a salt's ions one -,
 * all of them drawn or all in 3D. Of both together the table would have those drawn alone, so none is offered.
 */
export function tableOfFrame(page: Page, frame: Frame): boolean {
  const { structures, molecules } = lyingTogether(page, frame);
  return structures.length && molecules.length ? false : structures.length + molecules.length >= 2;
}

/**
 * Whether any of the selection - a structure drawn, wholly or in part, or
 * a molecule in 3D - lies in one of `sets` (its middle inside its frame,
 * as a set holds it: entries `lyingIn`): it is in a set already, whose
 * port is that set's, shown as the set is pointed at or chosen; the
 * selection takes no port of its own there.
 */
export function selectionInSet(page: Page, atoms: ReadonlySet<number>, sel3d: ReadonlySet<number>, sets: readonly Frame[]): boolean {
  if (!sets.length || (!atoms.size && !sel3d.size)) return false;
  const places = placesOf(page);
  const at = [...places.structures.filter((s) => s.ids.some((id) => atoms.has(id))).map((s) => s.at), ...[...sel3d].flatMap((id) => places.molecules.get(id) ?? [])];
  return at.some((pt) => sets.some((f) => inside(f, pt)));
}
