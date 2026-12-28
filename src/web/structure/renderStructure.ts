/**
 * A structure given as text, drawn as Meno draws it, as an SVG: what an element in a site's page shows, and what a build writes into a page
 * beforehand (docs/ARCHITECTURE.md, *Meno in a browser page*). One function, with no window needed and nothing fetched, the same text
 * wherever it runs. No chemistry and no drawing is defined here: a SMILES is laid out through the app's one door, a molfile's or an RXN
 * file's atoms stay where they are, and the picture is the one the app exports (./boundary.test.ts, ./reach.test.ts).
 */
import * as layout from "./layout";
import { pictured, type StructureOptions, type StructureShown } from "./picture";
import * as reader from "./reader";

export type { StructureOptions, StructureShown } from "./picture";

/** `input` - a SMILES, a molfile or an RXN file, told by what it holds as Open tells it - drawn whole, or why it is not. */
export async function renderStructure(input: string, options: StructureOptions = {}): Promise<StructureShown> {
  const shown = await pictured(input, options, { layOut: async () => layout, reader: async () => reader });
  return shown.svg === null ? shown : { svg: shown.svg, said: shown.said };
}
