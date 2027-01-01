import { useState } from "react";
import { useStore, type RootState } from "@react-three/fiber";

type Internal = RootState["internal"];
type Subscribe = Internal["subscribe"];

/** What is logged of a step that failed, before what it threw (lib/log). */
export const STEP_FAILED = "Meno: a part of the canvas failed in a frame.";
/** How many failures, each told by where it was thrown, are remembered as said. */
const SAID_MOST = 50;

/** `subscribe`, each step it is given run by itself: one that throws is said once and asked again at the next frame, and those after it, and the page's drawing, go on. */
function eachAlone(subscribe: Subscribe): Subscribe {
  // (many of one kind - a page's labels - fail in one place: said once for all of them)
  const said = new Set<string>();
  return (step, priority, store) => {
    let told = false;
    const alone: typeof step = {
      current: (...frame) => {
        try {
          step.current(...frame);
        } catch (error) {
          if (told) return;
          told = true;
          const where = String((error instanceof Error && error.stack) || error);
          if (said.has(where)) return;
          if (said.size < SAID_MOST) said.add(where);
          console.error(STEP_FAILED, error);
        }
      },
    };
    return subscribe(alone, priority, store);
  };
}

const alone = new WeakSet<Subscribe>();

/**
 * Keeps what a part of the canvas throws in its own step of a frame (`useFrame`) to that part (docs/ARCHITECTURE.md, *When a part
 * fails*): no boundary of React's catches it, and thrown on it ends the frame before the page is drawn, at every frame, so that the
 * canvas stands still. First on the canvas, before the parts whose steps it keeps: each asks for its own as it is drawn.
 */
export default function FramesAlone() {
  const store = useStore();
  useState(() => {
    const internal = store.getState().internal as { subscribe: Subscribe };
    if (alone.has(internal.subscribe)) return;
    internal.subscribe = eachAlone(internal.subscribe);
    alone.add(internal.subscribe);
  });
  return null;
}
