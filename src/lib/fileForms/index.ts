/**
 * The forms of Meno's own saved data - a workspace's JSON, and Meno's own record of what is copied - and the converters that bring
 * data saved in an older form to the form this Meno writes, as it is opened (docs/FILE-IO.md, *Files saved by earlier builds*).
 *
 * A change to what is saved comes with a converter here, from the form before it to the form after it, and the form a kind is
 * written in goes up by one. Data is converted once, as it is read and before anything else reads it; once saved again, it is in the
 * form this Meno writes. The rest of Meno knows that form only.
 *
 * Kept apart from the rest of Meno: this folder works on the data as JSON reads it and imports nothing from outside itself.
 */
import { arrangementsUntold, savedUnmarked } from "./arrangementsUntold";
import { arrowsDrawnOut } from "./arrowsDrawnOut";
import { cageCentresMarked } from "./cageCentresMarked";
import { conformersAsked } from "./conformersAsked";
import { conformersShownAsSaved } from "./conformersShownAsSaved";
import { conversationToolsAsOneTable } from "./conversationToolsAsOneTable";
import { electronsAsRelations } from "./electronsAsRelations";
import { electronsOfMetals } from "./electronsOfMetals";
import { groupsBoundAsDrawn } from "./groupsBoundAsDrawn";
import { mapsOfEarlierForm } from "./mapsOfEarlierForm";
import { numbersAsKinds } from "./numbersAsKinds";
import { pairsLentToMetals } from "./pairsLentToMetals";
import { setsFoundFromFrames } from "./setsFoundFromFrames";
import { valuesToRead } from "./valuesToRead";

export { electronsAsFiled, electronsSaid } from "./electronsOfMetals";
export { groupReads, groupsAsFiled, type GroupSince } from "./groupsBoundAsDrawn";
export { pairsAsFiled, pairsSaid, type PairsTaken } from "./pairsLentToMetals";

/** Saved data as JSON reads it: an object. */
export type SavedData = { readonly [key: string]: unknown };

/** One converter: the data of one form, made the next form's - a new object; the data given is left as it was. */
export type Converter = (data: SavedData) => SavedData;

/** A workspace's JSON (`workspace.json` in a `.meno`), by the name it says it is (`format`). */
export const WORKSPACE = "meno-workspace";
/** Meno's own record of what is copied - on the clipboard, in a picture of it, in an Office object - by the name it says it is. */
export const RECORD = "meno-structure";
export type SavedKind = typeof WORKSPACE | typeof RECORD;

/**
 * What every file and copy says from now on, beside its form: the keys it keeps of its structures follow the ties of a small cage's
 * bridgeheads (ui utils/tiesSettled, which makes those of one that does not say it so). No form of its own: a Meno that knows nothing of it
 * opens the file as it did.
 */
export const TIES_FOLLOWED = { tiesFollowed: true } as const;

/** One form made the next: by one converter, or by several run in turn, each on what the one before it gives. */
export type Step = Converter | readonly Converter[];

/** The electron-pushing arrows as relations, and what no Meno of that form marked said so. */
const ELECTRONS_MARKED: Step = [electronsAsRelations, savedUnmarked];

/**
 * What version 0.1.37 wrote (a workspace's form 5, a copy's 3) made the next form, each thing asked once, in this order: the page's own
 * wedges first, so that a group under a label is read, as the file opens, beside centres that say what they are; the groups before what
 * reads which atoms a label's bonds are at (`arrangementsUntold`, and what the opening settles). And the unpaired electron it marked on
 * what a metal holds face-on, taken off. And each pair lent to a metal that it kept as a plain bond, a coordination bond. And, last, the
 * values it worked out and the steps it ran said to be asked of, as the structures they are of may be read otherwise now.
 */
const FROM_0_1_37: Step = [cageCentresMarked, groupsBoundAsDrawn, electronsOfMetals, pairsLentToMetals, valuesToRead];

/** Each arrow's atom map of its own structures, each arrow as long as its words drew it, each set of conformers copies may be in: marked, for the page that opens it. And a set that says no frame, said to be at its first. */
const MARKED_TO_READ: Step = [mapsOfEarlierForm, arrowsDrawnOut, conformersAsked, conformersShownAsSaved];

