/**
 * The atoms of the drawing a step's options name - Enumerate's positions
 * (lib/options `AtomsOption`) - as the step is copied, pasted, saved as a
 * procedure and opened from a file (docs/WORKFLOWS.md, *Copying*). They are
 * named by their ids, which are one page's: pasted, an atom has another id,
 * and on another page an id is another atom, so that a step pasted as it was
 * would put its groups elsewhere. Pasted, a step names the pasted atoms, or
 * those it named where they still are what they were, or none.
 */
import type { Model, WorkflowStep } from "../store/types";
import { signatureOf, signedAs } from "../utils/drawnLink";
import { structuresOf } from "./entries";
import { kindInfo } from "./kinds";
import type { FlowParts } from "./parts";
import { positionIds } from "./substituents";

/** The options of a step that name atoms, by id, each with the atoms it names - those that name any. */
const named = (s: Pick<WorkflowStep, "kind" | "options">): [string, number[]][] =>
  (kindInfo(s.kind).options ?? []).flatMap((o): [string, number[]][] => {
    const ids = o.type === "atoms" ? positionIds(String(s.options?.[o.id] ?? "")) : [];
    return ids.length ? [[o.id, ids]] : [];
  });

/** A step with each option that names atoms naming those `to` gives for them. */
const renamed = (s: WorkflowStep, to: (ids: number[]) => number[]): WorkflowStep => {
  const all = named(s);
  return all.length ? { ...s, options: { ...s.options, ...Object.fromEntries(all.map(([id, ids]) => [id, to(ids).join(" ")])) } } : s;
};

/**
 * Parts as a copy carries them: each step whose options name atoms with the
 * structures of `model` those are in (`WorkflowStep.names`), and what they
 * say - so that a paste knows them again.
 */
export function namesCarried(parts: FlowParts, model: Model): FlowParts {
  if (!parts.steps.some((s) => named(s).length)) return parts;
  const structures = structuresOf(model);
  const steps = parts.steps.map((s) => {
    const ids = named(s).flatMap(([, of]) => of);
    const on = structures.filter((x) => ids.some((id) => x.includes(id))).flat();
    return ids.length ? { ...s, names: { atoms: on, as: signatureOf(model, on) } } : s;
  });
  return { ...parts, steps };
}

/**
 * Parts as they are pasted on `page`: a step's options name the pasted
 * atoms (`idOf`), where all they named came with it; where none did, the
 * atoms they named, if all are there and their structures say on this page
 * what they said when the step was copied; else none, and the step asks for
 * them.
 */
export function namesRenumbered(parts: FlowParts, idOf: (id: number) => number | undefined, page: Model): FlowParts {
  const steps = parts.steps.map(({ names, ...s }) => {
    const here = names && signedAs(names.as, page, names.atoms) ? new Set(names.atoms) : null;
    return renamed(s, (ids) => {
      const to = ids.flatMap((id) => idOf(id) ?? []);
      if (to.length) return to.length === ids.length ? to : [];
      return here && ids.every((id) => here.has(id)) ? ids : [];
    });
  });
  return { ...parts, steps };
}

/**
 * A file's workflow as it opens, `drawing` being the file's own: a step's
 * options name the atoms they named where every one of them is in the drawing,
 * or in a structure a set holds off the page (workflow/held, on its atoms' own
 * ids); else none, and the step asks for them. Left as it was, it would name
 * the first atoms to be given those ids: a procedure shared as a file by an
 * earlier version names atoms of the page it was made on, and has no drawing.
 */
export function namesFound<F extends Pick<FlowParts, "sets" | "steps">>(flow: F, drawing: Pick<Model, "atoms">): F {
  if (!flow.steps.some((s) => named(s).length)) return flow;
  const there = new Set([drawing, ...flow.sets.flatMap((b) => b.drawnCollection ?? [])].flatMap((m) => m.atoms.map((a) => a.id)));
  const steps = flow.steps.map((s) => (named(s).every(([, ids]) => ids.every((id) => there.has(id))) ? s : withoutNames(s)));
  return { ...flow, steps };
}

/** A step whose options name no atom: as a procedure keeps it, to be put down on any page. */
export const withoutNames = (s: WorkflowStep): WorkflowStep => renamed(s, () => []);
