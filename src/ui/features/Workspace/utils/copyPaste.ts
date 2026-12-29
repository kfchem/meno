/**
 * What a copy takes and puts on the clipboard, and what a paste makes of
 * what it finds there - pure, over the editor's model (the clipboard
 * itself is lib/clipboard).
 */
import { nearlyKept } from "../../../../lib/doc/nearly";
import { keptBondRead, keptCentreRead } from "../configuration/kept";
import { crossingsHeld } from "../chem/crossings";
import { groupsSettled } from "../chem/groupsSince";
import { ATOM_NUMBER_KINDS, isNumberKind, numberTextOff, type AtomNumberKind } from "./atomNumbers";
import { readBiopolymer, readChainsDrawn, type Biopolymer, type ChainsDrawn } from "../../../../lib/chem/biopolymer";
import { recordsIn, withEach, withFramesLeft } from "../../../../lib/chem/entryRecords";
import { propertiesIn } from "../../../../lib/entry";
import type { ClipItem } from "../../../../lib/clipboard";
import { MARK_REACH } from "../document";
import { refPageOf, relationsWithin } from "./relations";
import { freeOrbitals, isFree, relationAtoms, relationRead } from "../../../../lib/chem/relation";
import { freeOrbitalBox } from "./orbitals";
import { withLinkGroups } from "../../../../lib/chem/linkSgroups";
import { currentForm, electronsSaid, inCurrentForm, pairsSaid, RECORD } from "../../../../lib/fileForms";
import { arrangementsSettled } from "./arrangementsSettled";
import { valuesReadAnew } from "./valuesReadAnew";
import { handsSettled } from "./handsSettled";
import { circlesOn, fillsAmong, ringKeyReads } from "./rings";
import { atomsTaken } from "./selection";
import { energiesFrom } from "./lowest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { PICTURE_MEDIA, type PictureMedia } from "../../../../lib/picture/image";
import { isMatte } from "../../../../lib/picture/matte";
import { withRingStars, writeMolfile, writeMolfile3d } from "../../../../lib/chem/molWriter";
import { arrowReach } from "../../../../lib/chem/arrowBranches";
import { ARROW_KINDS, ARROW_LONGER, ARROW_SETTINGS, branchable, WEIGHT_SHARE, type ArrowBranch, type ArrowCorner, type ArrowLook } from "../../../../lib/chem/reactionArrow";
import { acceptValue, fieldOf, isTypefaceName } from "../../../../lib/chem/styleFields";
import { fragmentOf, partOf } from "../chem/cleanUp";
import { forFlatReaders } from "../chem/drawing";
import { notOneReaction, reactionFileText } from "../chem/reactionFile";
import { standsRead } from "./wordsStand";
import { marksOf, stylesOf, WORDS_SIZE_READ, WORDS_SPACING_RANGE, wordsStart, type WordsMark } from "../../../../lib/chem/captions";
import { gridRead } from "../../../../lib/chem/tableWords";
import { isBox, isFilled, moved as shapeMoved, roundedBeforePt, SHAPE_KINDS, type ShapeKind } from "../../../../lib/chem/shapes";
import { strokeMoved, strokesBounds } from "../../../../lib/chem/ink";
import { readInkPiece } from "./inkRecord";
import type { Arrow, ArrowAtomMap, Atom, AtomStack, Bond, Caption, CaptionBranch, CaptionOf, Carried3D, CarriedList, Drawn, FigureSpot, Look3D, Measure3D, Molecule3D, PictureItem, Plus, Sel, Shape, Ink, Slide, SlideCarried, ThingKind, Turn3D, Unsure, WordsFrom, Paper, PaperNumber, PaperSize } from "../store/types";
import { COLUMN_LEAST, COLUMN_MOST, PAPERS } from "../presenting/printFrames";
import { sameBranch, type Cycle, type CycleBranch } from "../../../../lib/chem/cycle";
import { bondPtOf, labelPtOf, restyled, wordsBy } from "../restyle";
import { styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { editorLayoutOptions } from "../layoutOptions";
import { asSeen, bondsAt } from "./molecule3d";
import { frameUntold } from "./firstTurn";
import { imaginaryOf, readCalc, UNMARKED, type Unmarked } from "../../../../lib/calc/output";
import { readWorkflow } from "../workflow/saved";
import { partsBounds } from "../workflow/parts";
import { readPdfsAt } from "./pdfItems";
import { placedAgain, slideReplaced, slideStepsRead } from "../presenting/slideSteps";
import { entryMarkOf } from "./entryMarks";
import { pdfBounds, POINT, pointFor } from "../../../../lib/pdf/layout";
import { drawnSheetBox } from "./textSheets";
import { greatest, least } from "../../../../lib/chem/lists";
import { magnificationWithin } from "./magnified";
import { isSkeleton } from "./completeness";
import { failureKindOf, WORDS_MOST, type Failure } from "../workflow/failures";
import { convergedIn, type Converged } from "../workflow/converged";
import { anyLeftOut, leftOut, noting, readEach } from "./readNotes";
import { superposedRead, superpositionsRead } from "./superposedRead";
import { writtenTogether } from "./superposition3d";
import { levelRead, type Levelled } from "../../../../lib/doc/level";
import { typedAsNumber } from "./numberLook";
import { namedBy, tiedAmong } from "./tiedCaptions";
import { aroundRenumbered } from "./bracketsRound";
import { mapNumbersWritten } from "./mapNumbersWritten";
import { withoutMapsLeft } from "./mapsCopied";
import { readMap, readStructureMaps } from "../chem/structureMaps";
import { mapAtoms } from "../chem/atomMap";
import { mapsOfOwnArrows } from "../chem/mapsOpened";
import { arrowsAsDrawn } from "./arrowsOpened";
import { withWholeUnits } from "../chem/repeatUnits";
import { LABEL_SIDES, type LabelSide } from "../../../../lib/layout/names";
import { flatKeptRead } from "./flatMemory";
import type { NumberLeft } from "./mentions";

type Pt = { x: number; y: number };

/**
 * What a copy takes: the selected atoms - and the two ends of each bond
 * selected - and every bond among them, with
 * the arrows and "+" signs drawn among them - within half a bond of the box
 * round them - or, with nothing selected, the whole structure `around` an
 * atom (the one under the pointer). Null when that is nothing.
 */
export function partToCopy(drawn: Drawn, sel: Sel, around: number | null): Drawn | null {
  const model = { atoms: drawn.atoms, bonds: drawn.bonds };
  // (the atoms drawn, by id: each selected looked up, not sought among them all)
  const drawnAtoms = new Set(model.atoms.map((a) => a.id));
  // (a bond selected by its two atoms, and the bond between them: utils/selection `atomsTaken`)
  const chosen = atomsTaken(model, sel);
  const atoms = chosen.size
    ? new Set([...chosen].filter((id) => drawnAtoms.has(id)))
    : around != null && drawnAtoms.has(around)
      ? fragmentOf(model, around)
      : new Set<number>();
  if (!atoms.size) return null;
  // (the electron-pushing arrows wholly on it, and the fills and the circles of the rings it holds whole, with it)
  const relations = relationsWithin(drawn.relations, model, atoms);
  const fills = fillsAmong(drawn.ringFills, atoms);
  const circles = fillsAmong(drawn.aromaticRings, atoms);
  const part = {
    // (a part of a repeat unit is none: its brackets stay with the unit it was taken from)
    ...withWholeUnits(partOf(model, atoms), model),
    ...(relations.length ? { relations } : {}),
    ...(Object.keys(fills).length ? { ringFills: fills } : {}),
    ...(Object.keys(circles).length ? { aromaticRings: circles } : {}),
  };
  // (words that belong to it go with it, however far from it: utils/tiedCaptions)
  if (!chosen.size) {
    const tied = tiedAmong({ model: drawn, captions: drawn.captions }, atoms);
    return tied.length ? { ...part, captions: tied } : part;
  }
  const { arrows, pluses, captions } = schemeAmong(drawn, atoms);
  return {
    ...part,
    // (its arrows' maps numbered as on the page, in their schemes: for a reaction file of it, never kept)
    ...(arrows.length && drawn.mapNumbers ? { mapNumbers: drawn.mapNumbers } : {}),
    ...(arrows.length ? { arrows } : {}),
    ...(pluses.length ? { pluses } : {}),
    ...(captions.length ? { captions } : {}),
  };
}

/** The cycle's arrow words are the words of, as it reads: by the cycle, where the arrow joins it and its way. */
function branchRead(v: unknown): { branch?: CaptionBranch } {
  const b = v as { cycle?: unknown; at?: unknown; way?: unknown } | null | undefined;
  return b && typeof b === "object" && isNum(b.cycle) && isNum(b.at) && (b.way === "in" || b.way === "out") ? { branch: { cycle: b.cycle, at: b.at, way: b.way } } : {};
}

/** The structure words belong to, as it reads: an atom drawn (`ids`), or a molecule in 3D by its place among those carried - checked once those are read. */
function ofRead(v: unknown, ids: ReadonlySet<unknown>): { of?: CaptionOf } {
  const o = v as { atom?: unknown; molecule?: unknown } | null | undefined;
  if (!o || typeof o !== "object") return {};
  if (isNum(o.atom) && ids.has(o.atom)) return { of: { atom: o.atom } };
  if (isNum(o.molecule)) return { of: { molecule: o.molecule } };
  return {};
}

/** A compound's number in the PDF it is from, as it reads: none without both. */
function paperRead(v: unknown): Pick<Caption, "paper"> {
  const p = v as Partial<PaperNumber> | null | undefined;
  return p && typeof p.sha256 === "string" && /^[0-9a-f]{64}$/.test(p.sha256) && typeof p.label === "string" && typedAsNumber(p.label) ? { paper: { sha256: p.sha256, label: p.label } } : {};
}

/** Where words taken out of a PDF came from, as far as it reads: its SHA-256, and two places in it. */
function wordsFromOf(v: unknown): WordsFrom | null {
  const f = v as Partial<WordsFrom> | undefined;
  const place = (p: unknown) => {
    const q = p as { page?: unknown; at?: unknown } | undefined;
    return q && Number.isInteger(q.page) && Number.isInteger(q.at) && (q.page as number) >= 0 && (q.at as number) >= 0 ? { page: q.page as number, at: q.at as number } : null;
  };
  const from = place(f?.from);
  const to = place(f?.to);
  return f && typeof f.sha256 === "string" && /^[0-9a-f]{64}$/.test(f.sha256) && from && to ? { sha256: f.sha256, from, to } : null;
}

/**
 * The arrows, "+" signs and words drawn among the atoms `ids`: within half
 * a bond of the box round them, an arrow from end to end, words by their
 * middle - those over an arrow too, by where they stand, not for the arrow
 * (an arrow and its words are two things) - and words that belong to a
 * structure all of whose atoms are among them. What goes with a selection that is
 * copied, cut, deleted or moved.
 */
export function schemeAmong(drawn: Drawn, ids: Set<number>): { arrows: Arrow[]; pluses: Plus[]; captions: Caption[] } {
  // (the box round them, found once - not again for each point tried)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const a of drawn.atoms) {
    if (!ids.has(a.id)) continue;
    x0 = Math.min(x0, a.x);
    x1 = Math.max(x1, a.x);
    y0 = Math.min(y0, a.y);
    y1 = Math.max(y1, a.y);
  }
  if (x0 > x1) return { arrows: [], pluses: [], captions: [] };
  const reach = NOMINAL_BOND_LENGTH / 2;
  const within = (p: Pt) => p.x >= x0 - reach && p.x <= x1 + reach && p.y >= y0 - reach && p.y <= y1 + reach;
  // (its ends and the corners it turns at, all of them)
  const arrows = (drawn.arrows ?? []).filter((a) => arrowReach(a).every(within));
  // (and words that belong to a structure taken whole, however far - free words, and words over an arrow, only by where they are)
  const tied = new Set(tiedAmong({ model: drawn, captions: drawn.captions }, ids).map((c) => c.id));
  return {
    arrows,
    pluses: (drawn.pluses ?? []).filter(within),
    captions: (drawn.captions ?? []).filter((c) => tied.has(c.id) || (!c.of && within(c))),
  };
}


