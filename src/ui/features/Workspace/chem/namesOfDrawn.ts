/** The names of the structures drawn, as Copy as name writes them: Meno's own (lib/chem/names), worked out off the page's thread. */
import { noConfiguration, noStructure } from "../../../../lib/chem/names/refusals";
import type { Model } from "../store/types";
import { structureInputOf } from "./identityOf";
import { namesWritten } from "./patternOff";
import { structuresIn } from "./structuresIn";

/** The names, one a line, and what is said of them where one may not be the preferred one; or why there are none to copy. */
export type NamesOfDrawn = { text: string; said?: string } | { why: string };

/** A name a line for each structure of `drawn`, in the order Copy as SMILES writes them: none where one of them has none - a list that leaves one out would be read as whole. */
export async function namesOfDrawn(drawn: Model, signal?: AbortSignal): Promise<NamesOfDrawn> {
  const structures = structuresIn(drawn, drawn.atoms.map((a) => a.id)).map((s) => structureInputOf(s));
  if (!structures.length) return { why: noStructure };
  if (structures.some((s) => s.unread.length)) return { why: noConfiguration };
  const written = await namesWritten(structures.map((s) => s.input), signal);
  const none = written.flatMap((w) => ("none" in w ? [w.none] : []));
  if (none.length) return { why: written.length > 1 ? `${none.length} of ${written.length} structures: ${none[0]}` : none[0] };
  const names = written.flatMap((w) => ("name" in w ? [w] : []));
  const sure = names.every((w) => w.preferred);
  return { text: names.map((w) => w.name).join("\n"), ...(sure ? {} : { said: names.length > 1 ? "Right names, though one may not be the preferred one." : "A right name, though it may not be the preferred one." }) };
}
