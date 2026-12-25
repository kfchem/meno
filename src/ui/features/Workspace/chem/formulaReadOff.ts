/**
 * A molecule in 3D read as a formula where the page does not wait on it: a small one here, at once; a larger one in a worker
 * (./formulaReadWorker), by the one rule such workers go by (lib/work/keptWorker). Where there are no workers - tests - here too.
 */
import { keptWorker } from "../../../../lib/work/keptWorker";
import { formulaRead, type FormulaAsked, type FormulaRead } from "./formulaRead";

/**
 * The most atoms a molecule in 3D is drawn as a formula of. The slowest kind measured, a crystal of diamond with hydrogens on its faces,
 * each of its carbons asked whether it is a stereocentre, is read in half a second at so many; a stretch of a protein or a sheet of
 * graphene in 25 ms. Past it the time grows by far more than the atoms: a haemoglobin of 9,000 took minutes.
 */
export const MOST_DRAWN = 750;

/** The most atoms read here: 30 ms of the slowest kind. */
const HERE = 150;

const worker = keptWorker<{ asked: FormulaAsked }, { formula: FormulaRead }>(() => new Worker(new URL("./formulaReadWorker.ts", import.meta.url), { type: "module" }), { most: 20_000 });

/** `formulaRead`, off the page for a molecule of more than a few atoms. */
export async function formulaReadOff(...asked: FormulaAsked): Promise<FormulaRead> {
  if (typeof Worker === "undefined" || asked[0].length <= HERE) return formulaRead(...asked);
  return (await worker.ask({ asked })).formula;
}
