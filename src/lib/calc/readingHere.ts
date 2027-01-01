/** The readers and the plugins of the desktop app, as ./reading names them. */
import { chosenFailed, chosenWorker } from "../roles/chosen";
import { rememberOutput } from "./asks";
import { readDrawingFile, readOutput, readStructureFile } from "./read";
import type { Reading } from "./reading";

export const readingHere: Reading = {
  remember: (...of) => rememberOutput(...of),
  output: (...of) => readOutput(...of),
  structure: (...of) => readStructureFile(...of),
  drawing: (...of) => readDrawingFile(...of),
  smilesDrawn: async (smiles, signal) => {
    const chem = await chosenWorker("smiles");
    if (!chem) return null;
    return (signal ? chem.asking({ signal }) : chem).request("from_smiles", { smiles }).catch((e: unknown) => {
      throw signal?.aborted ? e : chosenFailed(e, "smiles", "SMILES");
    });
  },
};
