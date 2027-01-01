/**
 * A flat drawing laid out and written as a picture, wherever it is shown: the app's own (./drawingLayout, which hands in what lays
 * its molecules in 3D out) and a structure's in a page (src/web/workspace). Nothing drawn in 3D is reached from here, nor from what
 * it calls (src/web/workspace/reach.test.ts; docs/ARCHITECTURE.md, *Meno in a browser page*).
 */
import { namesSaid } from "./utils/nameFollows";
import { seenDrawing } from "./utils/stacks";
import { linkOutlines, linkStrokes, pushMeasures, pushOutlines, pushStroke } from "../../../lib/chem/pushArrow";
import { pushShapes } from "./utils/pushes";
import { linkShapes } from "./utils/links";
import { linkMeasures } from "../../../lib/chem/relationArrow";
import { linkHeads } from "../../../lib/chem/relation";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { asBonds, bondLinePtOf, fillOutline, flattenedCurve, lineWidthOf, outlineCurve, shapeBounds, strokePieces } from "../../../lib/chem/shapes";
import { inkColour, inkWidth, markerColour, MARKER_OPACITY, strokeOutline, strokesBounds } from "../../../lib/chem/ink";
import { setInUse } from "../../../lib/chem/palette";
import { HALO_EMS, inTypeface, labelBox, labelSetOf, textSize, type Layout, type LayoutOptions, type SvgLetters } from "../../../lib/chem/layout2d";
import { pictureByLevel, pictureSvg, type PictureLayout } from "../../../lib/chem/levelledPicture";
import { levelOf } from "../../../lib/doc/level";
import { anyLevel, atomLevels, markLevel, relationLevel } from "./utils/pageOrder";
import { pageAsLaid } from "./utils/arrowWordsLaid";
import { wordsSet } from "../../../lib/chem/captions";
import { ruleEnds } from "../../../lib/chem/tableWords";
import { shapeWord, shapeWordBox } from "../../../lib/chem/shapeWords";
import { arrowsOfCycles, cycleThings } from "./utils/cycles";
import type { DrawingStyle } from "../../../lib/chem/style";
import { drawnBy } from "../../../lib/settings/drawnBy";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "./layoutOptions";
import { circlesOn } from "./utils/rings";
import type { Drawn, EditorState } from "./store/types";
import { atomNameItems, stereoPictureItems } from "./chem/marks";
import { COLORS } from "../../theme/colors";
import { schemePieces } from "../../../lib/chem/reactionScheme";
import { lobeFill, orbitalShapes } from "./utils/orbitals";
import { greatest, least } from "../../../lib/chem/lists";
import { layoutByStructure, structureLayouts } from "../../../lib/chem/layoutStructures";
import { bracketsSaid, withTheirWords } from "./utils/bracketsRound";
import { cornersOf } from "./utils/corners";
import type { PictureLaid } from "./utils/pictureShown";

/**
 * CSS pixels to the world unit when a drawing is exported: the style's bond
 * length, at 96 px to the inch, so a picture placed in a document comes in
 * at the size the style draws it - 14.4 pt to the bond in ACS 1996.
 */
export function exportPxPerWorld(style: DrawingStyle): number {
  return (style.bondLengthPt * 96) / 72 / NOMINAL_BOND_LENGTH;
}

/**
 * What a picture of a drawing takes from its page: its aromatic circles, its
 * styles in 3D (none, a page no workspace's: Meno's own), and the R, S, E and
 * Z its canvas shows (none, a picture without them). `notes` false leaves out
 * what a molecule in 3D says of itself over its picture (its hydrogens
 * hidden, its bond orders not known: `notePictureMarks`); true, the default,
 * writes it.
 */
/**
 * What a picture of the drawing takes of the page's state besides the drawing. `names`: each atom's name drawn beside it, as its
 * number (chem/marks `atomNameItems`) - what a conversation sees of its frame (conversation/look), never a picture the person takes.
 */
