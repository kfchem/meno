/**
 * Meno's own record of a part of a drawing, and what a copy of one drawn flat puts on the clipboard beside its pictures: apart from
 * ./copyPaste, which reads both back and writes molecules in 3D, so that a page which only shows a drawing copies it (../copyForms,
 * ../copiedPng) with nothing drawn in 3D and nothing of a workspace reached (src/web/workspace/tiers.test.ts).
 */
import type { ClipItem } from "../../../../lib/clipboard";
import { withLinkGroups } from "../../../../lib/chem/linkSgroups";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { freeOrbitals } from "../../../../lib/chem/relation";
import { levelRead } from "../../../../lib/doc/level";
import { currentForm, RECORD, TIES_FOLLOWED } from "../../../../lib/fileForms";
import { forFlatReaders } from "../chem/drawing";
import { notOneReaction, reactionFileText } from "../chem/reactionFile";
import type { Drawn } from "../store/types";
import { withoutMapsLeft } from "./mapsCopied";
import { numberTextOff } from "./numberTextOff";

/**
 * The form Meno's own record of a copy is written in (docs/FILE-IO.md, *Meno's own record*): 2 since its electron-pushing arrows are
 * relations. One written in an earlier form - by an earlier build, in a picture or an Office document - is brought to it as it is
 * read (lib/fileForms).
 */
const VERSION = currentForm(RECORD);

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
    ...TIES_FOLLOWED,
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
    ...(part.sheets?.length ? { sheets: part.sheets.map((t) => ({ name: t.name, text: t.text, ...(t.markdown ? { markdown: true } : {}), ...(t.crlf ? { crlf: true } : {}), at: t.at, ...(t.point != null ? { point: t.point } : {}), ...(t.icon ? { icon: true } : {}), ...levelRead(t) })) } : {}),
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

/** What a copy of `part` puts on the clipboard where no molecule in 3D is copied by itself: Meno's own record, a MOL file, and an RXN file for a reaction (./copyPaste `clipItems`). */
export function flatClipItems(part: Drawn): ClipItem[] {
  // (an arrow, words, a workflow's parts, pictures, PDFs, texts' sheets or slides, alone: Meno's record, which no other program reads)
  if (!part.atoms.length) return holdsAnything(part) ? [{ flavor: "meno", text: recordText(part) }] : [];
  return [
    { flavor: "meno", text: recordText(part) },
    // (its arrows between atoms written as data on their two atoms: lib/chem/linkSgroups)
    { flavor: "mol", text: writeMolfile(forFlatReaders(withLinkGroups(part, part.relations))) },
    ...(notOneReaction(part) ? [] : [{ flavor: "rxn" as const, text: reactionFileText(part) }]),
  ];
}
