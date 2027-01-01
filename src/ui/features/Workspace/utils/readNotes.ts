/**
 * What a workspace's file or Meno's own record of a copy held that could
 * not be read, and so was left out as it was read: each kind counted as it
 * is left out (`leftOut`), the counts gathered for one read (`noting`) and
 * said to the chemist as it opens, as it is pasted and as it is saved
 * again (docs/FILE-IO.md, *What does not read*). Reading is never stopped
 * for it: what reads is opened, and only what does not is left out.
 */

import { keptAsSaid, type Unsaved } from "./savedSaid";

/** Each kind of thing that can be left out, as it is said: one, and several. */
const NOUNS = {
  arrow: ["arrow", "arrows"],
  plus: ["plus sign", "plus signs"],
  shape: ["shape", "shapes"],
  caption: ["piece of words", "pieces of words"],
  captionArrow: ["tie of words to an arrow", "ties of words to arrows"],
  push: ["electron-pushing arrow", "electron-pushing arrows"],
  molecule3d: ["molecule in 3D", "molecules in 3D"],
  superposition: ["superposition", "superpositions"],
  measure: ["measurement in 3D", "measurements in 3D"],
  forming: ["forming bond in 3D", "forming bonds in 3D"],
  frame: ["conformer or frame", "conformers or frames"],
  table: ["table", "tables"],
  tableColumn: ["column of a table", "columns of tables"],
  tableRow: ["row of a table", "rows of tables"],
  tableCell: ["cell of a table", "cells of tables"],
  number: ["number held in a set", "numbers held in sets"],
  chart: ["chart", "charts"],
  valueField: ["note of how a value was worked out", "notes of how values were worked out"],
  frameMarks: ["mark of a molecule's failed frames", "marks of molecules' failed frames"],
  frameValues: ["list of energies, numbers, shares or degeneracies", "lists of energies, numbers, shares or degeneracies"],
  stereo: ["R/S or E/Z label", "R/S or E/Z labels"],
  biopolymer: ["record of residues and chains", "records of residues and chains"],
  chainsDrawn: ["note of what is shown of a molecule's chains", "notes of what is shown of molecules' chains"],
  bondOrders: ["mark of how bond orders are known", "marks of how bond orders are known"],
  calc: ["record of a calculation", "records of calculations"],
  calcResult: ["calculation result", "calculation results"],
  calcUnread: ["note of what a calculation reader could not read", "notes of what calculation readers could not read"],
  said: ["note of what a text said of a molecule", "notes of what texts said of molecules"],
  saidCut: ["end past 500 characters of a note of what a text said of a molecule", "ends past 500 characters of notes of what texts said of molecules"],
  picture: ["picture", "pictures"],
  slide: ["slide", "slides"],
  slideStep: ["step of a slide", "steps of slides"],
  // (of a step that is on others too, and stays with them)
  slideStepThing: ["thing a slide's step was on", "things slides' steps were on"],
  cycle: ["catalytic cycle", "catalytic cycles"],
  arrowMap: ["reaction arrow's atom map", "reaction arrows' atom maps"],
  copiedMap: ["copied reaction's atom map", "copied reactions' atom maps"],
  structureMap: ["atom map between structures", "atom maps between structures"],
  conversation: ["conversation", "conversations"],
  conversationSaid: ["thing said in a conversation", "things said in conversations"],
  ink: ["piece of handwriting", "pieces of handwriting"],
  stroke: ["handwritten stroke", "handwritten strokes"],
  text: ["text", "texts"],
  textOf: ["tie of a text to a molecule", "ties of texts to molecules"],
  pdf: ["PDF", "PDFs"],
  pdfPlace: ["PDF page laid apart", "PDF pages laid apart"],
  pdfInk: ["piece of handwriting on a PDF", "pieces of handwriting on PDFs"],
  set: ["set", "sets"],
  member: ["set member", "set members"],
  // (of a molecule in 3D, a frame's - Molecule3D.properties - or of a structure a step gave a set, its record's: one kind, as they are one record)
  property: ["property of a molecule or a structure", "properties of molecules or structures"],
  madeFrom: ["tie of a structure or molecule to what it was made from", "ties of structures or molecules to what they were made from"],
  source: ["place a PDF draws a structure", "places a PDF draws structures"],
  made: ["tie of a result set to its step", "ties of result sets to their steps"],
  step: ["step", "steps"],
  wire: ["wire", "wires"],
  run: ["earlier run of a step", "earlier runs of steps"],
  result: ["result of an earlier run", "results of earlier runs"],
  job: ["job under way", "jobs under way"],
} as const;

