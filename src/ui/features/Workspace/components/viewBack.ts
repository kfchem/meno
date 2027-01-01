import { useEffect, useRef } from "react";
import type * as THREE from "three";
import { documentOf, type EditorStore } from "../store";
import { acrossPut, lastPut } from "../store/putSeen";
import { roomFreed, type ViewAt } from "../menuRoom";
import { setViewGoal, viewGoalOf, viewStopOf } from "./viewGoal";

type Went = { before: object; after: object; from: ViewAt; ours: ViewAt };

/**
 * The view going back with what was put on the page (docs/WORKSPACE.md,
 * *Putting things down*): moved to show it, it eases back as the step that
 * put it there is undone, and to it again as that is redone - where nothing
 * else has moved it since (../menuRoom). Given back: what is to be told of
 * each move of the view a request made, `from` where it was to where it was
 * sent, the request being a show or a fit.
 */
export function useViewBack(store: EditorStore, camera: THREE.Camera, invalidate: () => void): (by: "show" | "fit", from: ViewAt, ours: ViewAt) => void {
  const went = useRef<Went | null>(null);
  useEffect(() => {
    const doc = documentOf(store);
    if (!doc) return;
    let was = doc.getState();
    return doc.subscribe(() => {
      const [before, now] = [was, doc.getState()];
      was = now;
      if (!went.current || doc.lastChange() !== "travel") return;
      const { from, ours } = went.current;
      const way = acrossPut(went.current, before, now);
      if (!way) return;
      const cam = camera as THREE.OrthographicCamera;
      const view = { at: { x: cam.position.x, y: cam.position.y, zoom: cam.zoom || 1 }, goal: viewGoalOf(cam), stopped: viewStopOf(cam) };
      const to = roomFreed(way === "undone" ? { from, ours } : { from: ours, ours: from }, view);
      if (!to) return;
      setViewGoal(cam, { x: to.x, y: to.y, zoom: to.zoom });
      invalidate();
    });
  }, [store, camera, invalidate]);
  return (by, from, ours) => {
    const doc = documentOf(store);
    const put = doc && lastPut(doc);
    const { showRequest, fitNonce } = store.getState();
    if (!put || (by === "show" ? put.show !== showRequest : put.fit !== fitNonce)) return;
    went.current = { before: put.before, after: put.after, from: { x: from.x, y: from.y, zoom: from.zoom }, ours: { x: ours.x, y: ours.y, zoom: ours.zoom } };
  };
}
