import { carriedDrawing, recordDrawings, seenDrawing, seenOnly } from "./utils/stacks";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { linkOutlines, linkStrokes, pushMeasures, pushOutlines, pushStroke } from "../../../lib/chem/pushArrow";
import { withLinkGroups } from "../../../lib/chem/linkSgroups";
import { pushShapes } from "./utils/pushes";
import { linkShapes } from "./utils/links";
import { linkMeasures } from "../../../lib/chem/relationArrow";
import { linkHeads } from "../../../lib/chem/relation";
import { exists } from "@tauri-apps/plugin-fs";
import { fileNow, unstageJobFiles } from "../../../lib/jobs";
import { writeDocument, writeDocumentNow, type Appended, type FileNow } from "../../../lib/io/writeDocument";
import { cameToMore, clearSavedJobs, dropNotedSources, findJobFiles, jobFilesEarlierUnsaved, jobFilesNoRoomUnsaved, jobsNotFoundUnsaved, jobsToKeep, sendPieces, LARGE_WORKSPACE_MB, noteJobFilesSaved, roomAsk, sizeAsk, takenFromElsewhereFailed, type SizeAnswer, type SizeAsk } from "./workflow/keptJobs";
import { truePath } from "../../../lib/io/truePath";
import { turnsOf } from "../../../lib/doc/saveTurns";
import { heldElsewhere, writingTo } from "../../../lib/doc/savers";
import { beingWritten, tabWrites, type Asking } from "../../../lib/doc/beingWritten";
import { savingTab } from "../../../lib/doc/saving";
import { whileSaving } from "../../../lib/pageBack";
import { exportOf, mappedPairSdf } from "./chem/atomMap";
import { pageSchemes, pairedSdf, schemeOfMap } from "./chem/structureMaps";
import { useCallback, useEffect, useRef, useState } from "react";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { asBonds, bondLinePtOf, fillOutline, flattenedCurve, lineWidthOf, outlineCurve, shapeBounds, strokePieces } from "../../../lib/chem/shapes";
import { inkColour, inkWidth, markerColour, MARKER_OPACITY, strokeOutline, strokesBounds } from "../../../lib/chem/ink";
import { setInUse } from "../../../lib/chem/palette";
import { embeddableFacesReady } from "../../fonts/embeddableFaces";
import { HALO_EMS, labelBox, labelSetOf, measureLabelBox, SolidsNotDrawn, svgSize, textSize, type Layout, type LayoutOptions, type MeasureMark, type SvgLetters } from "../../../lib/chem/layout2d";
import { breath } from "./utils/breath";
import { withLetters } from "./utils/withLetters";
import { levelParts, pictureByLevel, pictureSvg, svgOfLevels, type PictureLayout } from "../../../lib/chem/levelledPicture";
import { levelOf } from "../../../lib/doc/level";
import { anyLevel, atomLevels, markLevel, relationLevel } from "./utils/pageOrder";
import { pageAsLaid } from "./utils/arrowWords";
import { wordsSet } from "../../../lib/chem/captions";
import { ruleEnds } from "../../../lib/chem/tableWords";
import { shapeWord, shapeWordBox } from "../../../lib/chem/shapeWords";
import { arrowsOfCycles, cycleThings } from "./utils/cycles";
import { withRingStars, writeMolfile, writeMolfile3d, writeSdf, type Atom3D } from "../../../lib/chem/molWriter";
import { forFlatReaders } from "./chem/drawing";
import { notInReaction, reactionArrows, reactionFileText } from "./chem/reactionFile";
import { inPoints, styleOf, type DrawingStyle } from "../../../lib/chem/style";
import { factorFor, mmOfPx, sizedSvg, widthAsked, type PictureDrawn } from "../../../lib/picture/askedWidth";
import { keepsJobFolders, useAppSettings } from "../../../lib/settings/appSettings";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "./layoutOptions";
import { circlesOf, circlesOn } from "./utils/rings";
import { useEditorStore } from "./store";
import type { Carried3D, Drawn, DrawnRecord, EditorState, Model } from "./store/types";
import type { Property } from "../../../lib/entry";
import { anewOf, drawnHashesAsked, imaginaryOf, readSinceSaid, recordNow, recordNumber, structureInputOf } from "./workflow/entries";
import { identitiesAsked } from "./chem/identityOff";
import { partsOf } from "./workflow/parts";
import { sayOfWorkspace } from "../../notices";
import { savedSaid } from "./utils/savedSaid";
import { carriedOf, isWorkspaceFile, notKeptUnsaved, nowhereUnsaved, workspaceFile, type KeptWays } from "./utils/workspace";
import { leftOutUnsaved } from "./utils/readNotes";
import { bondsAt, notePictureMarks, pictureMarks, stereoPictureSpots3d } from "./utils/molecule3d";
import { isSkeleton } from "./utils/completeness";
import { withHydrogensOneWay } from "./chem/hydrogensOneWay";
import { quadrupleSaid } from "./chem/quadrupleWritten";
import { FAILURE_WORDS, UNREAD_SAID } from "./workflow/failures";
import { skeletonWhy } from "../../../lib/chem/skeleton";
import { measurePictureMarks, picturedValues } from "./utils/measure3d";
import { valueChipReach } from "./pageGl/valueChip";
import { MARK_SCALE, STEREO_GAP, atomNameItems, stereoPictureItems, stereoTextItem } from "./chem/marks";
import { stereoShownOf } from "./document";
import { COLORS } from "../../theme/colors";
import { style3dOf } from "./style3dOf";
import { solidReach, solidsImageOn } from "./render3d";
import { solidsOnLevels } from "./solidsOnLevels";
import { plexReady } from "./pageGl/valueChips";
import { pictureSurface } from "./utils/surfaceMesh";
import { schemePieces } from "../../../lib/chem/reactionScheme";
import type { OptionValues } from "../../../lib/options";
import { extensionOf, SD_CAPTION, SD_CHARGE, SD_ENERGY, SD_IMAGINARY, SD_MULTIPLICITY, speciesOf, type Writer, type WriterId } from "../../../lib/io/writers";
import { pluginById } from "../../../lib/calc/catalog";
import { readerClient } from "../../../lib/calc/workers";
import { writtenAtoms, writtenOf } from "./utils/written";
import { writtenTogether } from "./utils/superposition3d";
import { recordsIn, withEach } from "../../../lib/chem/entryRecords";
import { pdbSaid } from "../../../lib/chem/pdbSaid";
import { writePdb } from "../../../lib/chem/pdbWriter";
import { writeXyz, xyzComment } from "../../../lib/chem/xyzWriter";
import { firstFreeBeside, takenBeside, withEnding } from "../../../lib/io/beside";
import { lobeFill, orbitalShapes } from "./utils/orbitals";
import { greatest, least } from "../../../lib/chem/lists";
import { layoutByStructure, structureLayouts } from "../../../lib/chem/layoutStructures";
import { STYLE_3D, type Style3D } from "../../../lib/chem/style3d";
import { fragmentOf } from "./chem/cleanUp";
import { tieRenumbered } from "./utils/tiedCaptions";
import { bracketsSaid, withTheirWords } from "./utils/bracketsRound";
import type { Box } from "./utils/extent";
import { cornersOf } from "./utils/selection";
import { mapNumbersWritten } from "./utils/mapNumbersWritten";
import { notInSvg, picturesInSvg, type PictureLaid } from "./utils/pictureShown";
import { EVERYWHERE, leftOutOf, notDrawnOn } from "./presenting/notDrawn";
import { sayNotIn } from "./presenting/notInSaid";
import { COMPOUND_ITEMS, compoundItems, compoundTitle } from "./utils/compoundItems";
import { rowCheck } from "./utils/rowCheck";

/** Where to write a file, asked, and whether one is there already, for what else writes one (presenting/useSlidesPdf): the shell is reached here (docs/ARCHITECTURE.md, *Meno in a browser page*). */
export { exists, saveDialog };

/** A file's name without its folder. */
export function fileNameOf(path: string): string {
  return path.split(/[\\/]/).pop() ?? "";
}

/** A file's name without its folder or its extension. */
function stem(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? "";
  return name.replace(/\.[^.]*$/, "");
}

/** What is on a canvas, as far as what it can be exported as goes. */
export type Holds = { solid: boolean; reaction: boolean; drawn: boolean };

