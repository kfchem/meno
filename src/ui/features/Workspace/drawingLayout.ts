/**
 * A drawing laid out and written as a picture: all that showing one needs, with no file, no store and nothing of the desktop shell
 * reached from here, nor from what it calls (drawingLayoutReach.test.ts; docs/ARCHITECTURE.md, *Meno in a browser page*). Saving,
 * and the pictures that need more - molecules in 3D drawn, typefaces read - are ./fileActions's.
 */
// (how much room the page's molecules in 3D and sheets of text take of the words over its arrows)
import "./utils/arrowWords";
import { seenDrawing, seenOnly } from "./utils/stacks";
import { HALO_EMS, labelBox, labelSetOf, measureLabelBox, type LayoutOptions, type MeasureMark, type SvgLetters } from "../../../lib/chem/layout2d";
import { pictureSvg, type PictureLayout } from "../../../lib/chem/levelledPicture";
import { levelOf } from "../../../lib/doc/level";
import type { DrawingStyle } from "../../../lib/chem/style";
import type { Drawn } from "./store/types";
import { layoutWith, type PictureState, type SolidsLaid } from "./flatLayout";
import { namesSaid } from "./utils/nameKeys";
import { notePictureMarks, pictureMarks, stereoPictureSpots3d, stereoShownOf } from "./utils/molecule3d";
import { measurePictureMarks, picturedValues } from "./utils/measure3d";
import { valueChipReach } from "./pageGl/valueChip";
import { MARK_SCALE, STEREO_GAP, stereoTextItem } from "./chem/marks";
import { COLORS } from "../../theme/colors";
import { style3dOf } from "./style3dOf";
import { solidReach } from "./utils/solidReach";
import { pictureSurface } from "./utils/surfaceMesh";
import type { PictureLaid } from "./utils/pictureShown";

export { exportPxPerWorld, type PictureState } from "./flatLayout";

/**
 * The drawing exactly as the canvas lays it out, at the style's own size,
 * for a picture made of it - its reaction arrows, "+" signs and words with it.
 * Lines keep their true width however thin - the canvas's on-screen minimum
 * is for the screen - and the margin round it is a few pixels. With it, how
 * far each molecule in 3D reaches in it (`reach`, in their order): what a
 * picture draws them in (render3d `solidsDrawnInSteps`), not worked out again.
 * Where its things were brought to the front or sent to the back, with what
 * lies on each level of the page (lib/chem/levelledPicture).
 */
export function drawingLayout(
  model: Drawn,
  aromatic: PictureState,
  style: DrawingStyle,
  // (the pictures on the page, where an SVG is to hold them: utils/pictureShown)
  pictures: readonly PictureLaid[] = [],
): { layout: PictureLayout; opts: LayoutOptions; reach: ReturnType<typeof solidReach>[] } {
  return layoutWith(namesOut(model), aromatic, style, pictures, solidsLaid);
}

/** `part` without the names of structures that are empty, or not their own as they are now (utils/nameKeys). */
const namesOut = (part: Drawn): Drawn => {
  const { captions } = namesSaid({ captions: part.captions, model: { atoms: part.atoms, bonds: part.bonds } });
  return captions === part.captions ? part : { ...part, captions };
};

