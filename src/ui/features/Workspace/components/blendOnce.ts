import * as THREE from "three";

/**
 * Material settings that let every shape of a group that shares them blend
 * into each pixel once: the first to cover a pixel writes the stencil there,
 * and the rest, finding it written, draw nothing. Where shapes of one
 * translucent colour overlap - a dot where it meets its line, two lines at
 * an atom - the colour is then the same as where one covers it alone. The
 * stencil is cleared with the frame, so nothing is carried over; the canvas
 * asks for a stencil buffer for this (Workspace `gl`).
 */
export const BLEND_ONCE = {
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.ReplaceStencilOp,
} as const;