/** What is on the canvas, as far as what it can be exported as goes. */
export const holdsOf = (state: Pick<EditorState, "molecules3d" | "arrows" | "model"> & Partial<Pick<EditorState, "pluses">>): Holds => ({
  solid: state.molecules3d.length > 0,
  // (an arrow with what reacts or what it gives beside it: one alone shows no reaction)
  reaction: reactionArrows({ ...state.model, arrows: state.arrows, pluses: state.pluses ?? [] }).length > 0,
  drawn: state.model.atoms.length > 0,
});

/** What a part of the canvas holds - the selection, say - as far as what it can be exported as goes. */
export const holdsOfDrawn = (part: Drawn): Holds => ({
  solid: (part.molecules3d?.length ?? 0) > 0,
  reaction: reactionArrows(part).length > 0,
  drawn: part.atoms.length > 0,
});

/**
 * What a canvas can be exported as, the one suggested first (docs/FILE-IO.md:
 * Save writes a workspace, everything else is Export): a reaction, as an
 * RXN file first; molecules in 3D with nothing drawn beside them, as an SD
 * file, which keeps them; a structure, as a MOL file first. Molecules in 3D
 * as a PDB file too, which holds them and no drawing; always as a picture.
 * Only what would not come out empty: with no structure drawn and no
 * molecule in 3D - words, pictures, arrows alone - as a picture alone.
 */
export function exportKinds(what: Holds): WriterId[] {
  if (!what.drawn && !what.solid) return [...PICTURE_KINDS];
  const pdb: WriterId[] = what.solid ? ["pdb", "xyz"] : [];
  if (what.reaction && what.drawn) return ["rxn", "mol", "sdf", ...pdb, ...PICTURE_KINDS];
  if (what.solid && !what.drawn) return ["sdf", ...pdb, ...PICTURE_KINDS];
  return ["mol", "sdf", ...pdb, ...PICTURE_KINDS];
}

/** The kinds that are a picture of what is exported, as wide as asked (lib/picture/askedWidth). */
const PICTURE_KINDS = ["svg", "png", "pdf"] as const satisfies readonly WriterId[];

/** `path` with the extension `ext` in place of its own (lib/io/beside `withEnding`). */
const withExtension = withEnding;

/** What Export to SVG says where the molecules in 3D cannot be drawn: no file is written. */
export const SOLIDS_NOT_EXPORTED = "The molecules in 3D could not be drawn, so nothing was saved.";

/** How a workspace's file is written, each part given apart where tests give their own (`writtenWhere`). */
export type SaveWays = {
  /** Writes the file, keeping the one there beside it where asked, with its steps' job files added from the disk; where it was kept - and, where it was looked at, the file as it then was in its place. */
  write?: (path: string, bytes: Uint8Array, keepOld: boolean, appended: readonly Appended[]) => Promise<string | null | { kept: string | null; now: FileNow | null }>;
  /** A file's one true path (lib/io/truePath). */
  truePathOf?: (path: string) => Promise<string>;
  /** The label of the tab - another than the one saving - that holds the file at a one true path (lib/doc/savers `heldElsewhere`). */
  heldBy?: (path: string) => string | undefined;
  /** Holds the file at a one true path for the tab saving, from the moment no other is found to hold it, while it is written (lib/doc/savers `writingTo`). */
  claim?: (path: string) => void;
  /** Whether the file at a one true path, there now, is to be kept beside the new one: the file last saved to, or another one, still holding something the new one does not keep - of its own, or of a step's job (`SavedFile`'s `lastHolds`, `overHolds`). */
  keepOld?: (path: string) => boolean;
};

/**
 * Whether the file at a one true path (`real`), there now, is to be kept
 * beside a workspace's new one: the file it was last saved to, or opened
 * from (`savedPath`), where it may still hold something of a file the new
 * one cannot keep - its own, or a step's job's (`lastHolds`) - or - the
 * first time it is saved over - what
 * could not be read as it opened (`leftOnOpen`): its only copy. And any
 * other file, another workspace's, that has something of what the new one
 * has not, and no job's folder (`overHolds`).
 */
export function keepsOld(real: string, savedPath: string | null, lastHolds: boolean, leftOnOpen: EditorState["leftOnOpen"], overHolds = false): boolean {
  return overHolds || ((lastHolds || (!!leftOnOpen && !leftOnOpen.kept)) && real === savedPath);
}

/**
 * A workspace's file written to `path`, as Save or Save As has it; where it
 * now is: its one true path (lib/io/truePath), asked once it is there - a
 * new file's name as it is kept, a file reached through a link the file it
 * points at - so that the workspace's tab holds the path every other way
 * of reaching that file comes to (lib/doc/savers, `tabHolding`); and where
 * the file it was saved over was kept, where it was (`keepOld`).
 *
 * Never a file another tab holds (`heldBy`) - saved to, opened from, or
 * being saved to: written, that tab's next save would overwrite it unseen.
 * Refused, as a save's failure is said, naming the tab; nothing is
 * written. Else held for this one (`claim`) at once, as it is written.
 */
export async function writtenWhere(path: string, bytes: Uint8Array, ways: SaveWays = {}, appended: readonly Appended[] = []): Promise<{ kept: string; old: string | null; now?: FileNow }> {
  const { write = writeDocumentNow, truePathOf = truePath, heldBy = () => undefined, claim = () => undefined, keepOld = () => false } = ways;
  const before = await truePathOf(path);
  const holder = heldBy(before);
  if (holder !== undefined) throw new Error(`that file is open in the tab "${holder}"; save there, or close it first.`);
  // (held at once, nothing awaited between: a save of another tab to the same file, under way, finds it held)
  claim(before);
  // (written where the dialog said - where it let the page write - before its one true path is asked)
  const written = await write(path, bytes, keepOld(before), appended);
  const { kept: old, now } = typeof written === "object" && written ? written : { kept: written, now: null };
  return { kept: await truePathOf(path), old, ...(now ? { now } : {}) };
}

/**
 * Where Save As suggests saving the workspace: where the canvas was last
 * saved; else beside the file last opened over it - in its folder, where
 * Open said where it was; else "workspace.meno".
 */
export function suggestedSavePath(state: Pick<EditorState, "savedPath" | "openedName">): string {
  const from = state.savedPath ?? state.openedName;
  return from ? withExtension(from, "meno") : "workspace.meno";
}

/** The kind of the file the canvas was saved to or opened from, where the canvas can be exported as it. */
export function exportKindOf(state: Pick<EditorState, "savedPath" | "openedName">, what: Holds): WriterId | undefined {
  const from = (state.savedPath ?? state.openedName ?? "").toLowerCase();
  // (a PNG or a PDF opened lies on the page, and is not what the page is written as)
  return exportKinds(what).find((k) => k !== "png" && k !== "pdf" && from.endsWith(`.${k}`));
}

/**
 * Where Export suggests writing the canvas as a kind, by its extension
 * `ext` - unless said, the kind of the file it came from, or else the first
 * it can be exported as: the canvas's name - where it was saved, or the file
 * opened over it - as that kind; else a name for what is on it. Never the
 * file it was opened from, as Save never is (docs/FILE-IO.md): beside it,
 * numbered from 2, the first name `taken` does not say is there.
 */
export function suggestedExportPath(
  state: Pick<EditorState, "savedPath" | "openedName">,
  what: Holds,
  /** The kind's extension, without its dot: Meno's kinds go by their ids. */
  ext: string = exportKindOf(state, what) ?? exportKinds(what)[0],
  /** Whether a file is there already, by its path; nothing is, unless said. */
  taken: (path: string) => boolean = () => false,
): string {
  const from = state.savedPath ?? state.openedName;
  if (!from) return `${what.reaction ? "reaction" : what.solid && !what.drawn ? "molecules" : "structure"}.${ext}`;
  const path = from.toLowerCase().endsWith(`.${ext}`) ? from : withExtension(from, ext);
  if (!state.openedName || path.toLowerCase() !== state.openedName.toLowerCase()) return path;
  // (as the kind's extension: "1abc.PDB" as "1abc-2.pdb")
  return firstFreeBeside(withExtension(path, ext), taken);
}

