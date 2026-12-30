/**
 * What makes an exported file of what is on the page: the drawing as an SVG, laid out with its molecules in 3D drawn as the canvas draws
 * them, and those molecules as a PDB file. Asked for by a gesture alone, so it is of the door parts/exporting, with ./picture, which makes
 * the pictures; talks, prints and conversations, parts themselves, take it as it is. What a drawing is as a MOL, SD, RXN or XYZ file is
 * the page's (./fileActions `drawnFileText`).
 */
import { seenOnly } from "./utils/stacks";
import { svgSize, textSize, type SvgLetters } from "../../../lib/chem/layout2d";
import { breath } from "./utils/breath";
import { typefacesNamed, withLetters } from "./utils/withLetters";
import { levelParts, pictureSvg, svgOfLevels } from "../../../lib/chem/levelledPicture";
import { inPoints, type DrawingStyle } from "../../../lib/chem/style";
import { factorFor, mmOfPx, sizedSvg, type PictureDrawn } from "../../../lib/picture/askedWidth";
import { useAppSettings } from "../../../lib/settings/appSettings";
import type { Carried3D, Drawn } from "./store/types";
import { bondsAt } from "./utils/molecule3d";
import { style3dOf } from "./style3dOf";
import { solidsImageOn } from "./render3d";
import { solidsOnLevels } from "./solidsOnLevels";
import { plexReady } from "./pageGl/valueChips";
import type { OptionValues } from "../../../lib/options";
import { writtenAtoms } from "./utils/written";
import { writtenTogether } from "./utils/superposition3d";
import { recordsIn, withEach } from "../../../lib/chem/entryRecords";
import { pdbSaid } from "../../../lib/chem/pdbSaid";
import { writePdb } from "../../../lib/chem/pdbWriter";
import { greatest, least } from "../../../lib/chem/lists";
import { STYLE_3D, type Style3D } from "../../../lib/chem/style3d";
import type { Box } from "./utils/extent";
import { picturesInSvg, type PictureLaid } from "./utils/pictureShown";
import { seenLayout, type PictureState } from "./drawingLayout";
import { drawnFileText, stem } from "./fileActions";

/** What is exported as the text of the file at `path`: a PDB file for `.pdb`, its molecules in 3D only (`pdbFileText`), as `style3d` has them; any other as ./fileActions `drawnFileText` writes it. */
export function structureFileText(given: Drawn, path: string, options: OptionValues = {}, style3d: Style3D = STYLE_3D): string {
  return /\.pdb$/i.test(path) ? pdbFileText(given.molecules3d ?? [], options, style3d) : drawnFileText(given, path, options);
}

/**
 * Molecules in 3D as a PDB file holds them (lib/chem/pdbWriter): what a PDB
 * file gave, in its own residues and chains; any other, a residue of its
 * own - each in the frame it shows, or, every frame, a model for each frame
 * there is, each molecule in its frame of that number, or in the frame it
 * shows where it has none of that number - with the bonds that frame has,
 * and what the file says of its atoms in it.
 * One where its file had it; several, one system, as they stand on the
 * page, each turned and placed as it is seen, as a writer is given them
 * (utils/written `writtenAtoms`). The file's CONECT records serve every
 * model: the first model's bonds. Throws where there are none.
 */
export function pdbFileText(molecules: readonly Carried3D[], options: OptionValues = {}, style3d: Style3D = STYLE_3D): string {
  if (!molecules.length) throw new Error("There are no molecules in 3D to write: a PDB file holds no drawing.");
  const framesOf = (m: Carried3D) => 1 + (m.frames ?? []).filter((f) => f.length === 3 * m.atoms.length).length;
  const count = options.frames === "all" ? greatest(molecules.map(framesOf)) : 1;
  const placed = molecules.length > 1;
  const models = Array.from({ length: count }, (_, i) => {
    const frames = molecules.map((m) => (options.frames === "all" && i < framesOf(m) ? i : m.frame));
    // (superposed structures on each other in each model, as the page has them in each frame)
    return writtenTogether(molecules, frames).map((m, k) => {
      const bp = m.biopolymer ?? m.fileResidues;
      return { atoms: writtenAtoms(m, frames[k], placed, style3d), bonds: bondsAt(m, frames[k]), ...(bp ? { biopolymer: withEach(bp, [recordsIn(bp, frames[k] ?? 0)]) } : {}) };
    });
  });
  return writePdb(models, { inPlace: !placed });
}

