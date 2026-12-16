/**
 * A conversation's `put` of a procedure (docs/CONVERSATIONS.md, *To change*): one the person saved (docs/WORKFLOWS.md, *Procedures*),
 * by its name as Quick Add lists it, put down whole - its steps as they were set, the wires among them and the empty sets they take
 * their input from - inside the frame where there is room, as Quick Add puts one down (store `placeProcedure`), the person's selection
 * left as it is. What a step leaves to the person (change `settable`: an option its plugin marks as theirs; free text, atoms, a switch)
 * is not carried over: the step holds no value of its own for it, and so runs with Settings' default for it, or none - the person
 * sets it. One that needs a plugin not added is refused, as Quick Add shows it but does not put it down.
 */
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { WorkflowStep } from "../store/types";
import { byOf, MENO, optionsFor } from "../workflow/doers";
import { kindInfo } from "../workflow/kinds";
import { appendParts, partsBounds, type FlowParts } from "../workflow/parts";
import { procedureNeeds, proceduresSaved } from "../workflow/procedures";
import { clearSpot, frameOf, NO_ROOM, settable, type Changed, type PageCalls, type Planned } from "./change";
import { no } from "./deleteMoveTurn";
import { seenId, type Scope } from "./scope";

export const PROCEDURE_EXAMPLE = '{"what": "procedure", "name": "Screen"}';

/** What `put` of a procedure will do, planned: its name, its parts as they go down, where their middle goes, and what of each step - by its place among them - is left to the person. */
export type ProcedurePlan = { name: string; parts: FlowParts; at: { x: number; y: number }; left: { step: number; options: string[] }[] };

/** A step as a procedure's `put` puts it down: without its own value - or a property it is taken from - of each option left to the person; and those options, by their labels. */
function personsLeftOut(t: WorkflowStep): { step: WorkflowStep; left: string[] } {
  const by = byOf(t);
  const theirs = optionsFor(t.kind, by).filter((o) => !settable(o, by === MENO.id) && (Object.prototype.hasOwnProperty.call(t.options ?? {}, o.id) || Object.prototype.hasOwnProperty.call(t.bound ?? {}, o.id)));
  if (!theirs.length) return { step: t, left: [] };
  const ids = new Set(theirs.map((o) => o.id));
  const options = Object.fromEntries(Object.entries(t.options ?? {}).filter(([k]) => !ids.has(k)));
  const bound = Object.fromEntries(Object.entries(t.bound ?? {}).filter(([k]) => !ids.has(k)));
  const { options: _o, bound: _b, ...rest } = t;
  return { step: { ...rest, ...(Object.keys(options).length ? { options } : {}), ...(Object.keys(bound).length ? { bound } : {}) }, left: theirs.map((o) => o.label) };
}

/**
 * `put` of a procedure planned: the one saved by that name - as it is written, else in any case - with every plugin its steps need
 * added; where there is room in the frame for all it puts down - its sets, its steps and the sets of their exits - else refused. Two
 * saved by one name are the person's to choose between: refused, never guessed.
 */
export function planProcedure(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<ProcedurePlan> {
  const asked = String(args.name ?? "").trim();
  const saved = proceduresSaved();
  const exact = saved.filter((p) => p.name === asked);
  const found = exact.length ? exact : saved.filter((p) => p.name.toLowerCase() === asked.toLowerCase());
  if (!found.length)
    return no("No procedure is saved by that name", saved.length ? `Those saved: ${saved.map((p) => JSON.stringify(p.name)).join(", ")}` : "None is saved: the person saves one from a step's menu, Save as procedure", PROCEDURE_EXAMPLE);
  if (found.length > 1) return { ok: false, why: "More than one procedure is saved by that name: ask the person which to put down." };
  const procedure = found[0];
  const needs = procedureNeeds(procedure.parts);
  if (needs.length) return { ok: false, why: `It needs ${needs.join(", ")}, not added: ask the person to add it in Settings, Plugins.` };
  const kept = procedure.parts.steps.map(personsLeftOut);
  const parts: FlowParts = { ...procedure.parts, steps: kept.map((k) => k.step) };
  // (room for all it puts down - the sets of its steps' exits too, as the page gives each step its exits - and where the middle of its
  //  parts goes for all of it to lie in that room: nothing it makes reaches past the frame, conversation/reach `leftRoom`)
  const made = appendParts(emptyWorkspaceDocument(), parts).doc;
  const reach = partsBounds({ sets: made.sets ?? [], steps: made.steps ?? [], wires: [] })!;
  const own = partsBounds(parts)!;
  const spot = clearSpot(page, frameOf(page, scope), reach.x1 - reach.x0, reach.y1 - reach.y0);
  if (!spot.clear) return { ok: false, why: NO_ROOM };
  const at = { x: spot.at.x + (own.x0 + own.x1) / 2 - (reach.x0 + reach.x1) / 2, y: spot.at.y + (own.y0 + own.y1) / 2 - (reach.y0 + reach.y1) / 2 };
  const left = kept.flatMap((k, step) => (k.left.length ? [{ step, options: k.left }] : []));
  return { ok: true, plan: { name: procedure.name, parts, at, left } };
}

/**
 * A procedure put down as Quick Add puts one down (store `placeProcedure`), in the turn's change set - not selected. Its answer: its
 * steps and sets by name, each step's kind, and what of each step is left to the person (`leftToPerson`).
 */
export function makeProcedure(calls: PageCalls, p: ProcedurePlan): Changed {
  const added = calls.placeProcedure(p.parts, p.at.x, p.at.y);
  if (!added?.steps.length) return { ok: false, why: "It could not be put down" };
  const steps = added.steps.map((id, k) => ({ id: seenId("step", id), kind: kindInfo(p.parts.steps[k].kind).name }));
  return {
    ok: true,
    value: {
      put: p.name,
      steps,
      sets: added.sets.map((id) => seenId("set", id)),
      ...(p.left.length ? { leftToPerson: p.left.map((l) => ({ step: steps[l.step].id, options: l.options })) } : {}),
    },
  };
}
