import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";

/** (told to the pointer's own events: a layer that is asked nothing) */
const HEARS_NOTHING = { events: { enabled: false } };

/**
 * What is kept only for its shaders (WarmShaders3D, WarmShaders2D): made and
 * kept as it would be on the page, and no part of the page. It stands in a
 * group of its own that is not in the page's scene, so that it is never
 * drawn and nothing that goes through the scene meets it, and it is a layer
 * whose pointer events are off, so that no ray is cast at it - whatever it
 * holds, however that finds the pointer. Unseen and far off is not enough:
 * the pointer's events ask what is not visible too, and a molecule in 3D is
 * found by its own place on the page, not by where it is put
 * (docs/WORKSPACE.md, *Shaders made ready*).
 *
 * Its shaders are compiled - in the background where the browser can
 * (`compileAsync`) - once it is `ready`, and again as `again` changes: after
 * the page's next frame, never in it, so that the page's lights, and the key
 * light's shadows set in that frame, are as the page draws with. Compiled
 * here alone: there is no other way to keep a thing for its shaders.
 */
export default function OffPage({ ready, again, children }: { ready: boolean; again: unknown; children: ReactNode }) {
  const [group] = useState(() => new THREE.Group());
  const { gl, camera, scene, invalidate } = useThree();
  const asked = useRef(false);
  const frame = useRef(0);
  useEffect(() => {
    if (!ready) return;
    asked.current = true;
    invalidate();
    return () => {
      asked.current = false;
      cancelAnimationFrame(frame.current);
    };
  }, [ready, again, invalidate]);
  useFrame(() => {
    if (!asked.current) return;
    asked.current = false;
    frame.current = requestAnimationFrame(() => {
      void gl.compileAsync(group, camera, scene).catch(() => undefined);
    });
  });
  return createPortal(children, group, HEARS_NOTHING);
}
