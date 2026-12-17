import { readSmiles } from "../../../../lib/chem/smiles";
import { valenceCounts } from "../../../../lib/chem/perception/hydrogens";
import { layout2D, type Layout2D } from "../../../../lib/layout/engine";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { emptyWorkspaceDocument, relayout } from "../document";
import type { Model } from "../store/types";
import { relayoutFrom } from "../chem/engineLayout";
import { layOut } from "../chem/layOut";

/**
 * A SMILES drawn as Meno's engine draws it, as a drawing on the page: its
 * atoms (ids from 1, in the SMILES's order), each with its charge and mass
 * number, the H's it writes on an atom where they are not those the page
 * counts there ([NH3] or [OH2] on a metal, [BH3]: its valence, as a file
 * sets one; an H-phosphonate's [PH](=O) none, the page counting that H), its
 * bonds Kekulé, laid out and wedged by the engine - the same
 * path Clean-up takes (`relayoutFrom`), given the SMILES's configurations
 * in place of a drawing's. Read by Meno's own reader (lib/chem/smiles): it
 * throws where the SMILES is not one it reads. Its sugars flat with wedges, as
 * the style's *Flat* draws them - the drawing a chemist starts a sugar from -
 * unless `sugars` asks for them as the workspace's first setting has them.
 * `typed`: as a SMILES typed, pasted or made by a step goes onto the page
 * (chem/fromSmiles `smilesDrawing`) - each atom class its atom's map number
 * ([CH3:1]: *Atom Class* numbers its atom), and a bracket atom left one or
 * two short of the H's the page counts there a radical, one unpaired
 * electron a doublet ([O] of TEMPO, [CH3]), two a triplet ([CH2]), as a
 * MOL file's RAD gives them; more, none ([C]).
 */
export function drawnFromSmiles(smiles: string, sugars: "flat" | "chairs" = "flat", typed = false): Model {
  const { model, laid, job } = toLay(smiles, sugars, typed);
  return drawnAs(model, job, layout2D(laid));
}

/**
 * `drawnFromSmiles`, laid out off the thread the page runs on (chem/layOut `layOut`, the engine's worker): the same drawing, the page
 * not held while a large structure is laid out - as a SMILES typed, pasted or made by a step, and a name's found SMILES, are drawn.
 * Refused as `drawnFromSmiles` throws, where the engine cannot lay it out.
 */
export async function drawnFromSmilesOff(smiles: string, sugars: "flat" | "chairs" = "flat", typed = false): Promise<Model> {
  const { model, laid, job } = toLay(smiles, sugars, typed);
  return drawnAs(model, job, await layOut(laid));
}

/** What `drawnFromSmiles` lays out: its model, the engine's input and the job that reads the engine's answer back onto the model. */
function toLay(smiles: string, sugars: "flat" | "chairs", typed: boolean) {
  const s = readSmiles(smiles);
  const input = smilesInput(smiles);
  // (the H's the page counts on each atom of the drawing, as it counts them on any drawing - the core's one count over its bonds, a P's
  //  or an S's valence chosen by its bonds to non-metals - and its bonds' orders summed: an atom whose written H's are the page's own
  //  count keeps no valence, one whose are not keeps the sum and its H's)
  const counts = valenceCounts(
    s.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) })),
    input.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
  );
  const written = (i: number) => {
    const { hs } = s.atoms[i];
    return hs == null || hs === counts.hs[i] ? {} : { valence: Math.round(counts.sum[i]) + hs };
  };
  const asTyped = (i: number) => {
    if (!typed) return {};
    const { hs, cls } = s.atoms[i];
    const short = hs == null ? 0 : counts.hs[i] - hs;
    return { ...(cls ? { map: cls } : {}), ...(short === 1 ? { radical: "doublet" as const } : short === 2 ? { radical: "triplet" as const } : {}) };
  };
  const model: Model = {
    atoms: s.atoms.map((a, i) => ({ id: i + 1, el: a.el, x: 0, y: 0, r: 0.9, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...written(i), ...asTyped(i) })) as Model["atoms"],
    bonds: input.bonds.map((b, k) => ({ id: 1000 + k, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
  };
  // (and which donors of a metal its mark puts across - for the engine to lay a chelated metal out so, where it can: lib/layout/ringSystem)
  const marked = s.arrangements ? { ...input, arrangements: s.arrangements } : input;
  const laid = sugars === "flat" ? { ...marked, sugarsFlat: true as const } : marked;
  // (a metal its mark gives the arrangement of is not marked as one nobody gave: chem/engineLayout `relayoutFrom`)
  const arranged = new Set((s.arrangements ?? []).map((x) => x.metal + 1));
  const job = { input: laid, ids: model.atoms.map((a) => a.id), folded: new Map<number, number[]>(), ...(arranged.size ? { arranged } : {}) };
  return { model, laid, job };
}

/** `model` laid out as the engine laid it out (`laidOut`), read back through `job` (chem/engineLayout `relayoutFrom`). */
function drawnAs(model: Model, job: ReturnType<typeof toLay>["job"], laidOut: Layout2D): Model {
  const change = relayoutFrom(model, model, job, laidOut);
  return relayout({ ...emptyWorkspaceDocument(), model, nextId: 2000 }, change).model;
}