/**
 * Whether a copy holds what a picture draws - a structure, molecules in 3D,
 * or words, shapes, writing by hand, arrows, "+" signs and catalytic cycles alone (the
 * maintainer's docs/PRESENTING.md: a slide's content goes into pictures, so
 * that it pastes into slides software and word processors). Slides, PDFs,
 * texts' sheets and pictures on the page are not drawn in one.
 */
export function drawsPicture(p: Pick<Drawn, "atoms" | "molecules3d" | "captions" | "shapes" | "inks" | "arrows" | "pluses" | "relations" | "cycles">): boolean {
  return !!(p.atoms.length || p.molecules3d?.length || p.captions?.length || p.shapes?.length || p.inks?.length || p.arrows?.length || p.pluses?.length || p.relations?.length || p.cycles?.length);
}

/**
 * The form Meno's own record of a copy is written in (docs/FILE-IO.md, *Meno's own record*): 2 since its electron-pushing arrows are
 * relations. One written in an earlier form - by an earlier build, in a picture or an Office document - is brought to it as it is
 * read (lib/fileForms).
 */
const VERSION = currentForm(RECORD);

/**
 * What a copy puts on the clipboard: Meno's own record, which loses
 * nothing - labels, wedges' ends, a drawing in perspective, a reaction's
 * arrow and "+" signs - and a MOL file for other chemistry programs, as a
 * saved file has it; for a reaction, an RXN file too.
 */
export function clipItems(part: Drawn): ClipItem[] {
  // molecules in 3D alone: a molfile in 3D, as they are seen
  if (!part.atoms.length) {
    const ms = part.molecules3d ?? [];
    // (an arrow, words, a workflow's parts, pictures, PDFs, texts' sheets or slides, alone: Meno's record, which no other program reads)
    if (!ms.length) return holdsAnything(part) ? [{ flavor: "meno", text: recordText(part) }] : [];
    const placed = ms.length > 1;
    // (a skeleton - its hydrogens not there - written as one: its atoms' valences set, so that no reader adds any)
    // (each with the bonds the frame it shows has, and each ring bound to a metal through all its atoms as a file holds one - lib/chem/molWriter)
    // (in each one's own order, each mapped atom's number in the frame it shows in the mapping column: utils/mapNumbersWritten)
    // (superposed structures on each other, however large they are shown)
    const written = writtenTogether(ms).map((m) => {
      const seen = mapNumbersWritten(asSeen(m, m.turn, m.frame, placed), m, m.frame);
      const atoms = isSkeleton(m) ? seen.map((a) => ({ ...a, noImplicitH: true })) : seen;
      return withRingStars(atoms, bondsAt(m, m.frame), m.centres ?? []);
    });
    const offsets = written.map((_, i) => written.slice(0, i).reduce((n, w) => n + w.atoms.length, 0));
    return [
      { flavor: "meno", text: recordText(part) },
      {
        flavor: "mol",
        text: writeMolfile3d(
          written.flatMap((w) => w.atoms),
          written.flatMap((w, i) => w.bonds.map((b) => ({ ...b, a1: b.a1 + offsets[i], a2: b.a2 + offsets[i], ...(b.endpoints ? { endpoints: b.endpoints.map((e) => e + offsets[i]) } : {}) }))),
          { title: ms.length === 1 ? ms[0].name?.replace(/\.[^.]*$/, "") : undefined },
        ),
      },
    ];
  }
  return [
    { flavor: "meno", text: recordText(part) },
    // (its arrows between atoms written as data on their two atoms: lib/chem/linkSgroups)
    { flavor: "mol", text: writeMolfile(forFlatReaders(withLinkGroups(part, part.relations))) },
    ...(notOneReaction(part) ? [] : [{ flavor: "rxn" as const, text: reactionFileText(part) }]),
  ];
}

/**
 * Meno's own record of a structure, as text: what a picture of it carries
 * too. A reaction's arrows and pluses go with it, where it has them; a
 * reader that knows nothing of them reads the structures.
 */
export function recordText(given: Drawn): string {
  // (nothing of an atom map that did not go whole with it: utils/mapsCopied)
  const part = withoutMapsLeft(given);
  return JSON.stringify({
    format: RECORD,
    version: VERSION,
    ...(part.bondPt ? { bondPt: part.bondPt } : {}),
    ...(part.labelPt ? { labelPt: part.labelPt } : {}),
    // (each atom's number as shown, not: it is written again from the kind it shows - utils/drawnNumbers)
    atoms: part.atoms.map(numberTextOff),
    bonds: part.bonds,
    ...(part.relations?.length ? { relations: part.relations } : {}),
    ...(part.ringFills && Object.keys(part.ringFills).length ? { ringFills: part.ringFills } : {}),
    ...(part.aromaticRings && Object.keys(part.aromaticRings).length ? { aromaticRings: part.aromaticRings } : {}),
    ...(part.arrows?.length ? { arrows: part.arrows } : {}),
    ...(part.pluses?.length ? { pluses: part.pluses } : {}),
    ...(part.captions?.length ? { captions: part.captions, ...(part.numbersLeft ? { numbersLeft: part.numbersLeft } : {}) } : {}),
    ...(part.molecules3d?.length ? { molecules3d: part.molecules3d } : {}),
    ...(hasFlow(part) ? { flow: part.flow } : {}),
    ...(part.pictures?.length ? { pictures: part.pictures } : {}),
    ...(part.slides?.length ? { slides: part.slides, ...(part.apart ? { apart: part.apart } : {}) } : {}),
    ...(part.shapes?.length ? { shapes: part.shapes } : {}),
    ...(part.inks?.length ? { inks: part.inks } : {}),
    ...(part.cycles?.length ? { cycles: part.cycles } : {}),
    ...(part.structureMaps?.length ? { structureMaps: part.structureMaps.map(({ map }) => ({ map })) } : {}),
    // (PDFs as they lie, by their SHA-256 - not where they were read; texts' sheets with their words, each as large as it is laid)
    ...(part.pdfs?.length ? { pdfs: part.pdfs.map(({ id: _, reading: _r, ...p }) => p) } : {}),
    ...(part.sheets?.length ? { sheets: part.sheets.map((t) => ({ name: t.name, text: t.text, ...(t.markdown ? { markdown: true } : {}), at: t.at, ...(t.point != null ? { point: t.point } : {}), ...(t.icon ? { icon: true } : {}), ...levelRead(t) })) } : {}),
  });
}

/** Whether a copy carries any of a workflow's parts. */
export const hasFlow = (part: Pick<Drawn, "flow">) => !!(part.flow?.sets.length || part.flow?.steps.length);

/** The lists of a part whose entries are things on the page of their own: every one of them, but those said here to be of its atoms, of its workflow or of how it is written. */
const THINGS = { arrows: 0, pluses: 0, captions: 0, molecules3d: 0, pictures: 0, pdfs: 0, sheets: 0, slides: 0, shapes: 0, inks: 0, cycles: 0 } satisfies Record<
  Exclude<keyof Drawn, "atoms" | "bonds" | "relations" | "ringFills" | "aromaticRings" | "flow" | "bondPt" | "labelPt" | "leftOut" | "held" | "mapNumbers" | "structureMaps" | "mapsLeft" | "pdfNames" | "undrawn" | "column" | "apart" | "numbersLeft" | "starts">,
  0
>;

/** Whether a part holds anything at all: atoms, a workflow's parts, an orbital on no atom or bond, or any other thing, alone. */
export const holdsAnything = (part: Drawn): boolean => part.atoms.length > 0 || hasFlow(part) || freeOrbitals(part.relations ?? []).length > 0 || (Object.keys(THINGS) as (keyof typeof THINGS)[]).some((k) => (part[k]?.length ?? 0) > 0);

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Whether an entry of a list a record holds is an object, as each must be to be read at all - not null, a list, a number, a string or true or false. */
const isEntry = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v);
/** A colour as Meno keeps one: #rrggbb. */
export const isColour = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** The most corners an arrow is read with - its line, and each branch of it - and the most branches. */
const CORNERS_MOST = 64;
const BRANCHES_MOST = 32;

/** The corners of an arrow's line, or of a branch of it, as a file gives them: those that read. */
const cornersRead = (corners: unknown): ArrowCorner[] =>
  Array.isArray(corners) ? corners.filter((c) => c && isNum(c.along) && isNum(c.across)).slice(0, CORNERS_MOST).map((c) => ({ along: c.along, across: c.across })) : [];

/** An arrow's branches as a file gives them: those that leave its line somewhere along it and go to a point. */
const branchesRead = (branches: unknown): ArrowBranch[] =>
  (Array.isArray(branches) ? branches : [])
    .filter((b) => b && isNum(b.leaves) && b.leaves >= 0 && b.leaves <= 1 && cornersRead([b.to]).length > 0)
    .slice(0, BRANCHES_MOST)
    .map((b) => {
      const corners = cornersRead(b.corners);
      return { leaves: b.leaves, ...(corners.length ? { corners } : {}), to: cornersRead([b.to])[0] };
    });

/**
 * What an arrow sets for itself, as a file gives it: only the arrow's own
 * settings, each as Settings takes it - within the range Settings allows
 * (lib/chem/styleFields `acceptValue`); null where none reads. Taken as it
 * was, a setting of null, or a bare number, broke every picture of the
 * arrow and the canvas's, and a line far thinner than the least drew dashes
 * without end.
 */
function arrowLookOf(look: unknown): ArrowLook | null {
  if (typeof look !== "object" || look === null) return null;
  const out: Record<string, unknown> = {};
  for (const key of ARROW_SETTINGS) {
    const field = fieldOf(key);
    // (a length in bonds, within Settings' range for a bond of ACS 1996's 14.4 pt)
    const value = field ? acceptValue(field, (look as Record<string, unknown>)[key], 0) : undefined;
    if (value !== undefined) out[key] = value;
  }
  return Object.keys(out).length ? (out as ArrowLook) : null;
}

/** An arrow as it reads: its kind, heads, longer line, dashes, weight, corners, branches, colour and what it sets for itself kept only where each is one Meno knows. */
function withArrowForm(a: Arrow): Arrow {
  const { kind, heads, full, longer, dash, weight, corners, branches, color, look, atomMap, nearly, ...rest } = a;
  const own = arrowLookOf(look);
  // (its atom map read whole as one between structures is, or left out and said: chem/structureMaps)
  const map = atomMap == null ? null : readMap(atomMap);
  if (atomMap != null && !map) leftOut("arrowMap");
  const turns = cornersRead(corners);
  // (none on an arrow of a kind that has none: lib/chem/reactionArrow `branchable`)
  const more = branchable({ kind: ARROW_KINDS.includes(kind as never) ? kind : undefined, heads }) ? branchesRead(branches) : [];
  return {
    ...rest,
    ...(ARROW_KINDS.includes(kind as never) ? { kind } : {}),
    ...(heads === 2 ? { heads: 2 as const } : {}),
    ...(full === true ? { full: true as const } : {}),
    ...(ARROW_LONGER.includes(longer as never) ? { longer } : {}),
    ...(dash === true ? { dash: true as const } : {}),
    ...(weight && weight in WEIGHT_SHARE ? { weight } : {}),
    ...(turns.length ? { corners: turns } : {}),
    ...(more.length ? { branches: more } : {}),
    ...(isColour(color) ? { color } : {}),
    ...(own ? { look: own } : {}),
    ...(map ? { atomMap: map } : {}),
    ...nearlyKept(nearly),
  };
}

/** A print frame's paper as it was written - one of the papers Meno has (presenting/printFrames `PAPERS`), standing or on its side; or a journal's column of a width it can be - or none. */
export function readPaper(v: unknown): Paper | null {
  const p = v as { size?: unknown; landscape?: unknown; width?: unknown } | null | undefined;
  if (p && typeof p === "object" && p.size === undefined && isNum(p.width) && p.width >= COLUMN_LEAST && p.width <= COLUMN_MOST) return { width: p.width };
  if (!p || typeof p !== "object" || !(typeof p.size === "string" && Object.keys(PAPERS).includes(p.size))) return null;
  const size = p.size as PaperSize;
  return p.landscape === true ? { size, landscape: true } : { size };
}

/** What says of a text on the clipboard that it is a SMILES Meno wrote, beside a text that is a reagent's formula too (CO, NO): in Meno's own kind, so that it is gone with the next copy, whichever program's. */
const SMILES_FORMAT = "meno-smiles";

