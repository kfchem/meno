import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { CYCLE_RADIUS } from "../../../../lib/chem/cycle";
import { styleOf } from "../../../../lib/chem/style";
import type { Drawn, EditorState } from "../store/types";
import { conversationRooms, outOfRooms } from "./conversationRooms";
import type { Box } from "./extent";
import { drawnFoot } from "./freePlace";
import { centredAt } from "./copyPaste";

type Pt = { x: number; y: number };

/** A box `x` by `y` bonds each way about a point. */
const about = (x: number, y = x): Box => ({ x0: -x * NOMINAL_BOND_LENGTH, y0: -y * NOMINAL_BOND_LENGTH, x1: x * NOMINAL_BOND_LENGTH, y1: y * NOMINAL_BOND_LENGTH });

/** The room each of Quick Add's icons takes that puts down a thing a conversation would see: a pen, a slide or words typed at the caret are none. */
const ICONS: Readonly<Partial<Record<string, Box>>> = { bond: about(1), arrow: about(2.5, 0.5), cycle: about(CYCLE_RADIUS + 0.5), chair: about(3, 2), haworth: about(3, 2), newman: about(2.5), plus: about(0.5) };

/** Where the thing one of Quick Add's icons puts down goes: where it was opened, exactly - or, that being in a conversation's frame, just outside it (./conversationRooms). */
export function iconPlace(st: EditorState, icon: string, at: Pt): Pt {
  const foot = ICONS[icon];
  return foot ? outOfRooms(conversationRooms(st), foot, at) : at;
}

/** Where a paste goes that nobody pointed a place for - the pointer off the drawing, `middle` the view's: there, or just outside a conversation's frame it would lie in. `drawn`: what is pasted, where it is a drawing. */
export function unpointedPaste(st: EditorState, middle: Pt, drawn?: Drawn): Pt {
  return outOfRooms(conversationRooms(st), drawn ? drawnFoot(centredAt(drawn, middle), middle, styleOf(st.docStyle)) : about(1), middle);
}
