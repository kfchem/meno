/**
 * Reaction arrows kept clear of the structures a Clean-up lays out anew (docs/EDITOR-2D.md, *Clean up*): each structure is laid out about
 * its own middle, so that one that comes to lie wider than it stood reaches over the arrow beside it - its tail then starts under an OH,
 * or on an electron arrow's lone pair. That end of the arrow is drawn back along its line until it stands off again; the structures stay.
 */
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { arrowLines, arrowOfLines } from "../../../../lib/chem/arrowBranches";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { atTrueSize, centreOf, magnifiedOfAtom, structuresOf } from "../../../../lib/chem/magnified2d";
import { pointAt, pushMeasures } from "../../../../lib/chem/pushArrow";
import { betweenStructures } from "../../../../lib/chem/reactionScheme";
import { LEAST_GAP } from "../../../../lib/chem/schemeRoom";
import { styleOf } from "../../../../lib/chem/style";
import { updateArrow, type WorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Arrow, Atom, Model } from "../store/types";
import { boxInk, linesInk, offInk, type Ink } from "./arrowWords";
import { labelBoxesIn, labelledPart } from "./labelBoxes";
import { pushShapes } from "./pushes";

type Pt = { x: number; y: number };

/** An arrow touches a structure where its line is nearer than this to a bond, a label or a lone pair of it. */
export const TOUCH = L / 3;
/** What is left at the least of a stretch of an arrow drawn back: a bond and a half. */
export const LEFT_LEAST = 1.5 * L;
/** How far past its atoms a structure's labels are looked for. */
const LABEL_REACH = 4 * L;

/** A structure on the page: the middle of its atoms, the box round them, and its lines, labels and the electron arrows on it, once asked for. */
type Stood = { mid: Pt; x0: number; y0: number; x1: number; y1: number; ink: () => Ink[] };

/** Which arrow each arrow drawn back was before (`arrowsCleared`): the one is drawn going over to the other, and back as it is undone (components/Arrows2D). */
const drawnBackFrom = new WeakMap<Arrow, Arrow>();

/** Whether an arrow is another drawn back, or that one again. */
export const drawnBack = (was: Arrow, now: Arrow): boolean => drawnBackFrom.get(now) === was || drawnBackFrom.get(was) === now;

/**
 * `now`, a Clean-up of `was`, with each end of a reaction arrow that touches (`TOUCH`) a structure laid out anew, whose middle lies beyond
 * that end, drawn back along its line: as far off it as it stood before, up to a bond (lib/chem/schemeRoom `LEAST_GAP`, the gap an arrow
 * drawn out for its words keeps) - a bond, where it touched before. One that would leave less than `LEFT_LEAST` of its stretch goes as far
 * as that; one a structure lies across farther in stays as it is. Its words go with its middle, as when an end of it is dragged.
 */
export function arrowsCleared(was: WorkspaceDocument, now: WorkspaceDocument): WorkspaceDocument {
  const arrows = now.arrows.filter(betweenStructures);
  if (!arrows.length || now.model === was.model) return now;
  const before = new Map(was.model.atoms.map((a) => [a.id, a]));
  const moved = (a: Atom) => {
    const b = before.get(a.id);
    return !b || b.x !== a.x || b.y !== a.y || b.el !== a.el;
  };
  const anew = standing(now, (atoms) => atoms.some(moved));
  if (!anew.length) return now;
  let there: Stood[] | undefined;
  return arrows.reduce((doc, arrow) => {
    const place = drawnBackBy(arrow, anew, () => (there ??= standing(was, () => true)));
    if (!place) return doc;
    const out = updateArrow(doc, arrow.id, place);
    drawnBackFrom.set(out.arrows.find((a) => a.id === arrow.id)!, arrow);
    return out;
  }, now);
}

/** The structures of a page that `are` meant, each with its ink worked out as it is asked for. */
function standing(doc: WorkspaceDocument, are: (atoms: readonly Atom[]) => boolean): Stood[] {
  const { model } = doc;
  const style = styleOf(doc.style);
  const opts = editorLayoutOptions(style);
  let pushes: { on: readonly number[]; ink: Ink[] }[] | undefined;
  return structuresOf(model.atoms, model.bonds).flatMap((places) => {
    const atoms = places.map((i) => model.atoms[i]);
    if (!are(atoms)) return [];
    const [xs, ys] = [atoms.map((a) => a.x), atoms.map((a) => a.y)];
    const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    let ink: Ink[] | undefined;
    const drawn = () => {
      const ids = new Set(atoms.map((a) => a.id));
      const own = structureInk({ atoms, bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) }, opts);
      return [...own, ...(pushes ??= pushInk(doc, opts)).filter((p) => p.on.some((id) => ids.has(id))).flatMap((p) => p.ink)];
    };
    return [{ mid: centreOf(atoms), ...box, ink: () => (ink ??= drawn()) }];
  });
}

/** A structure's bonds and its labels, as large as it is shown. */
function structureInk(part: Model, opts: LayoutOptions): Ink[] {
  const [k, c, m] = [magnifiedOfAtom(part.atoms[0]), centreOf(part.atoms), atTrueSize(part)];
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const shown = (p: Pt) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k });
  const ink = [...m.bonds.flatMap((b) => linesInk([at.get(b.a)!, at.get(b.b)!])), ...labelBoxesIn(labelledPart(m), opts).map(boxInk)];
  return k === 1 ? ink : ink.map((l) => ({ ...l, a: shown(l.a), b: shown(l.b) }));
}