/** `smiles` said to be one, in Meno's own kind (`readMarkedSmiles`). */
export const markedSmiles = (smiles: string): ClipItem => ({ flavor: "meno", text: JSON.stringify({ format: SMILES_FORMAT, smiles }) });

/** The SMILES that Meno's own kind says the text beside it is (`markedSmiles`); null where it says none. */
export function readMarkedSmiles(own: string | undefined): string | null {
  if (!own?.includes(SMILES_FORMAT)) return null;
  try {
    const { format, smiles } = JSON.parse(own) as { format?: unknown; smiles?: unknown };
    return format === SMILES_FORMAT && typeof smiles === "string" ? smiles : null;
  } catch {
    return null;
  }
}

/** The structure in Meno's own record, or null if `text` is not one this version reads. */
export function readRecord(text: string): Drawn | null {
  const { value, left } = noting(() => readRecordNoting(text));
  return value && anyLeftOut(left) ? { ...value, leftOut: left } : value;
}

function readRecordNoting(text: string): Drawn | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  // (one written in an earlier form brought to the form this Meno writes, before anything of it is read: lib/fileForms)
  const current = inCurrentForm(parsed, RECORD);
  if ("problem" in current) return null;
  leftOut("earlier", current.unread ?? 0);
  // (and the values it carries of structures read otherwise now said to be so, and what an earlier form left unsaid of its centres'
  //  arrangements settled: utils/valuesReadAnew, utils/arrangementsSettled)
  const data = handsSettled(pairsSaid(electronsSaid(arrangementsSettled(valuesReadAnew(current.data, readDrawn).data, readDrawn)).data).data, readDrawn);
  const r = data as { pdfs?: unknown; sheets?: unknown; bondPt?: unknown; labelPt?: unknown; structureMaps?: unknown };
  // (the bond's printed length in the style it was copied in, where it says: a record without one pastes as it is)
  const bondPt = isNum(r.bondPt) && r.bondPt > 0 ? r.bondPt : undefined;
  const labelPt = isNum(r.labelPt) && r.labelPt > 0 ? r.labelPt : undefined;
  const given = readDrawn(data, bondPt ? pointFor(bondPt) : POINT);
  if (!given) return null;
  // (one of an earlier form: an arrow's atom map of another arrow's structures, as a paste left it, set right - chem/mapsOpened)
  // (and of one: its arrows as long as their words drew them - utils/arrowsOpened)
  const long = data.arrowsDrawnOut === true ? arrowsAsDrawn(given, { bondPt, labelPt }) : given;
  const drawn = data.mapsOfEarlierForm === true ? mapsOfOwnArrows(long) : long;
  // (a copy's PDFs and texts' sheets: a workspace's file keeps its own, apart)
  const pdfsAt = readPdfsAt(r.pdfs);
  const pdfs = pdfsAt.map(({ pdf }, i) => ({ ...pdf, id: i + 1 }));
  const sheetsAt: number[] = [];
  const sheets = readEach(r.sheets, (v) => {
    const t = v as { name?: unknown; text?: unknown; at?: { x?: unknown; y?: unknown }; point?: unknown; icon?: unknown; markdown?: unknown } | null;
    return typeof t?.name === "string" && typeof t.text === "string" && isNum(t.at?.x) && isNum(t.at?.y)
      ? { name: t.name.slice(0, 260), text: t.text, ...(t.markdown === true ? { markdown: true as const } : {}), at: { x: t.at.x, y: t.at.y }, ...(isNum(t.point) && t.point > 0 ? { point: t.point } : {}), ...(t.icon === true ? { icon: true as const } : {}), ...levelRead(t) }
      : null;
  }, "text", sheetsAt).map((t, i) => ({ id: i + 1, ...t }));
  // (what a slide's steps name of them, by the places of those that read)
  const slides = drawn.slides?.map((s) => slideReplaced(s, placedAgain({ pdf: pdfsAt.map((p) => p.at), text: sheetsAt })));
  // (its atom maps, an arrow's and those between structures: one of structures the record has not is a map of nothing it holds, left out and said)
  const held = new Set(drawn.atoms.map((a) => a.id));
  const whole = (map: ArrowAtomMap) => [...mapAtoms(map)].every((id) => held.has(id));
  const read = readStructureMaps(r.structureMaps);
  const between = read.maps.filter((m) => whole(m.map));
  leftOut("structureMap", read.left + read.maps.length - between.length);
  const arrows = drawn.arrows?.map((a) => {
    if (!a.atomMap || whole(a.atomMap)) return a;
    leftOut("arrowMap");
    const { atomMap: _map, ...rest } = a;
    return rest;
  });
  return { ...drawn, ...(slides ? { slides } : {}), ...(arrows ? { arrows } : {}), ...(between.length ? { structureMaps: between } : {}), ...(bondPt ? { bondPt } : {}), ...(labelPt ? { labelPt } : {}), ...(pdfs.length ? { pdfs } : {}), ...(sheets.length ? { sheets } : {}) };
}

/**
 * Of a record's molecules in 3D and pictures, the places in its lists of
 * those that read, in order (as `readDrawn` reads them): what a workspace's
 * set members, saved by place, are matched by (utils/workspace).
 */
export function placesRead(data: unknown): { molecules3d: number[]; pictures: number[] } {
  const r = data as { molecules3d?: unknown; pictures?: unknown } | null;
  const places = (list: unknown, reads: (v: unknown) => unknown) => (Array.isArray(list) ? list.flatMap((v, i) => (reads(v) ? [i] : [])) : []);
  // (read again only to be placed: what they leave out is said where they are read for the page)
  return noting(() => ({ molecules3d: places(r?.molecules3d, readCarried3D), pictures: places(r?.pictures, readPicture) })).value;
}

/** A list as `readEach` reads it, each item on the level it says (lib/doc/level), where that reads. */
function readOnLevels<T extends object>(list: unknown, read: (v: unknown) => (T & Levelled) | null | undefined, kind: Parameters<typeof readEach>[2], at?: number[]): T[] {
  return readEach<T>(list, (v) => {
    const r = read(v);
    if (!r) return r;
    const { level: _raw, ...rest } = r;
    return { ...rest, ...levelRead(v) } as T;
  }, kind, at);
}

/**
 * What is drawn, as Meno's own record and workspace file hold it: atoms and
 * bonds, arrows, pluses and molecules in 3D. Null where the atoms or bonds
 * do not read; what else does not read is left out. `pointPx`, the page's
 * units to the point in the style it was drawn in: what a shape saved before
 * shapes had a corner radius of their own is read by.
 */
