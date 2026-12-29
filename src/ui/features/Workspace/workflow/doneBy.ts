/**
 * Who did a run, and how it was set, in its card's words, kept with it as it ends (store/types `StepRan.doer`): for a card where that
 * plugin is not (doerKept). Words a chemist reads, no more: an option that has the form of a place on this computer or a network, of a
 * person at one or of a key is left out of them. Of the words, not of the file: the run holds its options as they were typed.
 */
import type { WorkspaceDocument } from "../document";
import type { DoerKept, StepRan } from "../store/types";
import { pluginById } from "../../../../lib/calc/catalog";
import { cardOptions } from "./cardOptions";
import { byOf, doerName, MENO, presetsStamp, stepValues } from "./doers";
import { stepOf } from "./flow";
import { optionsOf } from "./kinds";
import { howOf } from "./kindSaid";
import { HOW_KEPT } from "./programsKept";

/**
 * What a value that names a place, a person or a key has the form of. Not what a chemist types with the same signs: `B3LYP/def2-SVP`,
 * `/C=C/C`, `[C@@H]`, `CCO.Cl`, `1.5:1`, `4GB`, `iop(3/76=1000002000)`. By its form alone: a folder in a folder and no more
 * (`tight/loose`) reads as such words do, and is not told from them.
 */
const PLACES: readonly RegExp[] = [
  // (a path from the root or from home, a drive, a share, a folder up, one named by a variable)
  /(^|[\s"'=:;,(<])(~\/|~?\/[\p{L}\p{N}_.-]{2,}(\/|\s|$)|\/([a-z]|[^\x00-\x7F])\/|[A-Za-z]:[\\/]|\\\\[\p{L}\p{N}_]|\.{1,2}[\\/])/u,
  /\$\{?\w{3,}\}?[\\/]|%[A-Za-z_]\w+%[\\/]/,
  // (a file in a folder, by its ending; a folder in a folder, closed)
  /[\p{L}\p{N}_-][\\/][\p{L}\p{N}_.-]*\.([a-z]{2,8}\d?|h5)(?![\p{L}\p{N}_.(-])/u,
  /[\p{L}\p{N}_.-]{2,}[\\/][\p{L}\p{N}_.-]{2,}[\\/](\s|$)/u,
  // (an address of the network, by number, or by name with its port or without; someone at one)
  /\w:\/\/|\bfile:|\b\d{1,3}(\.\d{1,3}){3}\b|[\w.+-]{2,}@[\w-]+\.[\w-]|\b[a-z][\w.-]{2,}@[a-z][\w-]{2,}/,
  /\blocalhost\b|\b[A-Za-z][\w-]*(\.[A-Za-z][\w-]*)+:\d{2,5}\b|\b[A-Za-z\d][\w-]*(\.[A-Za-z\d][\w-]+)+\.[a-z]{2,}\b|\b[A-Za-z\d][\w-]+\.(com|net|org|edu|gov|io|dev|cloud|local|lan|internal)\b/,
  // (a key: long, letters and figures in one, neither a SMILES nor a formula; or five groups of hex)
  /\b(?=\w*\d)(?=\w*[^\W\dBCFHINOPSbclnoprs])(?!([A-Z][a-z]?\d*)+\b)\w{20,}/,
  /\b[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}\b/i,
];
export const saysPlace = (v: unknown): boolean => typeof v === "string" && PLACES.some((p) => p.test(v));

/** A run of step `id` with who did it, as its card in `doc` says it: as it is, where Meno did it, where it says so itself (one shown again), or where its plugin is not here to say. */
export function withDoer(doc: WorkspaceDocument, id: number, ran: StepRan): StepRan {
  const step = stepOf(doc, id);
  const by = step ? byOf(step) : MENO.id;
  const plugin = by === MENO.id ? undefined : pluginById(by);
  if (!step || !plugin || ran.doer) return ran;
  const as = { ...step, kind: ran.kind ?? step.kind, options: ran.options ?? step.options };
  const { takes, own } = cardOptions(doc, as);
  const values = optionsOf(takes, own);
  const how = howOf(takes, own, undefined, step.bound, new Set(takes.filter((o) => saysPlace(values[o.id])).map((o) => o.id))).slice(0, HOW_KEPT);
  const looks = presetsStamp(as.kind, by, stepValues(as, by)).split("|").filter(Boolean);
  const doer: DoerKept = { name: doerName(plugin), ...(how ? { how } : {}), ...(looks.length ? { looks } : {}) };
  return { ...ran, doer };
}