/**
 * The drawing as the file at `path` is to hold it: an RXN file for `.rxn` -
 * the reaction its arrow shows, throwing where it shows none - a PDB file
 * for `.pdb`, its molecules in 3D only (`pdbFileText`), an SD file for
 * `.sdf`, a MOL file for anything else, titled with the file's own
 * name, as the writer's options say (lib/io/writers): in V3000, or in V2000
 * where V2000 holds it; an SD file's molecules in 3D in the frame each
 * shows, or in every frame. A cage drawn in perspective is given the wedges
 * that say its stereochemistry, which the file has no other way to hold.
 */
export function structureFileText(given: Drawn, path: string, options: OptionValues = {}, style3d: Style3D = STYLE_3D): string {
  const title = stem(path);
  // (its arrows between atoms written as data on their two atoms, in a MOL or SD file: lib/chem/linkSgroups)
  const drawn = /\.(rxn|pdb|xyz)$/i.test(path) ? given : withLinkGroups(given, given.relations);
  const version = options.version === "V3000" ? "V3000" : "auto";
  // (of a stack of drawings, the record it shows - but in an SD file, every record: utils/stacks)
  if (/\.rxn$/i.test(path)) return reactionFileText(seenDrawing(drawn), title, version);
  if (/\.pdb$/i.test(path)) return pdbFileText(drawn.molecules3d ?? [], options, style3d);
  if (/\.xyz$/i.test(path)) return xyzFileText(drawn.molecules3d ?? [], title, options);
  if (!/\.sdf$/i.test(path)) return writeMolfile(forFlatReaders(seenDrawing(drawn)), { title, version });
  // an SD file: the drawing, each record of a stack of drawings a record of
  // its own, titled as its file titled it, and each molecule in 3D a record of its own,
  // titled with its name - in 3D - the frame it shows, where its file had it, or each of its
  // frames, numbered, with its energy where it is known and what else was
  // found of it - each frame with the bonds it has
  // (the text that belongs to a structure - a molecule in 3D by its place, a drawing by an atom of it - written as its record's Caption item)
  const tied = (drawn.captions ?? []).filter((c) => c.of && c.text.trim());
  const captionOf3d = new Map(tied.flatMap((c) => (c.of && "molecule" in c.of ? [[c.of.molecule, c.text] as const] : [])));
  const records = (drawn.molecules3d ?? []).flatMap((m, k) => {
    const name = m.title || (m.name ? stem(m.name) : title);
    // (each frame's energy, where it is known: the frame shown's too)
    // (and, beside it, where the frame did not finish - it failed, or its marks did not read - why, so that no reader takes the value for a result)
    const n = 1 + (m.frames?.length ?? 0);
    // (a skeleton - its hydrogens not there - written as one: its atoms' valences set, so that no reader adds any)
    const skeleton = isSkeleton(m);
    const data = (i: number) => {
      const energy = m.energies?.[i];
      const failed = failedSaid(m, i);
      return (
        (energy != null && Number.isFinite(energy) ? `> <${SD_ENERGY}>\n${energy}\n\n` : "") +
        (failed ? `> <Failed>\n${failed.replace(/\s+/g, " ").slice(0, 200)}\n\n` : "") +
        speciesData(m, i, skeleton) +
        imaginaryData(m, i, n) +
        // (and what was found of it besides - a model's, a descriptor's, what it was made from - each under its own name, as a structure drawn's record writes them)
        (m.properties?.length === n ? propertyItems(m.properties[i]) : "") +
        // (and the text that belongs to it, plain, as Meno reads it back)
        (captionOf3d.has(k) ? dataItem(SD_CAPTION, wordsLines(captionOf3d.get(k)!)) : "")
      );
    };
    // (in its own order, each mapped atom's number in that frame in the mapping column: utils/mapNumbersWritten)
    const atomsOf = (i: number | undefined) => mapNumbersWritten(skeleton ? frameAtoms(m, i).map((a) => ({ ...a, noImplicitH: true })) : frameAtoms(m, i), m, i);
    // (each ring bound to a metal through all its atoms as a file holds one: a star at its centre, a bond to its atoms - lib/chem/molWriter)
    const written = (i: number | undefined) => withRingStars(atomsOf(i), bondsAt(m, i), m.centres ?? []);
    if (options.frames !== "all") {
      const w = written(m.frame);
      return [writeMolfile3d(w.atoms, w.bonds, { title: m.frameNames?.[m.frame ?? 0] || name, version }) + data(m.frame ?? 0) + "$$$$\n"];
    }
    const frames = 1 + (m.frames ?? []).filter((f) => f.length === 3 * m.atoms.length).length;
    return Array.from({ length: frames }, (_, i) => {
      // (each frame with the bonds it has, where they go frame by frame)
      const w = written(i);
      // (titled with its own name, where it has one: an XYZ file's comment line's, a record's joined - read back as that record's title)
      return writeMolfile3d(w.atoms, w.bonds, { title: m.frameNames?.[i] || `${name} ${i + 1}`, version }) + data(i) + "$$$$\n";
    });
  });
  const { loose, stacked } = recordDrawings(drawn);
  // (each structure a set carries a record of - a step's result, its products or what it worked out - a record of its own,
  // with what its record says as data items; the rest of what is drawn one record, as before)
  const inSets = setRecordsOf(drawn, loose);
  const taken = new Set(inSets.flatMap((r) => ("ids" in r ? r.ids : [])));
  const rest = { ...loose, atoms: loose.atoms.filter((a) => !taken.has(a.id)), bonds: loose.bonds.filter((b) => !taken.has(b.a) && !taken.has(b.b)) };
  const captionOfAtom = new Map(tied.flatMap((c) => (c.of && "atom" in c.of ? [[c.of.atom, c.text] as const] : [])));
  const captionAmong = (ids: Iterable<number>) => {
    for (const id of ids) if (captionOfAtom.has(id)) return dataItem(SD_CAPTION, wordsLines(captionOfAtom.get(id)!));
    return "";
  };
  const ofSets = inSets.map((r, k) => {
    const ids = "ids" in r ? new Set(r.ids) : null;
    const one = "model" in r ? r.model : { ...loose, atoms: loose.atoms.filter((a) => ids!.has(a.id)), bonds: loose.bonds.filter((b) => ids!.has(b.a) && ids!.has(b.b)) };
    const number = recordNumber(r.record);
    // (a PDF's compound titled with the numbers the PDF gives it, and saying them, its pages and its PDF as items: utils/compoundItems)
    const sources = r.record.sources;
    const said = sources?.length ? compoundItems(sources, drawn.pdfNames, rowCheck(one, one.atoms.map((a) => a.id), sources)).map(([name, text]) => dataItem(name, text)).join("") : "";
    return writeMolfile(forFlatReaders(one), { title: sources?.length ? compoundTitle(sources) : `${title} ${number ?? k + 1}`, version }) + said + recordData(r.record) + (ids ? captionAmong(ids) : "") + "$$$$\n";
  });
  // (a loose structure with text of its own a record of its own, its text beside it; the rest one record, as before)
  const own: Set<number>[] = [];
  const owned = new Set<number>();
  for (const a of rest.atoms) {
    if (!captionOfAtom.has(a.id) || owned.has(a.id)) continue;
    const ids = fragmentOf(rest, a.id);
    own.push(ids);
    for (const id of ids) owned.add(id);
  }
  const others = owned.size ? { ...rest, atoms: rest.atoms.filter((a) => !owned.has(a.id)), bonds: rest.bonds.filter((b) => !owned.has(b.a)) } : rest;
  const ofOwn = own.map((ids) => writeMolfile(forFlatReaders({ ...rest, atoms: rest.atoms.filter((a) => ids.has(a.id)), bonds: rest.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) }), { title, version }) + captionAmong(ids) + "$$$$\n");
  return (
    (others.atoms.length ? writeSdf(forFlatReaders(others), { title, version }) : "") +
    ofOwn.join("") +
    ofSets.join("") +
    stacked.map((r) => writeSdf(forFlatReaders(r.model), { title: r.title ?? title, version })).join("") +
    records.join("")
  );
}

/**
 * A frame's charge and spin multiplicity as an SD file's data items: those
 * every step is told (lib/io/writers `speciesOf`) - what it was given, by a
 * calculation or by the chemist, else what its atoms say - so that a reader
 * takes the species it is, which its atom block alone may not say (a
 * radical cation read back from a calculation: its atoms carry no charge).
 * None of a skeleton, whose atoms say neither.
 */