export function readDrawn(data: unknown, pointPx = POINT): Drawn | null {
  const r = data as {
    atoms?: unknown;
    bonds?: unknown;
    relations?: unknown;
    ringFills?: unknown;
    aromaticRings?: unknown;
    arrows?: unknown;
    pluses?: unknown;
    captions?: unknown;
    molecules3d?: unknown;
    flow?: unknown;
    pictures?: unknown;
    slides?: unknown;
    apart?: unknown;
    numbersLeft?: unknown;
    shapes?: unknown;
    inks?: unknown;
    cycles?: unknown;
  };
  if (!r || !Array.isArray(r.atoms) || !Array.isArray(r.bonds)) return null;
  const atoms = r.atoms as Partial<Atom>[];
  const bonds = r.bonds as Partial<Bond>[];
  // (an atom or a bond that is no object - null, a number - reads no more than one whose fields do not)
  if (!atoms.every((a) => isEntry(a) && isNum(a.id) && isNum(a.x) && isNum(a.y) && typeof a.el === "string")) return null;
  const ids = new Set(atoms.map((a) => a.id));
  if (!bonds.every((b) => isEntry(b) && isNum(b.id) && ids.has(b.a) && ids.has(b.b) && [1, 2, 3].includes(b.order as number))) {
    return null;
  }
  // (each kind's places in the file's list, of those that read: what a slide's steps name them by)
  const at = { arrow: [], plus: [], shape: [], caption: [], molecule: [], cycle: [], picture: [], relation: [], ink: [] } as Record<Exclude<ThingKind, "pdf" | "text">, number[]>;
  // (arrows and pluses that do not read are left out, not the structure)
  const arrows = readOnLevels(r.arrows, (v) => {
    const a = v as Partial<Arrow>;
    return isEntry(a) && isNum(a.id) && isNum(a.x) && isNum(a.y) && isNum(a.angle) && isNum(a.length) ? withArrowForm(a as Arrow) : null;
  }, "arrow", at.arrow);
  const pluses = readOnLevels(r.pluses, (v) => {
    const p = v as Partial<Plus>;
    return isEntry(p) && isNum(p.id) && isNum(p.x) && isNum(p.y) ? (p as Plus) : null;
  }, "plus", at.plus);
  // (words over an arrow that is not there are over none)
  const arrowIds = new Set(arrows.map((a) => a.id));
  // (brackets round atoms that are not all there: where they are, round none)
  const shapes = readOnLevels(r.shapes, (x) => readShape(x, pointPx), "shape", at.shape).map((s) => aroundRenumbered(s, (id) => (ids.has(id) ? id : undefined)));
  // (words written in a shape before 2026-10-19 - a shape is a shape now - words on the page as they were: where, as wide and as large, beside it)
  const captions = readOnLevels(r.captions, (v): Caption | null => {
    const c = v as Partial<Caption>;
    if (!isEntry(c) || !isNum(c.id) || !isNum(c.x) || !isNum(c.y) || typeof c.text !== "string") return null;
    // (words without a letter are none - but a table's cells, none of them written in yet)
    if (!c.text.trim() && !gridRead(c.grid)) return null;
    const from = wordsFromOf(c.from);
    // (words over an arrow not there are over none - and so said)
    if (c.arrow != null && !(isNum(c.arrow) && arrowIds.has(c.arrow))) leftOut("captionArrow");
    const over = isNum(c.arrow) && arrowIds.has(c.arrow);
    const tie = !over && c.of != null ? ofRead(c.of, ids) : null;
    return (
      {
        id: c.id,
        x: c.x,
        y: c.y,
        text: c.text,
        ...(over ? { arrow: c.arrow } : tie ? tie : branchRead(c.branch)),
        // (a compound's number: only of words that belong to a drawing's structure)
        ...(c.number === true && tie?.of && "atom" in tie.of ? { number: true as const, ...paperRead(c.paper) } : {}),
        ...(isNum(c.width) && c.width > 0 ? { width: c.width } : {}),
        ...(c.align === "left" || c.align === "right" || c.align === "justify" ? { align: c.align } : {}),
        ...(from ? { from } : {}),
        // (its own size, within reason; its letters' marks where they read, inside its text - colours only as colours)
        ...(isNum(c.size) && c.size >= WORDS_SIZE_READ[0] && c.size <= WORDS_SIZE_READ[1] ? { size: c.size } : {}),
        // (its own typeface, where it is a typeface's name; its own line spacing, within reason)
        ...(typeof c.font === "string" && isTypefaceName(c.font) ? { font: c.font } : {}),
        ...(isNum(c.lines) && c.lines !== 1 && c.lines >= WORDS_SPACING_RANGE[0] && c.lines <= WORDS_SPACING_RANGE[1] ? { lines: c.lines } : {}),
        ...(() => {
          const marks = marksRead(c.marks, c.text, (id) => ids.has(id));
          return marks.length ? { marks } : {};
        })(),
        // (a table: words with a grid, over no arrow - lib/chem/tableWords)
        ...(() => {
          const grid = over ? null : gridRead(c.grid);
          return grid ? { grid } : {};
        })(),
        // (as they stand since their arrow was taken from them: ./wordsStand)
        ...(c.grid ? {} : standsRead(c.stands, c.text)),
        ...nearlyKept(c.nearly),
      }
    );
  }, "caption", at.caption);
  // (and the superpositions among them, each whole or none: utils/superposedRead)
  const molecules3d = superpositionsRead(r.molecules3d, readOnLevels(r.molecules3d, readCarried3D, "molecule3d", at.molecule));
  // (the words of a cycle's arrow not there are free)
  const cycles = readOnLevels(r.cycles, readCycle, "cycle", at.cycle);
  for (const [i, c] of captions.entries()) {
    if (c.branch && !cycles.some((cy) => cy.id === c.branch!.cycle && cy.branches?.some((b) => sameBranch(b, c.branch!)))) {
      const { branch: _b, ...free } = c;
      captions[i] = free;
    }
  }
  // (words that belong to a molecule in 3D - by its place among those it carries - not there are free)
  for (const [i, c] of captions.entries()) {
    if (c.of && "molecule" in c.of && !(Number.isInteger(c.of.molecule) && c.of.molecule >= 0 && c.of.molecule < molecules3d.length)) {
      const { of: _of, number: _number, ...free } = c;
      captions[i] = free;
    }
  }
  // (a workflow's parts, read as a workspace's are: a copy of a step has not run, and carries the runs it copies - workflow/run `runsCarried`)
  const read = r.flow ? readWorkflow(r.flow) : undefined;
  const flow = read ? { ...read, sets: read.sets.map(({ handed: _h, proposed: _p, ...b }) => b), steps: read.steps.map(({ ran: _r, running: _g, handed: _h, proposed: _p, ...s }) => s) } : undefined;
  const pictures = readOnLevels(r.pictures, readPicture, "picture", at.picture);
  const inks = readOnLevels(r.inks, readInk, "ink", at.ink);
  // (a mark put by hand where it reads as a place, else where the drawing puts it)
  const markAt = (p: unknown) => {
    const q = p as { x?: unknown; y?: unknown } | undefined;
    return q && isNum(q.x) && isNum(q.y) && Math.hypot(q.x, q.y) < MARK_REACH ? { x: q.x, y: q.y } : undefined;
  };
  const withMarks = <T extends { chargeAt?: unknown; stereoAt?: unknown; stereoShown?: unknown }>(x: T, keys: readonly ("chargeAt" | "stereoAt")[]): T => {
    const out = { ...x };
    for (const k of keys) {
      const at = markAt(x[k]);
      if (at) out[k] = at;
      else delete out[k];
    }
    // (its R or S - E or Z - shown: only where it says so plainly)
    if (x.stereoShown !== true) delete out.stereoShown;
    return out;
  };
  const bondIds = new Set(bonds.map((b) => b.id));
  // (relations - electron-pushing arrows - that read, their ends on atoms and bonds it has: lib/chem/relation)
  const page = refPageOf({ atoms: atoms as Atom[], bonds: bonds as Bond[] });
  const relations = readEach(r.relations, (v) => {
    const read = relationRead(v);
    return read && relationAtoms(read, page) ? read : null;
  }, "push", at.relation);
  const apart = apartOf(r.apart);
  const numbersLeft = numbersLeftOf(r.numbersLeft);
  // (slides where their place and size read, in their order; a print frame with its paper, where that reads as one - its size
  //  the paper's, as it was written; and a slide's steps, on the things that read - those on a PDF or a text by its place in the
  //  file's list yet, which is read apart)
  const slides = readEach(r.slides, (v): SlideCarried | null => {
    const s = v as Partial<Slide> | null;
    if (!(isNum(s?.id) && isNum(s.x) && isNum(s.y) && isNum(s.w) && isNum(s.h) && s.w > 0 && s.h > 0)) return null;
    const paper = readPaper(s.paper);
    const place = { id: s.id, x: s.x, y: s.y, w: s.w, h: s.h };
    if (paper) return { ...place, paper };
    return slideReplaced({ ...place, ...(s.around === true ? { around: true as const } : {}), ...slideStepsRead(s, ids), ...(typeof s.notes === "string" && s.notes ? { notes: s.notes } : {}) }, placedAgain(at));
  }, "slide");
  // (colours only as colours: what is not one is left out - it would go into a picture's markup)
  const withColours = <T extends { color?: unknown; highlight?: unknown }>(x: T): T => {
    const out = { ...x };
    for (const k of ["color", "highlight"] as const) if (!isColour(x[k])) delete out[k];
    return out;
  };
  // (an atom's label bold, only where it reads as such: docs/EDITOR-2D.md, *Label weight*)
  const withWeight = <T extends { weight?: unknown }>(x: T): T => {
    const out = { ...x };
    if (x.weight !== "bold") delete out.weight;
    return out;
  };
  // (where it was read from a figure, and what was unsure of it then, only where they read as such)
  const withRead = <T extends { seen?: unknown; unsure?: unknown; nearly?: unknown }>(x: T): T => {
    const { nearly, ...given } = x;
    const out = { ...given, ...nearlyKept(nearly) } as T;
    const s = x.seen as Partial<FigureSpot> | undefined;
    if (!s || typeof s.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(s.sha256) || (s.page !== undefined && (!Number.isInteger(s.page) || (s.page as number) < 0)) || !isNum(s.x) || !isNum(s.y) || !isNum(s.bond) || s.bond <= 0) delete out.seen;
    // (said to be checked only where it was: utils/figureNotes)
    else if ("checked" in s && s.checked !== true) {
      const { checked: _not, ...kept } = s;
      out.seen = kept;
    }
    const u = x.unsure as Partial<Unsure> | undefined;
    if (!u || !Array.isArray(u.said) || !u.said.length || u.said.length > 8 || !u.said.every((t) => typeof t === "string" && t.length <= 400) || typeof u.as !== "string" || u.as.length > 4000) delete out.unsure;
    // (the others that could carry its H, by id: only where they read as such)
    else if ("or" in u && !(Array.isArray(u.or) && u.or.length && u.or.every((id) => Number.isInteger(id)))) {
      const { or: _not, ...kept } = u as Unsure;
      out.unsure = kept;
    }
    return out;
  };
  // (of a stack of drawings, its stack and record where they read - and only what of them does: utils/stacks)
  const withStack = <T extends { stack?: unknown }>(x: T): T => {
    const out = { ...x };
    const t = x.stack as Partial<Record<keyof AtomStack, unknown>> | undefined;
    if (!t || !Number.isInteger(t.id) || (t.id as number) < 1 || !Number.isInteger(t.record) || (t.record as number) < 0) delete out.stack;
    else
      out.stack = {
        id: t.id,
        record: t.record,
        ...(typeof t.title === "string" && t.title.trim() ? { title: t.title.slice(0, TITLE_MOST) } : {}),
        ...(t.spread === true ? { spread: true } : {}),
        ...(t.shown === true ? { shown: true } : {}),
      };
    return out;
  };
  // (the side its label runs to, where it reads as one: docs/EDITOR-2D.md, *Labels*)
  const withSide = <T extends { labelSide?: unknown }>(x: T): T => {
    const out = { ...x };
    if (!LABEL_SIDES.includes(x.labelSide as LabelSide)) delete out.labelSide;
    return out;
  };
  // (the level of the page its structure lies on: utils/pageOrder)
  const withLevel = <T extends { level?: unknown }>(x: T): T => {
    const { level: _raw, ...rest } = x;
    return { ...rest, ...levelRead(x) } as T;
  };
  // (the kind of atom number it shows, where it reads as one; what it shows is written again from it, never read: utils/drawnNumbers)
  const withNumber = <T extends { numberShown?: unknown; numberText?: unknown }>(x: T): T => {
    const { numberText: _t, ...out } = x;
    if (!isNumberKind(x.numberShown)) delete (out as { numberShown?: unknown }).numberShown;
    return out as T;
  };
  // (how large its structure is shown, where it reads as such: docs/WORKSPACE.md, *Magnified display*)
  const withMagnified = <T extends { magnified?: unknown }>(x: T): T => {
    const out = { ...x };
    if (!isNum(x.magnified) || magnificationWithin(x.magnified) === 1) delete out.magnified;
    else out.magnified = magnificationWithin(x.magnified);
    return out;
  };
  // (the bonds each passes behind where they cross, those of them Clean-up laid, and those it crosses with no gap: ids of the record's own bonds
  //  only, each once - chem/crossings, which then keeps it one way)
  const withCrossingsRead = <T extends { id?: unknown; behind?: unknown; behindLaid?: unknown; noGap?: unknown }>(x: T): T => {
    const out = { ...x };
    for (const key of ["behind", "behindLaid", "noGap"] as const) {
      const list = x[key];
      const said = Array.isArray(list) ? [...new Set(list.filter((id): id is number => Number.isInteger(id) && bondIds.has(id as number) && id !== x.id))] : [];
      if (said.length) out[key] = said;
      else delete out[key];
    }
    return out;
  };
  // (the configuration each kept, read where it is whole and of atoms here - configuration/kept; else none, read again on the next change)
  const withCentreKept = <T extends { config?: unknown }>(x: T): T => {
    const k = keptCentreRead(x.config, ids as ReadonlySet<number>);
    const { config: _c, ...rest } = x;
    return (k ? { ...rest, config: k } : rest) as T;
  };
  const withBondKept = <T extends { config?: unknown }>(x: T): T => {
    const k = keptBondRead(x.config, ids as ReadonlySet<number>);
    const { config: _c, ...rest } = x;
    return (k ? { ...rest, config: k } : rest) as T;
  };
  // (a ring's fill where its key and its colour read)
  const byRing = (v: unknown) => Object.entries(v && typeof v === "object" ? (v as Record<string, unknown>) : {}).filter(([key]) => ringKeyReads(key, ids));
  const ringFills = Object.fromEntries(byRing(r.ringFills).filter(([, color]) => isColour(color))) as Record<string, string>;
  // (and which rings have a circle, those said to: a workspace's file says of others that they have none)
  const aromaticRings = circlesOn(Object.fromEntries(byRing(r.aromaticRings).filter(([, on]) => on === true)) as Record<string, boolean>);
  // (what a file of an earlier form leaves unsaid of the groups its labels hold, settled as it is read: chem/groupsSince)
  return groupsSettled({
    // (a flat drawing kept for *Draw flat* to give back, where each part of it is whole: utils/flatMemory)
    atoms: atoms.map((a) => flatKeptRead(withNumber(withSide(withCentreKept(withLevel(withMagnified(withStack(withRead(withWeight(withColours(withMarks({ r: 0.9, ...a }, ["chargeAt", "stereoAt"])))))))))), "atom") as Atom),
    bonds: crossingsHeld({ atoms: [], bonds: bonds.map((b) => flatKeptRead(withBondKept(withCrossingsRead(withRead(withColours(withMarks(b, ["stereoAt"]))))), "bond")) as Bond[] }).bonds,
    ...(relations.length ? { relations } : {}),
    ...(Object.keys(ringFills).length ? { ringFills } : {}),
    ...(Object.keys(aromaticRings).length ? { aromaticRings } : {}),
    ...(arrows.length ? { arrows } : {}),
    ...(pluses.length ? { pluses } : {}),
    ...(captions.length ? { captions, ...(numbersLeft ? { numbersLeft } : {}) } : {}),
    ...(molecules3d.length ? { molecules3d } : {}),
    ...(flow ? { flow } : {}),
    ...(pictures.length ? { pictures } : {}),
    ...(slides.length ? { slides, ...(apart ? { apart } : {}) } : {}),
    ...(shapes.length ? { shapes } : {}),
    ...(cycles.length ? { cycles } : {}),
    ...(inks.length ? { inks } : {}),
  }, () => leftOut("earlier"));
}

/** A piece of writing as a copy or a workspace carries it, where it reads: its pen, width and colour, and the strokes whose points read - three numbers to a point. */
function readInk(raw: unknown): Ink | null {
  const id = (raw as { id?: unknown } | null)?.id;
  const piece = isNum(id) ? readInkPiece(raw) : null;
  return piece && isNum(id) ? { id, ...piece, ...nearlyKept((raw as { nearly?: unknown }).nearly) } : null;
}

const COLOUR = /^#[0-9a-f]{6}$/i;
/** The longest a record's title is kept, in characters. */
const TITLE_MOST = 400;

