/** The readers and the plugins of the desktop app, as ./reading names them. */
import { chemAtHand, chemWorker } from "../roles/worker";
import { rememberOutput } from "./asks";
import { readDrawingFile, readOutput, readStructureFile } from "./read";
import type { Reading } from "./reading";

export const readingHere: Reading = {
  remember: rememberOutput,
  output: readOutput,
  structure: readStructureFile,
  drawing: readDrawingFile,
  smilesAtHand: () => chemAtHand("smiles"),
  smilesDrawn: async (smiles) => (await chemWorker("smiles")).request("from_smiles", { smiles }),
};