function speciesData(m: Carried3D, i: number, skeleton: boolean): string {
  const s = speciesOf(
    { atoms: frameAtoms(m, i).map((a, k) => ({ ...a, ...(m.atoms[k].radical ? { radical: m.atoms[k].radical } : {}) })), bonds: m.bonds, ...(skeleton ? { skeleton: true } : {}) },
    { charge: m.calc?.charge, multiplicity: m.calc?.multiplicity },
  );
  return s ? `> <${SD_CHARGE}>\n${s.charge}\n\n> <${SD_MULTIPLICITY}>\n${s.multiplicity}\n\n` : "";
}

/**
 * A frame's imaginary frequencies as an SD file's data item, in cm-1, as
 * a step's entry reads them (workflow/entries `imaginaryOf`): those its
 * calculation judged; else, where its vibrations were worked out - the
 * molecule's calculation's, of its last frame, or those a conformer
 * carries as its frame's property - those they list as negative, "none"
 * where they list none; left out where they were not worked out - never
 * "none" for not known.
 */
function imaginaryData(m: Carried3D, i: number, n: number): string {
  const perFrame = m.imaginary?.length === n;
  const found = imaginaryOf({
    imaginary: (perFrame ? m.imaginary![i] : i === n - 1 ? m.calc?.imaginary : undefined) ?? undefined,
    calc: i === n - 1 && !perFrame ? m.calc : undefined,
    properties: m.properties?.length === n ? m.properties[i] : undefined,
  });
  if (found === "not computed") return "";
  return `> <${SD_IMAGINARY}>\n${found.length ? found.join(" ") : "none"}\n\n`;
}

/**
 * The structures drawn that the sets of what is written carry records of
 * (workflow/parts `partsOf`: a set selected carries its structures' records
 * by their atoms' ids), each once, in its set's order - its record as its
 * structure stands now (workflow/entries `recordNow`: edited since it was
 * given, its properties and state taken away, said so); only those whose
 * atoms are all among `drawing`'s. After them, each set's structures it
 * holds off the page (`Drawn.held`), in its order, each with its own record:
 * holding is for the page alone, and every one of them is written.
 */
function setRecordsOf(drawn: Drawn, drawing: Model): ({ ids: number[]; record: DrawnRecord } | { model: Model; record: DrawnRecord })[] {
  const here = new Set(drawing.atoms.map((a) => a.id));
  const seen = new Set<number>();
  return (drawn.flow?.sets ?? []).flatMap((set) => [
    ...(set.carried ?? []).flatMap((c) => {
      if (!c.structure.length || !c.structure.every((id) => here.has(id) && !seen.has(id))) return [];
      c.structure.forEach((id) => seen.add(id));
      return [{ ids: c.structure, record: recordNow(c.record, drawing, c.structure) ?? {} }];
    }),
    ...(drawn.held?.[set.id] ?? []).map(({ record, ...model }) => ({ model, record: recordNow(record, model, model.atoms.map((a) => a.id)) ?? {} })),
  ]);
}

/**
 * The identities what is written reads (`setRecordsOf`: each record's structure as it stands now), asked of the worker and
 * answered first - so that writing works none out on the drawing thread; the file is saving meanwhile, the page free.
 */
export async function setRecordsAsked(drawn: Drawn): Promise<void> {
  const { loose } = recordDrawings(drawn);
  const sets = drawn.flow?.sets ?? [];
  await Promise.all([
    drawnHashesAsked(loose, sets.flatMap((set) => (set.carried ?? []).filter((c) => c.record?.of && c.structure.length).map((c) => c.structure))),
    identitiesAsked(sets.flatMap((set) => (drawn.held?.[set.id] ?? []).filter((m) => m.record?.of).map(({ record: _record, ...model }) => structureInputOf(model).input))),
  ]);
}

/** What is exported, `part`, with the structures each set selected in it holds off the page (`Drawn.held`), as `state` holds them. */
export function withHeld(part: Drawn, state: Pick<EditorState, "sets">): Drawn {
  const held = Object.fromEntries((part.flow?.sets ?? []).flatMap((s) => {
    const own = state.sets.find((b) => b.id === s.id)?.drawnCollection;
    return own?.length ? [[s.id, own]] : [];
  }));
  return Object.keys(held).length ? { ...part, held } : part;
}

/**
 * What a structure's file is written from (`structureFileText`): the part
 * selected, or - nothing selected - the whole canvas, its molecules in 3D as
 * they are seen and each of its sets with the records it carries of its
 * structures (workflow/parts `partsOf`); and, of each of those sets, the
 * structures it holds off the page (`withHeld`): holding is for the page alone.
 */
export function exportedDrawn(state: Parameters<typeof drawnOf>[0] & Pick<EditorState, "sets" | "steps" | "wires" | "molecules3d" | "turns3d" | "frames3d"> & Partial<Pick<EditorState, "lists3d" | "stacksShown" | "pdfs">>, part?: Drawn): Drawn {
  // (the PDFs on the page by name, for the compounds that came from them)
  const pdfNames = Object.fromEntries((state.pdfs ?? []).map((p) => [p.sha256, p.name]));
  if (part) return { ...withHeld(part, state), pdfNames };
  const flow = state.sets.length ? partsOf(state, new Set(state.sets.map((b) => b.id)), new Set(state.steps.map((s) => s.id))) : undefined;
  // (text that belongs to a molecule in 3D by its place among those carried, as a copy carries it)
  const drawn = drawnOf(state);
  const captions = drawn.captions?.map((c) => tieRenumbered(c, (id: number) => id, (id: number) => { const at = state.molecules3d.findIndex((m) => m.id === id); return at < 0 ? undefined : at; }));
  return { ...withHeld({ ...drawn, ...(captions ? { captions } : {}), molecules3d: carriedOf(state), ...(flow ? { flow } : {}) }, state), pdfNames };
}

/** What a file of one molfile - MOL or RXN - says it left out of what is written (`drawn`): the structures its sets hold off the page, which one molfile cannot hold as records; none where they hold none. */
export function heldNotWritten(drawn: Drawn): string | null {
  const held = Object.values(drawn.held ?? {});
  const n = held.reduce((k, models) => k + models.length, 0);
  if (!n) return null;
  const structures = `${n.toLocaleString("en-US")} ${n === 1 ? "structure" : "structures"}`;
  return held.length === 1
    ? `${structures} this set holds off the page ${n === 1 ? "was" : "were"} not written; export the set as SD to write them all.`
    : `${structures} the sets hold off the page ${n === 1 ? "was" : "were"} not written; export the sets as SD to write them all.`;
}

/** What the file at `path` says of its quadruple bonds (chem/quadrupleWritten), shown; nothing where it says none. */
function quadrupleNoticed(path: string, text: string | null, tabId: string | undefined): void {
  if (text) sayOfWorkspace({ id: `quadruple-said ${path}`, title: "Quadruple bond in the file", text }, tabId);
}

/** A data item's name as an SD file can hold it: on one line, no angle brackets (CTfile Formats, the SDfile's data header). */
const itemName = (name: string) => name.replace(/[<>\r\n]+/g, " ").trim() || "value";

/**
 * A data item's lines as an SD file can hold them, so that the item never
 * ends early nor another seems to begin: a blank line - which ends an item -
 * a line holding one space; one beginning ">" - a data header - or "$$$$" -
 * the record's end - with a space before it.
 */
const itemLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => (!l.trim() ? " " : /^(>|\${4})/.test(l) ? ` ${l}` : l))
    .join("\n");

/** A property's value as an SD data item says it: a number as it is held, every digit; a text as it is; a list or a vector its numbers in turn; anything else as Meno's own record holds it. */
function valueData(v: Property["value"]): string {
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v === "string") return v;
  if ("entry" in v) return v.entry;
  if ("list" in v) return v.list.join(" ");
  if ("vector" in v) return v.vector.join(" ");
  return JSON.stringify(v);
}

