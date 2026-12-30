/**
 * When a page has drawn its first whole frame (docs/ARCHITECTURE.md, *A structure edited in any page*): everything on it at its size, and
 * every letter of its labels and words set. The letters come after the lines - their typeface is read, then each is set off the page's
 * thread - so the first frame a page draws may lack them. What waits for something says so on what it puts on the page (`userData`):
 * nothing is kept beside it, and a page nobody asks this of (`WholeFrame` is not on it) does nothing for it.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import type { Object3D } from "three";
import { useDrawnLayout } from "./drawnLayoutContext";
import { viewGoalOf } from "./viewGoal";

/** What an object on the page has as its `userData` where part of what it draws may still be on its way: whether it is, asked at a frame. */
export type NotWholeYet = { notWholeYet: () => boolean };

const COMING: NotWholeYet = { notWholeYet: () => true };

/** Stands on the page, unseen, for what is still being read: a `Suspense`'s fallback. */
export const Coming = () => <group userData={COMING} />;

/** Whether all that is on `page` has come. */
export function allCome(page: Object3D): boolean {
  let all = true;
  page.traverse((o) => {
    if ((o.userData as Partial<NotWholeYet>).notWholeYet?.()) all = false;
  });
  return all;
}

/**
 * Tells `drawn` once each time the page comes in front (`active`): after the first frame of it that is whole, never before. Another `drawn`
 * is another who waits, told as well: a page put by and brought in front again before it was drawn in between was never seen to go.
 */
export function WholeFrame({ active, drawn }: { active: boolean; drawn: () => void }) {
  const { growing, leaving, held } = useDrawnLayout();
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const waiting = useRef(false);
  useLayoutEffect(() => {
    waiting.current = active;
    if (active) invalidate();
  }, [active, drawn, invalidate]);
  useFrame(() => {
    if (!waiting.current) return;
    if (growing?.size || leaving?.size || held?.size || viewGoalOf(camera) || !allCome(scene)) return invalidate();
    waiting.current = false;
    // (this is asked before the frame is drawn, and told once it is)
    queueMicrotask(drawn);
  });
  return null;
}
