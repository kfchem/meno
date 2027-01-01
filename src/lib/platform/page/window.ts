import type { Presented, TalkSide, WindowPart } from "../types";

const NONE: Presented = { made: false, top: 0, presenter: false };

/** The channel each of a talk's two windows is told by. */
const CHANNELS: Record<TalkSide, string> = { talk: "talk:asked", presenter: "talk:told" };

/**
 * The page's own full screen, or, where there is a second screen, a second window of it beside it: the presenter's view. Where Meno is one
 * element of a site's page, `of` gives it: the full screen is that element's alone, and there is no second window, whose page would be the site's.
 */
export function window(of?: () => Element | null): WindowPart {
  let second: Window | null = null;
  /** What was made full screen here, till it is no more. */
  let full: Element | null = null;
  // (asked of the element: one within a root of the site's own is not the document's `fullscreenElement`)
  const isFull = (el: Element | null) => !!el?.matches(":fullscreen");
  const secondWindow = (): boolean => {
    const own = globalThis.window;
    if (of || !(own.screen as Screen & { isExtended?: boolean }).isExtended) return false;
    second = own.open("/presenter.html", "meno-presenter", "popup,width=1280,height=760");
    return !!second;
  };
  return {
    async fullScreen(on) {
      if (typeof document === "undefined") return NONE;
      if (on) {
        if (secondWindow()) return { ...NONE, presenter: true };
        const what = of ? of() : document.documentElement;
        // (a site's page may be full screen itself, and Meno's element then within it)
        if (!what?.requestFullscreen || (of ? isFull(what) : document.fullscreenElement)) return NONE;
        await what.requestFullscreen();
        full = what;
        return { ...NONE, made: true };
      }
      second?.close();
      second = null;
      const was = full;
      full = null;
      // (left already, or something else's: let be)
      if (of ? isFull(was) : document.fullscreenElement) await document.exitFullscreen();
      return { ...NONE, made: true };
    },
    onFullScreenLeft(heard) {
      const onChange = () => {
        if (!full || isFull(full)) return;
        full = null;
        heard();
      };
      document.addEventListener("fullscreenchange", onChange);
      return () => document.removeEventListener("fullscreenchange", onChange);
    },
    // (not there where the browser has no such channels, nor where there is no second window)
    ...(of || typeof BroadcastChannel === "undefined" ? {} : { say, onSaid }),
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