/**
 * A structure's record as an SD file's data items, after its molfile: its
 * state - finished, failed or set aside, and why, or that its properties
 * were worked out of it as an earlier version read it (workflow/entries
 * `readSinceSaid`); that they were taken away as it was edited (`Stale`);
 * what it was made from (`From`);
 * and each of its properties under its own name - a number worked out with
 * its unit beside it as the page shows it ("mw (g/mol)") - its number, how
 * it was made, the values of what it was made from (`made_from.nll`) among
 * them. A property not worked out says why in place of a value, under its
 * bare name, so that no reader takes a value for one. A value worked out of
 * the structure as it is stays true whatever a later step did: a structure
 * a step set aside or failed keeps it, beside its State saying so.
 */
function recordData(r: DrawnRecord): string {
  const s = r.status;
  const anew = anewOf(r);
  const state = s == null || s === "done" ? (anew ? [dataItem("State", readSinceSaid(anew))] : s ? [dataItem("State", "finished")] : []) : "failed" in s ? [dataItem("State", "failed"), dataItem("Failed", s.failed)] : [dataItem("State", "set aside"), dataItem("Set aside", s.aside)];
  return [...state, ...(r.stale ? [dataItem("Stale", r.stale)] : []), ...(r.from?.length ? [dataItem("From", r.from.join(" "))] : [])].join("") + propertyItems(r.properties ?? {}, !!r.sources?.length);
}

/** One SD data item: its name and its lines as an SD file can hold them. */
const dataItem = (name: string, text: string) => `> <${itemName(name)}>\n${itemLines(text)}\n\n`;

/** Words as an SD data item holds them whole: every line of them, in order, without their blank lines - a blank line ends an item. */
const wordsLines = (text: string) =>
  text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .join("\n");

/**
 * The names of the data items Meno writes of its own - a structure drawn's
 * record's and a molecule in 3D's frame's - which no property is written
 * under: read back, a second `Charge` would be taken for the species.
 */
export const MENO_ITEMS: ReadonlySet<string> = new Set(["State", "Failed", "Set aside", "Stale", "From", SD_ENERGY, SD_CHARGE, SD_MULTIPLICITY, SD_IMAGINARY, SD_CAPTION]);

/** The name a property would be written under: its name, a number worked out with its unit beside it. */
function labelOf(name: string, p: Property): string {
  // (its unit beside its name only where it is a number worked out: one not worked out has no value its unit is of)
  return itemName(p.status === "computed" && typeof p.value === "number" && p.unit !== "none" ? `${name} (${p.unit})` : name);
}

/** Whether a name is one of the items Meno writes of its own (`MENO_ITEMS`) - of a PDF's `compound`, of those it writes of one too (utils/compoundItems). */
const isMenoItem = (label: string, compound: boolean) => MENO_ITEMS.has(label) || (compound && COMPOUND_ITEMS.has(label));

/** What a property is written under (`labelOf`), with "(property)" after it where that is one of Meno's own items (`isMenoItem`). */
function propertyLabel(name: string, p: Property, compound = false): string {
  const label = labelOf(name, p);
  return isMenoItem(label, compound) ? `${label} (property)` : label;
}

/** A property whose value is a table - a conformer's vibrations: one an SD file's data item does not hold, a line of it being 200 characters at most (`propertyItems`). */
const isTable = (p: Property) => typeof p.value === "object" && "table" in p.value;

/**
 * Properties as an SD file's data items, each under its own name: a number
 * worked out with its unit beside it as the page shows it ("mw (g/mol)");
 * one not worked out saying why in place of a value, under its bare name, so
 * that no reader takes a value for one; one named as an item Meno writes of
 * its own, under that name and "(property)" (`propertyLabel`). A table is
 * left out (`isTable`), and said (`propertiesSaid`): a frame's imaginary
 * frequencies have their own item. A structure drawn's record writes them
 * so (`recordData`), and a molecule in 3D each frame's.
 */
function propertyItems(properties: Record<string, Property>, compound = false): string {
  return Object.entries(properties)
    .filter(([, p]) => !isTable(p))
    .map(([name, p]) => {
      const st = p.status;
      return dataItem(propertyLabel(name, p, compound), st === "computed" ? valueData(p.value) : "failed" in st ? `not worked out: ${st.failed}` : `not applicable: ${st.notApplicable}`);
    })
    .join("");
}

/**
 * What an SD file of `drawn` says of the properties it holds, as it is
 * written (`structureFileText`): of each molecule in 3D whose properties
 * are not one for each frame, that they could not be written - none of
 * them is; the tables left out (`isTable`), counted, with their names;
 * and the properties written under "(property)", their names being Meno's
 * own items. None where there is nothing to say.
 */
export function propertiesSaid(drawn: Drawn): string[] {
  const said: string[] = [];
  const clashed = new Set<string>();
  const tables = { count: 0, names: new Set<string>() };
  const clashes = (properties: Record<string, Property> | undefined, compound = false) => {
    for (const [name, p] of Object.entries(properties ?? {})) {
      if (isTable(p)) {
        tables.count += 1;
        tables.names.add(name);
      } else if (isMenoItem(labelOf(name, p), compound)) clashed.add(propertyLabel(name, p, compound));
    }
  };
  for (const m of drawn.molecules3d ?? []) {
    if (!m.properties?.length) continue;
    const n = 1 + (m.frames?.length ?? 0);
    if (m.properties.length === n) {
      m.properties.forEach((r) => clashes(r));
      continue;
    }
    const names = new Set(m.properties.flatMap((r) => Object.keys(r ?? {})));
    if (!names.size) continue;
    const who = m.title || (m.name ? stem(m.name) : "a molecule in 3D");
    said.push(`${names.size} ${names.size === 1 ? "property" : "properties"} could not be written for ${who}: ${names.size === 1 ? "it is" : "they are"} not one for each frame.`);
  }
  const { loose } = recordDrawings(drawn);
  for (const r of setRecordsOf(drawn, loose)) clashes(r.record.properties, !!r.record.sources?.length);
  const listed = (labels: string[]) => (labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}` : labels[0]);
  if (tables.count) {
    const names = listed([...tables.names].map((l) => `"${l}"`));
    said.push(`${tables.count} ${tables.count === 1 ? "property" : "properties"} not written, ${names}: an SD file does not hold a table.`);
  }
  if (clashed.size) {
    said.push(`${clashed.size} ${clashed.size === 1 ? "property" : "properties"} written as ${listed([...clashed].map((l) => `"${l}"`))}: ${clashed.size === 1 ? "its name is one of" : "their names are"} Meno's own items.`);
  }
  return said;
}

/**
 * Why a molecule in 3D's frame `i` did not finish - it failed, or its file's
 * marks of which frames failed did not read - in words; none where it did.
 */
function failedSaid(m: Carried3D, i: number): string | null {
  const n = 1 + (m.frames?.length ?? 0);
  if (m.marksUnread) return UNREAD_SAID;
  return m.failed?.length === n && m.failed[i] ? `${FAILURE_WORDS[m.failed[i]!.kind]}: ${m.failed[i]!.why}` : null;
}

/**
 * Molecules in 3D as an XYZ file holds them (lib/chem/xyzWriter): the atoms of
 * each in the order it has them, in the frame it shows or - every frame - in
 * each frame it has, a block for each, the energy of each frame on its
 * comment line where it is known, and why it did not finish where it did not
 * (`failedSaid`), as an SD file's *Failed* says. Several molecules one after another, each
 * as SDF export writes them: their blocks in turn, not placed as one system.
 * Throws where there are none.
 */