/** A shape as a copy or a workspace carries it, where it reads: its kind and where it lies, its tail, and its look - what does not read left as a shape has it unsaid. */
/** A catalytic cycle read from a record: its middle, radius, way and arrows coming in and going out - those that do not read left out; none, where its place does not read. */
function readCycle(raw: unknown): Cycle | null {
  const c = raw as Partial<Record<keyof Cycle, unknown>> | null;
  if (!c || !isNum(c.id) || !isNum(c.x) || !isNum(c.y) || !isNum(c.r) || !(c.r > 0)) return null;
  const branches = (Array.isArray(c.branches) ? (c.branches as Partial<CycleBranch>[]) : []).filter((b): b is CycleBranch => isEntry(b) && isNum(b.at) && (b.way === "in" || b.way === "out")).filter((b, i, all) => all.findIndex((x) => sameBranch(x, b)) === i);
  return {
    id: c.id,
    x: c.x,
    y: c.y,
    r: c.r,
    ...(c.ccw === true ? { ccw: true as const } : {}),
    ...(branches.length ? { branches: branches.map((b) => ({ at: b.at, way: b.way })) } : {}),
    ...(typeof c.color === "string" && /^#[0-9a-f]{6}$/i.test(c.color) ? { color: c.color } : {}),
    ...(isNum(c.gap) && c.gap >= 0 ? { gap: c.gap } : {}),
    ...(isEntry(c.ends) && Object.values(c.ends as object).every(isNum) ? { ends: { ...(c.ends as Record<string, number>) } } : {}),
  };
}

/** The widest a shape's line reads as, in points. */
const WIDTH_MOST_PT = 72;
/** The longest word that reads at brackets, in letters. */
const WORD_MOST = 200;

/**
 * A shape as saved - one saved before 2026-10-19 as a rounded rectangle, or
 * as a callout, a rectangle with its corners as they were drawn (`pointPx`,
 * the page's units to the point it was drawn at), a callout's tail let go.
 */
function readShape(raw: unknown, pointPx: number): Shape | null {
  const s = raw as Partial<Record<keyof Shape, unknown>> | null;
  const was = s?.kind === "rounded" || s?.kind === "callout";
  const kind = (was ? "rect" : s?.kind) as ShapeKind;
  if (!s || !isNum(s.id) || !SHAPE_KINDS.includes(kind) || !isNum(s.x0) || !isNum(s.y0) || !isNum(s.x1) || !isNum(s.y1)) return null;
  if (isBox(kind) ? !(s.x1 > s.x0 && s.y1 > s.y0) : s.x0 === s.x1 && s.y0 === s.y1) return null;
  const radius = was ? roundedBeforePt(s.x1 - s.x0, s.y1 - s.y0, pointPx) : kind === "rect" && isNum(s.radius) && s.radius > 0 ? s.radius : 0;
  return {
    id: s.id,
    kind,
    x0: s.x0,
    y0: s.y0,
    x1: s.x1,
    y1: s.y1,
    ...(radius > 0 ? { radius } : {}),
    ...(() => {
      // (its line's own width, in points - or, saved before 2026-10-19, its weight: thin 0.6, thick 2, regular as the bonds')
      const old = (s as { weight?: unknown }).weight;
      const width = isNum(s.width) && s.width > 0 && s.width <= WIDTH_MOST_PT ? s.width : old === "thin" ? 0.6 : old === "thick" ? 2 : null;
      return width ? { width } : {};
    })(),
    ...(s.dash === true ? { dash: true as const } : {}),
    ...(typeof s.stroke === "string" && (s.stroke === "none" || COLOUR.test(s.stroke)) ? { stroke: s.stroke.toLowerCase() } : {}),
    ...(typeof s.fill === "string" && COLOUR.test(s.fill) && isFilled(kind) ? { fill: s.fill.toLowerCase() } : {}),
    // (brackets: round ones, the word at their upper right, the atoms they are round)
    ...(kind === "brackets"
      ? {
          ...(s.round === true ? { round: true as const } : {}),
          ...(typeof s.word === "string" ? { word: s.word.trim().slice(0, WORD_MOST) } : {}),
          ...(Array.isArray(s.around) && s.around.length && s.around.every(isNum) ? { around: [...new Set(s.around as number[])] } : {}),
        }
      : {}),
    ...nearlyKept(s.nearly),
  };
}

/** Marks on a caption's letters as they read: within its `text`, each saying what it sets - bold, italics, a colour, raised or lowered, a typeface of their own - apart and in order. */
function marksRead(v: unknown, text: string, there: (atom: number) => boolean): WordsMark[] {
  if (!Array.isArray(v)) return [];
  const read = (v as Partial<WordsMark>[]).flatMap((m): WordsMark[] => {
    if (!m || !Number.isInteger(m.from) || !Number.isInteger(m.to) || m.from! < 0 || m.to! > text.length || m.from! >= m.to!) return [];
    const style = {
      ...(m.bold === true ? { bold: true as const } : {}),
      ...(m.italic === true ? { italic: true as const } : {}),
      ...(isColour(m.color) ? { color: m.color } : {}),
      ...(m.script === "sup" || m.script === "sub" ? { script: m.script } : {}),
      ...(typeof m.font === "string" && isTypefaceName(m.font) ? { font: m.font } : {}),
      ...(isNum(m.of) ? { of: m.of, ...(m.shows === "suffix" ? { shows: m.shows } : {}) } : {}),
      // (what letters not tied read as, likewise)
      ...(m.maybe === "lost" || m.maybe === "words" || isNum(m.maybe) ? { maybe: m.maybe } : {}),
    };
    return Object.keys(style).length ? [{ from: m.from!, to: m.to!, ...style }] : [];
  });
  // (tied to a compound that is there: else words as they read)
  return marksOf(namedBy(text, stylesOf(text.length, read), (id) => (there(id) ? id : undefined)));
}

/** The numbers in a copy's words tied to compounds it does not carry, and the page they are on (`Drawn.numbersLeft`), as far as it reads. */
function numbersLeftOf(v: unknown): Drawn["numbersLeft"] | null {
  const n = v as { page?: unknown; of?: unknown } | null | undefined;
  if (!n || typeof n.page !== "string" || !Array.isArray(n.of)) return null;
  const of = (n.of as (Partial<NumberLeft> | null)[]).flatMap((m): NumberLeft[] =>
    m && [m.caption, m.from, m.to, m.of].every(Number.isInteger) && m.from! >= 0 && m.from! < m.to!
      ? [{ caption: m.caption!, from: m.from!, to: m.to!, of: m.of!, ...(m.suffix === true ? { suffix: true as const } : {}) }]
      : [],
  );
  return of.length ? { page: n.page, of } : null;
}

/** Which taking of a page's slides a copy is, where their steps show things it does not carry (`Drawn.apart`), as far as it reads. */
function apartOf(v: unknown): Drawn["apart"] | null {
  const a = v as { taken?: unknown; page?: unknown; slides?: unknown } | null | undefined;
  if (!a || typeof a.taken !== "string" || typeof a.page !== "string" || !Array.isArray(a.slides)) return null;
  const slides = a.slides.flatMap((x) => {
    const s = x as { slide?: unknown; steps?: unknown } | null;
    return Number.isInteger(s?.slide) && Number.isInteger(s?.steps) && (s!.steps as number) > 0 ? [{ slide: s!.slide as number, steps: s!.steps as number }] : [];
  });
  return slides.length ? { taken: a.taken, page: a.page, slides } : null;
}

/** A picture as a record or a workspace carries it, as far as it reads: what it is known by, what it is, its size in pixels, where it lies, how large and how turned. */
export function readPicture(v: unknown): PictureItem | null {
  const p = v as Partial<PictureItem> | null;
  if (!p || !isNum(p.id) || typeof p.name !== "string" || typeof p.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(p.sha256)) return null;
  if (!p.media || !PICTURE_MEDIA.includes(p.media as PictureMedia)) return null;
  if (!Array.isArray(p.px) || p.px.length !== 2 || !p.px.every((n) => isNum(n) && n > 0)) return null;
  if (!isNum(p.x) || !isNum(p.y) || !isNum(p.w) || !isNum(p.h) || p.w <= 0 || p.h <= 0) return null;
  const from = pictureFromOf(p.from);
  const entry = entryMarkOf(p.entry);
  return {
    id: p.id,
    name: p.name.slice(0, 260),
    sha256: p.sha256,
    media: p.media,
    px: [p.px[0], p.px[1]],
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
    ...(isNum(p.turn) && p.turn ? { turn: p.turn } : {}),
    ...(from ? { from } : {}),
    ...(entry ? { entry } : {}),
    // (a film on a transparent background: where its alpha lies, and its film with transparency)
    ...(p.media === "video/mp4" && isMatte(p.matte) ? { matte: p.matte } : {}),
    ...(p.media === "video/mp4" && typeof p.forSlides === "string" && /^[0-9a-f]{64}$/.test(p.forSlides) ? { forSlides: p.forSlides } : {}),
  };
}

/** Where a picture was cut out of a PDF, as far as it reads: its SHA-256, a page, and a box on it. */
function pictureFromOf(v: unknown): PictureItem["from"] | null {
  const f = v as { sha256?: unknown; page?: unknown; box?: unknown } | null | undefined;
  if (!f || typeof f.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(f.sha256) || !Number.isInteger(f.page) || (f.page as number) < 0) return null;
  if (!Array.isArray(f.box) || f.box.length !== 4 || !f.box.every(isNum)) return null;
  const [x0, y0, x1, y1] = f.box as number[];
  return x1 > x0 && y1 > y0 ? { sha256: f.sha256, page: f.page as number, box: [x0, y0, x1, y1] } : null;
}

/** How a molecule was made, as a file carries it: rows of text, each read as data; otherwise none. */
function howMade(v: unknown): Carried3D["made"] {
  const how = (v as { how?: unknown } | null | undefined)?.how;
  const method = (v as { method?: unknown } | null | undefined)?.method;
  const rows = (Array.isArray(how) ? how : [])
    .slice(0, 20)
    .filter((r): r is { label: string; text: string } => typeof r?.label === "string" && typeof r?.text === "string")
    .map((r) => ({ label: r.label.slice(0, 80), text: r.text.slice(0, 300) }));
  const energies = (v as { energies?: unknown } | null | undefined)?.energies;
  const said = {
    ...(typeof method === "string" && method ? { method: method.slice(0, 300) } : {}),
    ...(typeof energies === "string" && energies ? { energies: energies.slice(0, 80) } : {}),
  };
  return rows.length || Object.keys(said).length ? { ...said, how: rows } : undefined;
}

/**
 * The lowest a set's energies are told from (utils/lowest), as a file
 * carries it: its energy, its number, and what worked it out. A number
 * alone, as an *Energy window* of an earlier file left it, is that energy,
 * of what worked the set's own out. None where it does not read.
 */
function zeroRead(v: unknown, of: Parameters<typeof energiesFrom>[0]): Pick<Carried3D, "zero"> {
  if (!of.energies?.some(Number.isFinite)) return {};
  if (isNum(v)) return { zero: { energy: v, by: energiesFrom(of) } };
  const z = v as { energy?: unknown; number?: unknown; by?: unknown } | null | undefined;
  if (!z || !isNum(z.energy) || typeof z.by !== "string") return {};
  return { zero: { energy: z.energy, ...(Number.isInteger(z.number) && (z.number as number) > 0 ? { number: z.number as number } : {}), by: z.by } };
}

/** How many rows of what a text said of a molecule a file is read for, and how long each may be: as a calculation's notes of what was not read (lib/calc/output `readCalc`). */
const SAID_MOST = 100;
const SAID_TEXT_MOST = 500;

/** What ends a label or a text of what a text said of a molecule cut at `SAID_TEXT_MOST`. */
export const SAID_CUT = `\u2026 [cut at ${SAID_TEXT_MOST}]`;

/**
 * What the text a molecule was read from said of it, as a file carries it:
 * each row read as data - its label or text cut at `SAID_TEXT_MOST`, which
 * it ends by saying (`SAID_CUT`), and counted; one that does not read, or
 * past the first `SAID_MOST`, left out, and said.
 */
function saidOf(v: unknown): Carried3D["said"] {
  // (one cut as an earlier file was read, saved since with its mark: as it is - never cut again, nor counted again)
  const over = (t: string) => (t.endsWith(SAID_CUT) ? t.length - SAID_CUT.length : t.length) > SAID_TEXT_MOST;
  const cut = (t: string) => (over(t) ? t.slice(0, SAID_TEXT_MOST) + SAID_CUT : t);
  const rows = readEach(Array.isArray(v) ? v.slice(0, SAID_MOST) : v, (r) => {
    const row = r as { label?: unknown; text?: unknown } | null;
    if (typeof row?.label !== "string" || typeof row.text !== "string") return null;
    if (over(row.label) || over(row.text)) leftOut("saidCut");
    return { label: cut(row.label), text: cut(row.text) };
  }, "said");
  if (Array.isArray(v) && v.length > SAID_MOST) leftOut("said", v.length - SAID_MOST);
  return rows.length ? rows : undefined;
}

/** A molecule's open list as a file carries it; otherwise none. */
function listOf(v: unknown): CarriedList | undefined {
  const l = v as Partial<Record<keyof CarriedList, unknown>> | null | undefined;
  if (!l || typeof l.id !== "string" || !(l.row === null || (Number.isInteger(l.row) && (l.row as number) >= 0))) return undefined;
  return { id: l.id, row: l.row as number | null, ...(isNum(l.iso) && l.iso > 0 ? { iso: l.iso } : {}) };
}

/** A molecule's stack, where it reads as one: its id, and whether it is laid out as a grid (utils/stacks). */
function stackOf(given: unknown): Carried3D["stack"] | undefined {
  const s = given as { id?: unknown; spread?: unknown } | undefined;
  if (!s || !Number.isInteger(s.id) || (s.id as number) < 1) return undefined;
  return { id: s.id as number, ...(s.spread === true ? { spread: true as const } : {}) };
}

/**
 * A molecule's entries as its record gives them (`Molecule3D.entryFrames`,
 * `noEntryWhy`), of `frames` frames after its first: none said, every frame
 * one. Given, each one it has, in order, once - or none, with why where it
 * was said - each by its place among the geometries kept (`keep`). Given
 * but not readable so, none is one, "which are could not be read": what
 * counts as an entry is never widened.
 */
function entriesRead(entryFrames: unknown, why: unknown, keep: readonly boolean[]): Pick<Molecule3D, "entryFrames" | "noEntryWhy"> {
  if (entryFrames === undefined) return {};
  const reads = Array.isArray(entryFrames) && entryFrames.every((f, k, all) => Number.isInteger(f) && f >= 0 && f < keep.length && (k === 0 || f > all[k - 1]));
  if (!reads) return { entryFrames: [], noEntryWhy: "unread" };
  // (each by its place among the geometries kept - one left out, the entry with it: none, where none is left, is said)
  const at = new Map<number, number>();
  keep.forEach((k, i) => k && at.set(i, at.size));
  const kept = (entryFrames as number[]).flatMap((f) => (at.has(f) ? [at.get(f)!] : []));
  if (entryFrames.length && !kept.length) return { entryFrames: [], noEntryWhy: "unread" };
  const said = !kept.length && UNMARKED.includes(why as Unmarked) ? { noEntryWhy: why as Unmarked } : {};
  return { entryFrames: kept, ...said };
}

/**
 * A molecule's calculation as a file carries it, its results of frames
 * made those of the frames kept (`keep`, by geometry - the first, then each
 * frame): a value of each frame left out taken out with it, and a row of a
 * list on one no longer on any - never on the frame after it.
 */
function framesKeptIn(calc: unknown, keep: readonly boolean[]): unknown {
  const c = calc as { results?: unknown } | null | undefined;
  if (keep.every(Boolean) || !c || typeof c !== "object" || !Array.isArray(c.results)) return calc;
  const at = new Map<number, number>();
  keep.forEach((k, i) => k && at.set(i, at.size));
  const results = c.results.map((v) => {
    const r = v as { on?: unknown; values?: unknown; rows?: unknown } | null;
    if (r?.on === "frames" && Array.isArray(r.values) && r.values.length === keep.length) return { ...r, values: r.values.filter((_, i) => keep[i]) };
    if (r?.on === "list" && Array.isArray(r.rows))
      return {
        ...r,
        rows: r.rows.map((row) => {
          const w = row as { frame?: unknown } | null;
          if (!w || typeof w !== "object" || !Number.isInteger(w.frame)) return row;
          const { frame, ...rest } = w;
          return at.has(frame as number) ? { ...rest, frame: at.get(frame as number) } : rest;
        }),
      };
    return v;
  });
  return { ...c, results };
}

/** A molecule in 3D in Meno's own record, or null where it does not read as one. */
export function readCarried3D(given: unknown): Carried3D | null {
  const m = given as Partial<Record<keyof Carried3D, unknown>>;
  if (!m || !Array.isArray(m.atoms) || !Array.isArray(m.bonds) || !m.at) return null;
  const atoms = m.atoms as Partial<Carried3D["atoms"][number]>[];
  const n = atoms.length;
  if (!n || !atoms.every((a) => isEntry(a) && typeof a.el === "string" && isNum(a.x) && isNum(a.y) && isNum(a.z))) return null;
  const index = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;
  const bonds = m.bonds as Partial<Carried3D["bonds"][number]>[];
  if (!bonds.every((b) => isEntry(b) && index(b.a1) && index(b.a2) && Number.isInteger(b.order))) return null;
  const at = m.at as Partial<Pt & { z: number }>;
  if (!isNum(at.x) || !isNum(at.y)) return null;
  // (what does not read is left out, not the molecule - and the frame it
  // showed is still the one shown: where it was left out, the one before it)
  const listed = Array.isArray(m.frames) ? (m.frames as unknown[]) : [];
  const whole = (f: unknown): f is number[] => Array.isArray(f) && f.length === 3 * n && f.every(isNum);
  const frames = listed.filter(whole);
  const shownFrame = Number.isInteger(m.frame) ? Math.min(Math.max(0, m.frame as number), listed.length) : null;
  const frame = shownFrame == null ? null : listed.slice(0, shownFrame).filter(whole).length;
  // (a frame that does not read is left out alone: its energy, number, share and degeneracy with it, every other frame's kept - and counted with those its file left out)
  const keep = [true, ...listed.map(whole)];
  const framesDropped = listed.length - frames.length;
  leftOut("frame", framesDropped);
  const perFrame = <T,>(v: unknown, fine: (x: unknown) => boolean): T[] | undefined => {
    if (v === undefined) return undefined;
    if (!Array.isArray(v) || v.length !== keep.length || !v.every(fine)) {
      leftOut("frameValues");
      return undefined;
    }
    return v.filter((_, i) => keep[i]) as T[];
  };
  // (a frame given no energy is saved as null: none, NaN, again)
  const energies = perFrame<number | null>(m.energies, (x) => isNum(x) || x === null)?.map((e) => (e === null ? NaN : e));
  const frameNames = perFrame<string>(m.frameNames, (x) => typeof x === "string");
  const measures = readEach(m.measures, (v) => {
    const x = v as Partial<Measure3D>;
    return isEntry(x) && isNum(x.id) && Array.isArray(x.atoms) && x.atoms.length >= 2 && x.atoms.length <= 4 && x.atoms.every(index) ? (x as Measure3D) : null;
  }, "measure");
  // (the forming bonds marked on it, each of two of its atoms, the lower first, once)
  const formingKeys = new Set<string>();
  const forming = readEach(m.forming, (v): [number, number] | null => {
    if (!Array.isArray(v) || v.length !== 2 || !v.every(index) || v[0] === v[1]) return null;
    const pair: [number, number] = v[0] < v[1] ? [v[0], v[1]] : [v[1], v[0]];
    if (formingKeys.has(pair.join())) return null;
    formingKeys.add(pair.join());
    return pair;
  }, "forming");
  const turn = Array.isArray(m.turn) && m.turn.length === 4 && m.turn.every(isNum) ? (m.turn as Turn3D) : undefined;
  // what ties it to the drawing it was made from: the drawing's atom each
  // of its atoms is (a paste ties it to the pasted drawing: pasteModel)
  const drawnFrom =
    Array.isArray(m.drawnFrom) && m.drawnFrom.length === n && m.drawnFrom.every((id) => id === null || Number.isInteger(id))
      ? (m.drawnFrom as (number | null)[])
      : undefined;
  const stereo = readStereo(m.stereo, n, bonds.length);
  const numbers = readAtomNumbers(m.atomNumbers, n);
  // (what its file says of the atoms in each frame, of the frames that read; not for as many as it has, it is what the first says of all)
  const inFrames = (bp: Biopolymer | undefined) => {
    const kept = bp && withFramesLeft(bp, keep);
    if (!bp || kept) return kept;
    leftOut("frameValues");
    return withEach(bp, [recordsIn(bp, 0)]);
  };
  const biopolymer = inFrames(readBiopolymer(m.biopolymer, n));
  const fileResidues = inFrames(readBiopolymer(m.fileResidues, n));
  if ((m.biopolymer !== undefined && !biopolymer) || (m.fileResidues !== undefined && !fileResidues)) leftOut("biopolymer");
  const superposed = superposedRead(m.superposed, n);
  // (what is chosen to be seen of its chains, in each look: one that does not read is as the look has it, and said)
  const chainsDrawn: Partial<Record<Look3D, ChainsDrawn>> = {};
  if (m.chainsDrawn !== undefined && biopolymer) {
    const given = isEntry(m.chainsDrawn) ? (m.chainsDrawn as Partial<Record<Look3D, unknown>>) : null;
    if (!given) leftOut("chainsDrawn");
    for (const look of ["primary", "secondary"] as const) {
      if (given?.[look] === undefined) continue;
      const read = readChainsDrawn(given[look], biopolymer);
      if (read) chainsDrawn[look] = read;
      else leftOut("chainsDrawn");
    }
  }
  const calc = readCalc(framesKeptIn(m.calc, keep), n, 1 + frames.length);
  if (m.calc !== undefined && m.calc !== null && !calc) leftOut("calc");
  // (its results that do not read, or are of atoms or frames it does not have)
  const givenResults = Array.isArray((m.calc as { results?: unknown } | undefined)?.results) ? ((m.calc as { results: unknown[] }).results.length) : 0;
  if (m.calc !== undefined) leftOut("calcResult", calc ? givenResults - (calc.results?.length ?? 0) : givenResults);
  const givenUnread = Array.isArray((m.calc as { unread?: unknown } | undefined)?.unread) ? (m.calc as { unread: unknown[] }).unread.length : 0;
  if (calc) leftOut("calcUnread", givenUnread - (calc.unread?.length ?? 0));
  const bondOrders = m.bondOrders === "unknown" || m.bondOrders === "perceived" || m.bondOrders === "assigned" || m.bondOrders === "dictionary" || m.bondOrders === "estimated" ? m.bondOrders : undefined;
  if (m.bondOrders !== undefined && !bondOrders) leftOut("bondOrders");
  // (a ligand's atoms whose orders are unknown: each that is one of its own kept, any other said - never all dropped for one)
  const unknownOrders = Array.isArray(m.unknownOrders) ? m.unknownOrders.filter(index) : [];
  if (m.unknownOrders !== undefined && (!Array.isArray(m.unknownOrders) || unknownOrders.length < m.unknownOrders.length)) leftOut("bondOrders");
  // (which frames failed, and which are no minimum: marks that do not read are left out - said - and the molecule kept,
  // marked so, never its frames shown as fine, which a step after it would weigh as minima)
  const failedRead = failedOf(m.failed, keep);
  const imaginaryRead = imaginaryFrames(m.imaginary, keep);
  const marksUnread = failedRead === null || imaginaryRead === null || m.marksUnread === true;
  if (failedRead === null || imaginaryRead === null) leftOut("frameMarks");
  const failed = marksUnread ? undefined : failedRead;
  const imaginary = marksUnread ? undefined : imaginaryRead;
  // (a conformer set whose record says no frame shows its lowest, as at first: utils/firstTurn)
  const shown = frame ?? (frameUntold({ conformerSet: m.conformerSet === true, frames, energies, failed, ...(marksUnread ? { marksUnread } : {}) }) || null);
  return {
    atoms: atoms as Carried3D["atoms"],
    bonds: bonds as Carried3D["bonds"],
    at: { x: at.x, y: at.y, ...(isNum(at.z) ? { z: at.z } : {}) },
    ...(frames.length ? { frames } : {}),
    ...(energies?.some(Number.isFinite) ? { energies } : {}),
    ...zeroRead(m.zero, { energies, calc, made: howMade(m.made) }),
    ...(frameNames?.some(Boolean) ? { frameNames } : {}),
    ...(m.atomsDiffer === true ? { atomsDiffer: true as const } : {}),
    ...(m.look === "secondary" ? { look: m.look } : {}),
    // (shown larger or smaller than it is: docs/WORKSPACE.md, *Magnified display*)
    ...(isNum(m.magnified) && magnificationWithin(m.magnified) !== 1 ? { magnified: magnificationWithin(m.magnified) } : {}),
    ...(measures.length ? { measures } : {}),
    ...(forming.length ? { forming } : {}),
    ...(typeof m.name === "string" ? { name: m.name } : {}),
    ...(typeof m.title === "string" && m.title ? { title: m.title } : {}),
    ...(stackOf(m.stack) ? { stack: stackOf(m.stack) } : {}),
    ...(superposed ? { superposed } : {}),
    ...(m.shown === true ? { shown: true as const } : {}),
    ...(turn ? { turn } : {}),
    ...(shown != null ? { frame: shown } : {}),
    ...(listOf(m.list) ? { list: listOf(m.list) } : {}),
    ...(drawnFrom ? { drawnFrom } : {}),
    ...(drawnFrom && typeof m.drawnAs === "string" ? { drawnAs: m.drawnAs } : {}),
    ...(m.conformerSet === true ? { conformerSet: true } : {}),
    ...(m.partOf === true ? { partOf: true as const } : {}),
    ...(m.partsAlone === true ? { partsAlone: true as const } : {}),
    ...(m.mayHoldCopies === true || m.mayHoldCopies === "ask" ? { mayHoldCopies: m.mayHoldCopies } : {}),
    ...(centresOf(m.centres, n) ? { centres: centresOf(m.centres, n) } : {}),
    ...(biopolymer ? { biopolymer } : {}),
    ...(fileResidues ? { fileResidues } : {}),
    ...(Object.keys(chainsDrawn).length ? { chainsDrawn } : {}),
    ...(bondOrders ? { bondOrders } : {}),
    ...(m.chainOrders === "dictionary" || m.chainOrders === "chosen" ? { chainOrders: m.chainOrders } : {}),
    ...(m.wholeWithoutH === true ? { wholeWithoutH: true as const } : {}),
    ...(unknownOrders.length ? { unknownOrders } : {}),
    ...(hydrogensAddedOf(m.hydrogensAdded, n) ? { hydrogensAdded: hydrogensAddedOf(m.hydrogensAdded, n) } : {}),
    ...(ligandOrdersOf(m.ligandOrders, biopolymer?.residues.length ?? 0) ? { ligandOrders: ligandOrdersOf(m.ligandOrders, biopolymer?.residues.length ?? 0) } : {}),
    ...(typeof (m.edited as { from?: unknown } | undefined)?.from === "string" ? { edited: { from: (m.edited as { from: string }).from } } : {}),
    ...(m.path === true && frames.length ? { path: true as const } : {}),
    // (the geometries an opened optimisation or scan converged on: each one it has, in order, once - or none, where
    // none did. Where that does not read, none is an entry, and that is said: never every one)
    ...entriesRead(m.entryFrames, m.noEntryWhy, keep),
    ...(m.notConverged === true ? { notConverged: true as const } : {}),
    ...(m.bondsFrom === "distance" ? { bondsFrom: "distance" as const } : {}),
    ...(() => {
      const left = (Number.isInteger(m.framesLeftOut) && (m.framesLeftOut as number) > 0 ? (m.framesLeftOut as number) : 0) + framesDropped;
      return left ? { framesLeftOut: left } : {};
    })(),
    ...(Number.isInteger(m.together) && (m.together as number) > 0 ? { together: m.together as number } : {}),
    ...(Number.isInteger(m.atomsLeftOut) && (m.atomsLeftOut as number) > 0 ? { atomsLeftOut: m.atomsLeftOut as number } : {}),
    ...(howMade(m.made) ? { made: howMade(m.made) } : {}),
    // (what it was made from, by id: each that is no text left out, and counted)
    ...(() => {
      const madeOf = readEach(m.madeOf, (id) => (typeof id === "string" ? id : null), "madeFrom");
      return madeOf.length ? { madeOf } : {};
    })(),
    ...(() => {
      const said = saidOf(m.said);
      return said ? { said } : {};
    })(),
    ...(() => {
      const numbers = perFrame<number>(m.numbers, (k) => Number.isInteger(k));
      const shares = perFrame<number>(m.shares, isNum);
      const degeneracies = perFrame<number>(m.degeneracies, (d) => Number.isInteger(d) && (d as number) >= 1);
      // (each frame's own symmetry: measured of its geometry, so that one that does not read - or says it could not be told, as an earlier page's may - is measured again, and nothing said)
      const symmetry = Array.isArray(m.symmetryNumbers) && m.symmetryNumbers.length === keep.length && m.symmetryNumbers.every((s) => Number.isInteger(s) && s >= 1) ? (m.symmetryNumbers as number[]).filter((_, i) => keep[i]) : undefined;
      // (each frame's properties, one map each - a frame with none, an empty one; a property that does not read left out, and counted)
      const maps = perFrame<Record<string, unknown>>(m.properties, (p) => !!p && typeof p === "object" && !Array.isArray(p));
      const read = maps?.map((p) => propertiesIn(p) ?? {});
      if (maps && read) leftOut("property", maps.reduce((k, p, i) => k + Object.keys(p).length - Object.keys(read[i]).length, 0));
      const properties = read?.some((p) => Object.keys(p).length) ? read : undefined;
      return { ...(numbers ? { numbers } : {}), ...(shares ? { shares } : {}), ...(degeneracies ? { degeneracies } : {}), ...(m.countsFrom === "search" ? { countsFrom: "search" as const } : {}), ...(symmetry ? { symmetryNumbers: symmetry } : {}), ...(properties ? { properties } : {}) };
    })(),
    ...(failed ? { failed } : {}),
    ...(imaginary ? { imaginary } : {}),
    ...(marksUnread ? { marksUnread: true as const } : {}),
    ...(() => {
      // (where a run ended converged, frame by frame: a record that does not read is none - said - never one assumed)
      const read = convergedFrames(m.converged, keep);
      if (read === null) leftOut("frameMarks");
      return read ? { converged: read } : {};
    })(),
    ...(() => {
      const mirrors = mirrorsOf(m.mirrors, keep, n);
      return mirrors ? { mirrors } : {};
    })(),
    ...(stereo ? { stereo } : {}),
    ...(numbers ? { atomNumbers: numbers } : {}),
    ...(calc ? { calc } : {}),
  };
}

/** Where a run ended converged, frame by frame (workflow/converged): of the frames kept, those left out with theirs; none where none is marked; null where the records do not read - not one for each frame, or one that is neither a record nor null. */
function convergedFrames(given: unknown, keep: boolean[]): (Converged | null)[] | null | undefined {
  if (given === undefined) return undefined;
  if (!Array.isArray(given) || given.length !== keep.length) return null;
  const read = given.map((c) => (c === null ? null : (convergedIn(c) ?? undefined)));
  if (read.some((c) => c === undefined)) return null;
  const out = (read as (Converged | null)[]).filter((_, i) => keep[i]);
  return out.some(Boolean) ? out : undefined;
}

/** A conformer set's mirror images counted in, frame by frame: each a permutation of its `atoms` atoms, or null; of the frames kept, those left out with theirs. */
function mirrorsOf(given: unknown, keep: boolean[], atoms: number): (number[] | null)[] | undefined {
  if (!Array.isArray(given) || given.length !== keep.length) return undefined;
  const isPermutation = (p: unknown): p is number[] =>
    Array.isArray(p) && p.length === atoms && p.every((i) => Number.isInteger(i) && i >= 0 && i < atoms) && new Set(p).size === atoms;
  const out = given.filter((_, i) => keep[i]).map((p) => (isPermutation(p) ? [...p] : null));
  return out.some(Boolean) ? out : undefined;
}

/**
 * Why each of a molecule's frames failed in the step that made it, where one
 * did - one for each, null where it did not - of core's kinds
 * (workflow/failures); of the frames kept, those left out with theirs. None
 * where none is marked; null where the marks do not read - not one for each
 * frame, or one that is neither a failure nor null.
 */
function failedOf(given: unknown, keep: boolean[]): (Failure | null)[] | null | undefined {
  if (given === undefined) return undefined;
  if (!Array.isArray(given) || given.length !== keep.length) return null;
  const read = given.map((f): Failure | null | undefined => {
    if (f === null) return null;
    const g = f as { kind?: unknown; why?: unknown };
    return typeof g?.why === "string" ? { kind: failureKindOf(g.kind), why: g.why.slice(0, WORDS_MOST) } : undefined;
  });
  if (read.some((f) => f === undefined)) return null;
  const out = (read as (Failure | null)[]).filter((_, i) => keep[i]);
  return out.some(Boolean) ? out : undefined;
}

/** A conformer set's imaginary frequencies, one list or null for each frame kept, as `CalcInfo.imaginary` takes them - a list of none where its calculation judged none, null where none judged it: none where none is marked; null where the marks do not read (`failedOf`). */
function imaginaryFrames(given: unknown, keep: boolean[]): (number[] | null)[] | null | undefined {
  if (given === undefined) return undefined;
  if (!Array.isArray(given) || given.length !== keep.length) return null;
  const read = given.map((f) => (f === null ? null : (imaginaryOf(f) ?? undefined)));
  if (read.some((f) => f === undefined)) return null;
  const out = (read as (number[] | null)[]).filter((_, i) => keep[i]);
  return out.some((f) => f !== null) ? out : undefined;
}

/** The hydrogens a molecule was given that its file left out (Molecule3D `hydrogensAdded`): each part's, chosen or the CCD's, by its atoms - of `atoms`. */
function hydrogensAddedOf(given: unknown, atoms: number): Carried3D["hydrogensAdded"] | undefined {
  if (!Array.isArray(given)) return undefined;
  const parts = given.filter(
    (p): p is { by: "chosen" | "dictionary"; atoms: number[] } =>
      !!p && (p.by === "chosen" || p.by === "dictionary") && Array.isArray(p.atoms) && p.atoms.length > 0 && p.atoms.every((i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < atoms),
  );
  return parts.length ? parts.map((p) => ({ by: p.by, atoms: [...p.atoms] })) : undefined;
}

/** Where a PDB entry's ligands' bond orders came from, by residue (Molecule3D `ligandOrders`) - of `residues`. */
function ligandOrdersOf(given: unknown, residues: number): Carried3D["ligandOrders"] | undefined {
  if (!given || typeof given !== "object") return undefined;
  const kept = Object.entries(given as Record<string, unknown>).filter(
    ([r, by]) => Number.isInteger(Number(r)) && Number(r) >= 0 && Number(r) < residues && (by === "assigned" || by === "dictionary" || by === "estimated"),
  );
  return kept.length ? (Object.fromEntries(kept.map(([r, by]) => [Number(r), by])) as Carried3D["ligandOrders"]) : undefined;
}

/** The atom numbers a molecule shows (utils/atomNumbers): of a kind known, on atoms each one of its own - all, given none. */
function readAtomNumbers(given: unknown, atoms: number): Carried3D["atomNumbers"] | undefined {
  const s = given as { kind?: unknown; atoms?: unknown } | null | undefined;
  if (!s || typeof s !== "object" || !ATOM_NUMBER_KINDS.some((k) => k.kind === s.kind)) return undefined;
  const kind = s.kind as AtomNumberKind;
  if (s.atoms === undefined) return { kind };
  if (!Array.isArray(s.atoms) || !s.atoms.length || !s.atoms.every((i) => Number.isInteger(i) && i >= 0 && i < atoms)) return undefined;
  return { kind, atoms: [...new Set(s.atoms as number[])].sort((a, b) => a - b) };
}

/** A molecule's bonds to ring centres (`Molecule3D.centres`), where they read: each a metal and two atoms or more of its own, the metal not among them. */
function centresOf(given: unknown, atoms: number): Carried3D["centres"] | undefined {
  if (!Array.isArray(given)) return undefined;
  const atom = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < atoms;
  const out = given.flatMap((c) => {
    const x = c as { metal?: unknown; atoms?: unknown } | null;
    if (!x || !atom(x.metal) || !Array.isArray(x.atoms) || x.atoms.length < 2 || !x.atoms.every(atom) || x.atoms.includes(x.metal)) return [];
    return [{ metal: x.metal, atoms: [...(x.atoms as number[])] }];
  });
  return out.length ? out : undefined;
}

/**
 * A molecule's CIP labels, by atom and bond index, which of them its
 * drawing left open, and which are shown - where they read: every index one
 * of its own.
 */
function readStereo(given: unknown, atoms: number, bonds: number): Carried3D["stereo"] | undefined {
  const s = given as { atoms?: unknown; bonds?: unknown; chosen?: unknown } | null | undefined;
  if (!s || typeof s !== "object") return undefined;
  // (a label not of an atom or a bond of its own is left out alone, and said - every other kept)
  const labels = (r: unknown, n: number): Record<number, string> | null => {
    if (!r || typeof r !== "object" || Array.isArray(r)) return null;
    const out: Record<number, string> = {};
    for (const [k, v] of Object.entries(r)) {
      const i = Number(k);
      if (!Number.isInteger(i) || i < 0 || i >= n || typeof v !== "string") leftOut("stereo");
      else out[i] = v;
    }
    return out;
  };
  const a = labels(s.atoms, atoms);
  const b = labels(s.bonds, bonds);
  if (!a || !b) {
    // (no list of labels to read: those of the other list lost with it, and at least one)
    leftOut("stereo", Math.max(1, Object.keys(a ?? b ?? {}).length));
    return undefined;
  }
  const within = (v: unknown, n: number): number[] => (Array.isArray(v) ? v.filter((i) => Number.isInteger(i) && i >= 0 && i < n) : []);
  const pair = (v: unknown) => {
    const c = v as { atoms?: unknown; bonds?: unknown } | undefined;
    return c && Array.isArray(c.atoms) && Array.isArray(c.bonds) ? { atoms: within(c.atoms, atoms), bonds: within(c.bonds, bonds) } : undefined;
  };
  const chosen = pair(s.chosen);
  // (those shown, as asked for on it)
  const shown = pair((s as { shown?: unknown }).shown);
  // (each unit's why where it has none: those of its own atoms and bonds, each a known why - the others left out)
  const WHY = new Set(["flat", "exchanges", "large", "unsure", "open"]);
  const whys = (r: unknown, n: number): Record<number, string> =>
    r && typeof r === "object" && !Array.isArray(r)
      ? Object.fromEntries(Object.entries(r).flatMap(([k, v]) => (Number.isInteger(Number(k)) && Number(k) >= 0 && Number(k) < n && typeof v === "string" && WHY.has(v) ? [[Number(k), v]] : [])))
      : {};
  const why = (s as { said?: { atoms?: unknown; bonds?: unknown } }).said;
  const said = why && typeof why === "object" ? { atoms: whys(why.atoms, atoms), bonds: whys(why.bonds, bonds) } : null;
  const anySaid = said && Object.keys(said.atoms).length + Object.keys(said.bonds).length > 0;
  return { atoms: a, bonds: b, ...(chosen ? { chosen } : {}), ...(shown ? { shown } : {}), ...(anySaid ? { said } : {}) };
}

/** How far a paste asked for where the last one was goes on from it: down and to the right, by half a bond. */
export const PASTE_STEP = NOMINAL_BOND_LENGTH / 2;

/** The pastes asked for at one place, one after another: where, how many, and how far off it the first was put, that place being taken (./arrivalPlace `unpointedPaste`). */
export type PastesAt = { at: Pt; count: number; off?: Pt };

/**
 * Where a paste lands, asked for at `at`: there - or, asked for where the
 * last one was (the pointer not moved, the view as it was), a step down and
 * to the right of the last one there, so that a copy pasted again is seen
 * and not lost under the first (the maintainer, 2026-10-12). With the
 * pastes at that place now, for the next.
 */
export function pastePlace(last: PastesAt | null, at: Pt): { place: Pt; pastes: PastesAt } {
  const again = !!last && Math.abs(last.at.x - at.x) < 1e-9 && Math.abs(last.at.y - at.y) < 1e-9;
  const n = again ? last!.count : 0;
  const off = again ? last!.off : undefined;
  return { place: { x: at.x + (off?.x ?? 0) + n * PASTE_STEP, y: at.y + (off?.y ?? 0) - n * PASTE_STEP }, pastes: { at, count: n + 1, ...(off ? { off } : {}) } };
}

/** `drawn` moved so that the middle of the box round it - its arrows and pluses too, and a workflow's sets and steps - is at `p`. */
/** The points that bound what a copy carries - its atoms, arrows, words, pictures, frames - for its middle. */
function boundingPoints(drawn: Drawn): Pt[] {
  const flow = drawn.flow ? partsBounds(drawn.flow) : null;
  return [
    ...drawn.atoms,
    ...(drawn.arrows ?? []).flatMap((a) => arrowReach(a)),
    ...(drawn.pluses ?? []),
    ...freeOrbitals(drawn.relations ?? []).flatMap((r) => {
      const b = freeOrbitalBox(r);
      return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }];
    }),
    ...(drawn.captions ?? []),
    ...(drawn.molecules3d ?? []).map((m) => m.at),
    ...(flow ? [{ x: flow.x0, y: flow.y0 }, { x: flow.x1, y: flow.y1 }] : []),
    ...[...(drawn.pictures ?? []), ...(drawn.slides ?? [])].flatMap((p) => [
      { x: p.x - p.w / 2, y: p.y - p.h / 2 },
      { x: p.x + p.w / 2, y: p.y + p.h / 2 },
    ]),
    ...[...(drawn.pdfs ?? []).map(pdfBounds), ...(drawn.sheets ?? []).flatMap((t) => drawnSheetBox(t) ?? []), ...(drawn.shapes ?? []), ...(drawn.cycles ?? []).map((c) => ({ x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r })), ...(drawn.inks ?? []).flatMap((k) => strokesBounds(k.strokes, 0) ?? [])].flatMap((b) => [
      { x: b.x0, y: b.y0 },
      { x: b.x1, y: b.y1 },
    ]),
  ];
}

