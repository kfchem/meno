/**
 * Where the chip of a structure's properties stands (docs/WORKSPACE.md, *Properties under a structure*): under the structure and what
 * hangs under it, clear of what is not its own there (`propertiesSteps`). Said once, for the chip as it is drawn (components/PropertyChips2D) and for what is put down clear of it (./freePlace).
 */
import { drawnBox } from "../../../../utils/importers";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { greatest, least } from "../../../../lib/chem/lists";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { CHIP, rowsMeasured } from "../pageGl/chips";
import { chipMeasures } from "../pageGl/liveChip";
import { structuresApart } from "../chem/pieces";
import type { Caption, EditorState, Model } from "../store/types";
import { style3dOf } from "../style3dOf";
import { chipsRoom, seenFrame } from "../workflow/selectionSet";
import { wordsAsLaid } from "./arrowWordsLaid";
import { drawnIn } from "./chipsPlace";
import type { Box } from "./extent";
import { groupBoxes, labelBoxesIn, labelledPart } from "./labelBoxes";
import { FRAMES_CHIP_GAP } from "./molecule3d";
import { PAGE_PX } from "./pageScale";
import { propertiesReader, type PropertiesChip } from "./propertiesSaid";
import { recordsOf } from "./stacks";
import { sheetRoom } from "./textSheets";
import { captionBox } from "./thingBoxes";

type Page = { model: Model; captions?: readonly Caption[] } & Partial<Pick<EditorState, "fullModel" | "arrows" | "texts" | "molecules3d" | "frames3d" | "turns3d" | "docStyle3d">>;
type Pt = { x: number; y: number };

/** The atom that says `chip`, and from it to the middle of the chip's top as it stands under the middle of its structure, `wide`: so the chip is carried with the atom, as one with its structure. */
export function propertiesFoot({ model, captions = [] }: Page, chip: PropertiesChip, style: DrawingStyle): { at: Model["atoms"][number]; foot: Pt; wide: number } {
  const atoms = chip.at.map((i) => model.atoms[i]);
  const ids = new Set(atoms.map((a) => a.id));
  const own = atoms.find((a) => a.id === chip.atom)!;
  const box = drawnBox({ atoms, bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });
  const opts = editorLayoutOptions(style);
  // (its number and words under it; and its stack's chip, one line, where it is a record of one)
  const under = captions.flatMap((c) => (c.of && "atom" in c.of && ids.has(c.of.atom) && c.y < box.minY ? [captionBox(c, opts).y0] : []));
  const stack = own.stack && !own.stack.spread ? (FRAMES_CHIP_GAP + 2 * (CHIP.border + CHIP.pad) + CHIP.line) * PAGE_PX : 0;
  return { at: own, foot: { x: (box.minX + box.maxX) / 2 - own.x, y: Math.min(box.minY - stack, ...under) - FRAMES_CHIP_GAP * PAGE_PX - own.y }, wide: box.maxX - box.minX };
}

/** How much of the narrower of the two - the chip, its structure - stays in line with the other where the chip stands aside: less, and it would read as its neighbour's. */
export const IN_LINE = 0.5;
/** How far a chip that gives way stands from what it gives way to. */
export const CHIP_CLEAR = FRAMES_CHIP_GAP * PAGE_PX;
/** Nearer than this is as near (a place found by adding and taking away again). */
const SAME = 1e-6;

/** What a chip may meet: a box by two corners, or a bond, the line between two atoms; `of`, the chip it is its own of. */
type Thing = { p: Pt; q: Pt; line?: true; of?: number };
const boxed = (b: Box, of?: number): Thing => ({ p: { x: b.x0, y: b.y0 }, q: { x: b.x1, y: b.y1 }, of });

