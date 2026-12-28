/**
 * What reads a file, or a SMILES, that Meno's own drawing code does not:
 * the readers of calculation output and the plugins, named here by what is
 * asked of them, and filled in by the shell as it starts
 * (lib/platform/startReaders) - so that the document, and what it calls, run on
 * none of them. Where nothing is filled in - a browser page, a script, a
 * worker - Meno reads by itself what it always reads by itself (./menoKinds:
 * a structure's own file, a cube, a WFX file); a file only a plugin reads is
 * one nothing reads, said in the same words (./found `nothingReads`).
 */
import type { Kind } from "../io/kinds";
import { nothingReads } from "./found";
import { MENO_READ_KINDS } from "./menoKinds";
import { rememberOutput } from "./outputsHeld";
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

const readByMeno = (kind: Kind) => (MENO_READ_KINDS as readonly string[]).includes(kind.id);

/** What each comes to where nothing is filled in: Meno's own reading, loaded the first time such a file comes, and no plugin's. */
export const MENO_ALONE: Reading = {
  remember: rememberOutput,
  output: async (name, text, kind) => {
    if (!readByMeno(kind)) throw nothingReads(name);
    return (await import("./menoAlone")).menoOutput(name, text, kind);
  },
  structure: async (name, text, kind) => (await import("./menoAlone")).menoStructure(name, text, kind),
  drawing: (name) => Promise.reject(nothingReads(name || "the file")),
  smilesAtHand: async () => false,
  smilesDrawn: () => Promise.reject(new Error("No plugin added reads SMILES.")),
};

let here: Reading = MENO_ALONE;

/** Asked as a thing is read, never as a module loads: the shell may not have filled it in yet. */
export const reading = (): Reading => here;

/** Called by the shell as it starts, before anything is read; and by a test. */
export function fillReading(r: Reading): void {
  here = r;
}
