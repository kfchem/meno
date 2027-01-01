import type { EditorState } from "./types";
import { heardAt } from "../../../../lib/page/heardAt";
import type { HearsEvents } from "../../../../lib/page/host";

/**
 * Whether a gesture is under way on the page - a bond or a chain drawn,
 * dragged or traced; a shape, an arrow, an electron-pushing arrow or a
 * stroke of ink being drawn; an orbital or a table carried from Quick Add; atoms or the selection moved; a box or a
 * lasso drawn; a wire led; any press held in a drag - a handle's resize, a
 * molecule in 3D turned or moved, a measurement's value set. Undo then
 * lets the gesture go, as Escape does, and undoes nothing more (the
 * maintainer, 2026-10-14): before, it undid the step before the gesture
 * too - the bond a chain was being drawn from.
 */
export function gestureUnderWay(s: EditorState): boolean {
  return (
    s.extend.active ||
    s.shapeDraft != null ||
    s.orbitalDraft != null ||
    s.tableDraft != null ||
    s.arrowDraft != null ||
    s.inkDraft != null ||
    (s.pushDraw != null && s.pushDraw.from != null) ||
    s.moveDrag.active ||
    s.boxSelect.active ||
    s.wireDrag != null ||
    s.panHold.active
  );
}

/**
 * The pointer the last box or lasso was begun with (Selection2D), said as it begins: it shows, and the store knows of it, once it has gone
 * somewhere. Or the last drag along a chip that goes through frames (useFramesChip). Each stays its own on a page looked at, where a drag else moves the view.
 */
export const boxBegun = { by: null as number | null };

const NONE: EditorState["hovered"] = { atomId: null, bondId: null };
/** The atom or bond lit under the pointer: none while brackets from Quick Add come along over it - they show where they go (components/bracketsFrom). */
export const hoveredLit = (s: EditorState): EditorState["hovered"] => (s.shapeDraft?.pair ? NONE : s.hovered);

/**
 * Whether words are being typed on the page - an atom's label, or words on
 * the page, or what stands at brackets (LabelTyping2D, CaptionTyping2D,
 * BracketWord2D). Their field undoes the words
 * typed, as a text field does (pageField); an undo come to the window from
 * anywhere else does nothing, never the document's under them.
 */
export function wordsUnderWay(s: EditorState): boolean {
  return s.labelEdit.active || s.captionEdit != null || s.bracketTyping != null;
}

/** How many things of the page are being carried by the pointer now, and who waits for the last of them to be let go. */
let carried = 0;
const waiting = new Set<() => void>();
/**
 * What is selected, a set, a step or a conversation taken up by the pointer
 * and moving with it (utils/guiding `guideMove`): what it gives says it is
 * let go. A drag of these is no gesture an undo lets go (`gestureUnderWay`),
 * but what arrives by itself waits for it all the same (`onceFree`).
 */
export function carrying(): () => void {
  let held = true;
  carried++;
  return () => {
    if (!held) return;
    held = false;
    if (!--carried) for (const told of [...waiting]) told();
  };
}

/**
 * `put` run now - or, with a gesture or typing under way on the page, or something of it carried by the pointer, as soon as it has ended:
 * what arrives by itself, a paste laid out, a compound looked up, goes on the page between two of the chemist's steps, never into one. What
 * it gives lets it go.
 */
export function onceFree(page: { getState(): EditorState; subscribe(told: (now: EditorState) => void): () => void }, put: () => void): () => void {
  const busy = (s: EditorState) => carried > 0 || gestureUnderWay(s) || wordsUnderWay(s);
  if (!busy(page.getState())) {
    put();
    return () => {};
  }
  let waits = true;
  const look = () => {
    if (!waits || busy(page.getState())) return;
    off();
    put();
  };
  const unsubscribe = page.subscribe(look);
  // (what was carried let go: looked at once all that the button coming up does is done)
  const letGo = () => void setTimeout(look, 0);
  waiting.add(letGo);
  const off = () => {
    waits = false;
    waiting.delete(letGo);
    unsubscribe();
  };
  return off;
}

