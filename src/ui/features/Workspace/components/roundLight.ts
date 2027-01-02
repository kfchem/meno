/**
 * The light of pointing, holding or choosing over a thing that has no form of its own - words, numbers, a charge: its corners round
 * (docs/LOOK.md, *Highlights*; selectionShade `lightCorner`). One over a thing that has a form - a picture, a sheet, a box - is that
 * form, and is not drawn by this.
 *
 * `ROUND` is a square a side long whose corners are many points lying in one place. A mesh is made as large as what it lights by its
 * `scale`, as a plain square is, and its material - `roundLight` - spreads those points along the corner's round as it is drawn, from
 * how large the mesh is on the page then: the radius is the page's at every size and zoom, no shape is made again as a size changes,
 * and one material does for many sizes. To a press it is the plain square it was.
 */
import * as THREE from "three";
import { CORNER } from "./selectionShade";
import { menoShader } from "../utils/menoShader";

/** How many pieces a corner's round is drawn in: a disc's 32 all round, and more, for a corner seen near. */
export const PIECES = 12;
const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;

/** A light over an area, for a mesh as large as it by its `scale`: where each point lies, at its corner, and - `roundTo` - which way it goes from the middle of its corner's round. */
export const ROUND = ((): THREE.BufferGeometry => {
  const points = CORNERS.flatMap(([x, y], k) =>
    Array.from({ length: PIECES + 1 }, (_, i) => {
      const a = ((k + i / PIECES) * Math.PI) / 2;
      return { at: [x / 2, y / 2], way: [Math.cos(a), Math.sin(a)] };
    }),
  );
  const n = points.length;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...points.flatMap((p) => [...p.at, 0]), 0, 0, 0], 3));
  g.setAttribute("roundTo", new THREE.Float32BufferAttribute([...points.flatMap((p) => p.way), 0, 0], 2));
  g.setIndex(points.flatMap((_, i) => [n, i, (i + 1) % n]));
  return g;
})();

/** The most a light's corners' radius is, to be changed at any time: nothing, and it is square. */
export type Corner = { value: number };

/** Where a point of `ROUND` is drawn, in a shader's vertex stage: `roundedAt( position.xy, modelMatrix )`, still in a square a side long. The rule is selectionShade `lightCorner`. */
// language=GLSL
export const ROUNDED_AT = /* glsl */ `
attribute vec2 roundTo;
uniform float roundMost;
vec2 roundedAt( vec2 at, mat4 on ) {
  vec2 size = max( vec2( length( on[0].xyz ), length( on[1].xyz ) ), vec2( 1e-6 ) );
  float r = min( roundMost, 0.5 * min( size.x, size.y ) );
  return ( at * size - sign( at ) * r + roundTo * r ) / size;
}
`;

/** `material`, of a light drawn by `ROUND`: its corners round. What else Meno puts into it (./cutOut) stays. */
export function roundLight<M extends THREE.Material>(material: M, most: Corner = { value: CORNER }): M {
  // (only what is put in by its own hand: a plain material's are its class's)
  const own = Object.prototype.hasOwnProperty.call(material, "onBeforeCompile");
  const [before, key] = [material.onBeforeCompile, own ? material.customProgramCacheKey() : ""];
  return menoShader(
    material,
    "roundLight",
    (shader, renderer) => {
      if (own) before.call(material, shader, renderer);
      shader.uniforms.roundMost = most;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${ROUNDED_AT}`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed.xy = roundedAt( transformed.xy, modelMatrix );");
    },
    () => key,
  );
}
