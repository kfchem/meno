/** A structure put down by its name, as the dictionary has it: laid out by the one door every structure placed is (./cleanUp). */
import { aloneInput, labelRead } from "../../../../lib/chem/abbreviationPlace";
import type { DrawingStyle } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { asKeptLaid, asKeyLays, complexPlaced, inStyle } from "./cleanUp";
import { compoundKept, lettersTakeMore } from "./complexesKept";
import { layOut } from "./layOut";

/**
 * What the dictionary has by the name `label`, as it is put down by Quick
 * Add, in `style`: a complex's finished drawing, where that is kept
 * (chem/complexesKept); else as `namedDrawn` draws it, laid out off the
 * thread the page is drawn on, and a complex whose groups lie on something
 * so as one typed as a SMILES is (chem/cleanUp `complexPlaced`). One
 * compound of several metals whose formula does not say which ligands hold
 * them together - Fe3(CO)12 - is put down as its words, with its formula
 * known, never as so many compounds. Let go of with `signal`.
 */
export async function namedArriving(label: string, style: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  const s = labelRead(label, []);
  // (one compound of several metals whose formula does not say what holds them is its words: lib/chem/ligands `untold`)
  if (!s || s.untold) return namedDrawn(label);
  // (as it was made, in every style whose letters have the room there; else laid out once more, its names as they are)
  const kept = await compoundKept(s);
  if (kept) return lettersTakeMore(style) ? inStyle(kept, style, signal) : kept;
  const laid = await asKeyLays(await complexPlaced(namedDrawn(label, undefined, await layOut(aloneInput(s), signal)), style, signal), style, signal);
  // (another name, whose atoms are told in another order, may be one kept all the same)
  return asKeptLaid(laid, style, signal);
}
