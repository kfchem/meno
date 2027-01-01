/**
 * The window given over to a talk (docs/PRESENTING.md): while a workspace
 * presents its slides, Meno's title bar - its tabs, Save, Settings - makes
 * way for it, and the window fills the screen. Which workspace presents is
 * its own; that one does, the window's.
 */
import { create } from "zustand";
import { platform } from "../lib/platform";
import type { Presented } from "../lib/platform/types";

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

const NONE: Presented = { made: false, top: 0, presenter: false };

/** The talk and the presenter's view each on the other's screen, at once, and so again the next time these screens are there; none, where there are no two of Meno's own to swap. */
export async function screensSwapped(): Promise<Presented | null> {
  return platform().window.swapScreens?.().catch(() => null) ?? null;
}

/** `heard` told when the full screen of a talk is left by a way of the shell's own - a browser's Escape, which reaches no page -, until what it gives is called. */
export function fullScreenLeft(heard: () => void): () => void {
  return platform().window.onFullScreenLeft?.(heard) ?? (() => undefined);
}

/**
 * The window full screen for a talk, or back as it was: `on`, made full
 * screen where it was not. With two screens, the talk is on the audience's,
 * and the presenter's view in a window of its own on the other, which goes
 * as the talk does. How, is the shell's (lib/platform `window`).
 */
export async function windowFullScreen(on: boolean): Promise<Presented> {
  try {
    return await platform().window.fullScreen(on);
  } catch {
    // (a window that cannot be made full screen gives the talk what it has)
    return NONE;
  }
}
