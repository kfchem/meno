/**
 * The one way a light of pointing, holding or choosing is drawn that lies over an area or goes along a line (docs/LOOK.md,
 * *Highlights*): its corners round, by the one rule (selectionShade `lightCorner`), whatever it lights.
 *
 * The shapes here are a square a side long whose corners are many points lying in one place. A mesh is made as large as what it
 * lights by its `scale`, as a plain square is, and its material - `roundLight` - spreads those points along the corner's round as it
 * is drawn, from how large the mesh is on the page then: the radius is the page's at every size and zoom, no shape is made again as
 * a size changes, one material does for many sizes, and instances stay instances. The edge is as smooth as an atom's disc's beside
 * it, for an opaque shade and one cut out of a page with no white (./cutOut) as for a light let through. To a press it is the plain
 * square it was: what is taken hold of does not change.
 */
import * as THREE from "three";
import { DISC, LINE_ENDS } from "./selectionShade";
import { menoShader } from "../utils/menoShader";

/** How many pieces a corner's round is drawn in: a disc's 32 all round, and more, for a corner seen near. */
const PIECES = 12;
const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;

/** Which corners are round: all; of running text, the two it starts at or the two it ends at, or none - a line between them. */
export type RoundAt = "all" | "start" | "end" | "none";
const isRound = (at: RoundAt, x: number): boolean => at === "all" || (at === "start" ? x < 0 : at === "end" && x > 0);

/**
 * The points round a square a side long: where each lies (`at`, at its corner) and which way it goes from the middle of its corner's
 * round (`way`; out to the corner itself where that is not round).
 */
function roundPoints(round: RoundAt): { at: [number, number]; way: [number, number] }[] {
  return CORNERS.flatMap(([x, y], k) =>
    Array.from({ length: PIECES + 1 }, (_, i) => {
      const a = ((k + i / PIECES) * Math.PI) / 2;
      return { at: [x / 2, y / 2] as [number, number], way: (isRound(round, x) ? [Math.cos(a), Math.sin(a)] : [x, y]) as [number, number] };
    }),
  );
}

/** A shape of these points: `roundTo` holds the way of each, and 1 for one on the inner side of a band. */
function shapeOf(points: readonly { at: readonly [number, number]; way: readonly [number, number]; inner?: boolean }[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap((p) => [p.at[0], p.at[1], 0]), 3));
  g.setAttribute("roundTo", new THREE.Float32BufferAttribute(points.flatMap((p) => [p.way[0], p.way[1], p.inner ? 1 : 0]), 3));
  g.setIndex(index);
  return g;
}

function area(round: RoundAt): THREE.BufferGeometry {
  const points = roundPoints(round);
  const n = points.length;
  return shapeOf([...points, { at: [0, 0], way: [0, 0] }], points.flatMap((_, i) => [n, i, (i + 1) % n]));
}

/** A light over an area, for a mesh as large as it by its `scale`. */
export const ROUND = area("all");
/** The same over a line of running text, by which of its corners are round. */
export const ROUND_TEXT: Record<RoundAt, THREE.BufferGeometry> = { all: ROUND, start: area("start"), end: area("end"), none: area("none") };
/** A line of running text lit: round where what is lit `starts`, on this line, and where it `ends`. */
export const textRound = (starts: boolean, ends: boolean): THREE.BufferGeometry => ROUND_TEXT[starts ? (ends ? "all" : "start") : ends ? "end" : "none"];

/** A band along an area's edge, within it, as wide as its material says (`band`): a light round a thing, or its edge while it is chosen. */
export const ROUND_BAND = ((): THREE.BufferGeometry => {
  const points = roundPoints("all");
  const n = points.length;
  return shapeOf([...points, ...points.map((p) => ({ ...p, inner: true }))], points.flatMap((_, i) => [i, (i + 1) % n, n + i, (i + 1) % n, n + ((i + 1) % n), n + i]));
})();

const PLAIN = new THREE.Mesh(ROUND);
/** What a press takes of a band `band` wide on the page (`ROUND_BAND`'s `raycast`): as far as it goes, its corners square, and nothing of what is inside it. */
export const bandTaken = (band: number) =>
  function taken(this: THREE.Mesh, ray: THREE.Raycaster, hits: THREE.Intersection[]): void {
    const on: THREE.Intersection[] = [];
    PLAIN.material = this.material;
    PLAIN.matrixWorld.copy(this.matrixWorld);
    PLAIN.raycast(ray, on);
    if (!on.length) return;
    const at = this.worldToLocal(on[0].point.clone());
    const size = new THREE.Vector3().setFromMatrixScale(this.matrixWorld);
    if ((0.5 - Math.abs(at.x)) * size.x <= band || (0.5 - Math.abs(at.y)) * size.y <= band) hits.push({ ...on[0], object: this });
  };