/**
 * A gesture lost - the window left (`blur`), the pointer taken from it
 * (`pointercancel`): let go by its own Escape, `escape`, as undo lets it
 * go, and any flag it leaves cleared - or every undo after would be taken
 * for it. The window left, a press still held is then ended where it was
 * last seen (`release`: `releaseHeldPresses`), so that no drag goes on
 * listening for a button that comes up in another window: a box let go by
 * its Escape selects nothing, and nothing follows the pointer when it comes
 * back. `host`: where the window is heard left, `target` where none is
 * given. What it gives takes the listening away.
 */
export function letLostGesturesGo(target: EventTarget, get: () => EditorState, escape: () => void, release: () => void = releaseHeldPresses, host: HearsEvents = target): () => void {
  const lose = (e: Event) => {
    if (gestureUnderWay(get())) {
      escape();
      get().endGestures();
    }
    if (e.type === "blur") release();
  };
  host.addEventListener("blur", lose);
  target.addEventListener("pointercancel", lose, { capture: true });
  return () => {
    host.removeEventListener("blur", lose);
    target.removeEventListener("pointercancel", lose, { capture: true });
  };
}

/** A pointer event, as much of one as a press held needs. */
type PointerSeen = Event & {
  pointerId: number;
  pointerType?: string;
  isPrimary?: boolean;
  button: number;
  buttons: number;
  clientX: number;
  clientY: number;
  screenX?: number;
  screenY?: number;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
};

/** What a `pointerup` sent for a press is made of: the pointer as last seen with it held, the button it was, none held now. */
export type ReleaseInit = {
  pointerId: number;
  pointerType: string;
  isPrimary: boolean;
  button: number;
  buttons: 0;
  clientX: number;
  clientY: number;
  screenX: number;
  screenY: number;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  bubbles: true;
  cancelable: true;
  composed: true;
};

/**
 * A press held: what it came down on, what holds its capture, the pointer as
 * last seen with it held, and - its capture lost - the wait to see whether
 * that was its button coming up.
 */
type Held = { on: EventTarget | null; captured: EventTarget | null; last: ReleaseInit; lost: ReturnType<typeof setTimeout> | null };

/** The pointer events Meno made itself, not the window's (`madeByMeno`). */
const made = new WeakSet<object>();

/**
 * Marks `e` as a pointer event Meno made itself - a `pointerup` sent for a
 * press let go unseen, a move by no distance where the view moved under the
 * pointer (PanZoom2D) - and gives it back. No press is ended by one, nor is
 * where it was last seen taken from one.
 */
export function madeByMeno<T extends object>(e: T): T {
  made.add(e);
  return e;
}

/** Whether `e` is a pointer event Meno made itself (`madeByMeno`). */
export function isMadeByMeno(e: object): boolean {
  return made.has(e);
}

/** The bit a button has in `buttons`: the main button 1, the other 2, the middle 4, the rest 8 and 16. */
const bitOf = (button: number) => (button === 1 ? 4 : button === 2 ? 2 : button >= 0 ? 1 << button : 0);

/** The `pointerup` a browser would have sent, made as a browser makes one. */
const pointerUp = (init: ReleaseInit): Event => new PointerEvent("pointerup", init);

/** The windows watched (`watchReleases`), each by the way to end every press it holds. */
const watches = new Set<() => void>();

/** Every press still held, on every window watched, ended as if its button had come up where it was last seen: the window left. */
export function releaseHeldPresses(): void {
  for (const end of [...watches]) end();
}

/**
 * A press whose button came up where the window never heard it - let go
 * outside the window, which the web view need not tell the page of -
 * ended as if it had come up where the pointer was last seen with it held.
 * Its `pointerup` is sent by Meno (`make`) to what holds its capture, or
 * else to what it came down on, before anything else hears that the button
 * is up: every drag ends through its own `pointerup` - a box or a lasso
 * selects what it held then; the view, a handle and what is carried stay
 * where they were - and nothing follows a pointer with no button down from
 * a place it left long before.
 *
 * The button is found up when the pointer is met with none held - a mouse's
 * or a pen's `pointermove`, `pointerover` or `pointerenter` with `buttons`
 * 0, as it comes back into the window; when a press comes down again with no other
 * button held; and when the press's capture is lost with no `pointerup`, by
 * what still holds it (not a finger's, which a pinch lets go of on purpose,
 * nor one lost as what held it left the page) - once the turn it is lost in
 * is over, no other element taking it and the pointer not seen with the
 * button still down first. A `pointercancel` ends a press as its own.
 * Heard on the window in the capture phase, before any other listener there
 * but those that say whose a touch is and which button a press is
 * (releasesFirst): the sign reaches the page only once the press has ended.
 * What it gives takes the watch away.
 */