export function xyzFileText(molecules: readonly Carried3D[], title: string, options: OptionValues = {}): string {
  if (!molecules.length) throw new Error("There are no molecules in 3D to write: an XYZ file holds no drawing.");
  const frames = molecules.flatMap((m) => {
    const name = m.name ? stem(m.name) : title;
    const have = 1 + (m.frames ?? []).filter((f) => f.length === 3 * m.atoms.length).length;
    const shown = options.frames !== "all";
    const which = shown ? [Math.min(Math.max(0, m.frame ?? 0), have - 1)] : Array.from({ length: have }, (_, i) => i);
    return which.map((i) => ({
      atoms: frameAtoms(m, i),
      comment: xyzComment(name, shown ? undefined : { i, of: have }, m.energies?.[i], failedSaid(m, i), m.frameNames?.[i]),
    }));
  });
  return writeXyz(frames);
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

/** A molecule in 3D's atoms in one of its frames, where its file had them, in ångströms. */
function frameAtoms(m: Carried3D, frame = 0): Atom3D[] {
  const n = m.atoms.length;
  const xyz = [m.atoms.flatMap((a) => [a.x, a.y, a.z]), ...(m.frames ?? []).filter((f) => f.length === 3 * n)][
    Math.min(Math.max(0, frame), m.frames?.length ?? 0)
  ] ?? m.atoms.flatMap((a) => [a.x, a.y, a.z]);
  return m.atoms.map((a, i) => ({
    el: a.el,
    x: xyz[3 * i],
    y: xyz[3 * i + 1],
    z: xyz[3 * i + 2],
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.radical ? { radical: a.radical } : {}),
    ...(a.isotope ? { isotope: a.isotope } : {}),
  }));
}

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
    const marker = markerColour(setInUse(useAppSettings.getState().colours));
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
    const boxes = words.map((t) => ({ t, b: labelBox(t, textSize(t, opts, layout.zoom), t.family ? { ...set, fontFamily: t.family } : set) }));
    take(
      boxes.flatMap(({ t, b }) => [t.x - b.left, t.x + b.right]),
      boxes.flatMap(({ t, b }) => [t.y - b.bottom, t.y + b.top]),
    );
  }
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
function seenLayout(model: Drawn, aromatic: PictureState, style: DrawingStyle, pictures: readonly PictureLaid[] = []) {
  const seenModel = seenDrawing(model);
  return drawingLayout(seenModel.molecules3d ? { ...seenModel, molecules3d: seenOnly(seenModel.molecules3d) } : seenModel, aromatic, style, pictures);
}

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

/**
 * Save, Save As and Export for the canvas this is called in. Save writes the
 * workspace - all of it, as it is - where the canvas was last saved, or
 * where the workspace it holds was opened from, or asks where the first
 * time; either way the document is then saved, and the tab's unsaved mark
 * goes. Export writes another kind of file, a copy, with its writer's
 * options (ExportCard), and leaves that alone. `error` says what went
 * wrong, if anything - and, a save done, each file the workspace has that
 * it could not keep (utils/workspace `workspaceFile`). One save of the
 * workspace at a time: Save or Save As asked for while one is under way
 * waits for it, and runs once (lib/doc/saveTurns).
 */
