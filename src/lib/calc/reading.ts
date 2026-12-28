/**
 * What reads a file, or a SMILES, that Meno's own drawing code does not:
 * the readers of calculation output and the plugins, named here by what is
 * asked of them, and filled in by the shell as it starts
 * (lib/platform/startReaders) - so that the document, and what it calls, run on
 * none of them. Where nothing is filled in - a browser page, a script, a
 * worker - a file that needs a reader is one nothing reads, said in the same
 * words (./found `nothingReads`); a structure's own file (MOL, SD, RXN, XYZ)
 * is still read, by Meno.
 */
import type { rememberOutput } from "./asks";
import { nothingReads, structuresFound } from "./found";
import type { readDrawingFile, readOutput, readStructureFile } from "./read";
import type { IsomerConfiguration } from "../chem/stereoOpen";

export type Reading = {
  /** An opened output kept for the session (./asks `rememberOutput`). */
  remember: typeof rememberOutput;
  output: typeof readOutput;
  structure: typeof readStructureFile;
  drawing: typeof readDrawingFile;
  /** Whether a plugin that reads SMILES is at hand already, nothing set up or asked for it; and a SMILES as it draws it. */
  smilesAtHand(): Promise<boolean>;
  smilesDrawn(smiles: string): Promise<{ molblock: string; configuration?: IsomerConfiguration }>;
};

/** What each comes to where nothing is filled in. */
export const NOTHING_READS: Reading = {
  remember: (name) => Promise.reject(nothingReads(name)),
  output: (name) => Promise.reject(nothingReads(name)),
  // (Meno's own reading, loaded the first time such a file comes)
  structure: async (name, text, kind) => structuresFound(await (await import("./builtin")).menoReader().read(kind.id, name, text), "Meno", name || "the file"),
  drawing: (name) => Promise.reject(nothingReads(name || "the file")),
  smilesAtHand: async () => false,
  smilesDrawn: () => Promise.reject(new Error("No plugin added reads SMILES.")),
};

let here: Reading = NOTHING_READS;

/** Asked as a thing is read, never as a module loads: the shell may not have filled it in yet. */
export const reading = (): Reading => here;

/** Called by the shell as it starts, before anything is read; and by a test. */
export function fillReading(r: Reading): void {
  here = r;
}
