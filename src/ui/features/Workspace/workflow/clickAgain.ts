import type { EditorStore } from "../store";
import { selectedOf } from "../store/slices/selectionSlice";
import { isTextTarget } from "../../../../lib/doc/shortcuts";
import type { CardClick } from "./cardOpen";

/** A workflow's set or step. */
export type FlowPart = { set: number } | { step: number };
type Selection = Parameters<typeof selectedOf>[0];

/**
 * Whether the selection is the set or the step `part` alone: nothing else selected, of any kind. A click on it then is a click again -
 * a step opened to its options, a set made the current one; on one not selected, or one of more selected, a click selects it alone
 * and does no more (docs/WORKFLOWS.md, *Selected, then opened*).
 */
export function flowAlone(st: Selection, part: FlowPart): boolean {
  const { sets, steps } = st.selFlow;
  const [ids, id] = "set" in part ? [sets, part.set] : [steps, part.step];
  if (!ids.has(id) || sets.size + steps.size !== 1) return false;
  return !selectedOf({ ...st, selFlow: { sets: new Set(), steps: new Set() } }).any;
}

/**
 * A click on the set or the step `part` at `now` that is not a click again - it not selected, or one of more selected, as it was
 * pressed: it selected alone, as a file browser does, and nothing more - a step not opened, a set not made the current one. A step's
 * click is told back, to be kept: a second on it soon after is a double-click (./cardOpen `clickedOpen`).
 */
export function selectedAlone(store: Pick<EditorStore, "getState">, part: FlowPart, now: number): CardClick | null {
  const s = store.getState();
  if (!flowAlone(s, part)) s.selectAlone("set" in part ? "set" : "step", "set" in part ? part.set : part.step);
  return "step" in part ? { step: part.step, at: now, wasOpen: s.openStep === part.step } : null;
}

type KeyLike = { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean; repeat?: boolean; isComposing?: boolean; target?: unknown };

/** A part of the window that takes Enter itself: a button, a link, a list's choice, a menu's row. */
function takesEnter(target: unknown): boolean {
  const el = target as { tagName?: string; getAttribute?: (name: string) => string | null } | null;
  if (!el) return false;
  if (["BUTTON", "A", "SELECT", "SUMMARY"].includes((el.tagName ?? "").toUpperCase())) return true;
  const role = el.getAttribute?.("role");
  return role === "button" || role === "link" || role === "menuitem" || role === "option" || role === "tab";
}

/**
 * The step Enter opens to its options - the key for a click again on it: the one step selected alone, Enter pressed on its own (no
 * other key held, not held down and coming again, not through an input method), where nothing else takes it - a field typed in, a
 * button or a menu's row with the keys. Else null.
 */
export function stepEnterOpens(e: KeyLike, st: Selection): number | null {
  if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || e.isComposing) return null;
  if (isTextTarget(e.target) || takesEnter(e.target)) return null;
  const [step] = st.selFlow.steps;
  return step != null && flowAlone(st, { step }) ? step : null;
}
