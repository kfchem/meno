/**
 * The view following the drawing style's bond (docs/WORKSPACE.md, *Drawing
 * style*). As the bond comes to print k times shorter - a change of style,
 * its ease, its undo, its redo - the camera's zoom shrinks by k, at once, so
 * that a point is as large on the screen as before and what is drawn grows
 * or shrinks by the ratio it prints by. On a page with anything drawn, whose
 * places in units stay (restyle), that is about the middle of the view: what
 * is looked at stays there. On one with nothing drawn, the page's places
 * grow by k about its origin, and the camera's place with them: all holds
 * still on the screen. A view on its way somewhere goes on to the same place.
 */
import * as THREE from "three";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import { bondPtOf, stillPoint } from "../restyle";
import { zoomedAbout } from "../utils/viewRoom";
import { scaleViewHeld, setViewGoal, setViewRelaid, viewGoalOf } from "./viewGoal";

export function FollowStyle() {
  const store = useEditorStore();
  const style = useEditor((s) => s.docStyle);
  // (another page - a file opened in the tab, or that undone - is not this one re-laid: the view goes with it as it is)
  const pageId = useEditor((s) => s.pageId);
  const page = useRef(pageId);
  const bondPt = useMemo(() => (style ? bondPtOf(style) : null), [style]);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const was = useRef<number | null>(null);
  // (before the frame that draws the page converted: never a frame of the one without the other)
  useLayoutEffect(() => {
    const before = was.current;
    was.current = bondPt;
    const samePage = page.current === pageId;
    page.current = pageId;
    if (!samePage || before == null || bondPt == null || before === bondPt) return;
    const k = before / bondPt;
    const cam = camera as THREE.OrthographicCamera;
    const about = stillPoint(store.getState(), cam.position);
    const now = zoomedAbout({ x: cam.position.x, y: cam.position.y, zoom: cam.zoom }, k, about);
    cam.position.x = now.x;
    cam.position.y = now.y;
    cam.zoom = now.zoom;
    cam.updateProjectionMatrix();
    const goal = viewGoalOf(cam);
    if (goal) setViewGoal(cam, zoomedAbout(goal, k, about));
    // (and where it goes back to, the style's own panel shut again)
    scaleViewHeld(cam, k, about);
    // (PanZoom2D takes the view up from here, not from where it had it)
    setViewRelaid(cam);
    invalidate();
  }, [bondPt, pageId, camera, invalidate, store]);
  return null;
}
