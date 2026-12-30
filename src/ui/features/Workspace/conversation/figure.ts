/**
 * A structure read out of a figure in a conversation's frame (`put`, "structure from a figure"; docs/CONVERSATIONS.md, *3D structures
 * and figures read*), as the person's *Read as structure* reads it (components/readStructure): a region of a PDF's page - a compound's
 * figure, as `read` gives it - or a picture, cut out of a PDF on the page or any other, read by Meno's own reader; where Meno reads
 * nothing, the plugin chosen to read pictures said by name, and read by it only where asked again (`"by": "plugin"`), as the person's
 * offer runs it only when clicked. Put beside the PDF or the picture, clear of what lies there, as the person's is - inside the frame,
 * or where that lies outside it, at the clear room in it nearest the source - with a scheme's arrows, "+" signs and words where the figure has
 * them, through the page's own call (store `placeRead`), in the turn's change set: lit till kept or discarded.
 */
import { readRef } from "../../../../lib/chem/reference";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { isFilm } from "../../../../lib/picture/image";
import type { Model } from "../store/types";
import type { ImportedScheme, WorkspaceDocument } from "../document";
import { takenOnPage } from "../chem/blocks3d";
import { pictureRegion, type FigureSource } from "../components/readStructure";
import { placedBeside, regionOf, type FigureResult } from "../utils/figurePlaces";
import { frameOf, no, NO_ROOM, type Changed, type PageCalls, type Planned } from "./change";
import { programsNow } from "./programs";
import { inScope, nameRead, seenId, type Scope } from "./scope";
import { NO_SUCH } from "./tools";

type Box = { x0: number; y0: number; x1: number; y1: number };

/** Calls that work: what a refusal ends with. */
export const FIGURE_EXAMPLE = '{"what": "structure from a figure", "from": "picture:2"}';
export const REGION_EXAMPLE = '{"what": "structure from a figure", "from": "pdf:<SHA-256>/4/72,310,240,420"}';

/** What a figure's reading is said to be doing, while it reads: the person's own words (components/readStructure). */
export function figureWorking(args: Record<string, unknown>): string {
  if (args.by === "plugin") return "Reading the picture with the plugin…";
  return typeof args.from === "string" && args.from.startsWith("picture:") ? "Reading the picture…" : "Reading the figure…";
}

/** A refusal's words. */
const whyOf = (p: Planned<never>): { why: string } => ({ why: p.ok ? "" : p.why });

/** What is read, and where on the page it was read from: the PDF's room, or the picture's. */
type Source = { source: FigureSource; region: Box };

/** The figure a name gives, where it lies in scope: a region of a PDF's page in scope, or a picture in scope that is no film. */
function sourceOf(page: WorkspaceDocument, scope: Scope, from: string): Source | { why: string } {
  const s = inScope(page, scope);
  if (from.startsWith("pdf:") && from.includes("/")) {
    const read = readRef(from);
    if ("problem" in read) return whyOf(no("That is not a name Meno gives", `${from.slice(0, 80)}: ${read.problem}`, REGION_EXAMPLE));
    const r = read.ref;
    if (!("pdf" in r)) return { why: NO_SUCH };
    const pdf = (page.pdfs ?? []).find((p) => p.sha256 === r.pdf && s.pdf.includes(p.id));
    if (!pdf) return { why: NO_SUCH };
    if (r.page < 0 || r.page >= pdf.pages.length) return { why: `That PDF has ${pdf.pages.length === 1 ? "one page" : `${pdf.pages.length} pages`}: ${REGION_EXAMPLE}` };
    return { source: { sha256: pdf.sha256, page: r.page, box: [r.box[0], r.box[1], r.box[2], r.box[3]] }, region: pdfRoom(pdf) };
  }
  const named = nameRead(from, FIGURE_EXAMPLE);
  if (!named) return { why: NO_SUCH };
  if ("why" in named) return { why: named.why };
  if (named.kind === "pdf") return { why: `A structure is read from a region of a PDF's page, not from the whole PDF. Name one as read gives its compounds' figures: ${REGION_EXAMPLE}` };
  if (named.kind !== "picture") return { why: `Only a picture or a region of a PDF's page is read as a structure: ${FIGURE_EXAMPLE}` };
  const pic = s.picture.includes(named.id) ? (page.pictures ?? []).find((p) => p.id === named.id) : undefined;
  if (!pic) return { why: NO_SUCH };
  if (isFilm(pic.media)) return { why: "A film is not read as a structure" };
  // (a picture cut out of a PDF on the page: its box there read, as the person's is - else the picture itself)
  const cut = pic.from;
  if (cut && (page.pdfs ?? []).some((p) => p.sha256 === cut.sha256)) return { source: cut, region: pictureRegion(pic) };
  return { source: { picture: pic }, region: pictureRegion(pic) };
}