/** What a PDB file of these molecules does not say as they are, a sentence for each thing (lib/chem/pdbSaid): said on the card before it is written. */
export const pdbNotes = (molecules: readonly Carried3D[]): string[] =>
  pdbSaid(molecules.map((m) => ({ atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer ?? m.fileResidues, name: m.title || (m.name ? stem(m.name) : undefined), hydrogensAdded: m.hydrogensAdded })));

/**
 * `drawingSvg`, its molecules in 3D an image drawn as the canvas draws them
 * - their measurements' values among them (./render3d) - at the resolution
 * copied pictures are made at (or `dpi`: a print frame's, the printer's), a
 * step at a time, the page drawn between steps. Where they cannot be drawn,
 * refused (`SolidsNotDrawn`). The `pictures` handed in lie under the drawing
 * of their level (utils/pictureShown). Asked for as `wide` as so many
 * millimetres, it is made as much smaller where it is wider (lib/picture/askedWidth),
 * its molecules in 3D drawn for that size.
 */
export async function seenDrawingSvg(model: Drawn, aromatic: PictureState, style: DrawingStyle, letters: SvgLetters = false, dpi: number = useAppSettings.getState().pictures.dpi, pictures: readonly PictureLaid[] = [], wide: number | null = null): Promise<string> {
  const { layout, opts, factor } = await seenAsDrawn(model, aromatic, style, letters, dpi, pictures, wide);
  return sizedSvg(pictureSvg(layout, opts, letters), factor);
}

/** How a part of the page is drawn as a picture of itself, before any is made (lib/picture/askedWidth `PictureDrawn`): how large, the style's sizes for what it holds, and its smallest letters; and the box of the page it shows. */
export async function pictureDrawn(part: Drawn, aromatic: PictureState, style: DrawingStyle): Promise<PictureDrawn & { box: Box }> {
  // (a value's chip is as wide as its words in the app's typeface: ready to measure them)
  await plexReady();
  const { laid } = await picturesInSvg(part.pictures ?? [], false);
  // (the card that asks for it drawn first, a large page laid out after)
  await breath();
  const { layout, opts } = seenLayout(part, aromatic, style, laid);
  const letters = [...layout.texts, ...(layout.solidsTexts ?? [])].map((t) => (textSize(t, opts, layout.zoom) * layout.zoom * 72) / 96);
  return {
    ...svgSize(layout, opts),
    bond: part.bonds.length ? style.bondLengthPt : null,
    letters: letters.length ? inPoints(style.fontSize, style) : null,
    smallest: letters.length ? least(letters) : null,
    line: part.bonds.length || part.arrows?.length ? inPoints(style.lineThickness, style) : null,
    named: typefacesNamed(layout, opts),
  };
}

/**
 * `seenDrawingSvg`, one for each level of the page the drawing's things lie
 * on, from the back, each as large as the whole: for what lays other things
 * between them (presenting/printPage).
 */
export async function seenDrawingSvgs(model: Drawn, aromatic: PictureState, style: DrawingStyle, letters: SvgLetters = false, dpi: number = useAppSettings.getState().pictures.dpi): Promise<{ level: number; svg: string }[]> {
  // (its words placed by their typefaces' own bold and italic, though one has not been on the page yet)
  const { layout, opts } = await seenAsDrawn(model, aromatic, style, letters, dpi, [], null, "all");
  return svgOfLevels(layout, opts, letters);
}

/** The drawing laid out - once its typefaces' files are read, asked to be `placed` by them: the "own" ones its words name, or "all", the one that has the letters those have not among them - and how many times its size it is written, asked for `wide` as so many millimetres; its molecules in 3D drawn, at `dpi` of that size. */
export async function seenAsDrawn(model: Drawn, aromatic: PictureState, style: DrawingStyle, letters: SvgLetters, dpi: number, pictures: readonly PictureLaid[] = [], wide: number | null = null, placed: false | "own" | "all" = letters === "drawn" ? "all" : letters && "own") {
  // (a value's chip is as wide as its words in the app's typeface: ready to measure them)
  await plexReady();
  const lay = () => seenLayout(model, aromatic, style, pictures);
  const { layout, opts, reach } = placed ? await withLetters(lay, placed === "own") : lay();
  const factor = factorFor(wide, mmOfPx(svgSize(layout, opts).width));
  const drawn = await solidsOnLevels(seenOnly(model.molecules3d ?? []), layout, style3dOf(aromatic), dpi * factor, reach);
  for (const [i, part] of levelParts(layout).entries()) if (drawn[i]) await solidsImageOn(drawn[i], part.layout);
  return { layout, opts, drawn, factor };
}
