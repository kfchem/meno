import { asksForMenu } from "../../../../lib/doc/shortcuts";
import { heardAt } from "../../../../lib/page/heardAt";
import { beganOnPage } from "../components/pageTouches";

/** What comes of a press after it goes down. */
const REST = ["mousedown", "contextmenu", "pointermove", "mousemove", "pointerup", "pointercancel", "mouseup", "click", "dblclick"] as const;

/**
 * A Mac's Ctrl-press on the page, told as the right press it is.
 *
 * The web view gives it as a press of the main button with Ctrl held -
 * pointerdown, mousedown, the menu asked for, pointerup, mouseup - and, as a
 * right press never does, a click at its end. (So measured in the system's
 * own web view; a browser may give no click there.) Each thing on the page
 * would have to know it by itself, and what did not took it for its own: the
 * click was a click on nothing to the page, and let go of what the menu had
 * just chosen.
 *
 * One listener on the window, put on before any other that looks at which
 * button a press is (ctrlPressFirst.ts), tells every event of such a press
 * as the right button's - the button, the buttons held, no Ctrl - from its
 * going down to its coming up, though Ctrl is let go of first, and keeps its
 * click from all. So what it chooses, its menu and its drag are the right
 * button's, on every kind of thing. The event stays the system's own: only
 * what is read of it changes.
 *
 * A press off the page (`onPage`) - in a menu, a field typed into, the
 * column beside the page - is let be, as are a pen's and a finger's. Off a
 * Mac this is not put on: Ctrl and a press is the main button's there.
 */
export function tellCtrlPresses(win: Pick<EventTarget, "addEventListener" | "removeEventListener">, onPage: (target: EventTarget | null) => boolean = beganOnPage): () => void {
  // (the press under way, and its event heard last: held, as the web view may drop an event's object between two listeners, and what was told on it with it)
  let press: { heard: Event } | null = null;
  const tell = (e: MouseEvent) => {
    const says = { button: e.button === 0 ? 2 : e.button, buttons: e.buttons & 1 ? (e.buttons & ~1) | 2 : e.buttons, ctrlKey: false };
    for (const [key, value] of Object.entries(says)) Object.defineProperty(e, key, { value, enumerable: true, configurable: true });
  };
  const onDown = (ev: Event) => {
    const e = ev as PointerEvent;
    if (e.pointerType !== "mouse") return;
    press = e.button === 0 && asksForMenu(e, true) && onPage(heardAt(e)) ? { heard: e } : null;
    if (press) tell(e);
  };
  const onRest = (ev: Event) => {
    const e = ev as MouseEvent;
    if (!press) return;
    if (e.type === "click" || e.type === "dblclick") {
      e.stopImmediatePropagation();
      e.preventDefault();
      return;
    }
    const over = press;
    over.heard = e;
    tell(e);
    // (its mouseup and its click come straight after its release)
    if (e.type === "pointerup" || e.type === "pointercancel") setTimeout(() => void (press === over && (press = null)), 0);
  };
  win.addEventListener("pointerdown", onDown, { capture: true });
  for (const type of REST) win.addEventListener(type, onRest, { capture: true });
  return () => {
    win.removeEventListener("pointerdown", onDown, { capture: true });
    for (const type of REST) win.removeEventListener(type, onRest, { capture: true });
  };
}
