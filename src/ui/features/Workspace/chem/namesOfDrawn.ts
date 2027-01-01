/** The names of the structures drawn, as Copy as name writes them: Meno's own (lib/chem/names), worked out off the page's thread. */
import { noConfiguration, noStructure } from "../../../../lib/chem/names/refusals";
import type { NameWritten } from "../../../../lib/chem/names/write";
import type { Model } from "../store/types";
import { keyOfPart, partOf, type NamedHere } from "../utils/nameFollows";
import { structureInputOf } from "./identityOf";
import { namesWritten } from "./patternOff";
import { structuresIn } from "./structuresIn";

/** The names, one a line, and what is said of them where one may not be the preferred one; or why there are none to copy. */
export type NamesOfDrawn = { text: string; said?: string } | { why: string };

const NOT_SURE = "A right name, though it may not be the preferred one.";
const ONE_NOT_SURE = "Right names, though one may not be the preferred one.";

/** The name of each of `parts`, a structure each, or why it has none: one whose wedges cannot be read has none. */
export async function namesOfParts(parts: readonly Model[], signal?: AbortSignal): Promise<NameWritten[]> {
  const inputs = parts.map((p) => structureInputOf(p));
  const asked = inputs.filter((s) => !s.unread.length);
  const written = asked.length ? await namesWritten(asked.map((s) => s.input), signal) : [];
  return inputs.map((s) => (s.unread.length ? { none: noConfiguration } : written[asked.indexOf(s)]));
}

/** The names of the structures of `model` that the atoms `atoms` are in, one each, to be put on the page; and what is said of them, or why none has one. */
export async function namesHere(model: Model, atoms: readonly number[], signal?: AbortSignal): Promise<{ names: NamedHere[] } & NamesOfDrawn> {
  const parts = atoms.map((a) => partOf(model, a));
  const written = await namesOfParts(parts, signal);
  const names = written.flatMap((w, i) => ("name" in w ? [{ atom: atoms[i], name: w.name, key: keyOfPart(parts[i]) }] : []));
  const none = written.flatMap((w) => ("none" in w ? [w.none] : []));
  const why = none.length && written.length > 1 ? `${none.length} of ${written.length} structures: ${none[0]}` : none[0];
  if (!names.length) return { names, why: why ?? noStructure };
  const said = why ? `No name: ${why}` : written.every((w) => "name" in w && w.preferred) ? undefined : names.length > 1 ? ONE_NOT_SURE : NOT_SURE;
  return { names, text: names.map((n) => n.name).join("\n"), ...(said ? { said } : {}) };
}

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
  return { text: names.map((w) => w.name).join("\n"), ...(sure ? {} : { said: names.length > 1 ? ONE_NOT_SURE : NOT_SURE }) };
}
