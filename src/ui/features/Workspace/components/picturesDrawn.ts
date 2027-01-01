/**
 * The pictures on a page as they are drawn now - on their way to another size, place or turn (./markPresence), or moved whole
 * (./ThingWays2D) - for what stands by one: its frame, and the handle a selection is turned by. Each hears of its own only.
 */
import { useCallback, useContext, useLayoutEffect, useRef } from "react";
import { useEditorStore } from "../store";
import type { PictureItem } from "../store/types";
import { thingGroupsOf } from "../utils/thingWays";
import { DrawnClockContext, type DrawnClock } from "./drawnLayoutContext";
import type { MarkWays } from "./markPresence";

/** The ways of a page's pictures, by the clock it is drawn by: a page drawn anew for a picture or a print has its own. */
type Ways = Pick<MarkWays<PictureItem>, "drawn" | "hear">;
const waysBy = new WeakMap<DrawnClock, Ways>();
export const picturesDrawnBy = (clock: DrawnClock, ways: Ways): void => void waysBy.set(clock, ways);

/** `these`, of the page's pictures, as they are drawn now - each itself, where it is there -, and `told` in each frame that any of them is on its way. */
export function usePicturesDrawing(these: readonly PictureItem[], told: () => void): () => readonly PictureItem[] {
  const clock = useContext(DrawnClockContext);
  const groups = thingGroupsOf(useEditorStore());
  const latest = useRef(told);
  latest.current = told;
  useLayoutEffect(() => {
    const hear = () => latest.current();
    const stops = these.flatMap((p) => [waysBy.get(clock)?.hear(p.id, hear), groups.on(`picture:${p.id}`, hear)]);
    return () => stops.forEach((stop) => stop?.());
  }, [these, clock, groups]);
  return useCallback(
    () =>
      these.map((p) => {
        const at = waysBy.get(clock)?.drawn(p).at ?? p;
        const off = groups.of(`picture:${p.id}`);
        return off ? { ...at, x: at.x + off.x, y: at.y + off.y } : at;
      }),
    [these, clock, groups],
  );
}
