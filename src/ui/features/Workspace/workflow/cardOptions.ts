/**
 * The options a step's card takes and shows, by what comes into it: those of who does it (doers `stepOptions`), less what does not go for
 * what is wired into it, or where it stands. Its card is drawn by them, and what a run keeps of how it was set (doneBy) says the same.
 */
import type { Option, OptionValues } from "../../../../lib/options";
import { askedOnce } from "../../../../lib/chem/conformersSought";
import type { WorkflowStep } from "../store/types";
import { ASK, asks } from "./asked";
import { diagramOptions, diagramValues } from "./diagramOptions";
import { stepOptions } from "./doers";
import { givesOf, repeatHolding, searchesSolids, wiresInto, type Flow } from "./flow";
import { kindInfo, optionsTaking } from "./kinds";

export type CardOptions = {
  /** The options, as it shows them; and the step's own values of them. */
  takes: readonly Option[];
  own: OptionValues | undefined;
  /** An Energy diagram's: lists of what comes into its Levels. */
  diagram: boolean;
  /** Duplicates' on structures drawn: without its mirror images, which identity decides - kept for when molecules in 3D come in again. */
  onDrawn: boolean;
  /** Conformers' on molecules in 3D: nothing of rounds, which are for structures drawn (flow `searchesSolids`). */
  once: boolean;
};

export function cardOptions(flow: Flow, s: WorkflowStep): CardOptions {
  const diagram = s.kind === "energy-diagram";
  const into = kindInfo(s.kind).notOnDrawn ? wiresInto(flow, s.id)[0] : undefined;
  const onDrawn = into ? givesOf(flow, into.from) === "structures" : false;
  const once = searchesSolids(flow, s);
  const offered = diagram ? diagramOptions(flow, s, stepOptions(s)) : onDrawn ? optionsTaking(s.kind, stepOptions(s), "structures") : once ? askedOnce(stepOptions(s)) : stepOptions(s);
  // (inside a Repeat none asks, one so set before it was put there still saying it is: workflow/asked)
  const takes = repeatHolding(flow, s.id) != null && !asks(s.kind, s.options) ? offered.map((o) => (o.type === "choice" ? { ...o, choices: o.choices.filter((c) => c.value !== ASK) } : o)) : offered;
  return { takes, own: diagram ? diagramValues(takes, s.options) : s.options, diagram, onDrawn, once };
}