export function useFileActions(nameTab?: (label: string) => void, tabId?: string) {
  const store = useEditorStore();
  const [error, setError] = useState<string | null>(null);
  // (the tab is named for the file it is saved to, as for one opened in it)
  const naming = useRef(nameTab);
  naming.current = nameTab;

  // (what `run` gives; nothing, where it failed - and then says why)
  const attempt = useCallback(async <T,>(what: string, run: () => Promise<T>): Promise<T | undefined> => {
    try {
      setError(null);
      return await run();
    } catch (e) {
      setError(`${what} failed: ${e instanceof Error ? e.message : String(e)}`);
      return undefined;
    }
  }, []);

  // (the size warning, while it is asked: what it says, and how it is answered)
  const [sizeAsked, setSizeAsked] = useState<(SizeAsk & { answer: (a: SizeAnswer) => void }) | null>(null);
  // (its tab closed, nobody is left to answer: as cancelled - its save over, not asking for ever, which Meno's closing would stop at: lib/doc/closing)
  const unanswered = useRef<{ closed: boolean; answer?: (a: SizeAnswer) => void }>({ closed: false });
  useEffect(() => {
    const at = unanswered.current;
    at.closed = false;
    return () => {
      at.closed = true;
      at.answer?.("cancel");
    };
  }, []);

  // (whether it was saved: not, where the size warning was cancelled)
  const saveTo = useCallback(
    async (path: string, asking: Asking): Promise<boolean> => {
      // (the job files set down for a save that is then not written, or made again: taken away - Meno takes them away itself once it has written)
      const unstage = (jobs: { staged: string | null } | null) => void (jobs?.staged && unstageJobFiles(jobs.staged).catch(() => undefined));
      // (the workspace's own files and its job files, all set down for one save: each taken away)
      const unstageAll = (at: { jobs: { staged: string | null }; file: { staged: string | null } | null }) => (unstage(at.jobs), unstage(at.file));
      // (the workspace's file, as it is as its writing begins - with what is kept of its steps' jobs, listed from their folders)
      const ways: Pick<KeptWays, "whole" | "over"> = {};
      const made = async () => {
        // (saved as it was as its writing began: what changes while it is written - typed on, a job's results - is still unsaved)
        const written = store.getState().writing();
        tabWrites(tabId, written);
        // (a file it has, held nowhere, taken from where it was saved before - read before this one takes its place, Save As's too)
        const { savedPath, jobsSaved } = store.getState();
        // (its job files their folders do not give: each taken by Meno from wherever it finds it whole - only one found nowhere sent, alone)
        const all = await jobsToKeep(store.getState().steps ?? [], undefined, undefined, findJobFiles(path, savedPath ?? null, !!ways.whole), undefined, jobsSaved);
        // (what was set down for it taken away where what follows fails: never left for a save that is not written)
        const file = await workspaceFile(store.getState(), all, { target: path, ...ways }).catch((e: unknown) => {
          unstage(all);
          throw e;
        });
        // (as many of them as the file has room for: workflow/keptJobs `inRoom`)
        const jobs = file.jobs ?? all;
        // (what its file held that could not be read as it opened: not in this one - so the file it was opened from, the first time it is saved over, kept beside it)
        const { leftOnOpen } = store.getState();
        return { written, savedPath, leftOnOpen, jobs, file };
      };
      let at = await made();
      // (the file this tab's save is written to, held by it until it holds it as saved: lib/doc/savers `writingTo`)
      let unclaim: (() => void) | undefined;
      // (raw outputs left out as this save's question was answered: put back where it is then not written - else the next save would leave them out unasked)
      let putBack: (() => void)[] = [];
      try {
        // (no room in the file for every job's file, or past the size Settings says, as the file it replaces was not: asked
        //  - never anything left out unasked that was not before - docs/FILE-IO.md, *A step's jobs*)
        const before = await fileNow(path).then((f) => f?.size ?? null, () => null);
        let sizeSaid = false;
        let agreed: number | null = null;
        const agreedTo = async (): Promise<boolean> => {
          for (;;) {
            const steps = store.getState().steps ?? [];
            const threshold = useAppSettings.getState().calculations.largeWorkspaceMB ?? LARGE_WORKSPACE_MB;
            const asked = roomAsk(steps, at.jobs, at.file.whole, threshold, agreed) ?? (sizeSaid ? null : sizeAsk(steps, at.jobs, at.file.bytes.length + at.file.adds, before, threshold));
            if (!asked) return true;
            const answer = await asking(
              new Promise<SizeAnswer>((answer) => {
                unanswered.current.answer = answer;
                if (unanswered.current.closed) answer("cancel");
                else setSizeAsked({ ...asked, answer });
              }),
            );
            setSizeAsked(null);
            if (answer === "cancel") return false;
            sizeSaid = true;
            if (answer === "all") {
              agreed = at.jobs.noRoom?.going ?? null;
              continue;
            }
            putBack.push(store.getState().leaveRawOut(asked.steps.flatMap((s) => s.ids)));
            unstageAll(at);
            at = await made();
          }
        };
        if (!(await agreedTo())) return false;
        // (the file it is saved over could not be looked in - another program held it - and would be kept beside it for that
        //  alone: looked in once more, now that it is to be written)
        if (at.file.shut) {
          unstageAll(at);
          at = await made();
          if (!(await agreedTo())) return false;
        }
        const write = async () => {
          const { bytes, notKept, nowhere, lastHolds, overHolds, appended } = at.file;
          // (only now, the size warning answered, what Meno found nowhere sent from what the page holds of it - one at a time:
          //  what is sent is only what the answer keeps, and nothing is set down for a save cancelled)
          await sendPieces(at.jobs);
          await sendPieces(at.file);
          const done = await writtenWhere(
            path,
            bytes,
            {
              // (never a file another tab saves to, or is saving to)
              heldBy: (real) => heldElsewhere(real, tabId),
              claim: (real) => {
                unclaim?.();
                unclaim = tabId === undefined ? undefined : writingTo(tabId, real);
              },
              // (the file it is saved over, holding something of what this one does not keep - its only copy, damaged, or one there is no room for: kept beside it)
              keepOld: (real) => keepsOld(real, at.savedPath, lastHolds, at.leftOnOpen, overHolds),
            },
            // (its own files and its steps' job files, each added by Meno from where it is as it is written)
            [...appended, ...at.jobs.appended],
          );
          return { ...done, notKept, nowhere };
        };
        let written: Awaited<ReturnType<typeof write>> | undefined;
        while (!written) {
          try {
            written = await write();
          } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            const tried = [...at.file.appended, ...at.jobs.appended];
            // (larger than a workspace's file may be after all, what its job files come to in it being only about known: made
            //  again once, with fewer of them)
            if (ways.over === undefined && at.jobs.listed.length && cameToMore(message)) ways.over = at.jobs.adds;
            // (a file its job files were to be copied from no longer holding one as it was asked for - written over since: no longer
            //  taken as where they are, and the save made again at once, each job file read whole where Meno finds it, and only
            //  one found nowhere sent from what the page holds of it)
            else if (!ways.whole && (dropNotedSources(message, tried) || takenFromElsewhereFailed(message, tried))) ways.whole = true;
            else throw e;
            unstageAll(at);
            at = await made();
            if (!(await agreedTo())) return false;
          }
        }
        const { kept, old, now, notKept, nowhere } = written;
        putBack = [];
        store.getState().markSavedAs(kept, at.written, at.jobs.records);
        store.getState().markLeftKept();
        // (its job files, from now on copied by Meno from the file just written - never read back into the page by the next save;
        //  a note not taken costs the next save only that: never a save that was written said to have failed)
        await noteJobFilesSaved(kept, at.jobs, now ? async () => now : undefined).catch(() => undefined);
        // (its jobs' folders, every file of them held by the file just written as it reads back: moved to the Trash where
        //  Settings does not keep them - not kept, by default - and, where any stayed though finished, said once:
        //  docs/WORKFLOWS.md, *A job's folder*)
        if (!keepsJobFolders(useAppSettings.getState().calculations))
          void clearSavedJobs(kept, at.jobs).then(({ said }) => said && setError((e) => (e ? `${e} ${said}` : said)));
        naming.current?.(fileNameOf(kept));
        // (saved - new work is not lost for a file it could not keep - and each such file named, where Save's failures are, till dismissed; and, each time, what was left out as it opened)
        const keptAs = old && fileNameOf(old);
        // (and the job files it holds nothing of, found nowhere: counted, as what else it could not keep is said - and the file kept beside it said with them, as with the rest)
        const unsaved = [notKeptUnsaved(notKept, keptAs, at.jobs.notHad), leftOutUnsaved(at.leftOnOpen?.left, notKept.length || at.jobs.notHad ? null : keptAs), jobFilesEarlierUnsaved(at.jobs.earlier), jobsNotFoundUnsaved(at.jobs.notFound)];
        // (and those the file had no room for: still in their jobs' folders, which stay)
        const raw = (store.getState().steps ?? []).some((s) => s.keepRaw !== false && at.jobs.steps.some((a) => a.step === s.id));
        const noRoom = jobFilesNoRoomUnsaved(at.jobs.noRoom, raw, unsaved.some(Boolean) ? null : keptAs);
        // (said in one sentence, the structures left out of it with the rest - they lie nowhere on the page; those there was no
        //  room for last, where they are being said after the sentence. A file kept beside it is always named)
        setError(savedSaid([...unsaved, nowhereUnsaved(nowhere), noRoom], keptAs));
        return true;
      } finally {
        for (const back of putBack.reverse()) back();
        unclaim?.();
        unstageAll(at);
      }
    },
    [store, tabId],
  );

  // (one save, to `path`, from its beginning: its file noted as being written, which Meno's closing waits for, its tab saying "Saving…",
  //  and the app told of it, should the page stop meanwhile (lib/pageBack) - and while it asks, neither being written nor said to be)
  const written = useCallback(
    (path: string) => beingWritten(path, (asking) => whileSaving(path, () => savingTab(tabId, (quiet) => saveTo(path, (answered) => asking(quiet(answered))))), tabId),
    [saveTo, tabId],
  );

  /** The canvas saved as a workspace, where the chemist says; whether it was. */
  const saveAsNow = useCallback(
    async () =>
      (await attempt("Save", async () => {
        const picked = await saveDialog({
          title: "Save workspace",
          defaultPath: suggestedSavePath(store.getState()),
          filters: [{ name: "Meno workspace", extensions: ["meno"] }],
        });
        if (!picked) return false;
        // (a workspace, whatever it was called)
        const path = isWorkspaceFile(picked) ? picked : `${picked}.meno`;
        return written(path);
      })) === true,
    [attempt, store, written],
  );

  /** The canvas saved where it was saved last, or else where the chemist says; whether it was. */
  const saveNow = useCallback(async () => {
    const { savedPath: path } = store.getState();
    if (path && isWorkspaceFile(path)) return (await attempt("Save", () => written(path))) === true;
    return saveAsNow();
  }, [attempt, saveAsNow, store, written]);

  // (each in its turn: where it is last saved read as it begins, the workspace written as it is then)
  const saveAs = useCallback(() => turnsOf(store)("saveAs", saveAsNow), [saveAsNow, store]);
  const save = useCallback(() => turnsOf(store)("save", saveNow), [saveNow, store]);

  /**
   * `part` of the canvas - the selection, as a copy takes it - or else all
   * of it, written by `writer` with `options`, where the chemist says: by
   * Meno - a MOL, SD or RXN file, a picture - or by a plugin, given the
   * molecules in 3D `molecules` (by id) as one molecule (utils/written) and
   * giving back the file's text, which Meno writes.
   */
  const exportAs = useCallback(
    (writer: Writer, options: OptionValues, molecules: readonly number[] = [], part?: Drawn) =>
      attempt("Export", async () => {
        const state = store.getState();
        const ext = extensionOf(writer);
        const picked = await saveDialog({
          title: "Export",
          defaultPath: suggestedExportPath(state, part ? holdsOfDrawn(part) : holdsOf(state), ext, state.openedName ? await takenBeside(withExtension(state.openedName, ext), (p) => exists(p)) : undefined),
          filters: [{ name: writer.name, extensions: writer.extensions.map((e) => e.slice(1)) }],
        });
        if (!picked) return;
        // (that kind, whatever it was called)
        const path = writer.extensions.some((e) => picked.toLowerCase().endsWith(e)) ? picked : `${picked}.${ext}`;
        if (writer.by !== "meno") {
          const plugin = pluginById(writer.by);
          if (!plugin) throw new Error(`${writer.name} is written by a plugin Meno does not know of.`);
          const chosen = carriedOf(state, molecules);
          if (!chosen.length) throw new Error(`There is no molecule in 3D to write as ${writer.name}.`);
          // (a plugin's writer is given the molecule with its charge and spin: a skeleton, which has none, is not given it
          //  - lib/chem/skeleton - unless it can take its hydrogens in one way only: written with them, as its card says)
          const whole = chosen.map((m) => withHydrogensOneWay(m) ?? m);
          const skeletons = whole.filter(isSkeleton).length;
          if (skeletons) throw new Error(skeletonWhy(skeletons));
          const text = await (await readerClient(plugin)).write(writer.id, fileNameOf(path), [writtenOf(whole, style3dOf(state))], options);
          await writeDocument(path, text);
          return;
        }
        const kind = writer.id as WriterId;
        // (the part, or everything on the canvas - the molecules in 3D as they are seen)
        if (kind === "svg" || kind === "png" || kind === "pdf") {
          // The style the canvas is drawn in: the document's own, or the app's.
          const style = styleOf(state.docStyle);
          // (a column of the page: its own page, at its own width - presenting/columnPicture)
          if (part?.column) {
            const [{ columnFile }, { pdfDeps }, { rasterized, PNG_TOO_LARGE }] = await Promise.all([import("./presenting/columnPicture"), import("./presenting/useSlidesPdf"), import("./picture")]);
            if (kind === "svg") await embeddableFacesReady();
            const { made, said } = await columnFile(kind, state, part.column, style, Number(options.dpi), pdfDeps(state, style), (letters) => (p, dpi) => seenDrawingSvgs(p, state, style, letters, dpi), rasterized, PNG_TOO_LARGE, path).catch((e: unknown) => {
              throw e instanceof SolidsNotDrawn ? new Error(SOLIDS_NOT_EXPORTED) : e;
            });
            await writeDocument(path, made);
            sayNotIn(`Not in the ${kind.toUpperCase()}`, said, { of: tabId });
            return;
          }
          const wide = widthAsked(options);
          const drawn = part ?? { ...drawnOf(state), molecules3d: carriedOf(state), undrawn: notDrawnOn(state, EVERYWHERE) };
          if (kind === "pdf") {
            const [{ partPdf }, { pdfDeps }] = await Promise.all([import("./presenting/partPdf"), import("./presenting/useSlidesPdf")]);
            const all = part ?? { ...drawn, pictures: state.pictures, pdfs: state.pdfs };
            // (its words are of the typefaces' own letters, which the file carries itself: only named in the drawing)
            const deps = pdfDeps(state, style, (p, dpi) => seenDrawingSvgs(p, state, style, false, dpi));
            const { bytes, said } = await partPdf(all, state, style, wide, deps, path).catch((e: unknown) => {
              throw e instanceof SolidsNotDrawn ? new Error(SOLIDS_NOT_EXPORTED) : e;
            });
            await writeDocument(path, bytes);
            sayNotIn("Not in the PDF", said, { of: tabId });
            return;
          }
          // (the picture made before anything is written: where its molecules in 3D cannot be drawn, no file)
          let made: string | Uint8Array;
          // (the faces an SVG carries the letters of, ready to be cut)
          if (kind === "svg") await embeddableFacesReady();
          const { laid, missing } = await picturesInSvg(part ? part.pictures ?? [] : state.pictures);
          try {
            made = kind === "svg" ? await seenDrawingSvg(drawn, state, style, true, undefined, laid, wide) : await (await import("./picture")).drawnPng(drawn, state, style, Number(options.dpi), laid, wide);
          } catch (e) {
            throw e instanceof SolidsNotDrawn ? new Error(SOLIDS_NOT_EXPORTED) : e;
          }
          await writeDocument(path, made);
          // (what lies there and is not in it: said)
          const left = notInSvg({ left: leftOutOf(part ?? { ...drawn, pdfs: state.pdfs }, kind), missing });
          sayNotIn(`Not in the ${kind.toUpperCase()}`, left, { of: tabId });
          return;
        }
        // (and of each set - those selected, or every one on the canvas - what it holds off the page too: every structure it holds is written)
        const drawn = exportedDrawn(state, part);
        await setRecordsAsked(drawn);
        await writeDocument(path, structureFileText(drawn, path, options, style3dOf(state)));
        // (a MOL or RXN file - one molfile - cannot hold a set's records: what it holds off the page, said not written)
        const notWritten = kind === "mol" || kind === "rxn" ? heldNotWritten(drawn) : null;
        if (notWritten) sayOfWorkspace({ id: `held-not-written ${path}`, title: "Part of the set not written", text: notWritten }, tabId);
        // (what stands apart from the reaction's arrow, which is no part of the reaction: said not written)
        const apart = kind === "rxn" ? notInReaction(seenDrawing(drawn)) : null;
        sayNotIn("Not in the RXN file", apart?.said ?? null, { of: tabId });
        // (a quadruple bond, which none of these kinds of file has: how it is written, said)
        if (kind === "mol" || kind === "rxn" || kind === "sdf") quadrupleNoticed(path, quadrupleSaid(drawn, kind === "sdf"), tabId);
        // (an SD file: the properties it could not write, or wrote under another name, said)
        const properties = kind === "sdf" ? propertiesSaid(drawn) : [];
        if (properties.length) sayOfWorkspace({ id: `properties-said ${path}`, title: "Properties in the SD file", text: properties.join(" ") }, tabId);
      }),
    [attempt, store, tabId],
  );

  /**
   * A drawn reaction written in 3D, where its arrow's atom map is ready
   * (chem/atomMap `mappedPairSdf`) - or a map between structures on the
   * page (chem/structureMaps), Before as the reactants, After as the
   * product: an SD file of two records, the reactants and the product in
   * the reactants' numbering, where the chemist says.
   */
  const exportReaction3d = useCallback(
    (of: { arrow: number } | { structureMap: number }) =>
      attempt("Export", async () => {
        const state = store.getState();
        const found = exportOf(state, of);
        if ("refused" in found) throw new Error(found.refused);
        const { map } = found;
        const from = state.savedPath ?? state.openedName;
        const base = from ? withExtension(from, "sdf").replace(/\.sdf$/i, "") : "reaction";
        const name = fileNameOf(base);
        // (a map's conformers paired: each pair written, as the map's own two are - else the map's own two; in its scheme's numbering,
        //  lowest first: chem/schemeNumbers)
        const numbers = schemeOfMap(pageSchemes(state), "arrow" in of ? { arrow: of.arrow } : { structureMap: of.structureMap })?.file.before;
        const paired = map.pairs ? pairedSdf(map, state.molecules3d, state.model, name, numbers) : null;
        if (map.pairs && paired == null) throw new Error("The conformers paired have changed since they were paired: pair them again.");
        const picked = await saveDialog({
          title: "Export reaction in 3D",
          defaultPath: from ? `${base}-reaction.sdf` : "reaction.sdf",
          filters: [{ name: "SD file", extensions: ["sdf"] }],
        });
        if (!picked) return;
        const path = picked.toLowerCase().endsWith(".sdf") ? picked : `${picked}.sdf`;
        await writeDocument(path, paired ?? mappedPairSdf(map, name, numbers));
        quadrupleNoticed(path, quadrupleSaid({ atoms: [], bonds: [], molecules3d: [map.reactant, map.product] }, true), tabId);
      }),
    [attempt, store, tabId],
  );

  return { save, saveAs, exportAs, exportReaction3d, error, dismissError: () => setError(null), sizeAsked };
}

