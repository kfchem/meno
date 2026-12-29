/**
 * What a figure or a picture read as a structure gives the page (./figures, which reads them), and where it goes there: beside what it was
 * read from, clear of what lies there - and which of its atoms was drawn at a place of the figure.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowPoints } from "../../../../lib/chem/reactionScheme";
import type { ImportedScheme } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import type { FigureSpot, Model } from "../store/types";
import { captionBox } from "./extent";
import { labelBoxes, labelledPart } from "./freePlace";

/** Why a figure gave no structure: what to say - and, a picture Meno read nothing from, the plugin chosen to read pictures, by name, to offer. */
export type Unread = { none: string; plugin?: string };

/** What a figure gives: its structure, and - a scheme - its arrows, "+" signs and words, in Meno's units, where they stand to it as the figure has them. */
export type FigureResult = { model: Model; scheme?: ImportedScheme; /** Where structures of the figure were left out - an atom with more bonds than it takes, a line alone - what to say of them. */ left?: string };

type Region = { x0: number; y0: number; x1: number; y1: number };

const overlaps = (a: Region, b: Region) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** The points a figure read stands on: its atoms, its arrows' ends and corners, its "+" signs, and its words' middles - each word taken half a bond wider all round. */
function pointsOf(read: FigureResult): { x: number; y: number }[] {
  const pad = NOMINAL_BOND_LENGTH / 2;
  return [
    ...read.model.atoms,
    ...(read.scheme?.arrows ?? []).flatMap((a) => arrowPoints(a)),
    ...(read.scheme?.pluses ?? []),
    ...(read.scheme?.captions ?? []).flatMap((c) => [
      { x: c.x - pad, y: c.y - pad },
      { x: c.x + pad, y: c.y + pad },
    ]),
  ];
}

/**
 * A figure read moved to lie beside what it was read from - its left edge
 * two bonds past the region's right, its top level with the region's -
 * and on to the right until it is clear of what is `taken`: its structure
 * and its scheme together, as they stand to each other, measured as
 * `regionOf` measures it.
 */
export function placedBeside(read: FigureResult, region: Region, taken: readonly Region[], style?: DrawingStyle): FigureResult {
  const room = regionOf(read, style);
  if (!room) return read;
  const pad = 0.5 * NOMINAL_BOND_LENGTH;
  const w = room.x1 - room.x0;
  const h = room.y1 - room.y0;
  const gap = 2 * NOMINAL_BOND_LENGTH;
  let x0 = region.x1 + gap;
  const top = region.y1;
  for (let n = 0; n < 200; n++) {
    const here = { x0: x0 - pad, x1: x0 + w + pad, y0: top - h - pad, y1: top + pad };
    const hit = taken.filter((t) => overlaps(here, t));
    if (!hit.length) break;
    x0 = Math.max(...hit.map((t) => t.x1)) + gap;
  }
  const dx = x0 - room.x0;
  const dy = top - room.y1;
  const by = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
  const scheme = read.scheme && {
    ...read.scheme,
    arrows: (read.scheme.arrows ?? []).map(by),
    pluses: (read.scheme.pluses ?? []).map(by),
    captions: (read.scheme.captions ?? []).map(by),
  };
  return { model: { ...read.model, atoms: read.model.atoms.map(by) }, ...(scheme ? { scheme } : {}) };
}

/**
 * Where on the page a figure read stands: the box round all of it, half a
 * bond wider all round - and, given the drawing's style, its labels as far
 * as the layout sets them and its words as far as they are set, as the page
 * measures what lies on it (./freePlace `labelBoxes`, ./extent `captionBox`).
 */
export function regionOf(read: FigureResult, style?: DrawingStyle): Region | null {
  const pts = pointsOf(read);
  if (!pts.length) return null;
  const boxes = style
    ? [...labelBoxes(labelledPart(read.model), style), ...(read.scheme?.captions ?? []).map((c) => captionBox(c, editorLayoutOptions(style)))]
    : [];
  const xs = [...pts.map((a) => a.x), ...boxes.flatMap((b) => [b.x0, b.x1])];
  const ys = [...pts.map((a) => a.y), ...boxes.flatMap((b) => [b.y0, b.y1])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Where an atom was drawn in a figure, if it was read from one. */
export function spotOf(model: Model, id: number | null): FigureSpot | null {
  if (id == null) return null;
  return model.atoms.find((a) => a.id === id)?.seen ?? null;
}

/** The atom read from a figure whose place there is nearest a point of a PDF's page - in points from its top left - or of a picture, in its pixels (`page` none), near enough to be it: within a third of the figure's bond. */
export function atomAtSpot(model: Model, sha256: string, page: number | undefined, x: number, y: number): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  for (const a of model.atoms) {
    const s = a.seen;
    if (!s || s.sha256 !== sha256 || s.page !== page) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD && d < s.bond / 3) {
      best = a.id;
      bestD = d;
    }
  }
  return best;
}
