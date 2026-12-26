/** For the tests: a *Stereoisomers* step that asks, its questions as a run leaves them - written here, no plugin asked. */
import type { DocumentStore } from "../../../../lib/doc";
import type { WorkspaceDocument } from "../document";
import type { AskedQuestion, EditorState } from "../store/types";
import { questionOf } from "../workflow/asked";
import { cameIn, stepOf } from "../workflow/flow";

/** What each open structure can be, by its place in the set: butan-2-ol's two, where a test gives none of its own. */
export const BUTANOLS = ["CC[C@H](C)O", "CC[C@@H](C)O"];

/** What a run of step `id` leaves waiting put down with it: a question on each row, its atom at `centre` open. */
export function askedOf(doc: DocumentStore<WorkspaceDocument>, id: number, centre = 1, choices: readonly string[] = BUTANOLS): AskedQuestion[] {
  const asked = cameIn(doc.getState(), id).map((r, place) =>
    questionOf({ place, drawn: r.drawn(), record: { ...r.record, id: r.id } as never }, { kind: "stereo", said: "1 stereocentre not specified", atoms: [centre], bonds: [], choices: [...choices], every: choices.length }),
  );
  doc.edit("run step", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === id ? { ...s, ran: { at: 1, ok: true, said: `${asked.length} to answer`, input: "", asked } } : s)) }));
  return asked;
}

/** A *Stereoisomers* step set to ask, its card's top left at (x, y), wired from a set over `frame`; run once, its questions waiting. */
export function askingStep(doc: DocumentStore<WorkspaceDocument>, st: () => EditorState, frame: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number) {
  const set = st().addSet(frame);
  const step = st().addStep("stereoisomers", "meno", x, y);
  st().updateStep(step, { options: { open: "ask" } });
  st().connect({ set }, step);
  const asked = askedOf(doc, step);
  return { set, step, asked, at: () => stepOf(doc.getState(), step)! };
}