/** The middle of what a copy carries (of the box round it), or null where it carries nothing. */
export function middleOf(drawn: Drawn): Pt | null {
  const points = boundingPoints(drawn);
  if (!points.length) return null;
  const xs = points.map((a) => a.x);
  const ys = points.map((a) => a.y);
  return { x: (least(xs) + greatest(xs)) / 2, y: (least(ys) + greatest(ys)) / 2 };
}

/**
 * What a copy carries, converted as a change of style converts a page
 * (../restyle `restyled`) by k = the bond's printed length where it was
 * copied over this workspace's: with anything drawn in it, it keeps its
 * places and sizes in units, so that all of it prints by the ratio its
 * bonds do; pictures, PDFs and texts copied alone keep their printed size,
 * about their middle (docs/WORKSPACE.md, *Drawing style*). Its words' sizes
 * are for `wordsBy`. As it is, where k is one.
 */
export function restyledDrawn(drawn: Drawn, k: number): Drawn {
  const about = middleOf(drawn);
  if (k === 1 || !about) return drawn;
  const parts = restyled(
    {
      model: { atoms: drawn.atoms, bonds: drawn.bonds },
      ...(drawn.arrows ? { arrows: drawn.arrows } : {}),
      ...(drawn.pluses ? { pluses: drawn.pluses } : {}),
      ...(drawn.captions ? { captions: drawn.captions } : {}),
      ...(drawn.molecules3d ? { molecules3d: drawn.molecules3d as unknown as Molecule3D[] } : {}),
      ...(drawn.pictures ? { pictures: drawn.pictures } : {}),
      ...(drawn.pdfs ? { pdfs: drawn.pdfs } : {}),
      ...(drawn.sheets ? { texts: drawn.sheets } : {}),
      // (their places alone: what their steps name goes along as it is)
      ...(drawn.slides ? { slides: drawn.slides as unknown as Slide[] } : {}),
      ...(drawn.shapes ? { shapes: drawn.shapes } : {}),
      ...(drawn.inks ? { inks: drawn.inks } : {}),
      ...(drawn.cycles ? { cycles: drawn.cycles } : {}),
      ...(drawn.relations ? { relations: drawn.relations } : {}),
      ...(drawn.flow ? { sets: drawn.flow.sets, steps: drawn.flow.steps } : {}),
    },
    k,
    about,
  );
  return {
    ...drawn,
    atoms: parts.model!.atoms,
    bonds: parts.model!.bonds,
    ...(parts.arrows ? { arrows: parts.arrows } : {}),
    ...(parts.pluses ? { pluses: parts.pluses } : {}),
    ...(parts.captions ? { captions: parts.captions } : {}),
    ...(parts.molecules3d ? { molecules3d: parts.molecules3d as unknown as Carried3D[] } : {}),
    ...(parts.pictures ? { pictures: parts.pictures } : {}),
    ...(parts.pdfs ? { pdfs: parts.pdfs } : {}),
    ...(parts.texts ? { sheets: parts.texts } : {}),
    ...(parts.slides ? { slides: parts.slides as unknown as SlideCarried[] } : {}),
    ...(parts.shapes ? { shapes: parts.shapes } : {}),
    ...(parts.inks ? { inks: parts.inks } : {}),
    ...(parts.cycles ? { cycles: parts.cycles } : {}),
    ...(parts.relations ? { relations: parts.relations } : {}),
    ...(drawn.flow ? { flow: { ...drawn.flow, sets: parts.sets ?? drawn.flow.sets, steps: parts.steps ?? drawn.flow.steps } } : {}),
  };
}

