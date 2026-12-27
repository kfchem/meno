/**
 * The names of a step's inputs beside its card, where it takes more than one (pageGl/cardFace, StepCard), as its wires know them: how far
 * a wire comes in level under its own (look `inputLead`), the room each takes, which no wire into the card runs through where it can
 * turn short of it, and what lies under each, over the wires, where one cannot (docs/WORKFLOWS.md, *A wire goes round*).
 */
import { textWidth } from "../render/frameWords";
import { COLORS } from "../../../theme/colors";
import type { Box } from "../pageGl/shapes";
import type { WorkflowStep } from "../store/types";
import { NAME_CLEAR } from "./exitNames";
import { inputsOf } from "./kinds";
import { countRoom, INPUT_NAME_OUT, inputLead, PORT_STEP, PX, stepTakes, type WireEnds } from "./look";

type Named = Pick<WorkflowStep, "id" | "x" | "y" | "kind">;
type Room = NonNullable<WireEnds["names"]>[number];

/** The room each input's name takes, in the order of its ports, `wires` into each: none where the card takes one, and names none. */
export function inputRoomsOf(s: Named, wires: (port: string) => number): Room[] {
  const inputs = inputsOf(s.kind);
  if (inputs.length < 2) return [];
  return inputs.map((p, k) => {
    const at = stepTakes(s, k);
    const x1 = at.x - (INPUT_NAME_OUT + countRoom(wires(p.id))) * PX;
    const y = at.y + PORT_STEP / 2;
    return { x0: x1 - (textWidth(p.name, 10) + NAME_CLEAR.side) * PX, x1: x1 + NAME_CLEAR.side * PX, y0: y - NAME_CLEAR.under * PX, y1: y + NAME_CLEAR.over * PX };
  });
}

/** What a wire into input `port` of `s` keeps to (look `WireEnds`): its lead under that input's name, and the names it runs through none of. */
export function intoNamed(s: Named, port: string, wires: (port: string) => number): Pick<WireEnds, "lead" | "names"> {
  const names = inputRoomsOf(s, wires);
  const name = names.length ? inputsOf(s.kind).find((p) => p.id === port)?.name : undefined;
  return name ? { lead: inputLead(name, wires(port)), names } : {};
}

/** What lies under each input's name, over the wires alone (Workflow2D `NAMES_ORDER`): a box of the page's own colour, as under an exit's name (exitNames `nameBacks`). */
export const inputBacks = (steps: readonly Named[], wires: (step: number, port: string) => number): Box[] =>
  steps.flatMap((s) => inputRoomsOf(s, (port) => wires(s.id, port)).map((room, k): Box => ({ kind: "box", key: `input-back:${s.id}:${k}`, ...room, radiusPx: 0, fill: COLORS.background, fillAlpha: 1 })));
