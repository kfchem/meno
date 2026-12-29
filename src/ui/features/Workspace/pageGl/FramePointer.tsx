import { useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { useEffect, useRef } from "react";
import { heardAt } from "../../../page";
import { pageAtScreen } from "../utils/page";
import { framePointed, type PointedFrame } from "./framePointed";

/**
 * Tells which frame the pointer is in (`framePointed`), once as it comes in and once as it goes out, from every move over the
 * canvas - heard first, and never stopped, so that what takes the pointer (the page's regions, the drawing) keeps it as it does.
 * Nothing is told while a press is held (a drag keeps what it began with) or while the pointer is over what is not the canvas
 * but lies in its host; off the host, or out of the window, it is told as none.
 */
export default function FramePointer({ frames, onPointed }: { frames: readonly PointedFrame[]; onPointed: (key: string | null) => void }) {
  const { gl, camera } = useThree();
  const latest = useRef({ frames, onPointed });
  latest.current = { frames, onPointed };
  useEffect(() => {
    const dom = gl.domElement as HTMLCanvasElement;
    const host = dom.parentElement?.parentElement ?? dom.parentElement ?? dom;
    let was: string | null = null;
    const tell = (key: string | null) => {
      if (key === was) return;
      was = key;
      latest.current.onPointed(key);
    };
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return;
      const on = heardAt(e);
      if (on !== dom) {
        if (!(on instanceof Node && host.contains(on))) tell(null);
        return;
      }
      const at = pageAtScreen({ x: e.clientX, y: e.clientY }, dom, camera as THREE.Camera);
      tell(framePointed(at, latest.current.frames));
    };
    const out = () => tell(null);
    window.addEventListener("pointermove", onMove, { capture: true, passive: true });
    document.documentElement.addEventListener("pointerleave", out);
    return () => {
      window.removeEventListener("pointermove", onMove, { capture: true });
      document.documentElement.removeEventListener("pointerleave", out);
    };
  }, [gl, camera]);
  return null;
}
