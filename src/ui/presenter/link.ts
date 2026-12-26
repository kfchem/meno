/**
 * The way between the window a talk is given in and the presenter's view (./talk): the app's own events, from one of its windows to the
 * other; in a page in a browser, a channel of its own.
 */
import { emitTo, isTauri, listen } from "../features/Workspace/pageGl/windowSeen";
import type { Asked, Told } from "./talk";

/** The window the presenter's view is in, by its label (src-tauri present.rs, capabilities/presenter.json). */
export const PRESENTER = "presenter";
const MAIN = "main";
/** The events each way. */
const TOLD = "talk:told";
const ASKED = "talk:asked";

/** `ready`: settled once what is sent from the other side is heard. */
export type Link<Out> = { send: (m: Out) => void; close: () => void; ready: Promise<void> };

function link<Out, In>(to: string, out: string, into: string, hear: (m: In) => void): Link<Out> {
  let closed = false;
  if (isTauri()) {
    const heard = listen<In>(into, (e) => {
      if (!closed) hear(e.payload);
    });
    return {
      // (a window that is not there, or is going, hears nothing)
      send: (m) => void (closed || emitTo(to, out, m).catch(() => undefined)),
      close: () => {
        closed = true;
        void heard.then((stop) => stop()).catch(() => undefined);
      },
      ready: heard.then(
        () => undefined,
        () => undefined,
      ),
    };
  }
  if (typeof BroadcastChannel === "undefined") return { send: () => undefined, close: () => undefined, ready: Promise.resolve() };
  const [sends, hears] = [new BroadcastChannel(out), new BroadcastChannel(into)];
  hears.onmessage = (e: MessageEvent<In>) => hear(e.data);
  return {
    send: (m) => void (closed || sends.postMessage(m)),
    close: () => {
      closed = true;
      sends.close();
      hears.close();
    },
    ready: Promise.resolve(),
  };
}

/** From the talk's window to the presenter's view. */
export const toPresenter = (hear: (a: Asked) => void): Link<Told> => link<Told, Asked>(PRESENTER, TOLD, ASKED, hear);
/** And back. */
export const toTalk = (hear: (t: Told) => void): Link<Asked> => link<Asked, Told>(MAIN, ASKED, TOLD, hear);
