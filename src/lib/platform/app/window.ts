import type { Presented, TalkSide, WindowPart } from "../types";
import type { Plain, Transport } from "./transport";

/** The event the back end tells the page by whether Meno's window can be seen, and the command that says it now (src-tauri/src/windowseen.rs). */
export const WINDOW_SEEN_EVENT = "window:seen";
export const WINDOW_SEEN_COMMAND = "window_seen";

/** A talk's two windows, by their labels (src-tauri present.rs, capabilities/presenter.json), and the event each is told by. */
const LABELS: Record<TalkSide, string> = { talk: "main", presenter: "presenter" };
const EVENTS: Record<TalkSide, string> = { talk: "talk:asked", presenter: "talk:told" };

export const window = (shell: Transport): WindowPart => ({
  // (On a Mac, the page given over to a window of the talk's own over the
  // whole of the screen where it is - borderless, the menu bar and Dock
  // hidden - as slides software plays a talk, not in a space of its own,
  // which the system slides to and away from; elsewhere, the system's full
  // screen. With two screens, the talk is on the audience's, and the
  // presenter's view in a window of its own on the other, which goes as the
  // talk does: src-tauri present.rs.)
  fullScreen: (on) => shell.call<Presented>("present_window", { on }),
  // (at once, and so again the next time these screens are there)
  swapScreens: () => shell.call<Presented>("present_swap"),
  async onSeen(heard) {
    // (an event is newer than the answer to an ask sent before it: a window started minimised and restored while the answer
    //  was on its way is told seen by the event, and the late answer, unseen, is dropped - else its marks would never move again)
    let events = 0;
    const stop = await shell.listen<boolean>(WINDOW_SEEN_EVENT, (seen) => {
      events++;
      heard(seen);
    });
    const asked = events;
    const now = await shell.call<boolean>(WINDOW_SEEN_COMMAND);
    if (events === asked) heard(now);
    return stop;
  },
  say: (to, what) => shell.tell(LABELS[to], EVENTS[to], what as Plain),
  onSaid: (as, heard) => shell.listen(EVENTS[as], heard),
});
