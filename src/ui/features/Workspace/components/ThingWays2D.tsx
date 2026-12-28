import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useEditor, useEditorStore } from "../store";
import type { Model } from "../store/types";
import { ThingWays, thingGroupsOf } from "../utils/thingWays";
import { selectionMoving } from "../utils/dragSelection";
import { GLIDE_MS } from "./DrawnLayout";
import { useDrawnClock } from "./drawnLayoutContext";
import { pressHeld } from "./pressHeld";

/**
 * The arrows, words, "+" signs and marks an undo, a redo or an edit moved, on their way to where they lie: each as far along as the
 * structures are in every frame, by the drawing's one clock (utils/thingWays; components/DrawnLayout). It draws nothing: it puts the
 * groups they are drawn in (presenting/talkAway `useThingRef`). With a hand on the page - a drag, the arrow keys, what `goTogether`
 * takes along - they are where they are put, at once, as the structures are.
 */
export default function ThingWays2D() {
  const store = useEditorStore();
  const arrows = useEditor((s) => s.arrows);
  const captions = useEditor((s) => s.captions);
  const pluses = useEditor((s) => s.pluses);
  const shapes = useEditor((s) => s.shapes);
  const inks = useEditor((s) => s.inks);
  const pictures = useEditor((s) => s.pictures);
  const cycles = useEditor((s) => s.cycles);
  const model = useEditor((s) => s.model);
  const [ways] = useState(() => new ThingWays(GLIDE_MS));
  const [moving, setMoving] = useState(false);
  const [frame, setFrame] = useState(0);
  const step = useCallback(() => setFrame((n) => n + 1), []);
  const clock = useDrawnClock(moving, step);
  const drawn = useRef<Model>(model);
  // (a file opened in the page's place: other things, though of the same ids)
  const pageKey = useEditor((s) => s.pageKey);
  const page = useRef(pageKey);
  const off = useMemo(
    () => {
      const was = drawn.current;
      const other = page.current !== pageKey;
      drawn.current = model;
      page.current = pageKey;
      return ways.step({ arrows, captions, pluses, shapes, inks, pictures, cycles }, clock.now(), other || pressHeld() || selectionMoving.active || selectionMoving.apart, (by) => structureMoved(was, model, by));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- frame: a frame of the way there
    [ways, arrows, captions, pluses, shapes, inks, pictures, cycles, model, pageKey, clock, frame],
  );
  if (moving !== off.size > 0) setMoving(off.size > 0);
  useLayoutEffect(() => thingGroupsOf(store).put(off), [store, off]);
  useLayoutEffect(() => () => thingGroupsOf(store).put(new Map()), [store]);
  return null;
}

/** Whether an atom of the drawing was moved by this much. */
function structureMoved(was: Model, now: Model, by: { x: number; y: number }): boolean {
  if (was === now) return false;
  const at = new Map(was.atoms.map((a) => [a.id, a]));
  return now.atoms.some((a) => {
    const w = at.get(a.id);
    return !!w && w !== a && Math.hypot(a.x - w.x - by.x, a.y - w.y - by.y) < 1e-6;
  });
}
