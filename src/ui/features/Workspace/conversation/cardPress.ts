import type { EditorStore } from "../store";
import { addsToSelection, IS_MAC } from "../../../../lib/doc/shortcuts";
import { dragPressed, pressWithKeys, type Pressed } from "../utils/dragCopy";
import { dragSelection } from "../utils/dragSelection";
import { waitsToSee, type PressKeys } from "../utils/pressKeys";
import { holdOrMove } from "../utils/holdPress";

type Pt = { x: number; y: number };
/** A press: where on the screen, the keys held, and its pointer. */
type Press = PressKeys & { clientX: number; clientY: number; pointerId?: number };

/**
 * A press on a conversation's card or its tab, as the selection has it
 * (docs/CONVERSATIONS.md, *Selected and moved with the rest*; ./selected).
 * The card is selected as the page's things with content of their own are -
 * a click selects it alone, Ctrl (Cmd on a Mac) and a click adds it or takes
 * it out - and a drag from it moves the selection (utils/dragSelection): its
 * frame with its card, what lies inside left where it is, as its tab drags it.
 */

/** The conversation `id` selected alone, where it is not selected: what else was selected let go. Selected, the selection stays as it is. */
function alone(store: EditorStore, id: number): void {
  const s = store.getState();
  if (!s.selConversations.has(id)) s.selectAlone("conversation", id);
}

/** The conversation `id` taken into the selection, or out of it: the rest of the selection kept. */
export function toggleConversation(store: EditorStore, id: number): void {
  const s = store.getState();
  if (s.selConversations.has(id)) s.selectConversations([...s.selConversations].filter((x) => x !== id));
  else s.selectConversations([id], true);
}

/**
 * A press on the card of the conversation `id` (its pointerdown `ev`, `toWorld` taking a point of the screen to the page): with
 * Ctrl or Cmd, Shift or the copy key held, a click as the button comes up - Ctrl or Cmd adds it or takes it out, any other selects
 * it alone - and a drag as the pointer says (utils/dragCopy `pressWithKeys`: a move, kept on one axis with Shift; a conversation
 * has no copy). With none, a click selects it alone; a drag moves the selection, it selected alone first where it was not; held
 * still, it is taken with what lies in its frame, as a long press takes any thing with what belongs to it, and dragged from there.
 */
export function pressCard(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, id: number, ev: Press, mac = IS_MAC): void {
  const p: Pressed = { kind: "conversation", id };
  if (waitsToSee(ev, mac)) {
    pressWithKeys(store, toWorld, ev, p, { click: (kind) => (kind === "toggle" ? toggleConversation(store, id) : alone(store, id)) }, mac);
    return;
  }
  const from = { x: ev.clientX, y: ev.clientY };
  // (held still: it taken with what lies in its frame - what it sees, an arrow there with its words - or the selection kept, all of
  //  that in it: utils/holdPress)
  holdOrMove(store, toWorld, ev, p, { moved: (m) => dragPressed(store, toWorld, from, p, () => {}, m), click: () => alone(store, id) });
}

/**
 * A press on the tab of the conversation `id`, as on a set's tab: with Ctrl or Cmd, it taken into the selection or out of it; it
 * selected, a drag moves the selection and a click is `click`'s (its tab reads it in the column). Whether the selection took the press:
 * else it is the tab's own - its frame dragged alone, as before.
 */
export function pressTab(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, id: number, ev: Press, click: () => void, mac = IS_MAC): boolean {
  if (addsToSelection(ev, mac)) {
    toggleConversation(store, id);
    return true;
  }
  if (!store.getState().selConversations.has(id)) return false;
  dragSelection(store, toWorld, { x: ev.clientX, y: ev.clientY }, (_up, moved) => {
    if (!moved) click();
  });
  return true;
}