/**
 * What a copy, or a file's drawing, carries as a workspace of `style` has
 * it. From a workspace in another style: converted by its bond over this
 * one's, about its middle (`restyledDrawn`) - a record that says none, as it
 * is. And its words' sizes by the same ratio: those given none from the
 * labels' size it was copied in - a record that says none, they stay at the
 * labels'. Words given by where they start (`Drawn.starts`) have their
 * middles last, as large and in the typeface they are then: the first line
 * begins at the place that was given.
 */
export function drawnInStyle(drawn: Drawn, style: StyleChoice): Drawn {
  const ratio = drawn.bondPt ? drawn.bondPt / bondPtOf(style) : 1;
  const converted = restyledDrawn(drawn, ratio);
  const label = labelPtOf(style);
  if (!converted.captions?.length) return converted;
  const { starts, ...rest } = converted;
  const captions = wordsBy(converted.captions, ratio, converted.labelPt ?? label * ratio, label);
  if (!starts?.length) return { ...rest, captions };
  const opts = editorLayoutOptions(styleOf(style));
  const byStart = new Set(starts);
  return {
    ...rest,
    captions: captions.map((c) => {
      if (!byStart.has(c.id)) return c;
      const at = wordsStart(c, opts, labelSetOf(opts));
      return { ...c, x: 2 * c.x - at.x, y: 2 * c.y - at.y };
    }),
  };
}