/**
 * Each kind's forms: the first a file of it may be in - a file that says no form is in it - and the converters, in order, each step from
 * one form to the next. The form written now is the one the last comes to.
 */
export const FORMS: Readonly<Record<SavedKind, { readonly first: number; readonly converters: readonly Step[] }>> = {
  [WORKSPACE]: {
    first: 1,
    // 1 to 2: a set's members kept by the file; 2 to 3: electron-pushing arrows as relations, and the page's counter of ids kept;
    // 3 to 4: a conversation's tools as one table of seven; 4 to 5: atom numbers as kinds - a drawn atom's map number shown, a map
    // number a plain number; 5 to 6, from what version 0.1.37 wrote: a cage's stereocentre on a ring that looks flat, with its wedge or
    // hashes, then a group under a label bound by its own atoms, one to a bond, and turned over with its label, and no unpaired electron
    // on a carbon a metal has it of, bound face-on, and each pair lent to a metal kept as a plain bond, a coordination bond;
    // 6 to 7: what the file leaves unsaid of the arrangement round a main-group atom of six bonds, and round a square-planar metal with an H
    // drawn on it, said to be so (a file of form 2 or before marked none of those it drew: said as it leaves that form); 7 to 8: each
    // arrow's atom map of its own structures, each arrow as long as it is drawn, and whether copies of one
    // conformer are in a set of them, and that one which says no frame is at its first
    converters: [setsFoundFromFrames, ELECTRONS_MARKED, conversationToolsAsOneTable, numbersAsKinds, FROM_0_1_37, arrangementsUntold, MARKED_TO_READ],
  },
  // 1 to 2: electron-pushing arrows as relations; 2 to 3: atom numbers as kinds; 3 to 4, from what version 0.1.37 wrote: a cage's
  // stereocentre on a ring that looks flat, then a group under a label, an electron a metal has and a pair lent to one, as a workspace's; 4 to 5: what it leaves unsaid of the arrangement
  // round such a centre; 5 to 6: each arrow's atom map of its own structures, and each as long as it is drawn, and whether copies are in a set of conformers
  [RECORD]: { first: 1, converters: [ELECTRONS_MARKED, numbersAsKinds, FROM_0_1_37, arrangementsUntold, MARKED_TO_READ] },
};

/** The form a kind is written in by this Meno. */
export function currentForm(kind: SavedKind): number {
  const f = FORMS[kind];
  return f.first + f.converters.length;
}

/**
 * Data read: in the form this Meno writes, saying so (`version`), and how many converters could not read what it held (`unread`), where any
 * could not - or why it cannot be read, in plain words, to follow "could not be read:".
 */
export type InCurrentForm = { data: SavedData; unread?: number } | { problem: string };

/**
 * Saved data of `kind` brought to the form this Meno writes: each converter from its form on run in turn, and the form it comes to
 * said (`version`). Data already in that form is given back as it is, the same object. Refused, with why: data of a form newer than
 * this Meno writes, saved by a newer Meno; a form that is no whole number from the first; data that is not Meno's of that kind.
 *
 * No converter keeps a file from opening: one that throws leaves the data as it was given it, the ones after it run on that, and it is
 * counted (`unread`) for the opening to say.
 */
export function inCurrentForm(data: unknown, kind: SavedKind): InCurrentForm {
  const what = kind === WORKSPACE ? "a workspace" : "a copy";
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { problem: `it is not ${what} Meno reads` };
  const d = data as SavedData;
  if (d.format !== kind) return { problem: `it is not ${what} Meno reads` };
  const { first, converters } = FORMS[kind];
  const now = first + converters.length;
  const form = d.version === undefined ? first : d.version;
  if (typeof form !== "number" || !Number.isSafeInteger(form) || form < first) return { problem: `it is not ${what} Meno reads` };
  if (form > now) return { problem: "it was saved by a newer Meno - update Meno to open it" };
  if (form === now) return { data: d };
  let out = d;
  let unread = 0;
  for (const converter of converters.slice(form - first).flat()) {
    try {
      out = converter(out);
    } catch {
      unread++;
    }
  }
  return { data: { ...out, version: now }, ...(unread ? { unread } : {}) };
}
