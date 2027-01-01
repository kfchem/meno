import { isConditionWord } from "../../../../lib/chem/conditionWords";
import { formulaNotReadSaid } from "../../../../lib/chem/formulaNotRead";
import { isCommonCompound } from "../../../../lib/chem/reagents";
import { DEFAULT_STYLE_CHOICE, styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { readClipboard, readDrop, type ClipItem, type Flavor } from "../../../../lib/clipboard";
import { structureInPicture } from "../structureInPicture";
import type { Drawn } from "../store/types";
import { readRecord, readMarkedSmiles } from "../utils/copyPaste";
import { drawnOf, processFileContent } from "../utils/io";
import { drawingOfFile } from "../utils/drawingFiles";
import { joinedSmiles, looksLikeSmiles, plainlyNoSmiles } from "../utils/looksLikeSmiles";
import { noCompoundSaid, readsAsName } from "../utils/readsAsName";
import { templateDrawing, templateNamed } from "../utils/templates";
import { SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import { compoundBeforeSmiles, isLetterLine, isPeptideLine, wholeByName } from "./resolve";
import { readWorkspace } from "../utils/workspace";
import { kindOfFile } from "../../../../lib/calc/probe";
import { kindOf, MENO_KINDS, type Kind } from "../../../../lib/io/kinds";
import { namedArriving, opensDrawn, smilesArriving } from "./cleaningAsked";
import type { Arrived } from "./openSaid";
import { compoundNamed } from "./namesTyped";

/**
 * The structure on the clipboard, if there is one, from the first of:
 * - Meno's own record of it, or the object for Office that holds it (on
 *   Windows, Word and PowerPoint copy one they hold with it; on a Mac,
 *   Word and PowerPoint hand over its storage);
 * - a picture Meno made of it - Office's clip format, handed back by Word
 *   or PowerPoint when the picture is copied there, or a PNG, or the one in
 *   the HTML beside a PNG, as a browser's page has it copied;
 * - an RXN file another program put there, laid out as a scheme;
 * - a MOL file another program put there;
 * - a SMILES, given as one;
 * - plain text, read as what it is (lib/io/kinds) - an RXN, MOL, SD or XYZ
 *   file, a calculation's output, Meno's own record - or else as a SMILES,
 *   but for a compound chemists write so (./resolve `compoundBeforeSmiles`),
 *   or a molecule the dictionary has by that name (./resolve `wholeByName`) -
 *   a common compound's the chemist has a template by, that template.
 * Null when there is nothing that reads as a structure. A SMILES comes laid
 * out, the stereo it leaves open still to be asked (`Arrived.opens`); what
 * is worked out for it is dropped with `signal`, and `laying` told as its
 * layout begins - more than once where a text tried as a SMILES is then
 * laid out by its name (toluene): one thing being laid out all the same.
 */
export async function structureOnClipboard(style?: DrawingStyle, signal?: AbortSignal, laying?: () => void): Promise<(Drawn & Partial<Arrived>) | null> {
  return structureIn(readClipboard, true, style, signal, laying);
}

/**
 * The structure in what was just dropped on the page - a picture or an
 * object dragged out of Word or PowerPoint - read as a paste reads the
 * clipboard, but for plain text: a dragged file's path, say, is no SMILES.
 */
export async function structureInDrop(): Promise<Drawn | null> {
  return structureIn(readDrop, false);
}

async function structureIn(
  read: (flavors: Flavor[]) => Promise<ClipItem | null>,
  withText: boolean,
  style?: DrawingStyle,
  signal?: AbortSignal,
  laying?: () => void,
): Promise<(Drawn & Partial<Arrived>) | null> {
  const own = await read(["meno", "embed"]);
  const record = own?.text != null ? readRecord(own.text) : null;
  if (record) return record;
  for (const flavor of ["object", "gvml", "png"] as const) {
    const picture = await read([flavor]);
    const found = picture && (await structureInPicture(picture));
    if (found) return found;
    // (copied in a browser's page, which writes a PNG anew without its record: the HTML beside it has the picture as Meno made it - lib/pictureHtml)
    if (flavor !== "png" || !picture || !withText) continue;
    const beside = await read(["html"]).catch(() => null);
    const kept = beside && (await structureInPicture(beside));
    if (kept) return kept;
  }
  const rxn = await read(["rxn"]);
  if (rxn?.text) {
    const reaction = await processFileContent("clipboard.rxn", rxn.text, MENO_KINDS.rxn).catch(() => null);
    if (reaction) return drawnOf(reaction);
  }
  if (!withText) {
    const mol = await read(["mol"]);
    if (!mol?.text) return null;
    return asKind(mol.text, kindOf("", mol.text) ?? MENO_KINDS.mol, "dropped");
  }
  // (a MOL file first, which keeps where its atoms are; then a SMILES, said to be one; then plain text)
  const item = await read(["mol", "smiles", "text"]);
  const text = item?.text;
  if (!item || text == null) return null;
  const arriving = (smiles: string) => {
    laying?.();
    return smilesArriving(smiles, style, "ignore", signal);
  };
  if (item.flavor === "smiles") return smilesGiven(text, arriving);
  // (a MOL file's flavour holding an RXN file is read as one: it starts $RXN;
  // told as Open and a drop tell it - a calculation's output a plugin not
  // added reads named so, to be added)
  const kind = (await kindOfFile("", text)) ?? (item.flavor === "mol" ? MENO_KINDS.mol : null);
  if (kind) return asKind(text, kind, "clipboard");
  const smiles = looksLikeSmiles(text) ? text.trim() : joinedSmiles(text);
  // (no SMILES: what Quick Add's field makes of it - a molecule of the dictionary's by its name, drawn as the field draws it; its other
  //  words for one - THF, K2CO3 - words, as they came; and a name rather than a SMILES with a slip in it said as the field says it)
  const byName = async (label: string) => {
    // (a template of the chemist's own by a common compound's name before that compound, as in the field)
    const own = isCommonCompound(label) ? templateNamed(text) : null;
    const kept = own && templateDrawing(own.template);
    if (kept) return kept;
    laying?.();
    const drawn = await namedArriving(label, style ?? styleOf(DEFAULT_STYLE_CHOICE), signal);
    return { ...drawn, opens: opensDrawn(drawn) };
  };
  // (a name nothing else here reads, read by Meno itself: one compound is laid out as its SMILES is; the several a name can be of are
  //  thrown as their list, which is shown as a list of SMILES is, as names on several lines are - ../clipboardActions)
  const asNamed = async (name: string) => {
    const compound = await compoundNamed(name, signal);
    return compound && compound !== "unread" ? arriving(compound.smiles) : compound;
  };
  if (!smiles) {
    const known = NAME.test(text.trim()) ? wholeByName(text) : null;
    return known ? (known.named ? byName(known.label) : null) : asNamed(text).then((found) => (found === "unread" ? null : found));
  }
  // (a reagent's formula that is a SMILES too - CO, NBS - is words, as CO2 is; given as a SMILES, or by Meno's own Copy as SMILES, it is that)
  if (compoundBeforeSmiles(smiles) && readMarkedSmiles(own?.text) !== smiles) return null;
  return arriving(smiles).catch(async (e: unknown) => {
    if (!(e instanceof SmilesNotRead)) throw e;
    const known = wholeByName(smiles);
    if (known) return known.named ? byName(known.label) : null;
    // (a scheme's words - reflux, overnight, rt, 10%, a peptide's line - are words: Ac-Phe-OMe, whose letters are a name's, too)
    if (isConditionWord(smiles) || isPeptideLine(smiles) || isLetterLine(smiles)) return null;
    const formula = formulaNotReadSaid(smiles);
    if (formula) throw new Error(formula.said);
    const compound = await asNamed(smiles);
    // (not read in time: words - that there is no such compound is not known)
    if (compound) return compound === "unread" ? null : compound;
    if (readsAsName(smiles)) throw new Error(noCompoundSaid(smiles));
    if (plainlyNoSmiles(smiles)) return null;
    throw e;
  });
}

/** A text short enough, on its one line, to be a name with a comma or a space in it: 1,4-dioxane. */
const NAME = /^.{1,80}$/;

/** A calculation's output in a text (lib/calc/probe `outputKindIn`) - pasted, or a text's in the column - read as a file of its kind opened is, named as where it came from is (`from`: "Pasted text", the text's own name): its reader's, or, where only a plugin not added reads it, failing with what says which, by that name. */
export async function structureInOutput(text: string, kind: Kind, from: string): Promise<Drawn | null> {
  return drawnOf(await processFileContent(from, text, kind));
}

/** Text read as the kind it is: Meno's own record or workspace as they are, a drawing a plugin's reader gives as that record, anything else as a file of that kind named for where it came from. */
async function asKind(text: string, kind: Kind, from: string): Promise<Drawn | null> {
  if (kind.id === MENO_KINDS.record.id) return readRecord(text);
  if (kind.id === MENO_KINDS.workspace.id) return readWorkspace(text)?.drawn ?? null;
  if (kind.drawing) return drawingOfFile("Pasted text", text, kind);
  return drawnOf(await processFileContent(`${from}${kind.extensions[0] ?? ""}`, text, kind));
}

/** What says a SMILES flavour holding several, each on its line, is no one structure: none of them chosen, none dropped unsaid. A paste on the page shows them as a list (utils/smilesList), and says this only where they are none. */
export const SEVERAL_SMILES = "The clipboard holds several lines given as SMILES, and fewer than two of them can be read.";

/**
 * A SMILES given as one (the `smiles` flavour): read as a SMILES typed in,
 * by Meno's own reader - a name after it, past a space, its own, as SMILES
 * writes one, and left unread; none where it is empty; refused, saying so,
 * where it holds more than one line - but for one SMILES broken over two
 * (utils/looksLikeSmiles `joinedSmiles`).
 */
async function smilesGiven(text: string, arriving: (smiles: string) => Promise<Arrived>): Promise<Arrived | null> {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const one = lines.length > 1 ? joinedSmiles(text) : lines[0];
  if (lines.length > 1 && !one) throw new Error(SEVERAL_SMILES);
  return one ? arriving(one) : null;
}
