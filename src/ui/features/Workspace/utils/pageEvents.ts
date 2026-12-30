import { events as pointerEvents, type ThreeEvent } from "@react-three/fiber";
import type { Object3D } from "three";

type DomEvent = PointerEvent | MouseEvent | WheelEvent;
/** An object of the scene as React Three Fiber keeps its handlers on it. */
type Instanced = Object3D & { __r3f?: { handlers: { onPointerOut?: (e: ThreeEvent<PointerEvent>) => void } } };

/** A box on the screen, in CSS pixels, as getBoundingClientRect gives one. */
type Box = { left: number; top: number; width: number; height: number };

/**
 * Where a pointer is over the canvas, as the camera takes it (-1 to 1 each
 * way, up positive): from where it is on the screen and where the canvas is
 * - never from the event's offset within its target. A move Meno makes of
 * no distance, to find again what is under a pointer the view moved under
 * (lib/input/stillPointer), is no event the system made, and Chromium gives
 * such an event's offset divided by the screen's device pixel ratio: at
 * 150 % it found what lay two thirds of the way from the canvas's corner to
 * the pointer, and lit another bond after a wheel's zoom. Where the canvas
 * has no size, the middle.
 */
export function pointerOver(clientX: number, clientY: number, canvas: Box): [x: number, y: number] {
  if (!(canvas.width > 0) || !(canvas.height > 0)) return [0, 0];
  return [((clientX - canvas.left) / canvas.width) * 2 - 1, -((clientY - canvas.top) / canvas.height) * 2 + 1];
}

/**
 * The page canvas's pointer events: React Three Fiber's own, but where the
 * pointer is worked out from the screen (`pointerOver`), the same for an
 * event the system made and one Meno did, and whatever element it came to.
 * And the pointer's leaving is told of hit areas made anew with the drawing
 * too - the atoms', the bonds' (`userData.anew`, which of them), as one comes
 * or goes: React Three Fiber forgets what the pointer was over with the old
 * one, and what was lit there stayed lit wherever the pointer went.
 */
export const pageEvents: typeof pointerEvents = (store) => {
  const own = pointerEvents(store);
  const anewOf = (o: Object3D): unknown => o.userData.anew;
  /** What the pointer was over of those as it last moved: which, and what hears it leave. */
  let over: { of: unknown; id: string; left: () => void }[] = [];
  const onPointerMove = (event: DomEvent) => {
    const { hovered } = store.getState().internal;
    const forgotten = over.filter((o) => !hovered.has(o.id));
    own.handlers?.onPointerMove(event as PointerEvent);
    const on = [...hovered].filter(([, hit]) => anewOf(hit.eventObject));
    for (const { of, left } of forgotten) if (!on.some(([, hit]) => anewOf(hit.eventObject) === of)) left();
    over = on.map(([id, hit]) => {
      const out = (hit.eventObject as Instanced).__r3f?.handlers.onPointerOut;
      return { of: anewOf(hit.eventObject), id, left: () => out?.({ ...hit, intersections: [] } as unknown as ThreeEvent<PointerEvent>) };
    });
  };
  return {
    ...own,
    ...(own.handlers ? { handlers: { ...own.handlers, onPointerMove } } : {}),
    compute(event, state) {
      const [x, y] = pointerOver(event.clientX, event.clientY, state.gl.domElement.getBoundingClientRect());
      state.pointer.set(x, y);
      state.raycaster.setFromCamera(state.pointer, state.camera);
    },
  };
};
