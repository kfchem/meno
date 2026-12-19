/**
 * *Clean up with options*, *Hydrogens* (lib/chem/cleanUpOptions; docs/LAYOUT-2D.md, *Fewer H's, or none*), at the one door: the level
 * asked given to the engine with the structure, and, with none asked, which of the H's it still draws are there only because nothing
 * else states their centres - each kept, and said so by the structure's one mark (utils/layoutMarks `hKeptMark`).
 */
import type { CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import type { Layout2D } from "../../../../lib/layout/engine";
import type { LayoutJob } from "./engineLayout";

/** `job` with the H's at its stereocentres drawn as `hydrogens` asks: as it is for *Auto*, the engine's own rules. */
export function withHydrogensAsAsked(job: LayoutJob, hydrogens: CleanUpOptions["hydrogens"]): LayoutJob {
  return hydrogens === "auto" ? job : { ...job, input: { ...job.input, stereoHydrogens: hydrogens } };
}

/**
 * The centres, by the job's atoms, whose H `laid` draws though none was asked (`LayoutInput.stereoHydrogens` "none"): every H it
 * draws but one the page refers to (`LayoutAtom.hydrogenDrawn`), which is drawn under every choice. None where H's were asked.
 */
export function hydrogensKept(job: LayoutJob, laid: Pick<Layout2D, "hydrogens">): Set<number> {
  if (job.input.stereoHydrogens !== "none") return new Set();
  return new Set(laid.hydrogens.flatMap((h) => (job.input.atoms[h.on]?.hydrogenDrawn ? [] : [h.on])));
}