/** What is left out by kind - and what a converter from an earlier version's form could not read (lib/fileForms), which is left as it was and said in words of its own (`EARLIER`). */
export type LeftOutKind = keyof typeof NOUNS | "earlier";

/** What is said of a file, or a copy, a part of which could not be brought from an earlier version's form to this one's. */
const EARLIER = (what: "file" | "copy") => `Part of the ${what}, saved by an earlier version, could not be updated and is as it was: check what is drawn.`;

/** What one read left out: how many of each kind. */
export type LeftOut = Readonly<Partial<Record<LeftOutKind, number>>>;

// (the counts of the read under way: reading is synchronous, so one at a time - one inside another counts into its own)
let counting: Partial<Record<LeftOutKind, number>> | null = null;

/** `n` of a kind left out by the read under way (`noting`); nothing, outside one. */
export function leftOut(kind: LeftOutKind, n = 1): void {
  if (counting && n > 0) counting[kind] = (counting[kind] ?? 0) + n;
}

/** What `read` gives, and what it left out as it read. */
export function noting<T>(read: () => T): { value: T; left: LeftOut } {
  const outer = counting;
  const mine: Partial<Record<LeftOutKind, number>> = {};
  counting = mine;
  try {
    return { value: read(), left: mine };
  } finally {
    counting = outer;
  }
}

/**
 * Of a list a file holds, each item that reads (`read`), in order - each that does not left out as `kind`; none where it is no list.
 * `at` is given each one's place in the file's list, for what the file names by it.
 */
export function readEach<T>(list: unknown, read: (v: unknown) => T | null | undefined, kind: LeftOutKind, at?: number[]): T[] {
  if (!Array.isArray(list)) return [];
  const out: T[] = [];
  for (const [i, v] of list.entries()) {
    const r = read(v);
    if (r == null) leftOut(kind);
    else {
      out.push(r);
      at?.push(i);
    }
  }
  return out;
}

/** Whether anything was left out. */
export const anyLeftOut = (left: LeftOut | null | undefined): left is LeftOut => !!left && Object.values(left).some((n) => (n ?? 0) > 0);

/** Two reads' counts as one. */
export function leftTogether(a: LeftOut | null | undefined, b: LeftOut | null | undefined): LeftOut {
  const out: Partial<Record<LeftOutKind, number>> = { ...(a ?? {}) };
  for (const [k, n] of Object.entries(b ?? {}) as [LeftOutKind, number][]) out[k] = (out[k] ?? 0) + n;
  return out;
}

/** What was left out, in words - "3 pictures, 1 wire and 2 conformers or frames" - in the order of `NOUNS`; null where nothing was. */
export function leftOutList(left: LeftOut | null | undefined): string | null {
  if (!anyLeftOut(left)) return null;
  const parts = (Object.keys(NOUNS) as (keyof typeof NOUNS)[]).flatMap((k) => {
    const n = left[k] ?? 0;
    return n > 0 ? [`${n} ${NOUNS[k][n === 1 ? 0 : 1]}`] : [];
  });
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** How many things were left out, all told. */
const howMany = ({ earlier: _asItWas, ...left }: LeftOut) => Object.values(left).reduce((s: number, n) => s + (n ?? 0), 0);

/** What opening a file, or pasting a copy (`what`), says of what it left out; null where nothing was. */
export function leftOutSaid(left: LeftOut | null | undefined, what: "file" | "copy" = "file"): string | null {
  const list = leftOutList(left);
  const said = list && `${list} in the ${what} could not be read and ${howMany(left!) === 1 ? "was" : "were"} left out.`;
  return [said, left?.earlier ? EARLIER(what) : null].filter(Boolean).join(" ") || null;
}

/** What Save says, each time, of what was left out as the workspace opened - and, where the file as it was is kept beside the new one, as what (`kept`, its name); null where nothing was. */
export function leftOutUnsaved(left: LeftOut | null | undefined, kept?: string | null): Unsaved | null {
  const list = leftOutList(left);
  if (!list && !left?.earlier) return null;
  const said = [
    ...(list ? [`${list} that could not be read when it opened ${howMany(left!) === 1 ? "is" : "are"} not in the file`] : []),
    ...(left?.earlier ? ["part of it, saved by an earlier version, could not be updated when it opened"] : []),
  ].reduce((all, one) => `${all}, and ${one}`);
  return { not: said, ...(kept ? { kept: keptAsSaid(kept) } : {}) };
}
