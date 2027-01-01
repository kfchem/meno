/**
 * What a step still needs before it can run, in its card's words: a program found nowhere, a value of its options not given yet - each
 * kind's own words from `kindSaid` - as its run would refuse it.
 */
import { pluginById } from "../../../../lib/calc/catalog";
import type { OptionValues } from "../../../../lib/options";
import { roundsAsked } from "../../../../lib/chem/conformersSought";
import type { WorkflowStep } from "../store/types";
import type { StepKind } from "./kinds";
import { needsOf } from "./kindSaid";
import { byOf, stepOptions, stepValues, missingFor } from "./doers";

/** What step `s`'s card says where it would say *Ready*, where it cannot run: a program it runs found nowhere or too old (`missingFor`), else what it still needs of its options (`optionsNeed`). */
export function notReadyFor(s: Pick<WorkflowStep, "kind" | "by" | "options" | "bound">, once = false): string | undefined {
  return missingFor(s) ?? optionsNeed(s, once);
}

/** What step `s` still needs of its options before it can run, in its card's words: a value the chemist gives (kinds `needsOf`) - an Energy window's window, a Conformers step's window for new conformers (`roundsNeed`) - but where it searches molecules in 3D, each asked `once` (flow `searchesSolids`). */
export function optionsNeed(s: Pick<WorkflowStep, "kind" | "by" | "options" | "bound">, once = false): string | undefined {
  const by = byOf(s);
  // (its values: its own, else Settings' for its kind, else each option's default - `stepValues`; one taken from a property is
  // given entry by entry, so needs no value of the step's own: a stand-in that reads, the option's least or one)
  const values = { ...stepValues(s) };
  for (const o of stepOptions(s, by)) {
    const name = s.bound?.[o.id];
    if (name == null) continue;
    // (taken from a property not yet named: said, as a value not given is)
    if (!name.trim()) return `Name the property its ${(o.label.split(",")[0] ?? o.label).toLowerCase()} is taken from`;
    if (o.type === "number" && !Number.isFinite(Number(values[o.id]))) values[o.id] = o.min ?? 1;
  }
  return needsOf({ ...s, options: values }) ?? roundsNeed(s.kind, !once && !!pluginById(by)?.roleDraws.includes("conformers"), values);
}

/**
 * What a *Conformers* step asked for as many as the molecule needs still
 * needs, where its plugin's search takes draws and so is asked in rounds
 * (lib/chem/conformersSought `roundsAsked`): its window for new conformers,
 * where what it holds - its own, else Settings', else Meno's - is no number.
 */
export function roundsNeed(kind: StepKind, draws: boolean, values: OptionValues): string | undefined {
  if (kind !== "conformers" || !draws) return undefined;
  const asked = roundsAsked(values, () => 1);
  return asked && "needs" in asked ? asked.needs : undefined;
}