export type PictureState = Pick<EditorState, "aromaticEnabled" | "aromaticRings"> & Partial<Pick<EditorState, "docStyle3d" | "shownMarks" | "model" | "arrows" | "captions" | "pluses" | "shapes" | "pictures" | "cycles" | "pdfs" | "texts">> & { notes?: boolean; names?: boolean };

/** The parts of a picture by the level they lie on, as they are put in (lib/chem/levelledPicture). */
type Parts = ReturnType<typeof pictureByLevel>;

/** `part` without the names `namesSaid` leaves out. */
const namesOut = (part: Drawn): Drawn => {
  const { captions } = namesSaid({ captions: part.captions, model: { atoms: part.atoms, bonds: part.bonds } });
  return captions === part.captions ? part : { ...part, captions };
};

/** What lays a drawing's molecules in 3D out in its picture: puts them in `parts`, has `take` make room for them, and gives how far each reaches, in their order. */
export type SolidsLaid<R> = (model: Drawn, aromatic: PictureState, to: { layout: Layout; opts: LayoutOptions; parts: Parts; take: (xs: number[], ys: number[]) => void }) => R[];

/** A drawing laid out as ./drawingLayout `drawingLayout` says, its molecules in 3D by `solids`. */
export function layoutWith<R>(
  given: Drawn,
  aromatic: PictureState,
  style: DrawingStyle,
  pictures: readonly PictureLaid[],
  solids: SolidsLaid<R>,
): { layout: PictureLayout; opts: LayoutOptions; reach: R[] } {
  // (no name of a structure that is empty, or not its own as it is now: utils/nameFollows)
  const model = namesOut(given);
  // (what the brackets on it say, and whose charges stand there: utils/bracketsRound)
  const bracketed = bracketsSaid(model.shapes, model);
  // (each atom as the canvas hands it to the layout: its label's side, its number, its colour, how large its structure is shown)
  const atoms = model.atoms.map((a) => ({ ...layoutAtomOf(a), ...(bracketed.aside.has(a.id) ? { chargeAside: true as const } : {}) }));
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const bonds = layoutBonds(model.bonds, index);
  // (the rings the page has a circle in, and those the drawing brings with it: a copy's, a record's)
  const onPage = Object.keys(circlesOn(aromatic.aromaticRings));
  const own = Object.keys(circlesOn(model.aromaticRings));
  const aromaticCircle =
    !onPage.length && aromatic.aromaticEnabled
      ? true
      : onPage.length + own.length > 0 && { enabled: new Set([...onPage, ...own]) };
  const opts = editorLayoutOptions(style, {
    aromaticCircle,
    ...(model.ringFills ? { ringFills: model.ringFills } : {}),
    minLinePx: 0,
    paddingPx: 4,
  });
  // (the level each structure lies on: utils/pageOrder)
  const levels = atomLevels(model);
  const { byLevel, ...laid } = layoutByStructure(atoms, bonds, opts, exportPxPerWorld(style), structureLayouts(), [], false, levels);
  const layout: Layout = laid;
  const parts = pictureByLevel(layout, anyLevel({ ...model, model }) || pictures.some((p) => p.level), byLevel);
  // (what the drawing reaches so far: nothing, with no atoms)
  let drawn = model.atoms.length > 0;
  const take = (xs: number[], ys: number[]) => {
    const { min, max } = layout.bounds;
    layout.bounds = {
      // (not spread into one call: a molecule in 3D's atoms and bonds may be more than a call takes - lib/chem/lists)
      min: { x: Math.min(drawn ? min.x : Infinity, least(xs)), y: Math.min(drawn ? min.y : Infinity, least(ys)) },
      max: { x: Math.max(drawn ? max.x : -Infinity, greatest(xs)), y: Math.max(drawn ? max.y : -Infinity, greatest(ys)) },
    };
    drawn = true;
  };
  for (const { level, ...p } of pictures) {
    parts.put(level, { pictures: [p] });
    const at = cornersOf(p);
    take(at.map((q) => q.x), at.map((q) => q.y));
  }
  // (R, S, E and Z, as the canvas shows them, where it shows them: chem/marks stereoPictureItems - the maintainer, 2026-10-21)
  if (aromatic.shownMarks) {
    const marks = stereoPictureItems({ atoms, model, marks: aromatic.shownMarks, texts: layout.texts, opts });
    const markSet = labelSetOf(opts);
    for (const { key, item: t } of marks) {
      const box = labelBox(t, t.fontPx, markSet);
      take([t.x - box.left, t.x + box.right], [t.y - box.bottom, t.y + box.top]);
      parts.put(markLevel(key, levels, model), { texts: [t] });
    }
  }
  // (the electron-pushing arrows, drawn as the canvas draws them, with their lone pairs' dots)
  const pm = pushMeasures(style, NOMINAL_BOND_LENGTH);
  const pushed = pushShapes(model.relations ?? [], atoms, model.bonds, layout, opts, opts.fontPx, pm);
  for (const { push, shape } of pushed) {
    const half = !!push.shape?.half;
    const polys = pushOutlines(shape, half, pm);
    // (in the bonds' ink, unless the arrow is given its own colour: its line
    // as the curve it is, smooth however far a picture is enlarged, its head filled)
    const color = push.color ? { color: push.color } : {};
    const { curve, head } = pushStroke(shape, half, pm);
    parts.put(relationLevel(push, levels, model), {
      curves: [{ points: curve, width: pm.thickness, round: pm.round, ...color }],
      polys: [{ points: head, ...color }],
      fills: shape.dots.map((d) => ({ ...d, ...color })),
    });
    const pts = [...polys.flat(), ...shape.dots.flatMap((d) => [{ x: d.c.x - d.r, y: d.c.y - d.r }, { x: d.c.x + d.r, y: d.c.y + d.r }])];
    take(
      pts.map((p) => p.x),
      pts.map((p) => p.y),
    );
  }
  // (the arrows between atoms, laid as the canvas lays them: in their own colour, else the style's for them, else the bonds' ink)
  const lm = linkMeasures(style, NOMINAL_BOND_LENGTH);
  for (const { push, shape } of linkShapes(model.relations ?? [], atoms, model.bonds, layout, opts, opts.fontPx, lm)) {
    const own = push.color ?? style.linkArrowColor;
    const color = own ? { color: own } : {};
    const look = [linkHeads(push), push.shape?.head === "filled" ? "full" : "open", !!push.shape?.dash, lm] as const;
    const { curves, heads } = linkStrokes(shape, ...look);
    parts.put(relationLevel(push, levels, model), {
      curves: curves.map((points) => ({ points, width: lm.thickness, round: lm.round, ...color })),
      polys: heads.map((points) => ({ points, ...color })),
    });
    const pts = linkOutlines(shape, ...look).flat();
    take(
      pts.map((p) => p.x),
      pts.map((p) => p.y),
    );
  }
  const set = labelSetOf(opts);
  // (arrows and the words over them as the page has them: in a picture of a part of it too, by all that stands beside them there)
  const { model: seen, arrows: seenArrows, captions: seenWords } = aromatic;
  const page = seen && seenArrows && seenWords ? { ...aromatic, model: seen, arrows: seenArrows, captions: seenWords } : { ...model, model, arrows: model.arrows ?? [] };
  const { arrows: drawnThere, captions: laidThere } = pageAsLaid(page, opts);
  const arrows = (model.arrows ?? []).map((a) => {
    const i = page.arrows.findIndex((o) => o.id === a.id && o.x === a.x && o.y === a.y && o.length === a.length);
    return i < 0 || drawnThere[i] === page.arrows[i] ? a : drawnThere[i];
  });
  // (and the catalytic cycles' arrows, as reaction arrows are drawn: lib/chem/cycle)
  const onCycles = model.cycles?.length ? cycleThings(model, model.captions ?? [], style, model.cycles) : [];
  const pieces = [
    ...arrows.map((a) => ({ of: a, scheme: { arrows: [a] } })),
    ...(model.cycles ?? []).map((c) => ({ of: c, scheme: { arrows: arrowsOfCycles([c], onCycles) } })),
    ...(model.pluses ?? []).map((p) => ({ of: p, scheme: { pluses: [p] } })),
  ].map(({ of, scheme }) => ({ level: levelOf(of), polys: schemePieces(scheme, style, NOMINAL_BOND_LENGTH) }));
  const points = pieces.flatMap((o) => o.polys.flatMap((p) => p.points));
  if (points.length) {
    for (const { level, polys } of pieces) parts.put(level, { polys });
    take(
      points.map((p) => p.x),
      points.map((p) => p.y),
    );
  }
  // (what has no colour of its own is drawn in the bonds')
  const ink = opts.bondColor ?? "#000000";
  // and the shapes, under all of it, as the canvas draws them (docs/PRESENTING.md, *Shapes*)
  // (each line as wide as the bonds', where it has no width of its own)
  const shapes = withTheirWords(model.shapes ?? [], bracketed).map((s) => asBonds(s, bondLinePtOf(opts)));
  if (shapes.length) {
    const pointPx = opts.pointPx ?? 0;
    shapes.forEach((s) => {
      const area = s.fill ? fillOutline(s, pointPx) : null;
      const lined = s.stroke !== "none";
      const color = s.stroke && s.stroke !== "none" ? s.stroke : ink;
      const width = lineWidthOf(s, pointPx);
      // (where it curves, the curve itself: its line, whole, and its fill's edge)
      const curve = outlineCurve(s, pointPx);
      const whole = lined && curve && !s.dash;
      const mark = {
        ...(area ? { fill: curve ? { points: flattenedCurve(curve), color: s.fill!, curve } : { points: area, color: s.fill! } } : {}),
        lines: lined && !whole ? strokePieces(s, pointPx).map((p) => ({ ...p, width, color })) : [],
        ...(whole ? { curve: { points: curve, width, color } } : {}),
      };
      parts.put(levelOf(s), { shapes: [mark] });
    });
    // (what stands at brackets' upper right with them)
    const said = shapes.flatMap((s) => {
      const word = shapeWord(s, opts);
      if (word) parts.put(levelOf(s), { texts: [word] });
      return word ?? [];
    });
    const boxes = [...shapes.map((s) => shapeBounds(s, pointPx)), ...said.map((t) => shapeWordBox(t, opts))];
    take(
      boxes.flatMap((b) => [b.x0, b.x1]),
      boxes.flatMap((b) => [b.y0, b.y1]),
    );
  }
  // (the orbitals, over the shapes and under the drawing, each lobe the curve it is: utils/orbitals)
  const orbitals = orbitalShapes(model.relations ?? [], atoms, model.bonds, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH);
  for (const { orbital, lobes } of orbitals) {
    for (const lobe of lobes) {
      const fill = lobeFill(orbital, lobe);
      const edge = flattenedCurve(lobe.curve);
      parts.put(relationLevel(orbital, levels, model), { shapes: [{ ...(fill ? { fill: { points: edge, color: fill, curve: lobe.curve } } : {}), lines: [], curve: { points: lobe.curve, width: opts.lineWidthPx, color: ink } }] });
      take(
        edge.map((p) => p.x),
        edge.map((p) => p.y),
      );
    }
  }
  // and writing by hand, as the canvas draws it: a marker's under the drawing, a pen's over it (docs/PRESENTING.md, *Handwriting*)
  const inks = model.inks ?? [];
  if (inks.length) {
    const pointPx = opts.pointPx ?? 0;
    const marker = markerColour(setInUse(drawnBy().colours));
    for (const k of inks)
      parts.put(levelOf(k), {
        inks: k.strokes.map((s) => ({
          points: strokeOutline(s, inkWidth(k, pointPx, bondLinePtOf(opts)), k.pen !== "marker"),
          color: inkColour(k, ink, marker),
          ...(k.pen === "marker" ? { opacity: MARKER_OPACITY } : {}),
          over: k.pen !== "marker",
        })),
      });
    const boxes = inks.flatMap((k) => strokesBounds(k.strokes, inkWidth(k, pointPx, bondLinePtOf(opts)) / 2) ?? []);
    if (boxes.length)
      take(
        boxes.flatMap((b) => [b.x0, b.x1]),
        boxes.flatMap((b) => [b.y0, b.y1]),
      );
  }
  // and the words on the page, set as the canvas sets them
  // (over an arrow, in the lines the page has them in: in a picture of a part of it too, by all that stands beside them there)
  const inLines = (c: NonNullable<Drawn["captions"]>[number]) => {
    const i = page.captions?.findIndex((o) => o.id === c.id && o.text === c.text && o.x === c.x && o.y === c.y) ?? -1;
    return i < 0 ? c : { ...c, x: laidThere[i].x, y: laidThere[i].y, breaks: laidThere[i].breaks, apart: laidThere[i].apart };
  };
  const words = (model.captions ?? []).map(inLines).flatMap((c) => {
    const { items, rules } = wordsSet(c, opts, set);
    parts.put(levelOf(c), { texts: items });
    // (a table's lines, as wide as the bonds': lib/chem/tableWords)
    if (rules?.length) {
      const ends = rules.map((r) => ruleEnds(r, opts.lineWidthPx));
      parts.put(levelOf(c), { shapes: [{ lines: ends.map((points) => ({ points, closed: false, width: opts.lineWidthPx, color: ink })) }] });
      take(
        ends.flat().map((p) => p.x),
        rules.flatMap((r) => [r.y1, r.y2]),
      );
    }
    return items;
  });
  if (words.length) {
    // (each line's ink, about where it is set)
    const boxes = words.map((t) => ({ t, b: labelBox(t, textSize(t, opts, layout.zoom), t.family ? inTypeface(set, t.family) : set) }));
    take(
      boxes.flatMap(({ t, b }) => [t.x - b.left, t.x + b.right]),
      boxes.flatMap(({ t, b }) => [t.y - b.bottom, t.y + b.top]),
    );
  }
  // and molecules in 3D, as they are seen, over it
  const reach = solids(model, aromatic, { layout, opts, parts, take });
  // (each atom's name, as its number, where asked - over all else, clear of it - in Meno's own colour on a white halo: a
  //  conversation's look alone)
  if (aromatic.names) {
    const names = atomNameItems({ atoms, model, texts: [...layout.texts, ...(layout.solidsTexts ?? [])], opts }).map((t) => ({ ...t, color: COLORS.base, halo: COLORS.background }));
    const nameSet = labelSetOf(opts);
    const xs: number[] = [];
    const ys: number[] = [];
    for (const t of names) {
      const box = labelBox(t, t.fontPx, nameSet);
      const h = HALO_EMS * t.fontPx;
      xs.push(t.x - box.left - h, t.x + box.right + h);
      ys.push(t.y - box.bottom - h, t.y + box.top + h);
    }
    if (names.length) take(xs, ys);
    parts.put(parts.top(), { texts: names });
  }
  return { layout: parts.done(), opts, reach };
}

/** (a flat drawing holds none) */
const noSolids: SolidsLaid<never> = (model) => {
  if (model.molecules3d?.length) throw new Error("A molecule in 3D is not drawn by a flat drawing's layout.");
  return [];
};

/** A flat drawing laid out for its picture: of a stack of drawings, the record it shows. */
export const flatLayout = (model: Drawn, aromatic: PictureState, style: DrawingStyle) => layoutWith(seenDrawing(model), aromatic, style, [], noSolids);

/** A flat drawing as SVG, as ./drawingLayout `drawingSvg` writes it: of a stack of drawings, the record it shows. */
export function flatSvg(model: Drawn, aromatic: PictureState, style: DrawingStyle, letters: SvgLetters = false): string {
  const { layout, opts } = flatLayout(model, aromatic, style);
  return pictureSvg(layout, opts, letters);
}
