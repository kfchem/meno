import type { EditorStore } from "../store";
import { addsToSelection, IS_MAC } from "../../../../lib/doc/shortcuts";
import { dragPressed, pressWithKeys, type Pressed } from "../utils/dragCopy";
import { dragSelection } from "../utils/dragSelection";
import { waitsToSee, type PressKeys } from "../utils/pressKeys";
import { holdOrMove } from "../utils/holdPress";
import { selectedOf } from "../store/slices/selectionSlice";
import { DOUBLE_CLICK_MS } from "../constants";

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
 * Its tab is clicked as its card is; a double-click on either reads it in the
 * column, which shows a conversation only when it is opened there.
 */

/** The conversation `id` selected alone - what else was selected let go, where it was one of more, as a file browser does. Selected alone already, nothing changes. */
function alone(store: EditorStore, id: number): void {
  const s = store.getState();
  if (s.selConversations.size === 1 && s.selConversations.has(id) && !selectedOf({ ...s, selConversations: new Set() }).any) return;
  s.selectAlone("conversation", id);
}

/** The last click on a conversation's card or tab, on each page: which, and when - a second on it soon after is a double-click. */
const lastClicks = new WeakMap<EditorStore, { id: number; at: number }>();

/**
 * A click - no key held - on the card or the tab of the conversation `id`, as the button comes up (`now`, its time): the second of two on
 * it within DOUBLE_CLICK_MS, a double-click, reads it in the column (`read`); any other selects it alone, and on one selected alone
 * already does nothing - a conversation has nothing a click again changes.
 */
export function clickConversation(store: EditorStore, id: number, read: () => void, now = performance.now()): void {
  const last = lastClicks.get(store);
  const twice = last?.id === id && now - last.at <= DOUBLE_CLICK_MS;
  if (twice) lastClicks.delete(store);
  else lastClicks.set(store, { id, at: now });
  if (twice) read();
  else alone(store, id);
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
 * has no copy). With none, a click selects it alone, and a double-click reads it in the column (`clickConversation`); a drag moves the
 * selection, it selected alone first where it was not; held still, it is taken with what lies in its frame, as a long press takes any
 * thing with what belongs to it, and dragged from there.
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
  holdOrMove(store, toWorld, ev, p, { moved: (m) => dragPressed(store, toWorld, from, p, () => {}, m), click: () => clickConversation(store, id, () => store.getState().readConversation(id)) });
}

/**
 * A press on the tab of the conversation `id`, as on a set's tab: with Ctrl or Cmd, it taken into the selection or out of it; it
 * selected, a drag moves the selection and a click is as on its card - it selected alone, or, a double-click, `read` (it read in the
 * column: `clickConversation`). Whether the selection took the press: else it is the tab's own - its frame dragged alone, as before.
 */
export function pressTab(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, id: number, ev: Press, read: () => void, mac = IS_MAC): boolean {
  if (addsToSelection(ev, mac)) {
    toggleConversation(store, id);
    return true;
  }
  if (!store.getState().selConversations.has(id)) return false;
  dragSelection(store, toWorld, { x: ev.clientX, y: ev.clientY }, (_up, moved) => {
    if (!moved) clickConversation(store, id, read);
  });
  return true;
}
