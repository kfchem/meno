/**
 * The window given over to a talk (docs/PRESENTING.md): while a workspace
 * presents its slides, Meno's title bar - its tabs, Save, Settings - makes
 * way for it, and the window fills the screen. Which workspace presents is
 * its own; that one does, the window's.
 */
import { create } from "zustand";
import { invoke, isTauri } from "@tauri-apps/api/core";

/**
 * Whether a talk is being given in the window, and since when - or when
 * the last one ended. What the window would say in its corners meanwhile -
 * the network's cards, notices, a question about the network, an update
 * ready - waits until it ends (the maintainer, 2026-10-11): nothing comes
 * up over a talk, and nothing is missed.
 */
export const usePresentingWindow = create<{ on: boolean; since?: number; ended?: number }>(() => ({ on: false }));

/** A talk begun in the window, or ended. */
export function setPresentingWindow(on: boolean): void {
  const now = Date.now();
  usePresentingWindow.setState((s) => (on ? { on: true, since: now, ended: undefined } : { on: false, since: s.since, ended: now }));
}

/**
 * What a window given over to a talk was given: whether it was made full
 * screen - so that only one the talk made full screen is put back - and
 * how far down from the screen's top a slide keeps clear of what the
 * screen holds there, a Mac's notch, in pixels of the page. And whether the
 * presenter has a view of their own, on another screen (./presenter).
 */
export type Presented = { made: boolean; top: number; presenter: boolean };

/** The presenter's view in a page in a browser: a second window of it, where there is a second screen. */
let second: Window | null = null;
function secondWindow(): boolean {
  if (!(window.screen as Screen & { isExtended?: boolean }).isExtended) return false;
  second = window.open("/presenter.html", "meno-presenter", "popup,width=1280,height=760");
  return !!second;
}

const NONE: Presented = { made: false, top: 0, presenter: false };

/** The talk and the presenter's view each on the other's screen, at once (src-tauri present.rs), and so again the next time these screens are there; none, where there are no two of the app's own to swap. */
export async function screensSwapped(): Promise<Presented | null> {
  return isTauri() ? invoke<Presented>("present_swap").catch(() => null) : null;
}

/**
 * The window full screen for a talk, or back as it was: `on`, made full
 * screen where it was not. On a Mac, the page given over to a window of the
 * talk's own over the whole of the screen where it is - borderless, the
 * menu bar and Dock hidden - as slides software plays a talk, not in a
 * space of its own, which the system slides to and away from; elsewhere,
 * the system's full screen (src-tauri present.rs). With two screens, the
 * talk is on the audience's, and the presenter's view in a window of its own
 * on the other, which goes as the talk does. Outside the app (a page in a
 * browser), the page's own full screen, or a second window beside it.
 */
export async function windowFullScreen(on: boolean): Promise<Presented> {
  try {
    if (isTauri()) return await invoke<Presented>("present_window", { on });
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
  } catch {
    // (a window that cannot be made full screen gives the talk what it has)
    return NONE;
  }
}