/** All on `page` that a chip of properties stands clear of: structures by their bonds and labels, words, molecules in 3D, and the chips of these and of stacks. */
function thingsMet(page: Page, style: DrawingStyle, chips: readonly Box[]): Thing[] {
  const { model, captions = [], arrows = [], texts = [], molecules3d = [], frames3d = {}, turns3d = {} } = page;
  const opts = editorLayoutOptions(style);
  const out: Thing[] = [];
  const saidBy = new Map<number, number>();
  const labels: Box[] = [];
  for (const s of structuresApart(model)) {
    const of = s.atoms.find((a) => a.propertiesShown)?.id;
    // (one that no chip could come to, aside or down, is not set out in letters: a label reaches less than a bond's length for each of its own)
    const far = s.atoms.reduce((n, a) => Math.max(n, a.el.length), 0) * NOMINAL_BOND_LENGTH + 4 * NOMINAL_BOND_LENGTH;
    const [xs, ys] = [s.atoms.map((a) => a.x), s.atoms.map((a) => a.y)];
    const [x0, x1, y0] = [least(xs) - far, greatest(xs) + far, least(ys) - far];
    if (!molecules3d.length && !chips.some((b) => x0 < b.x1 && x1 > b.x0 && y0 < b.y1)) {
      if (of != null) for (const a of s.atoms) saidBy.set(a.id, of);
      continue;
    }
    const at = new Map(s.atoms.map((a) => [a.id, a]));
    if (of != null) for (const a of s.atoms) saidBy.set(a.id, of);
    for (const b of s.bonds) out.push({ p: at.get(b.a)!, q: at.get(b.b)!, line: true, of });
    const own = labelBoxesIn(labelledPart(s), opts);
    labels.push(...own);
    for (const b of [...own, ...groupBoxes(s, style)]) out.push(boxed(b, of));
  }
  for (const c of wordsAsLaid({ model, captions, arrows }, opts)) out.push(boxed(captionBox(c, opts), c.of && "atom" in c.of ? saidBy.get(c.of.atom) : undefined));
  for (const t of texts) {
    const b = sheetRoom(t);
    if (b) out.push(boxed(b));
  }
  // (each stack's chip, one line under the record it shows: components/StackChips2D)
  const records = new Map<number, Model["atoms"]>();
  for (const a of model.atoms) if (a.stack && !a.stack.spread) records.set(a.stack.id, [...(records.get(a.stack.id) ?? []), a]);
  for (const [stack, atoms] of records) {
    const all = recordsOf(page.fullModel ?? model, stack);
    const frame = all.findIndex((r) => r.record === atoms[0].stack!.record);
    if (all.length < 2 || frame < 0) continue;
    const ids = new Set(atoms.map((a) => a.id));
    const box = drawnBox({ atoms, bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });
    const half = (chipMeasures({ count: all.length, frame, title: all[frame].title } as Parameters<typeof chipMeasures>[0], frame).said / 2 + CHIP.side) * PAGE_PX;
    const [x, y] = [(box.minX + box.maxX) / 2, box.minY - CHIP_CLEAR];
    out.push(boxed({ x0: x - half, x1: x + half, y0: y - (2 * (CHIP.border + CHIP.pad) + CHIP.line) * PAGE_PX, y1: y }));
  }
  if (molecules3d.length) {
    const style3d = style3dOf(page);
    const around = { molecules: molecules3d, frames: frames3d, turns: turns3d, drawn: drawnIn(model, labels) };
    for (const m of molecules3d) {
      const seen = seenFrame(m, style3d, turns3d[m.id], frames3d[m.id]);
      const chips = chipsRoom(m, seen, style3d, around);
      out.push(boxed(seen), ...(chips ? [boxed(chips)] : []));
    }
  }
  return out;
}

/** How far `t` reaches along one axis within `lo` to `hi` of the other; null where it is not in there. */
function within(t: Thing, along: "x" | "y", lo: number, hi: number): [number, number] | null {
  const across = along === "x" ? "y" : "x";
  const [a, b] = [t.p[across], t.q[across]];
  if (Math.max(a, b) <= lo + SAME || Math.min(a, b) >= hi - SAME) return null;
  const at = (v: number) => t.p[along] + (t.q[along] - t.p[along]) * Math.min(1, Math.max(0, (v - a) / (b - a)));
  const [s, e] = t.line && a !== b ? [at(lo), at(hi)] : [t.p[along], t.q[along]];
  return s < e ? [s, e] : [e, s];
}