/** The boxes of what lies on the page where the page does not give its own (Context `boxes`): drawings, arrows and "+" signs, PDFs and pictures, words and the rest by their points. */
export function boxesIn(page: WorkspaceDocument): Box[] {
  const pad = 0.5 * NOMINAL_BOND_LENGTH;
  const points = [...(page.captions ?? []), ...(page.molecules3d ?? []).map((m) => m.at), ...(page.steps ?? []), ...(page.texts ?? []).flatMap((t) => (t.at ? [t.at] : []))];
  return [
    ...takenOnPage(page, []),
    ...(page.pdfs ?? []).map(pdfRoom),
    ...(page.pictures ?? []).map(pictureRegion),
    ...points.filter((p): p is { x: number; y: number } => !!p).map((p) => ({ x0: p.x - pad, x1: p.x + pad, y0: p.y - pad, y1: p.y + pad })),
  ];
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
export const within = (a: Box, b: Box) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;

/** A figure read moved by `dx`, `dy`: its structure and its scheme together. */
function movedBy(read: FigureResult, dx: number, dy: number): FigureResult {
  const by = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
  const scheme = read.scheme && { ...read.scheme, arrows: (read.scheme.arrows ?? []).map(by), pluses: (read.scheme.pluses ?? []).map(by), captions: (read.scheme.captions ?? []).map(by) };
  return { model: { ...read.model, atoms: read.model.atoms.map(by) }, ...(scheme ? { scheme } : {}) };
}

/** How far in from the frame's edge, and from what lies there, a figure read is put where it cannot go beside its source: a bond. */
const ROOM_MARGIN = NOMINAL_BOND_LENGTH;

/**
 * Where a figure read goes: beside what it was read from, as the person's goes (utils/figures `placedBeside`), where that lies inside
 * the frame; else the clear room in the frame nearest what it was read from, a bond in from the frame's edge and from what lies
 * there - never across the frame's edge; else none.
 */
function placedIn(read: FigureResult, region: Box, frame: Box, taken: readonly Box[], style: ReturnType<typeof styleOf>): FigureResult | null {
  const beside = placedBeside(read, region, taken, style);
  const there = regionOf(beside, style);
  if (!there) return null;
  if (within(there, frame)) return beside;
  const best = roomIn(there.x1 - there.x0, there.y1 - there.y0, { x: (region.x0 + region.x1) / 2, y: (region.y0 + region.y1) / 2 }, frame, taken);
  return best && movedBy(beside, best.x0 - there.x0, best.y0 - there.y0);
}

/**
 * The clear room in `frame` for a box `w` by `h` nearest `mid`, a bond in from the frame's edge and from what lies there (`taken`) -
 * never across the frame's edge: its bottom left; none where there is none.
 */
export function roomIn(w: number, h: number, mid: { x: number; y: number }, frame: Box, taken: readonly Box[]): { x0: number; y0: number } | null {
  const m = ROOM_MARGIN;
  const step = 0.5 * NOMINAL_BOND_LENGTH;
  let best: { x0: number; y0: number; d: number } | null = null;
  for (let y0 = frame.y0 + m; y0 + h <= frame.y1 - m; y0 += step) {
    for (let x0 = frame.x0 + m; x0 + w <= frame.x1 - m; x0 += step) {
      const near = { x0: x0 - m, x1: x0 + w + m, y0: y0 - m, y1: y0 + h + m };
      if (taken.some((t) => overlaps(near, t))) continue;
      const d = Math.hypot(x0 + w / 2 - mid.x, y0 + h / 2 - mid.y);
      if (!best || d < best.d) best = { x0, y0, d };
    }
  }
  return best && { x0: best.x0, y0: best.y0 };
}

export type FigurePlan = { model: Model; scheme?: ImportedScheme; left?: string };

/**
 * A figure in scope read and placed, as above - Meno's reader asked, which takes a moment - or why not, in the person's own words:
 * what Meno read none from, with the plugin chosen to read pictures by name where there is one, to be asked for again.
 */
export async function planFigure(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>, boxes?: () => Box[]): Promise<Planned<FigurePlan>> {
  const from = args.from as string;
  const found = sourceOf(page, scope, from);
  if ("why" in found) return { ok: false, why: found.why };
  const by = args.by === "plugin" ? "plugin" : undefined;
  try {
    const read = await (await programsNow()).read(found.source, by);
    if ("none" in read) {
      // (the plugin chosen to read pictures, by name: read by it only where asked - as the person's offer is clicked)
      return { ok: false, why: read.plugin && !by ? `${read.none} The plugin chosen to read pictures, ${read.plugin}, may read it. Ask for it by that: {"what": "structure from a figure", "from": ${JSON.stringify(from)}, "by": "plugin"}` : read.none };
    }
    if (!read.model.atoms.length) return { ok: false, why: "No structure was read from it" };
    const style = styleOf(page.style);
    const frame = frameOf(page, scope);
    const placed = placedIn(read, found.region, frame, boxes?.() ?? boxesIn(page), style);
    if (!placed) return { ok: false, why: NO_ROOM };
    return { ok: true, plan: { model: placed.model, ...(placed.scheme ? { scheme: placed.scheme } : {}), ...(read.left ? { left: read.left } : {}) } };
  } catch (e) {
    return { ok: false, why: `The figure could not be read: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * The structure read put down as the person's is (store `placeRead`) - not selected, nor shown: what the person has selected and
 * the view are theirs. Its atoms, bonds, words and arrows lit. Gives its structures by name, and what was left out, where any was.
 */
export function makeFigure(d: () => WorkspaceDocument, calls: PageCalls, p: FigurePlan): Changed {
  const before = d();
  const first = before.nextId;
  const firstCaption = before.nextCaptionId ?? 1;
  const firstArrow = before.nextArrowId;
  if (!calls.placeRead(p.model, p.scheme)) return { ok: false, why: "It could not be put down" };
  const after = d();
  const atoms = after.model.atoms.filter((a) => a.id >= first).map((a) => a.id);
  const put = new Set(atoms);
  const bonds = after.model.bonds.filter((b) => put.has(b.a) && put.has(b.b)).map((b) => b.id);
  const captions = (after.captions ?? []).filter((c) => c.id >= firstCaption).map((c) => c.id);
  const arrows = after.arrows.filter((a) => a.id >= firstArrow).map((a) => a.id);
  // (each structure by its name: its lowest atom's)
  const structures = [...new Set(inScope(after, { page: true }).structure.filter((id) => put.has(id)))].map((id) => seenId("structure", id));
  return {
    ok: true,
    value: { structures, ...(p.left ? { left: p.left } : {}) },
    lit: { atoms, bonds, ...(captions.length ? { captions } : {}), ...(arrows.length ? { arrows } : {}) },
  };
}
