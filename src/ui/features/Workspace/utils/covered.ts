import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { asBonds, bondLinePtOf, fillOutline, insidePolygon } from "../../../../lib/chem/shapes";
import { styleOf } from "../../../../lib/chem/style";
import { levelOf } from "../../../../lib/doc/level";
import { onSheet, pdfRoom, sheetUnder, shownSheet } from "../../../../lib/pdf/layout";
import type { WorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";
import { labelReach } from "../workflow/selectionSet";
import { anyLevel, atomLevels } from "./pageOrder";
import { cornersOf } from "./selection";
import { drawnSheetBox } from "./textSheets";
import { overlap, type Box } from "./thingBoxes";

/**
 * Which structures lie under something that hides them (docs/EDITOR-2D.md,
 * *Front and back*): a filled shape, a picture, a PDF or a text brought
 * over them, or they sent under it - what is left in sight could be read as
 * another molecule. A shape with no fill, and a line, hide nothing; nor does
 * an orbital, which is drawn over bonds to be seen before them. A picture
 * counts over all its frame. Said by the structure's one mark at its top
 * right (components/FigureNotes2D), on the screen alone. Pure.
 */

type Pt = { x: number; y: number };

/** A structure something covers: its atoms, and whether nothing of it is left in sight. */
export type CoveredNote = { atoms: ReadonlySet<number>; whole: boolean };

/** What of a page it is told from: what is drawn, and what can lie over it. */
export type CoveredPage = Pick<WorkspaceDocument, "model" | "shapes" | "pictures" | "pdfs" | "texts" | "style">;

/** Something that hides what is under it: its level, the box round it, and whether it is over a point. */
type Cover = { level: number; box: Box; over: (p: Pt) => boolean };

/** Where a structure's ink was, kept while its atoms and bonds are the very ones it was worked out from: a shape dragged over it lays it out once. */
export type InkKept = Map<number, { atoms: Model["atoms"]; bonds: Model["bonds"]; style: WorkspaceDocument["style"]; ink: readonly Pt[] }>;

const NONE: readonly CoveredNote[] = [];

/** How far apart the points of a line are that are asked of: a tenth of a bond. */
const STEP = NOMINAL_BOND_LENGTH / 10;

/** The points of a structure's ink, near enough together that nothing that hides a letter or a tenth of a bond falls between them: its lines, wedges and letters as it is drawn. */
function inkOf(atoms: Model["atoms"], bonds: Model["bonds"], style: WorkspaceDocument["style"]): Pt[] {
  const opts = editorLayoutOptions(styleOf(style));
  const la = atoms.map((a) => layoutAtomOf(a));
  const layout = layoutByStructure(la, layoutBonds(bonds, new Map(la.map((a, i) => [a.id, i]))), opts, 1, structureLayouts());
  const out: Pt[] = [];
  const along = (a: Pt, b: Pt) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / STEP));
    for (let i = 0; i <= n; i++) out.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
  };
  for (const l of layout.lines) along({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 });
  for (const p of layout.polys) p.points.forEach((q, i) => along(q, p.points[(i + 1) % p.points.length]));
  // (a label's letters, not the room round them: rows a quarter in from its top and its foot, and between)
  for (const f of labelReach(layout, la, opts).values())
    for (const k of [0.25, 0.5, 0.75]) {
      const y = f.y0 + (f.y1 - f.y0) * k;
      const pad = (f.x1 - f.x0) * 0.1;
      along({ x: f.x0 + pad, y }, { x: f.x1 - pad, y });
    }
  return out;
}

const boxOf = (ps: readonly Pt[]): Box => ({ x0: Math.min(...ps.map((p) => p.x)), y0: Math.min(...ps.map((p) => p.y)), x1: Math.max(...ps.map((p) => p.x)), y1: Math.max(...ps.map((p) => p.y)) });

