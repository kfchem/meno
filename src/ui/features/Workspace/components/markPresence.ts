import { startTransition, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import type { Talking } from "../store/slices/conversationsSlice";
import type { Relation } from "../store/types";
import type { Left } from "../utils/appear";
import { MarkPresence, wordOf, type MarkGone, type MarkLook, type MarkPlace, type MarkStep, type Paint } from "../utils/markPresence";
import { selectionMoving } from "../utils/dragSelection";
import { FAINT } from "./conversationLit";
import { DrawnClockContext, useDrawnClock } from "./drawnLayoutContext";
import { usePageSeen } from "./pageSeen";
import { pressHeld } from "./pressHeld";
import type { Way } from "./wayWith";

type Gone = Left<{ id: number }, unknown>;
/** The marks of a kind that go with a structure (utils/appear), and those a conversation deleted, which it draws on faint (./ConversationGone2D). */
const KINDS = {
  arrow: { left: (l: Gone) => l.arrows, said: "arrows" },
  plus: { left: (l: Gone) => l.pluses, said: "pluses" },
  caption: { left: (l: Gone) => l.captions, said: "captions" },
  shape: { left: (l: Gone) => l.brackets?.map((b) => b.s), said: null },
  relation: { left: (l: Gone) => l.relations, said: "relations" },
  slide: { left: () => undefined, said: null },
  cycle: { left: () => undefined, said: null },
  ink: { left: () => undefined, said: null },
  picture: { left: () => undefined, said: null },
  pdf: { left: () => undefined, said: null },
} as const;

/** The marks of `kind` conversations deleted and draw on, by their ids. */
function saidGone(talking: Record<number, Talking>, kind: keyof typeof KINDS): ReadonlySet<number> {
  const { said } = KINDS[kind];
  const out = new Set<number>();
  if (said) for (const t of Object.values(talking)) for (const g of [t?.gone, ...(t?.earlier ?? []).map((w) => w.gone)]) for (const id of g?.[said] ?? []) out.add(id);
  return out;
}

export type Marks<T> = {
  /** How strong the mark is drawn where it is on its way in; whole, null. */
  wayIn: (id: number) => Way | null;
  /** Those that went, and how others were till they changed, still drawn: nothing of them takes the pointer. */
  gone: readonly MarkGone<T>[];
  /** The mark, one of the page's, as it is drawn: on its way to a new place or size of its own, or - there - itself. */
  placed: (item: T) => T;
  /** The colours the mark is drawn in, part by part, on their way to its own (utils/markPresence `MarkLook`): there, none. */
  paints: (id: number) => readonly Paint[] | null;
  /** Whether any is on its way. */
  on: boolean;
};

/** A mark drawn at its size where it lies, `strength` strong. */
export const atStrength = (strength: number): Way => ({ size: 1, at: { x: 0, y: 0 }, strength });

/** What of a kind's marks is asked with them (utils/markPresence `MarkStep`). */
type More<T> = Pick<MarkStep<T>, "from" | "last" | "elsewhere" | "same" | "own">;

/**
 * The coming, going and changing of the page's marks of a `kind` (utils/markPresence), and what brings it up to date with the page as it is
 * first drawn or changes, at the clock's time: whether any mark is on its way. What a file opened, a tab chosen or a talk shows is there at
 * once; so is what is there as this is first drawn - a picture's, a print's or a slide's drawing of the page is made anew for it. One that
 * came or went with a structure is that structure's (./wayWith).
 */
function usePresence<T extends { id: number }, P>(kind: keyof typeof KINDS, items: readonly T[], look: (item: T) => MarkLook, more: More<T>, place?: MarkPlace<T, P>) {
  const [presence] = useState(() => new MarkPresence<T, P>(look, place));
  const seen = usePageSeen();
  const pageKey = useEditor((s) => s.pageKey);
  const talk = useEditor((s) => s.presenting != null);
  const brought = useEditor((s) => s.brought);
  const leaving = useEditor((s) => s.leaving);
  const talking = useEditor((s) => s.talking);
  const page = useRef(pageKey);
  const latest = useRef(more);
  latest.current = more;
  const said = useMemo(() => saidGone(talking, kind), [talking, kind]);
  const saidBefore = useRef(said);
  const step = (now: number): boolean => {
    const { from, last, elsewhere, same, own } = latest.current;
    const other = page.current !== pageKey;
    page.current = pageKey;
    const faint = saidBefore.current;
    saidBefore.current = said;
    return presence.step(items, now, {
      atOnce: other || talk || !seen(),
      hand: pressHeld() || selectionMoving.active || selectionMoving.apart,
      from: (item) => (brought.has(`${kind}:${item.id}`) ? 1 : faint.has(item.id) ? FAINT : (from?.(item) ?? null)),
      elsewhere: (item) => said.has(item.id) || leaving.some((l) => KINDS[kind].left(l)?.some((x) => x.id === item.id)) || !!elsewhere?.(item),
      last,
      same,
      own,
    });
  };
  return { presence, step, pageKey, talk, said };
}

/**
 * The marks of a `kind` as they come, go and change by themselves (`usePresence`), on the clock the drawing goes by: how strong each of
 * `items` is drawn now, and what is drawn on of those gone. `look`, `from` and `last` as `MarkStep` has them; `place`, for a kind whose
 * marks go over to another place or size (the same one at every call).
 */
export function useMarks<T extends { id: number }, P = unknown>(kind: keyof typeof KINDS, items: readonly T[], look: (item: T) => MarkLook, more: More<T> = {}, place?: MarkPlace<T, P>): Marks<T> {
  const { presence, step: taken, pageKey, talk, said } = usePresence(kind, items, look, more, place);
  const [moving, setMoving] = useState(false);
  const [frame, setFrame] = useState(0);
  const step = useCallback(() => setFrame((n) => n + 1), []);
  const clock = useDrawnClock(moving, step);
  const now = useMemo(
    () => ({ on: taken(clock.now()), at: clock.now() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- frame: a frame of the way; the rest is read as the marks change
    [presence, items, pageKey, talk, clock, frame],
  );
  if (moving !== now.on) setMoving(now.on);
  return useMemo(
    () => ({
      wayIn: (id) => {
        const strength = now.on ? presence.strength(id, now.at) : 1;
        return strength < 1 ? atStrength(strength) : null;
      },
      gone: now.on ? presence.going(now.at).filter((g) => !said.has(g.item.id)) : [],
      placed: (item) => (now.on ? presence.placed(item, now.at) : item),
      paints: (id) => (now.on ? presence.paints(id, now.at) : null),
      on: now.on,
    }),
    [presence, now, said],
  );
}

/** A mark as it is drawn now: itself or on its way there, how strong, and, on their way, in which colours. */
export type MarkDrawn<T> = { at: T; strength: number; paints?: readonly Paint[] | null };

/**
 * The marks of a kind on their way, each told by itself of every frame of it (`useMarkWay`): what draws the others, however many, is not
 * asked again as one goes.
 */
export class MarkWays<T extends { id: number }, P = unknown> {
  private readonly told = new Map<string | number, Set<() => void>>();
  private at = 0;
  constructor(private readonly presence: MarkPresence<T, P>) {}

  /** The page's mark `item`, or one gone, by its key (`gone`), as it is drawn now. */
  drawn(item: T, gone?: string): MarkDrawn<T> {
    return gone != null ? { at: item, strength: this.presence.strengthGone(gone, this.at) } : { at: this.presence.placed(item, this.at), strength: this.presence.strength(item.id, this.at), paints: this.presence.paints(item.id, this.at) };
  }
  /** Whether the mark `key` - its id, or, gone, its key - is on its way now. */
  going(key: string | number): boolean {
    return this.presence.onWay.has(key);
  }
  /** `f` told of each frame of the way of the mark `key`; what stops it. */
  hear(key: string | number, f: () => void): () => void {
    const all = this.told.get(key) ?? new Set();
    this.told.set(key, all.add(f));
    return () => {
      all.delete(f);
      if (!all.size && this.told.get(key) === all) this.told.delete(key);
    };
  }
  /** They are drawn as they are at `at` from now on. */
  time(at: number): number {
    return (this.at = at);
  }
  /** Those of `keys` told. */
  tell(keys: Iterable<string | number>): void {
    for (const k of keys) for (const f of [...(this.told.get(k) ?? [])]) f();
  }
}

/** As `useMarks`, for a kind of which a page may hold hundreds: what draws them all is drawn again as they change, and as one gone is gone, never at a frame between - each on its way hears of those by itself (`useMarkWay`). */
export function useMarksApart<T extends { id: number }, P = unknown>(kind: keyof typeof KINDS, items: readonly T[], look: (item: T) => MarkLook, more: More<T> = {}, place?: MarkPlace<T, P>): { ways: MarkWays<T, P>; gone: readonly MarkGone<T>[] } {
  const { presence, step: taken, pageKey, talk, said } = usePresence(kind, items, look, more, place);
  const [ways] = useState(() => new MarkWays<T, P>(presence));
  const clock = useContext(DrawnClockContext);
  const invalidate = useThree((s) => s.invalidate);
  const [left, setLeft] = useState(0);
  // (as the marks change: which were on their way till now, told in the same commit where they are so no more)
  const now = useMemo(
    () => {
      const were = presence.onWay;
      const on = taken(ways.time(clock.now()));
      return { on, over: [...were].filter((k) => !presence.onWay.has(k)) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the rest is read as the marks change
    [presence, items, pageKey, talk, clock],
  );
  const latest = useRef(taken);
  latest.current = taken;
  const stop = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (now.over.length) ways.tell(now.over);
    if (!now.on || stop.current) return;
    const end = clock.hear(() => {
      const were = presence.onWay;
      if (!latest.current(ways.time(clock.now()))) {
        end();
        stop.current = null;
      }
      ways.tell(were);
      // (one gone draws nothing from now on, by itself: let go of when there is time)
      if ([...were].some((k) => typeof k === "string" && !presence.onWay.has(k))) startTransition(() => setLeft((n) => n + 1));
    });
    stop.current = end;
    invalidate();
  }, [now, clock, ways, presence, invalidate]);
  useLayoutEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [clock],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- left: one gone is gone
  const gone = useMemo(() => (now.on ? presence.going(clock.now()).filter((g) => !said.has(g.item.id)) : []), [now, left, said, presence, clock]);
  return { ways, gone };
}

/**
 * The mark `item` as it is drawn now - null, one gone altogether -, drawn again at each frame of its way. `gone`, its key, where it is off the page. `put`: puts it there
 * with nothing drawn anew, where it can - whether it did.
 */
export function useMarkWay<T extends { id: number }, P>(ways: MarkWays<T, P>, item: T, gone?: string, put?: (now: MarkDrawn<T>) => boolean): MarkDrawn<T> | null {
  const [, again] = useState(0);
  const key = gone ?? item.id;
  const now = useRef<() => void>(() => {});
  now.current = () => {
    const on = ways.drawn(item, gone);
    if (on.strength <= 0 || !put?.(on)) again((n) => n + 1);
  };
  const going = ways.going(key);
  useLayoutEffect(() => (going ? ways.hear(key, () => now.current()) : undefined), [ways, key, going]);
  const on = ways.drawn(item, gone);
  return gone != null && on.strength <= 0 ? null : on;
}

/** What draws the mark `item` (`children`, as it is drawn now), drawn again by itself at each frame of its way (`useMarkWay`). */
export function OnItsWay<T extends { id: number }, P>({ ways, item, gone, children }: { ways: MarkWays<T, P>; item: T; gone?: string; children: (now: MarkDrawn<T>) => ReactNode }): ReactNode {
  const now = useMarkWay(ways, item, gone);
  return now && children(now);
}

/** How an arrow between atoms or an orbital looks as it lies (utils/markPresence): not on what, nor how it bends, turns or is sized, which it goes over to by itself. */
const NOT_LOOK = ["id", "ends", "at", "level", "color", "nearly", "bend", "side", "way", "size", "swapped", "noPair", "fromPair"];
export const relationLook = (r: Relation) => ({ form: wordOf(r, NOT_LOOK), colour: r.color ?? "", paints: [r.color ?? ""] });