/** A drawing's molecules in 3D laid out in its picture, over the drawing (./flatLayout `layoutWith`), with how far each reaches. */
const solidsLaid: SolidsLaid<ReturnType<typeof solidReach>> = (model, aromatic, { layout, opts, parts, take }) => {
  // and molecules in 3D, as they are seen, over it - each's marks made once,
  // for the picture, for where what it says goes, and for how far it reaches
  const marksOf = (model.molecules3d ?? []).map((m) => pictureMarks(m, style3dOf(aromatic)));
  const solids = marksOf.flat();
  // (how far each reaches: what its picture in 3D is drawn in - render3d)
  const reach = (model.molecules3d ?? []).map((m, i) => solidReach(m, style3dOf(aromatic), marksOf[i]));
  if (solids.length) {
    marksOf.forEach((marks, i) => parts.put(levelOf(model.molecules3d![i]), { solids: marks }));
    const xs: number[] = [];
    const ys: number[] = [];
    for (const m of solids) {
      if (m.kind === "ball") {
        xs.push(m.c.x - m.r, m.c.x + m.r);
        ys.push(m.c.y - m.r, m.c.y + m.r);
      } else {
        xs.push(m.a.x, m.b.x);
        ys.push(m.a.y, m.b.y);
      }
    }
    // (and as far as the surface each shows reaches - a lobe past its atoms)
    for (const m of model.molecules3d ?? []) {
      const b = pictureSurface(m, style3dOf(aromatic))?.bounds;
      if (b) {
        xs.push(b.min.x, b.max.x);
        ys.push(b.min.y, b.max.y);
      }
    }
    take(xs, ys);
  }
  // and their measurements, over them: each value the canvas's chip, as
  // large on the page and where the canvas puts it, drawn in the molecules'
  // image by the canvas's own WebGL (utils/measure3d picturedValues,
  // ./render3d)
  const markSize = (opts.units === "px" ? opts.fontPx / layout.zoom : opts.fontPx) * MARK_SCALE;
  const family = labelSetOf(opts).fontFamily;
  const boxOf = (m: MeasureMark) => {
    const box = measureLabelBox(m, family);
    return { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, hx: (box.max.x - box.min.x) / 2, hy: (box.max.y - box.min.y) / 2 };
  };
  const measures: MeasureMark[] = picturedValues(model.molecules3d ?? [], style3dOf(aromatic));
  // (the molecule each is of, for the level it lies on)
  const measured = (model.molecules3d ?? []).flatMap((m) => measurePictureMarks(m, style3dOf(aromatic)).map(() => levelOf(m)));
  // and over each, what it says of itself - its hydrogens hidden or not in its file, its bond orders not known -
  // round the values, and round what those before it say
  if (aromatic.notes !== false)
    (model.molecules3d ?? []).forEach((m, i) => {
      const notes = notePictureMarks(m, style3dOf(aromatic), markSize, undefined, marksOf[i], measures.map(boxOf), family);
      measures.push(...notes);
      measured.push(...notes.map(() => levelOf(m)));
    });
  if (measures.length) {
    measures.forEach((m, i) => parts.put(measured[i], { measures: [m] }));
    const xs: number[] = [];
    const ys: number[] = [];
    for (const m of measures) {
      for (const [a, b] of m.lines) {
        xs.push(a.x, b.x);
        ys.push(a.y, b.y);
      }
      const box = measureLabelBox(m, family);
      // (a chip with its shadow)
      const reach = m.chip ? valueChipReach() : 0;
      xs.push(box.min.x - reach, box.max.x + reach);
      ys.push(box.min.y - reach, box.max.y + reach);
    }
    take(xs, ys);
  }
  // and their R, S, E and Z, over them, as the canvas writes them: where it
  // puts them, clear of the balls, the bonds, the measurements' values and
  // each other (utils/molecule3d stereoPictureSpots3d), as large as the
  // drawing's (without the canvas's least size, which has no meaning at a
  // picture's size in print), in its blue on a white halo
  const values = measures.map(boxOf);
  const parentheses = !!opts.stereoParentheses;
  const gap = opts.stereoGap ?? STEREO_GAP;
  const stereo = (model.molecules3d ?? []).flatMap((m) => {
    const texts = stereoPictureSpots3d(m, style3dOf(aromatic), stereoShownOf(m), markSize, gap, parentheses, values).map((p) => ({
      ...stereoTextItem(p, markSize, opts),
      // (its size as the layout's texts give theirs: in pixels, where the layout's units are)
      fontPx: opts.units === "px" ? markSize * layout.zoom : markSize,
      color: COLORS.stereo3d,
      halo: COLORS.background,
    }));
    parts.put(levelOf(m), { solidsTexts: texts });
    return texts;
  });
  if (stereo.length) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const t of stereo) {
      const box = labelBox(t, markSize, labelSetOf(opts));
      // (with its halo)
      const h = HALO_EMS * markSize;
      xs.push(t.x - box.left - h, t.x + box.right + h);
      ys.push(t.y - box.bottom - h, t.y + box.top + h);
    }
    take(xs, ys);
  }
  return reach;
};

/**
 * The drawing as SVG (drawingLayout). Molecules in 3D are in a picture only
 * as drawn (`seenDrawingSvg`): here, refused (lib/chem/layout2d
 * `SolidsNotDrawn`). With `letters` true - a file that is written - the
 * picture carries the letters it uses of the typefaces Meno ships
 * (lib/chem/svgFonts), which the faces handed in (ui/fonts/embeddableFaces)
 * make possible; with "drawn" - one that is made a bitmap - they are shapes
 * (lib/chem/svgOutlines).
 */
export function drawingSvg(model: Drawn, aromatic: PictureState, style: DrawingStyle, letters: SvgLetters = false): string {
  const { layout, opts } = seenLayout(model, aromatic, style);
  return pictureSvg(layout, opts, letters);
}

/** The drawing laid out as a picture lays it out (drawingLayout): of a stack, the one it shows - of a stack of drawings, the record (utils/stacks). */
export function seenLayout(model: Drawn, aromatic: PictureState, style: DrawingStyle, pictures: readonly PictureLaid[] = []) {
  const seenModel = seenDrawing(model);
  return drawingLayout(seenModel.molecules3d ? { ...seenModel, molecules3d: seenOnly(seenModel.molecules3d) } : seenModel, aromatic, style, pictures);
}
