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
import { cageCentresMarked } from "./cageCentresMarked";
import { conversationToolsAsOneTable } from "./conversationToolsAsOneTable";
import { electronsAsRelations } from "./electronsAsRelations";
import { mapsOfEarlierForm } from "./mapsOfEarlierForm";
import { numbersAsKinds } from "./numbersAsKinds";
import { setsFoundFromFrames } from "./setsFoundFromFrames";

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
 * Each kind's forms: the first a file of it may be in - a file that says no form is in it - and the converters, in order, each from one
 * form to the next. The form written now is the one the last comes to.
 */
const FORMS: Record<SavedKind, { first: number; converters: readonly Converter[] }> = {
  [WORKSPACE]: {
    first: 1,
    // 1 to 2: a set's members kept by the file; 2 to 3: electron-pushing arrows as relations, and the page's counter of ids kept;
    // 3 to 4: a conversation's tools as one table of seven; 4 to 5: atom numbers as kinds - a drawn atom's map number shown, a map
    // number a plain number; 5 to 6: a cage's stereocentre on a ring that looks flat, with its wedge or hashes;
    // 6 to 7: what the file leaves unsaid of the arrangement round a main-group atom of six bonds, and round a square-planar metal with an H
    // drawn on it, said to be so (a file of form 2 or before marked none of those it drew: said as it leaves that form); 7 to 8: each
    // arrow's atom map of its own structures
    converters: [setsFoundFromFrames, electronsMarked, conversationToolsAsOneTable, numbersAsKinds, cageCentresMarked, arrangementsUntold, mapsOfEarlierForm],
  },
  // 1 to 2: electron-pushing arrows as relations; 2 to 3: atom numbers as kinds; 3 to 4: a cage's stereocentre on a ring that looks flat,
  // with its wedge or hashes; 4 to 5: what it leaves unsaid of the arrangement round such a centre; 5 to 6: each arrow's atom map of its
  // own structures
  [RECORD]: { first: 1, converters: [electronsMarked, numbersAsKinds, cageCentresMarked, arrangementsUntold, mapsOfEarlierForm] },
};

/** The electron-pushing arrows as relations, and what no Meno of that form marked said so. */
function electronsMarked(data: SavedData): SavedData {
  return savedUnmarked(electronsAsRelations(data));
}

/** The form a kind is written in by this Meno. */
export function currentForm(kind: SavedKind): number {
  const f = FORMS[kind];
  return f.first + f.converters.length;
}

/** Data read: in the form this Meno writes, saying so (`version`) - or why it cannot be, in plain words, to follow "could not be read:". */
export type InCurrentForm = { data: SavedData } | { problem: string };

/**
 * Saved data of `kind` brought to the form this Meno writes: each converter from its form on run in turn, and the form it comes to
 * said (`version`). Data already in that form is given back as it is, the same object. Refused, with why: data of a form newer than
 * this Meno writes, saved by a newer Meno; a form that is no whole number from the first; data that is not Meno's of that kind.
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
  for (let k = form - first; k < converters.length; k++) out = converters[k](out);
  return { data: { ...out, version: now } };
}
