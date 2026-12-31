import { useCallback, useMemo, useRef, useState } from "react";
import { useEditor } from "../store";
import type { Talking } from "../store/slices/conversationsSlice";
import type { Relation } from "../store/types";
import type { Left } from "../utils/appear";
import { MarkPresence, wordOf, type MarkGone, type MarkLook, type MarkPlace, type MarkStep } from "../utils/markPresence";
import { selectionMoving } from "../utils/dragSelection";
import { FAINT } from "./conversationLit";
import { useDrawnClock } from "./drawnLayoutContext";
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
  /** Whether any is on its way. */
  on: boolean;
};

/** A mark drawn at its size where it lies, `strength` strong. */
export const atStrength = (strength: number): Way => ({ size: 1, at: { x: 0, y: 0 }, strength });

/**
 * The one coming, going and changing of the page's marks of a `kind` by themselves (utils/markPresence), on the clock the drawing goes by:
 * how strong each of `items` is drawn now, and what is drawn on of those gone. What a file opened, a tab chosen or a talk shows is there at
 * once; so is what is there as this is first drawn - a picture's, a print's or a slide's drawing of the page is made anew for it. One that
 * came or went with a structure is that structure's (./wayWith). `look`, `from` and `last` as `MarkStep` has them; `place`, for a kind
 * whose marks go over to another place or size (the same one at every call).
 */
export function useMarks<T extends { id: number }, P = unknown>(kind: keyof typeof KINDS, items: readonly T[], look: (item: T) => MarkLook, more: Pick<MarkStep<T>, "from" | "last" | "elsewhere" | "same"> = {}, place?: MarkPlace<T, P>): Marks<T> {
  const [presence] = useState(() => new MarkPresence<T, P>(look, place));
  const [moving, setMoving] = useState(false);
  const [frame, setFrame] = useState(0);
  const step = useCallback(() => setFrame((n) => n + 1), []);
  const clock = useDrawnClock(moving, step);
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
  const now = useMemo(
    () => {
      const { from, last, elsewhere, same } = latest.current;
      const other = page.current !== pageKey;
      page.current = pageKey;
      const faint = saidBefore.current;
      saidBefore.current = said;
      const on = presence.step(items, clock.now(), {
        atOnce: other || talk || !seen(),
        hand: pressHeld() || selectionMoving.active || selectionMoving.apart,
        from: (item) => (brought.has(`${kind}:${item.id}`) ? 1 : faint.has(item.id) ? FAINT : (from?.(item) ?? null)),
        elsewhere: (item) => said.has(item.id) || leaving.some((l) => KINDS[kind].left(l)?.some((x) => x.id === item.id)) || !!elsewhere?.(item),
        last,
        same,
      });
      return { on, at: clock.now() };
    },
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
      on: now.on,
    }),
    [presence, now, said],
  );
}

/** How an arrow between atoms or an orbital looks as it lies (utils/markPresence): not on what, nor how it bends, turns or is sized, which it goes over to by itself. */
const NOT_LOOK = ["id", "ends", "at", "level", "color", "nearly", "bend", "side", "way", "size", "swapped", "noPair", "fromPair"];
export const relationLook = (r: Relation) => ({ form: wordOf(r, NOT_LOOK), colour: r.color ?? "" });
