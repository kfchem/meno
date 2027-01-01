/** The names of the structures drawn, as Copy as name writes them: Meno's own (lib/chem/names), worked out off the page's thread. */
import { noConfiguration, noStructure } from "../../../../lib/chem/names/refusals";
import type { NameKind, NamesWritten } from "../../../../lib/chem/names/write";
import type { Model } from "../store/types";
import { keyOfPart, partOf, type NamedHere } from "../utils/nameFollows";
import { structureInputOf } from "./identityOf";
import { namesWritten } from "./patternOff";
import { structuresIn } from "./structuresIn";

/** One of the names a structure has: its kind, and what is said of it where it may not be the preferred one. */
export type NameOffered = { name: string; kind: NameKind; said?: string };
/** The names, one a line, the one given first of each structure, and what is said of them where one may not be the preferred one; of one structure that has more than one, `each` of them, the first at the head; or why there are none to copy. */
export type NamesOfDrawn = { text: string; said?: string; each?: readonly NameOffered[] } | { why: string };

const NOT_SURE = "A right name, though it may not be the preferred one.";
const ONE_NOT_SURE = "Right names, though one may not be the preferred one.";

type Written = Extract<NamesWritten, { names: unknown }>["names"][number];
/** Whether it is said of `w` that it may not be the preferred name: of one by the systematic rules; of a class's name none is said, the rules naming no preferred one there (P-100). */
const unsure = (w: Written): boolean => w.kind === "systematic" && !w.preferred;

/** What is offered of structures with the names `of` each: where one has more than one, those themselves, each with what is said of it. */
function offered(of: readonly (readonly Written[])[]): Exclude<NamesOfDrawn, { why: string }> {
  const text = of.map(([first]) => first.name).join("\n");
  if (of.length === 1 && of[0].length > 1) return { text, each: of[0].map((w) => ({ name: w.name, kind: w.kind, ...(unsure(w) ? { said: NOT_SURE } : {}) })) };
  return { text, ...(of.some(([first]) => unsure(first)) ? { said: of.length > 1 ? ONE_NOT_SURE : NOT_SURE } : {}) };
}

/** The names of each of `parts`, a structure each, or why it has none: one whose wedges cannot be read has none. */
export async function namesOfParts(parts: readonly Model[], signal?: AbortSignal): Promise<NamesWritten[]> {
  const inputs = parts.map((p) => structureInputOf(p));
  const asked = inputs.filter((s) => !s.unread.length);
  const written = asked.length ? await namesWritten(asked.map((s) => s.input), signal) : [];
  return inputs.map((s) => (s.unread.length ? { none: noConfiguration } : written[asked.indexOf(s)]));
}

/** The names of the structures of `model` that the atoms `atoms` are in, one each, to be put on the page; and what is said of them, or why none has one. */
export async function namesHere(model: Model, atoms: readonly number[], signal?: AbortSignal): Promise<{ names: NamedHere[] } & NamesOfDrawn> {
  const parts = atoms.map((a) => partOf(model, a));
  const written = await namesOfParts(parts, signal);
  const names = written.flatMap((w, i) => ("names" in w ? [{ atom: atoms[i], name: w.names[0].name, key: keyOfPart(parts[i]) }] : []));
  const none = written.flatMap((w) => ("none" in w ? [w.none] : []));
  const why = none.length && written.length > 1 ? `${none.length} of ${written.length} structures: ${none[0]}` : none[0];
  if (!names.length) return { names, why: why ?? noStructure };
  const of = offered(written.flatMap((w) => ("names" in w ? [w.names] : [])));
  return why ? { names, text: of.text, said: `No name: ${why}` } : { names, ...of };
}

/** A name a line for each structure of `drawn`, in the order Copy as SMILES writes them: none where one of them has none - a list that leaves one out would be read as whole. */
export async function namesOfDrawn(drawn: Model, signal?: AbortSignal): Promise<NamesOfDrawn> {
  const structures = structuresIn(drawn, drawn.atoms.map((a) => a.id)).map((s) => structureInputOf(s));
  if (!structures.length) return { why: noStructure };
  if (structures.some((s) => s.unread.length)) return { why: noConfiguration };
  const written = await namesWritten(structures.map((s) => s.input), signal);
  const none = written.flatMap((w) => ("none" in w ? [w.none] : []));
  if (none.length) return { why: written.length > 1 ? `${none.length} of ${written.length} structures: ${none[0]}` : none[0] };
  return offered(written.flatMap((w) => ("names" in w ? [w.names] : [])));
}
