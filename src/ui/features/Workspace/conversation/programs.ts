/**
 * The programs a conversation's commands start on this computer (docs/CONVERSATIONS.md, *3D structures and figures read*): those the
 * person's own *3D structure* and *Read as structure* start, asked the same way - the plugin that fills the conformers role
 * and one chosen to find stereoisomers, with the options chosen in Settings (chem/asked3d), and Meno's own reader of a figure or a picture
 * (utils/readFigure). Never a step's run, and no program of their own: a test puts its own in their place (`setPrograms`), as it puts
 * its scripted model in place of a model plugin (conversation/connections).
 */
import type { Asked3D } from "../chem/asked3d";
import type { FigureSource } from "../components/readStructure";
import { need } from "../parts/registry";
import type { FigureResult, Unread } from "../utils/figurePlaces";

export type Programs = {
  /** The workers a 3D structure is made by, and the options they are asked with - let go of when `signal` ends. */
  asked3d(signal: AbortSignal): Promise<Asked3D>;
  /** A PDF's figure or a picture read as *Read as structure* reads it: by Meno's own reader - or, asked, the plugin chosen to read pictures - its structure, or why none. */
  read(source: FigureSource, by?: "plugin"): Promise<FigureResult | Unread>;
};

let put: Programs | null = null;

/** The programs as they are: the page's own, or a test's. */
export async function programsNow(): Promise<Programs> {
  if (put) return put;
  // (loaded as they are first asked for: what reaches the plugins' workers and the reader is the page's, never loaded for a conversation that asks none)
  const [{ asked3d }, { readBox, readPicture }] = await Promise.all([import("../chem/asked3d"), need("pictureReading")]);
  return { asked3d, read: (s, by) => ("picture" in s ? readPicture(s.picture, by) : readBox(s.sha256, s.page, s.box, undefined, by)) };
}

/** A test's programs in place of the page's; none, the page's again. */
export function setPrograms(next: Programs | null): void {
  put = next;
}
