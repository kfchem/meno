import * as THREE from "three";
import { useCallback, useLayoutEffect, useRef } from "react";
import type { RootState } from "@react-three/fiber";
import { pageGl, showPage } from "../utils/pageRenderer";
import { viewOf } from "../utils/sharedRenderer";

/**
 * A workspace's canvas: the renderer it draws with - the page's, which every
 * workspace shares (utils/pageRenderer) - and what is set as it is made.
 * The page is drawn while the workspace is `active`, in front: at once as it
 * comes there, before the screen shows it.
 */
export function useCanvasSetup(
  active: boolean,
  camRef: React.MutableRefObject<THREE.OrthographicCamera | THREE.PerspectiveCamera | null>,
  domRef: React.MutableRefObject<HTMLCanvasElement | null>,
) {
  const made = useRef<RootState | null>(null);
  const inFront = useRef(active);
  inFront.current = active;
  const gl = useCallback((of: { canvas: unknown }) => pageGl(of.canvas as HTMLCanvasElement), []);
  const onCreated = useCallback(
    (state: RootState) => {
      made.current = state;
      if (inFront.current) showPage(state.gl, () => drawNow(state), true);
      // (but on no paper: components/NoPaper)
      if (!state.scene.userData.noPaper) state.gl.setClearColor("#ffffff", 1);
      state.gl.clear();
      // (its renderer made again, the graphics having let go of it: drawn again)
      viewOf(state.gl)?.onRenewed(() => state.invalidate());
      camRef.current = state.camera as THREE.OrthographicCamera | THREE.PerspectiveCamera;
      domRef.current = state.gl.domElement;

      // The canvas `dpr` prop owns the pixel ratio (canvasRatio); overriding it
      // here made the renderer disagree with it.
    },
    [camRef, domRef],
  );
  useLayoutEffect(() => {
    const state = made.current;
    if (active && state) showPage(state.gl, () => drawNow(state));
  }, [active]);
  return { gl, onCreated };
}

/** The page drawn now, not at the next frame: its clock as it stands. What is on its way there asks for its next frame while this one is drawn, and that would be lost: asked for here. */
function drawNow(state: RootState): void {
  state.advance(state.clock.elapsedTime);
  state.invalidate();
}
