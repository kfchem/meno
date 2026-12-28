import type { Presented, TalkSide, WindowPart } from "../types";

const NONE: Presented = { made: false, top: 0, presenter: false };

/** The channel each of a talk's two windows is told by. */
const CHANNELS: Record<TalkSide, string> = { talk: "talk:asked", presenter: "talk:told" };

/** The page's own full screen, or, where there is a second screen, a second window of it beside it: the presenter's view. */
export function window(): WindowPart {
  let second: Window | null = null;
  const secondWindow = (): boolean => {
    const own = globalThis.window;
    if (!(own.screen as Screen & { isExtended?: boolean }).isExtended) return false;
    second = own.open("/presenter.html", "meno-presenter", "popup,width=1280,height=760");
    return !!second;
  };
  return {
    async fullScreen(on) {
      if (typeof document === "undefined") return NONE;
      if (on) {
        if (secondWindow()) return { ...NONE, presenter: true };
        if (document.fullscreenElement || !document.documentElement.requestFullscreen) return NONE;
        await document.documentElement.requestFullscreen();
        return { ...NONE, made: true };
      }
      second?.close();
      second = null;
      if (document.fullscreenElement) await document.exitFullscreen();
      return { ...NONE, made: true };
    },
    // (not there where the browser has no such channels)
    ...(typeof BroadcastChannel === "undefined" ? {} : { say, onSaid }),
  };
}

async function say(to: TalkSide, what: unknown): Promise<void> {
  const channel = new BroadcastChannel(CHANNELS[to]);
  channel.postMessage(what);
  channel.close();
}

async function onSaid(as: TalkSide, heard: (what: unknown) => void): Promise<() => void> {
  const channel = new BroadcastChannel(CHANNELS[as]);
  channel.onmessage = (e: MessageEvent<unknown>) => heard(e.data);
  return () => channel.close();
}
