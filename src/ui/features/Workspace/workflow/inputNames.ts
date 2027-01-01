/**
 * The names of a step's inputs beside its card, where it takes more than one (pageGl/cardFace, StepCard), as its wires know them: how far
 * a wire comes in level under its own (look `inputLead`), the room each takes, which no wire into the card runs through where it can
 * turn short of it, and behind which it passes where it cannot (docs/WORKFLOWS.md, *A wire goes round*).
 */
import { textWidth } from "../render/frameWords";
import type { WorkflowStep } from "../store/types";
import { EXIT_NAME_RISE, NAME_CLEAR } from "./exitNames";
import { inputAt, inputPlace, inputsOf } from "./kinds";
import { CARD_W, countRoom, INPUT_NAME_OUT, inputLead, PORT_STEP, PX, type WireEnds } from "./look";

type Named = Pick<WorkflowStep, "id" | "x" | "y" | "kind">;
type Room = NonNullable<WireEnds["names"]>[number];

/**
 * Where an input's name stands beside its port, `room` page px left for the count of its wires between it and the card: its end on the
 * left, half a port's step above the port; its beginning on the right (`right`), as far above its port as an exit's name there (exitNames).
 */
export function inputNameAt(s: Omit<Named, "id">, port: string, room = 0): { x: number; y: number; right: boolean } {
  const at = inputAt(s, port);
  const { right } = inputPlace(s.kind, port);
  return right ? { x: at.x + (INPUT_NAME_OUT + room) * PX, y: at.y + EXIT_NAME_RISE * PX, right } : { x: at.x - (INPUT_NAME_OUT + room) * PX, y: at.y + PORT_STEP / 2, right };
}

/** The room each input's name takes, in the order of its ports, `wires` into each: none where the card takes one, and names none. */
export function inputRoomsOf(s: Named, wires: (port: string) => number): Room[] {
  const inputs = inputsOf(s.kind);
  if (inputs.length < 2) return [];
  return inputs.map((p) => {
    const at = inputNameAt(s, p.id, countRoom(wires(p.id)));
    const wide = textWidth(p.name, 10) * PX;
    const x0 = at.right ? at.x : at.x - wide;
    const y = at.y;
    return { x0: x0 - NAME_CLEAR.side * PX, x1: x0 + wide + NAME_CLEAR.side * PX, y0: y - NAME_CLEAR.under * PX, y1: y + NAME_CLEAR.over * PX };
  });
}

/** What a wire into input `port` of `s` keeps to (look `WireEnds`): its lead under that input's name, the names on that side of the card, of which it runs through none, and the side it comes in from. */
export function intoNamed(s: Named, port: string, wires: (port: string) => number): Pick<WireEnds, "lead" | "names" | "right"> {
  const { right } = inputPlace(s.kind, port);
  const names = inputRoomsOf(s, wires).filter((f) => f.x0 > s.x + CARD_W === right);
  const name = names.length ? inputsOf(s.kind).find((p) => p.id === port)?.name : undefined;
  return { ...(name ? { lead: inputLead(name, wires(port)), names } : {}), ...(right ? { right: {} } : {}) };
}

/** The piece of the page under each input's name of `steps`, where no wire is drawn (./wireRibbon). Nothing is painted there: all else under a name is seen whole. */
export const inputBacks = (steps: readonly Named[], wires: (step: number, port: string) => number): Room[] => steps.flatMap((s) => inputRoomsOf(s, (port) => wires(s.id, port)));