/** The least step from `from` to `to`, to the right of two as long, that lies in none of `taken`; null where there is none. */
function leastStep(taken: readonly [number, number][], from: number, to: number): number | null {
  const steps = taken.flat().filter((d) => d >= from && d <= to);
  steps.sort((d, e) => Math.abs(d) - Math.abs(e) || e - d);
  return steps.find((d) => taken.every(([s, e]) => d <= s + SAME || d >= e - SAME)) ?? null;
}

/** Where a chip goes from `b`, under the middle of its structure, which is `wide`: nowhere where it meets none of `things`; else aside by the least that clears them, as far as `IN_LINE` lets it; else down. */
function stepClear(b: Box, wide: number, things: readonly Thing[]): Pt {
  const meets = things.some((t) => {
    const x = within(t, "x", b.y0, b.y1);
    return x && x[0] < b.x1 - SAME && x[1] > b.x0 + SAME;
  });
  if (!meets) return { x: 0, y: 0 };
  const taken = (along: "x" | "y", [lo, hi]: [number, number], [s, e]: [number, number]) =>
    things.flatMap((t): [number, number][] => {
      const r = within(t, along, lo - CHIP_CLEAR, hi + CHIP_CLEAR);
      return r ? [[r[0] - CHIP_CLEAR - e, r[1] + CHIP_CLEAR - s]] : [];
    });
  const most = (b.x1 - b.x0 + wide) / 2 - IN_LINE * Math.min(b.x1 - b.x0, wide);
  const aside = leastStep(taken("x", [b.y0, b.y1], [b.x0, b.x1]), -most, most);
  if (aside != null) return { x: aside, y: 0 };
  return { x: 0, y: leastStep(taken("y", [b.x0, b.x1], [b.y0, b.y1]), -Infinity, 0) ?? 0 };
}

/** Each of `chips` as it stands under the middle of its structure, and the step from there that it stands at, clear of what is not its own: from the top down, then from the left, then by its atom, each clear of those before. Nothing else moves for one. */
export function propertiesSteps(page: Page, chips: readonly PropertiesChip[], style: DrawingStyle): Map<number, { box: Box; step: Pt }> {
  const out = new Map<number, { box: Box; step: Pt }>();
  if (!chips.length) return out;
  const under = chips.map((chip) => {
    const { at, foot, wide } = propertiesFoot(page, chip, style);
    const { width, height } = rowsMeasured(chip.rows);
    const [x, y, half] = [at.x + foot.x, at.y + foot.y, (width * PAGE_PX) / 2];
    return { atom: chip.atom, x, wide, box: { x0: x - half, x1: x + half, y0: y - height * PAGE_PX, y1: y } };
  });
  const apart = (d: number) => (Math.abs(d) < SAME ? 0 : d);
  under.sort((a, b) => apart(b.box.y1 - a.box.y1) || apart(a.x - b.x) || a.atom - b.atom);
  const things = thingsMet(page, style, under.map(({ wide, box }) => ({ ...box, x0: box.x0 - (box.x1 - box.x0 + wide) / 2, x1: box.x1 + (box.x1 - box.x0 + wide) / 2 })));
  for (const { atom, wide, box } of under) {
    const step = stepClear(box, wide, things.filter((t) => t.of !== atom));
    out.set(atom, { box, step });
    things.push(boxed({ x0: box.x0 + step.x, x1: box.x1 + step.x, y0: box.y0 + step.y, y1: box.y1 + step.y }));
  }
  return out;
}

/** The numbers as last read, for a page asked about again with its structures as they were. */
const read = propertiesReader();

/** The box of each chip of properties on `page`, as wide and as tall as its rows make it; none where no structure shows them. */
export function propertiesBoxes(page: Page, style: DrawingStyle): Box[] {
  if (!page.model.atoms.some((a) => a.propertiesShown)) return [];
  const chips = read(page.model);
  const placed = propertiesSteps(page, chips, style);
  return chips.map((chip) => {
    const { box, step } = placed.get(chip.atom)!;
    return { x0: box.x0 + step.x, x1: box.x1 + step.x, y0: box.y0 + step.y, y1: box.y1 + step.y };
  });
}
