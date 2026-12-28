/**
 * Short notices in the corner of the window, beside the network's cards
 * (./network/NetworkToasts): what Meno did of itself that the chemist may
 * want otherwise, with the way to have it so - each shown for a while,
 * once; or, one that `stays`, until it is dismissed: what went wrong that
 * the chemist asked for, as a plugin not added. One `of` a workspace is
 * shown while that is in front, and gone with it.
 */
import { create } from "zustand";
import { usePresentingWindow } from "./presenting";
import { triedNow } from "./tried";

/** How long a notice stays, unless it is dismissed: one in the corner, and one over the canvas that only tells what was done. */
export const NOTICE_MS = 9000;

/** A notice; its action, clicked, lets it go - unless it `keeps` it, to say in its place what came of it. `of`: the workspace it is about, by its tab; unset, the window's. */
export type Notice = { id: string; title: string; text: string; action?: { label: string; run: () => void; keeps?: true }; stays?: boolean; of?: string };

/** `front`: the tab in front (./network/NetworkToasts says it). `closed`: a tab closed, what was said of its workspace goes. */
type Notices = { notices: Notice[]; front: string | null; show: (n: Notice) => void; dismiss: (id: string) => void; closed: (tab: string) => void };

/** The notices shown with the tab `front` in front: the window's, and those of its workspace. */
export const noticesWith = (notices: readonly Notice[], front: string | null): Notice[] => notices.filter((n) => n.of === undefined || n.of === front);

const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** Notices given while a talk is given: shown, each for its while, once it ends (./presenting). */
const held: Notice[] = [];

export const useNotices = create<Notices>((set, get) => ({
  notices: [],
  front: null,
  show: (n) => {
    // (asked for while something is only tried: not shown, not held, no while begun - ./tried)
    if (triedNow()) return;
    if (usePresentingWindow.getState().on) {
      held.splice(0, held.length, ...held.filter((x) => x.id !== n.id), n);
      return;
    }
    // (one of the same id said again: in its place)
    set((s) => ({ notices: s.notices.some((x) => x.id === n.id) ? s.notices.map((x) => (x.id === n.id ? n : x)) : [...s.notices, n] }));
    clearTimeout(timers.get(n.id));
    timers.delete(n.id);
    if (!n.stays)
      timers.set(
        n.id,
        setTimeout(() => get().dismiss(n.id), NOTICE_MS),
      );
  },
  dismiss: (id) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    set((s) => ({ notices: s.notices.filter((x) => x.id !== id) }));
  },
  closed: (tab) => {
    held.splice(0, held.length, ...held.filter((x) => x.of !== tab));
    for (const n of get().notices) if (n.of === tab) get().dismiss(n.id);
  },
}));

/**
 * A notice about a workspace, by its `tab`: where none is given - what the page in front does as it is asked - the one in front. Shown with
 * that workspace alone, gone as it is closed; and no other's of the same `id` takes its place, nor it another's.
 */
export function sayOfWorkspace(n: Omit<Notice, "of">, tab: string | null | undefined = useNotices.getState().front): void {
  useNotices.getState().show(tab ? { ...n, id: `${n.id} ${tab}`, of: tab } : n);
}

usePresentingWindow.subscribe((s, was) => {
  if (s.on || !was.on) return;
  for (const n of held.splice(0)) useNotices.getState().show(n);
});