/** An area's edge as a hairline, for `lineSegments`. */
export const ROUND_LINE = ((): THREE.BufferGeometry => {
  const points = roundPoints("all");
  return shapeOf(points, points.flatMap((_, i) => [i, (i + 1) % points.length]));
})();

/** Of running text. */
export const TEXT_LIT: RoundLook = { text: true };
/** How a light's corners are, each of it changed at any time: the most their radius is, the most of the shorter side it is - and, of a band, its width, and whether what it goes round is square. */
export type Round = { most: { value: number }; share: { value: number }; band: { value: number }; square: { value: number } };
export type RoundLook = { /** The most a corner's radius is, where the light is not drawn in the page's own lengths. */ most?: number; /** Over running text: its ends a little round. */ text?: boolean; /** A band's width. */ band?: number; /** A band round a thing with square corners: its inner side is that thing's edge. */ square?: boolean };

/** How the corners of `look` are, for a material's shader. */
export const roundOf = ({ most, text, band = 0, square }: RoundLook = {}): Round => ({
  most: { value: most ?? (text ? 1e9 : DISC) },
  share: { value: text ? LINE_ENDS : 0.5 },
  band: { value: band },
  square: { value: square ? 1 : 0 },
});

/**
 * Where a point of these shapes is drawn, in a shader's vertex stage: `roundedAt( position.xy, modelMatrix )`, still in a square a
 * side long. The rule is selectionShade `lightCorner`.
 */
// language=GLSL
export const ROUNDED_AT = /* glsl */ `
attribute vec3 roundTo;
uniform float roundMost;
uniform float roundShare;
uniform float roundBand;
uniform float roundSquare;
vec2 roundedAt( vec2 at, mat4 on ) {
  vec2 size = max( vec2( length( on[0].xyz ), length( on[1].xyz ) ), vec2( 1e-6 ) );
  float shorter = min( size.x, size.y );
  float r = min( roundMost, roundShare * shorter );
  vec2 corner = sign( at );
  float deep = roundTo.z * min( roundBand, 0.5 * shorter );
  float left = deep > 0.0 ? ( roundSquare > 0.5 ? 0.0 : max( r - deep, 0.0 ) ) : r;
  return ( at * size - corner * ( deep + left ) + roundTo.xy * left ) / size;
}
`;
/** The uniforms `ROUNDED_AT` reads. */
export const roundUniforms = (r: Round) => ({ roundMost: r.most, roundShare: r.share, roundBand: r.band, roundSquare: r.square });

/** `material`, of a light drawn by one of these shapes: its corners round. What else Meno puts into it (./cutOut) stays. */
export function roundLight<M extends THREE.MeshBasicMaterial | THREE.LineBasicMaterial>(material: M, look: RoundLook | Round = {}): M {
  const round = "share" in look ? look : roundOf(look as RoundLook);
  // (only what is put in by its own hand: a plain material's are its class's)
  const own = Object.prototype.hasOwnProperty.call(material, "onBeforeCompile");
  const [before, key] = [material.onBeforeCompile, own ? material.customProgramCacheKey() : ""];
  return menoShader(
    material,
    "roundLight",
    (shader, renderer) => {
      if (own) before.call(material, shader, renderer);
      Object.assign(shader.uniforms, roundUniforms(round));
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${ROUNDED_AT}`).replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          transformed.xy = roundedAt( transformed.xy, modelMatrix * instanceMatrix );
        #else
          transformed.xy = roundedAt( transformed.xy, modelMatrix );
        #endif`,
      );
    },
    () => key,
  );
}

/** Whether `material` draws a light's corners round. */
export const isRoundLight = (material: THREE.Material): boolean => material.customProgramCacheKey().startsWith("roundLight:");

/** The points along the edge of the box with these corners, in order, its corners as round as a light's: for lines written by hand, many boxes' in one. */
export function roundedEdge(corners: readonly { x: number; y: number }[], r: number): { x: number; y: number }[] {
  return corners.flatMap((c, k) => {
    const [p, q] = [corners[(k + corners.length - 1) % corners.length], corners[(k + 1) % corners.length]];
    const along = (to: { x: number; y: number }) => {
      const d = Math.hypot(to.x - c.x, to.y - c.y) || 1;
      return { x: ((to.x - c.x) / d) * r, y: ((to.y - c.y) / d) * r };
    };
    const [u, v] = [along(p), along(q)];
    return Array.from({ length: PIECES + 1 }, (_, i) => {
      const a = ((i / PIECES) * Math.PI) / 2;
      const [s, t] = [1 - Math.sin(a), 1 - Math.cos(a)];
      return { x: c.x + u.x * s + v.x * t, y: c.y + u.y * s + v.y * t };
    });
  });
}
/** How many points `roundedEdge` gives a box. */
export const EDGE_POINTS = 4 * (PIECES + 1);
