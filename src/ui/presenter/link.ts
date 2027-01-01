/**
 * The way between the window a talk is given in and the presenter's view (./talk): what one says and the other hears, by the shell's own
 * means (lib/platform `window`) - or nothing, where it has none.
 */
import { platform } from "../../lib/platform";
import type { TalkSide } from "../../lib/platform/types";
import type { Asked, Told } from "./talk";

/** `ready`: settled once what is sent from the other side is heard. */
export type Link<Out> = { send: (m: Out) => void; close: () => void; ready: Promise<void> };

function link<Out, In>(as: TalkSide, to: TalkSide, hear: (m: In) => void): Link<Out> {
  let closed = false;
  const { say, onSaid } = platform().window;
  const heard = onSaid?.(as, (m) => {
    if (!closed) hear(m as In);
  });
  return {
    // (a window that is not there, or is going, hears nothing)
    send: (m) => void (closed || say?.(to, m).catch(() => undefined)),
    close: () => {
      closed = true;
      void heard?.then((stop) => stop()).catch(() => undefined);
    },
    ready: Promise.resolve(heard).then(
      () => undefined,
      () => undefined,
    ),
  };
}

/** From the talk's window to the presenter's view. */
export const toPresenter = (hear: (a: Asked) => void): Link<Told> => link<Told, Asked>("talk", "presenter", hear);
/** And back. */
export const toTalk = (hear: (t: Told) => void): Link<Asked> => link<Asked, Told>("presenter", "talk", hear);