export function watchReleases(win: EventTarget, make: (init: ReleaseInit) => Event = pointerUp): () => void {
  const held = new Map<number, Held>();
  const seen = (e: PointerSeen, button: number): ReleaseInit => ({
    pointerId: e.pointerId,
    pointerType: e.pointerType ?? "mouse",
    isPrimary: e.isPrimary ?? true,
    button,
    buttons: 0,
    clientX: e.clientX,
    clientY: e.clientY,
    screenX: e.screenX ?? 0,
    screenY: e.screenY ?? 0,
    ctrlKey: !!e.ctrlKey,
    shiftKey: !!e.shiftKey,
    altKey: !!e.altKey,
    metaKey: !!e.metaKey,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  const onPage = (t: EventTarget | null) => !!t && (t as { isConnected?: boolean }).isConnected !== false;
  // (no longer waiting to see whether a lost capture was the button coming up)
  const stillHeld = (h: Held) => {
    if (h.lost != null) clearTimeout(h.lost);
    h.lost = null;
  };
  const release = (id: number) => {
    const h = held.get(id);
    if (!h) return;
    stillHeld(h);
    held.delete(id);
    // (where it is not on the page any more: to the window itself, which every drag hears)
    const on = h.captured ?? h.on;
    (onPage(on) ? on! : win).dispatchEvent(madeByMeno(make(h.last)));
  };
  const onDown = (ev: Event) => {
    const e = ev as PointerSeen;
    if (made.has(e)) return;
    // (the same pointer down again, no other button held: the press before it came up unseen)
    if (held.has(e.pointerId) && (e.buttons & ~bitOf(e.button)) === 0) release(e.pointerId);
    if (!held.has(e.pointerId)) held.set(e.pointerId, { on: heardAt(ev), captured: null, last: seen(e, e.button), lost: null });
  };
  const onSeen = (ev: Event) => {
    const e = ev as PointerSeen;
    const h = held.get(e.pointerId);
    if (!h || made.has(e)) return;
    // (a finger is down as long as it is on the glass: its lift is always heard)
    if (e.buttons === 0 && e.pointerType !== "touch") release(e.pointerId);
    else {
      stillHeld(h);
      h.last = seen(e, h.last.button);
    }
  };
  const onUp = (ev: Event) => {
    if (made.has(ev)) return;
    const h = held.get((ev as PointerSeen).pointerId);
    if (h) stillHeld(h);
    held.delete((ev as PointerSeen).pointerId);
  };
  const onCaptured = (ev: Event) => {
    const h = held.get((ev as PointerSeen).pointerId);
    if (!h) return;
    // (the capture gone over to another element: the press goes on)
    stillHeld(h);
    h.captured = heardAt(ev);
  };
  const onCaptureLost = (ev: Event) => {
    const e = ev as PointerSeen;
    const h = held.get(e.pointerId);
    if (!h || made.has(e)) return;
    const by = h.captured;
    h.captured = null;
    if (e.pointerType === "touch" || by == null || heardAt(ev) !== by || !onPage(by)) return;
    // (ended once this turn is over, unless another element takes the capture in it - as it is
    // taken from one element by another - or the pointer is seen with the button still held first)
    const id = e.pointerId;
    stillHeld(h);
    h.lost = setTimeout(() => {
      if (held.get(id) !== h || h.lost == null) return;
      h.lost = null;
      release(id);
    }, 0);
  };
  const endAll = () => {
    for (const id of [...held.keys()]) release(id);
  };
  const on: [string, (e: Event) => void][] = [
    ["pointerdown", onDown],
    ["pointermove", onSeen],
    ["pointerover", onSeen],
    ["pointerenter", onSeen],
    ["pointerup", onUp],
    ["pointercancel", onUp],
    ["gotpointercapture", onCaptured],
    ["lostpointercapture", onCaptureLost],
  ];
  for (const [type, f] of on) win.addEventListener(type, f, { capture: true });
  watches.add(endAll);
  return () => {
    watches.delete(endAll);
    for (const h of held.values()) stillHeld(h);
    held.clear();
    for (const [type, f] of on) win.removeEventListener(type, f, { capture: true });
  };
}