/**
 * Each arrow's map's Before numbers as a file of its one step writes them, in its scheme (chem/schemeNumbers `file`), by the arrow's id:
 * where a map of the page is in a scheme with another; none where every map stands alone, as it then numbers itself.
 */
function schemeFileNumbers(state: Pick<EditorState, "model" | "arrows"> & Partial<Pick<EditorState, "structureMaps">>): Record<number, number[]> | undefined {
  if (!state.arrows.some((a) => a.atomMap) || state.arrows.filter((a) => a.atomMap).length + (state.structureMaps?.length ?? 0) < 2) return undefined;
  const schemes = pageSchemes(state);
  const out: Record<number, number[]> = {};
  schemes.maps.forEach((m, k) => {
    const n = schemes.of[k];
    if ("arrow" in m.key && n && m.map.complete) out[m.key.arrow] = n.file.before;
  });
  return Object.keys(out).length ? out : undefined;
}

/** A workspace's Save, Save As and Export, and what went wrong with one (useFileActions). */
export type FileActions = ReturnType<typeof useFileActions>;

const NO_RECORDS: Record<number, number> = {};

/** Everything the canvas draws: its structures - their electron-pushing arrows and their rings' fills and circles with them - arrows and "+" signs, words, and shapes. */
export function drawnOf(state: Pick<EditorState, "model" | "arrows" | "pluses" | "captions"> & Partial<Pick<EditorState, "relations" | "ringFills" | "aromaticEnabled" | "aromaticRings" | "shapes" | "inks" | "cycles" | "fullModel" | "recordsShown" | "structureMaps">>): Drawn {
  const mapNumbers = schemeFileNumbers(state);
  const circles = circlesOf(state);
  return {
    ...(mapNumbers ? { mapNumbers } : {}),
    // (every record of each stack of drawings, the one it shows marked: utils/stacks)
    ...carriedDrawing(state.fullModel ?? state.model, state.recordsShown ?? NO_RECORDS),
    ...(state.relations?.length ? { relations: state.relations } : {}),
    ...(state.ringFills && Object.keys(state.ringFills).length ? { ringFills: state.ringFills } : {}),
    ...(Object.keys(circles).length ? { aromaticRings: circles } : {}),
    arrows: state.arrows,
    pluses: state.pluses,
    captions: state.captions,
    ...(state.shapes?.length ? { shapes: state.shapes } : {}),
    ...(state.inks?.length ? { inks: state.inks } : {}),
    ...(state.cycles?.length ? { cycles: state.cycles } : {}),
    ...(state.structureMaps?.length ? { structureMaps: state.structureMaps } : {}),
  };
}
