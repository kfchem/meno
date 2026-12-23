/**
 * What goes out because the person asked for it, said on the page while it
 * goes on - a name looked up once its Quick Add has closed
 * (features/Workspace/lookUpUnderWay): on the network's own card for it
 * (./cornerCards), which then says what was asked, how long, and has Stop.
 * One card for one thing: the card there already becomes it, in its place,
 * and is the network's own again once it has ended.
 */
import { create } from "zustand";
import { useNetwork, type NetTask } from "../../lib/net/network";

/** What is asked for, in words - `name` the part shortened where it is long - and what it goes out as. */
export type Asked = {
  said: { before: string; name: string; after: string };
  /** The purposes it goes out for, one for each it is asked of (lib/net/network `NetTask.purpose`). */
  purposes: readonly string[];
  /** When it was asked, in ms. */
  since: number;
  stop: () => void;
};

/** One said on the page: its card's key, for as long as anything of it shows; when it ended; and whether the person took it back, so that nothing of it shows any more. */
export type AskedOnPage = Asked & { key: string; ended?: number; takenBack?: true };

/** How long an ended one is kept: past any time its card may still show. */
const KEPT_MS = 60_000;

/** How much before it was asked a task may have begun and be its own, in ms: the page's clock and the app's are read apart. */
const CLOCKS_MS = 50;

/**
 * Which of `tasks` are each one's, by key: the tasks of a purpose go, in the
 * order they began, to those who asked for it, in the order they asked - one
 * each, a plugin's worker being asked one thing at a time - and never to one
 * that had ended before the task began, or asked after.
 */
export function tasksOf(asked: readonly AskedOnPage[], tasks: readonly NetTask[]): Map<string, NetTask[]> {
  const out = new Map<string, NetTask[]>(asked.map((a) => [a.key, []]));
  const inOrder = [...asked].sort((a, b) => a.since - b.since);
  for (const t of [...tasks].sort((a, b) => a.started - b.started)) {
    const whose = inOrder.find(
      (a) => a.purposes.includes(t.purpose) && t.started >= a.since - CLOCKS_MS && (a.ended == null || t.started <= a.ended) && !out.get(a.key)!.some((x) => x.purpose === t.purpose),
    );
    if (whose) out.get(whose.key)!.push(t);
  }
  return out;
}

type OnPage = {
  all: readonly AskedOnPage[];
  /** Said on the page from now: its card's key - its task's own, where one shows already. */
  put: (a: Asked) => string;
  /** Answered, or failed: its card the network's own again. */
  end: (key: string) => void;
  /** Taken back by the person: its card goes. */
  takeBack: (key: string) => void;
};

let next = 1;

export const useAskedOnPage = create<OnPage>((set, get) => ({
  all: [],
  put: (a) => {
    const now = Date.now();
    const kept = get().all.filter((x) => x.ended == null || now - x.ended < KEPT_MS);
    const own = `asked-${next++}`;
    const its = tasksOf([...kept, { ...a, key: own }], Object.values(useNetwork.getState().tasks)).get(own)!;
    const key = its[0]?.id ?? own;
    set({ all: [...kept, { ...a, key }] });
    return key;
  },
  end: (key) => {
    const now = Date.now();
    set((s) => ({ all: s.all.map((x) => (x.key === key && x.ended == null ? { ...x, ended: now } : x)) }));
  },
  takeBack: (key) => set((s) => ({ all: s.all.map((x) => (x.key === key ? { ...x, takenBack: true } : x)) })),
}));