/** Everything on the page over its lowest structure that hides what is under it. */
function coversOf(page: CoveredPage, lowest: number): Cover[] {
  const out: Cover[] = [];
  const opts = editorLayoutOptions(styleOf(page.style));
  const over = <T extends { level?: number }>(xs: readonly T[] | undefined) => (xs ?? []).filter((x) => levelOf(x) > lowest);
  for (const s of over(page.shapes)) {
    const edge = s.fill ? fillOutline(asBonds(s, bondLinePtOf(opts)), opts.pointPx ?? 0) : null;
    if (edge) out.push({ level: levelOf(s), box: boxOf(edge), over: (p) => insidePolygon(p, edge) });
  }
  for (const p of over(page.pictures)) {
    // (a film on a transparent background is seen through)
    if (p.matte) continue;
    const edge = cornersOf(p);
    out.push({ level: levelOf(p), box: boxOf(edge), over: (q) => insidePolygon(q, edge) });
  }
  for (const p of over(page.pdfs)) {
    const icon = p.icon ? shownSheet(p, p.page) : null;
    out.push({ level: levelOf(p), box: pdfRoom(p), over: (q) => (icon ? onSheet(icon, q) : sheetUnder(p, q) != null) });
  }
  for (const t of over(page.texts)) {
    const box = drawnSheetBox(t);
    if (box) out.push({ level: levelOf(t), box, over: (p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1 });
  }
  return out;
}

/**
 * Each structure something hides a part of, or all of. None on a page
 * nothing was brought to the front or sent to the back on: every structure
 * is over every fill there. `kept`: its ink, kept between calls.
 */
export function coveredStructures(page: CoveredPage, kept: InkKept = new Map()): readonly CoveredNote[] {
  const { atoms, bonds } = page.model;
  if (!atoms.length || !anyLevel(page)) return NONE;
  const levels = atomLevels(page.model);
  const structures = structuresOf(atoms, bonds);
  const levelAt = (s: readonly number[]) => levels.get(atoms[s[0]].id) ?? 0;
  const covers = coversOf(page, Math.min(...structures.map(levelAt)));
  if (!covers.length) return NONE;
  // (as far as a label may reach past its atom: the ink itself is asked after)
  const room = 3 * NOMINAL_BOND_LENGTH;
  const out: CoveredNote[] = [];
  const seen = new Set<number>();
  for (const s of structures) {
    const own = s.map((i) => atoms[i]);
    const b = boxOf(own);
    const near = covers.filter((c) => c.level > levelAt(s) && overlap(c.box, { x0: b.x0 - room, y0: b.y0 - room, x1: b.x1 + room, y1: b.y1 + room }));
    if (!near.length) continue;
    const ids = new Set(own.map((a) => a.id));
    const key = Math.min(...ids);
    const mine = bonds.filter((x) => ids.has(x.a) && ids.has(x.b));
    const same = (p: readonly object[], q: readonly object[]) => p.length === q.length && p.every((x, i) => x === q[i]);
    const was = kept.get(key);
    const ink = was && was.style === page.style && same(was.atoms, own) && same(was.bonds, mine) ? was.ink : inkOf(own, mine, page.style);
    kept.set(key, { atoms: own, bonds: mine, style: page.style, ink });
    seen.add(key);
    const under = ink.filter((p) => near.some((c) => c.over(p))).length;
    if (under) out.push({ atoms: ids, whole: under === ink.length });
  }
  for (const key of kept.keys()) if (!seen.has(key)) kept.delete(key);
  return out.length ? out : NONE;
}

/** What `coveredStructures` found, as a key: unchanged, the notes are as they were. */
export const coveredKey = (covered: readonly CoveredNote[]): string => covered.map((c) => `${Math.min(...c.atoms)}${c.whole ? "w" : "p"}`).join(",");

/** What a covered structure's mark says, in its tip. */
export const coveredLine = (c: Pick<CoveredNote, "whole">): string => (c.whole ? "This structure is covered" : "Part of this structure is covered");