export function centredAt<D extends Drawn>(drawn: D, p: Pt): D {
  const middle = middleOf(drawn);
  if (!middle) return drawn;
  const dx = p.x - middle.x;
  const dy = p.y - middle.y;
  const moved = <T extends Pt>(t: T): T => ({ ...t, x: t.x + dx, y: t.y + dy });
  return {
    ...drawn,
    atoms: drawn.atoms.map(moved),
    ...(drawn.arrows ? { arrows: drawn.arrows.map(moved) } : {}),
    ...(drawn.pluses ? { pluses: drawn.pluses.map(moved) } : {}),
    ...(drawn.captions ? { captions: drawn.captions.map(moved) } : {}),
    ...(drawn.molecules3d ? { molecules3d: drawn.molecules3d.map((m) => ({ ...m, at: moved(m.at) })) } : {}),
    ...(drawn.pictures ? { pictures: drawn.pictures.map(moved) } : {}),
    ...(drawn.slides ? { slides: drawn.slides.map(moved) } : {}),
    ...(drawn.shapes ? { shapes: drawn.shapes.map((x) => shapeMoved(x, { x: dx, y: dy })) } : {}),
    ...(drawn.inks ? { inks: drawn.inks.map((k) => ({ ...k, strokes: k.strokes.map((s) => strokeMoved(s, { x: dx, y: dy })) })) } : {}),
    ...(drawn.cycles ? { cycles: drawn.cycles.map(moved) } : {}),
    ...(drawn.relations ? { relations: drawn.relations.map((r) => (isFree(r) ? { ...r, at: moved(r.at) } : r)) } : {}),
    ...(drawn.pdfs ? { pdfs: drawn.pdfs.map(moved) } : {}),
    ...(drawn.sheets ? { sheets: drawn.sheets.map((t) => (t.at ? { ...t, at: moved(t.at) } : t)) } : {}),
    ...(drawn.flow
      ? {
          flow: {
            ...drawn.flow,
            sets: drawn.flow.sets.map((b) => ({ ...b, x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy })),
            steps: drawn.flow.steps.map(moved),
          },
        }
      : {}),
  };
}
