/**
 * Words on the page made an atom label (docs/EDITOR-2D.md, *Text*, *Made an atom label*): the words of a text box read as a label typed
 * on an atom is read (utils/labelTyping `readLabel`, store `writeLabel`) - an element with its charge, a group, a formula, an ion
 * written whole (PF6-), a reagent - and, where they read so, the text box replaced at its place by one atom carrying that label: a
 * structure of its own, counted in formulas and SMILES as any label is. One step, which one undo takes back, the words as they were.
 * Words that read as nothing - "cat.", "rt", a sentence - make none, and why is said.
 */
import { abbreviationOf, labelRefused, readsAsNothing } from "../../../../lib/chem/abbreviations";
import { hydrogensKept } from "../../../../lib/chem/labelOnBonds";
import type { AtomChem } from "../../../../lib/chem/molecule";
import { rAtomTyped } from "../../../../lib/chem/rNumbers";
import { styleOf } from "../../../../lib/chem/style";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { addAtom, groupHeldAt, removeCaption, setAtomChemistry, type WorkspaceDocument } from "../document";
import { putInPlace } from "../presenting/slideSteps";
import { documentOf, type EditorStore } from "../store";
import { labelBoxes } from "../utils/freePlace";
import { readLabel } from "../utils/labelTyping";

/** Words quoted in what is said of them up to this many characters; longer, they are "These words". */
const QUOTED = 24;

/**
 * The label words make (`label`), or why they make none (`why`). Read as a label typed on an atom is: full-width letters as the
 * ordinary ones, and a minus sign as the hyphen a keyboard types - the label Meno writes of an ion itself (PF6-), so that a Clean-up
 * finds it as it would write it.
 */
export function labelOfWords(text: string): { label: string } | { why: string } {
  const words = text.normalize("NFKC").trim().replace(/\u2212/g, "-");
  const said = words.length <= QUOTED && !/\n/.test(words) ? `"${words}"` : "These words";
  const read = readLabel(words, isElementSymbol);
  if (read.kind === "charge") return { why: `${said} is a charge alone, with no atom to carry it.` };
  if (labelRefused(words)) return { why: `${said} is not read as written: draw it to give it its structure.` };
  if (read.kind === "text" && readsAsNothing(words)) return { why: `${said} ${said === "These words" ? "are" : "is"} not an element, a group or a formula Meno reads.` };
  return { label: words };
}

/**
 * What the atom labelled `label`, standing alone, is - as `writeLabel` makes a label typed on an atom: a group named as an element is
 * (Ac, Pr, Ts) the group, held; an element's symbol that element, with its charge and mass number, a carbon written out; R1 an
 * Rgroup; anything else the label as it is.
 */
function chemistryOf(d: WorkspaceDocument, id: number, label: string): AtomChem {
  const read = readLabel(label, isElementSymbol);
  // (NaH: the hydride, its letters kept)
  if (hydrogensKept(label, false)) return { el: label };
  if (read.kind === "element" && isElementSymbol(label) && abbreviationOf(label)) return { el: label, abbrev: groupHeldAt(d, id, label) };
  if (read.kind === "element") return { el: read.el, charge: read.charge, isotope: read.isotope, ...(read.el === "C" ? { shown: true as const } : {}) };
  const rgroups = rAtomTyped(label);
  if (rgroups) return { el: "R#", rgroups };
  return { el: label };
}

/**
 * `doc` with the words `id` replaced by one atom labelled as they read (`labelOfWords`), its letters where the words were - the
 * middle of the label's ink at the words' middle - and bonded to nothing; unchanged where there are no such words or they read as
 * nothing.
 */
export function wordsMadeLabel(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const words = doc.captions?.find((c) => c.id === id);
  if (!words) return doc;
  const read = labelOfWords(words.text);
  if ("why" in read) return doc;
  const atom = doc.nextId;
  const added = addAtom(removeCaption(doc, id), 0, 0);
  const made = setAtomChemistry(added, atom, chemistryOf(added, atom, read.label));
  // (every label read so has letters: an element's symbol, a carbon written out, R1, a group's name)
  const [ink] = labelBoxes({ atoms: made.model.atoms.filter((a) => a.id === atom), bonds: [] }, styleOf(made.style));
  const at = { x: words.x - (ink.x0 + ink.x1) / 2, y: words.y - (ink.y0 + ink.y1) / 2 };
  const placed = { ...made, model: { ...made.model, atoms: made.model.atoms.map((a) => (a.id === atom ? { ...a, ...at } : a)) } };
  // (a slide's steps on the words: on the atom)
  return putInPlace(placed, () => [{ was: [{ thing: "caption", id }], now: [{ structure: atom }] }]);
}

/** What *Make atom label*, on the menu of words `id`, does - or why it does nothing there; none where there are no such words. */
export function atomLabelOffered(store: EditorStore, id: number): { run: () => void } | { why: string } | undefined {
  const words = store.getState().captions.find((c) => c.id === id);
  if (!words) return undefined;
  const read = labelOfWords(words.text);
  if ("why" in read) return read;
  return { run: () => void documentOf(store)?.edit("make atom label", (d) => wordsMadeLabel(d, id)) };
}