/** The electron arrows of a page, each with the atoms it is on: its curve, and its lone pair's dots. */
function pushInk(doc: WorkspaceDocument, opts: LayoutOptions): { on: readonly number[]; ink: Ink[] }[] {
  const relations = doc.relations ?? [];
  if (!relations.length) return [];
  const bondOf = new Map(doc.model.bonds.map((b) => [b.id, b]));
  const atoms = doc.model.atoms.map((a) => layoutAtomOf(a));
  const layout = layoutByStructure(atoms, layoutBonds(doc.model.bonds, new Map(atoms.map((a, i) => [a.id, i]))), opts, 1, structureLayouts());
  return pushShapes(relations, atoms, doc.model.bonds, layout, opts, opts.fontPx, pushMeasures(styleOf(doc.style), L)).map(({ push, shape }) => ({
    on: push.ends.flatMap((e) => {
      const b = "bond" in e ? bondOf.get(e.bond) : undefined;
      return "atom" in e ? [e.atom] : "gap" in e ? [...e.gap] : b ? [b.a, b.b] : [];
    }),
    ink: [...linesInk(Array.from({ length: 13 }, (_, i) => pointAt(shape, i / 12))), ...shape.dots.map(({ c, r }) => boxInk({ x0: c.x - r, y0: c.y - r, x1: c.x + r, y1: c.y + r }))],
  }));
}

/** An arrow's place with its ends drawn back off the structures `anew` (`arrowsCleared`), or null where none is; `there`, how the page's structures stood before. */
function drawnBackBy(arrow: Arrow, anew: readonly Stood[], there: () => readonly Stood[]): Partial<Arrow> | null {
  const { line, branches } = arrowLines(arrow);
  const paths = [line, ...branches].map((p) => p.map((q) => ({ ...q })));
  const last = (p: readonly Pt[]) => p.length - 1;
  // (its tail, its point and each branch's: the end, and the point its stretch comes from or goes to)
  const ends = [{ path: 0, at: 0, next: 1 }, ...paths.map((p, path) => ({ path, at: last(p), next: last(p) - 1 }))];
  const back = ends.map(({ path, at, next }) => {
    const [end, to] = [paths[path][at], paths[path][next]];
    const long = Math.hypot(to.x - end.x, to.y - end.y);
    const u = { x: (to.x - end.x) / (long || 1), y: (to.y - end.y) / (long || 1) };
    // (no farther than where a branch leaves it)
    const leaves = path ? [] : branches.map((b) => along(end, u, b[0])).filter((s) => s > 1e-9 && s < long);
    const most = Math.min(long, ...leaves) - LEFT_LEAST;
    if (!(most > 0)) return { u, by: 0 };
    const by = (s: number): Pt => ({ x: end.x + u.x * s, y: end.y + u.y * s });
    const beyond = (all: readonly Stood[]) => all.filter((s) => along(end, u, s.mid) < 0 && nearBox(end, s)).flatMap((s) => s.ink());
    const off = (ink: readonly Ink[], s: number) => Math.min(Infinity, ...ink.map((l) => offInk([{ a: by(s), b: by(most) }], l)));
    const ink = beyond(anew);
    if (off(ink, 0) >= TOUCH || off(ink, most) < TOUCH) return { u, by: 0 };
    const stood = off(beyond(there()), 0);
    const want = stood < TOUCH ? LEAST_GAP : Math.min(stood, LEAST_GAP);
    let [low, high] = [0, most];
    if (off(ink, most) < want) low = most;
    else for (let i = 0; i < 40; i++) {
      const mid = (low + high) / 2;
      if (off(ink, mid) < want) low = mid;
      else high = mid;
    }
    return { u, by: low === most ? most : high };
  });
  if (!back.some((b) => b.by > 0)) return null;
  // (both ends of one stretch: what is left of it is shared out)
  if (line.length === 2 && !branches.length) {
    const share = Math.min(1, (arrow.length - LEFT_LEAST) / (back[0].by + back[1].by));
    const [tail, head] = [back[0].by * share, back[1].by * share];
    return { x: arrow.x + (back[0].u.x * (tail - head)) / 2, y: arrow.y + (back[0].u.y * (tail - head)) / 2, length: arrow.length - tail - head };
  }
  ends.forEach(({ path, at }, i) => {
    const p = paths[path][at];
    paths[path][at] = { x: p.x + back[i].u.x * back[i].by, y: p.y + back[i].u.y * back[i].by };
  });
  const place = arrowOfLines({ line: paths[0], branches: paths.slice(1) }, true);
  return { ...place, corners: place.corners ? [...place.corners] : undefined, branches: place.branches ? [...place.branches] : undefined };
}

/** How far `p` is from `from` along `u`. */
const along = (from: Pt, u: Pt, p: Pt) => (p.x - from.x) * u.x + (p.y - from.y) * u.y;

/** Whether a structure's labels may reach a point. */
const nearBox = (p: Pt, s: Stood) => p.x > s.x0 - LABEL_REACH && p.x < s.x1 + LABEL_REACH && p.y > s.y0 - LABEL_REACH && p.y < s.y1 + LABEL_REACH;
