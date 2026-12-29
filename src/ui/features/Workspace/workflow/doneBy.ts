/**
 * Who did a run, and how it was set, in its card's words, kept with it as it ends (store/types `StepRan.doer`): for a card where that
 * plugin is not (doerKept). Words a chemist reads, no more: an option that says where something is on this computer, or on a network, or
 * whose it is, is left out of them.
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
 * What a value that names a place or a person says: a path from the root or from home, a drive, a share; an address of the network, by name
 * or number; someone at one. Not what a chemist types with the same signs: `B3LYP/def2-SVP`, `/C=C/C`, `[C@@H]`.
 */
const PLACE = /(^|[\s"'=:;,(<])(~\/|~?\/[\w.-]{2,}(\/|\s|$)|[A-Za-z]:[\\/]|\\\\\w)|\w:\/\/|\bfile:|\b\d{1,3}(\.\d{1,3}){3}\b|[\w.+-]{2,}@[\w-]+\.[\w-]|\b[a-z][\w.-]{2,}@[a-z][\w-]{2,}/;
export const saysPlace = (v: unknown): boolean => typeof v === "string" && PLACE.test(v);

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
