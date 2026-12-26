/** One thing of each kind a page holds, round the page's middle, and what it is called where it has no drawing (../notDrawn `ON_A_SLIDE`): what the tests of every way out of the page walk over. */
import { readTable, type Table } from "../../../../../lib/table";
import type { WorkspaceDocument } from "../../document";
import type { WorkflowSet } from "../../store/types";
import { addStep, addStepFrom, addTableSet } from "../../workflow/model";
import type { PageKind } from "../notDrawn";

export const TABLE: Table = readTable("name,shift\na,7.26\nb,2.05\n");

export const set = (s: Partial<WorkflowSet>): WorkflowSet => ({ id: 90, x0: -8, y0: -6, x1: 8, y1: 6, ...s });
/** One thing of each kind. */
export const ONE: Record<PageKind, (d: WorkspaceDocument) => WorkspaceDocument> = {
  model: (d) => ({ ...d, model: { atoms: [{ id: 1, el: "O", x: 0, y: 0, r: 0.3 }], bonds: [] } }) as never,
  arrows: (d) => ({ ...d, arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 5 }] }),
  pluses: (d) => ({ ...d, pluses: [{ id: 1, x: 0, y: 0 }] }),
  captions: (d) => ({ ...d, captions: [{ id: 1, x: 0, y: 0, text: "\u2603" }] }),
  relations: (d) => ({ ...d, relations: [{ id: 1, kind: "orbital", ends: [], at: { x: 0, y: 0 }, shape: { form: "p" } }] }) as never,
  molecules3d: (d) => ({ ...d, molecules3d: [{ id: 1, atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 0, y: 0 } }] }),
  pictures: (d) => ({ ...d, pictures: [{ id: 1, name: "p", sha256: "a".repeat(64), media: "image/png", px: [1, 1], x: 0, y: 0, w: 4, h: 4 }] }),
  pdfs: (d) => ({ ...d, pdfs: [{ id: 1, name: "a.pdf", sha256: "a".repeat(64), pages: [[200, 300]], page: 0, x: 0, y: 0 }] }) as never,
  shapes: (d) => ({ ...d, shapes: [{ id: 1, kind: "rect", x0: -2, y0: -2, x1: 2, y1: 2 }] }),
  inks: (d) => ({ ...d, inks: [{ id: 1, pen: "pen", width: 1, strokes: [{ points: [0, 0, 0.5, 2, 1, 0.5, 3, 0, 0.5] }] }] }) as never,
  cycles: (d) => ({ ...d, cycles: [{ id: 1, x: 0, y: 0, r: 5, arrows: [{ from: 0, to: 2 }] }] }) as never,
  structureMaps: (d) => d,
  slides: (d) => d,
  textsLost: (d) => d,
  expanded: (d) => ({ ...d, expanded: [1] }),
  texts: (d) => ({ ...d, texts: [{ id: 5, name: "a.md", text: "words", at: { x: -4, y: 4 } }] }),
  conversations: (d) => ({ ...d, conversations: [{ id: 1, x0: -10, y0: -10, x1: 20, y1: 10, turns: [] }] }) as never,
  sets: (d) => addTableSet(d, { x: 0, y: 5 }, TABLE),
  steps: (d) => addStep(d, "conformers", 0, 5),
  wires: (d) => addStepFrom({ ...d, sets: [set({ x0: -80, x1: -60, table: TABLE })] }, "conformers", { set: 90 }, 60, 0),
};
/** What each kind is called that has no drawing on a slide. */
export const SAID: Partial<Record<PageKind, string>> = { texts: "a text", conversations: "a conversation", sets: "a table", steps: "a workflow", wires: "a wire" };
