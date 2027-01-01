/**
 * What a copy of a drawing puts on the clipboard, and how: the app's own copy (./clipboardActions) and that of a page which only shows the
 * drawing (src/web/workspace/copying) alike. The clipboard is handed in; nothing of a page or a store is reached from here.
 */
import type { ClipItem, Flavor } from "../../../lib/clipboard";
import { smilesText } from "./chem/drawnText";
import type { Drawn } from "./store/types";

/** What a copy says where its molecules in 3D cannot be drawn: no picture of it made, its record and text forms copied. */
export const PICTURE_NOT_MADE = "No picture was made, as the molecules in 3D could not be drawn: what was copied can still be pasted into Meno.";
/** What a copy says where the clipboard took no picture of it, or none could be made: its record and text forms copied. */
export const PICTURE_NOT_COPIED = "No picture of what was copied is on the clipboard: it can be pasted into Meno, but not as a picture into another program.";

/** `part` in the forms that are not pictures: its record and its files as `written` gives them - utils/copyPaste `clipItems`, or utils/copyRecord `flatClipItems` where nothing is drawn in 3D - and its SMILES where the platform `takes` one beside them - none for what has none, as Copy as SMILES says of it. */
export function copyForms(part: Drawn, written: (part: Drawn) => ClipItem[], takes: ReadonlySet<Flavor> | null | undefined): ClipItem[] {
  const smiles = part.atoms.length && takes?.has("smiles") ? smilesText(part) : null;
  return [...written(part), ...(smiles && "smiles" in smiles ? [{ flavor: "smiles" as const, text: smiles.smiles }] : [])];
}

/**
 * `forms`, with `words` and `pictures`, put on the clipboard by `write`: "whole", or "no picture" where it took none of the pictures and
 * the forms went alone; "passed" where, by then, `stale` says a later copy has the clipboard, which is not written over. Throws where it takes nothing.
 */
export async function copyWritten(write: (items: ClipItem[]) => Promise<void>, forms: ClipItem[], words: readonly ClipItem[], pictures: readonly ClipItem[], stale: () => boolean = () => false): Promise<"whole" | "no picture" | "passed"> {
  try {
    await write([...forms, ...words, ...pictures]);
    return "whole";
  } catch (e) {
    // pictures the system took none of are left out, not the structure - and said, as nothing else shows it till a paste
    // (one of them refused is left out by the app, the others kept: clipboard.rs `put_each`)
    if (!pictures.length) throw e;
    if (stale()) return "passed";
    console.warn("the structure is copied without its pictures", e);
    await write(forms);
    return "no picture";
  }
}
