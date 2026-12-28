/**
 * The dashed line on the page from one thing of a talk to another (docs/PRESENTING.md): from a slide to the next (./Slides2D), and from
 * a structure to the one it becomes (./StepPairs2D).
 */
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { COLORS } from "../../../theme/colors";
import { devicePx, thinLine } from "../pageGl/units";
import { markScale } from "../presenting/slides";
import { pageLength } from "../utils/pageScale";
import { NUMBER_PX, usePartFrame, useScreenSize } from "./slideNumber";

type Pt = { x: number; y: number };

/** The line, its dashes and its arrowhead, in page pixels; and how much of it is seen. */
const JOIN_PX = 1.5;
const DASH_PX = 7;
const GAP_PX = 5;
const HEAD_PX = 6;
export const JOIN = 0.5;

// language=GLSL
const JOIN_VERTEX = /* glsl */ `
uniform vec2 uFrom;
uniform vec2 uTo;
uniform float uWidth;
varying float vAlong;
void main() {
  vec2 d = uTo - uFrom;
  float len = length(d);
  vec2 u = d / max(len, 1e-9);
  vec2 n = vec2(-u.y, u.x);
  float along = (position.x + 0.5) * len;
  vAlong = along;
  vec2 p = uFrom + u * along + n * position.y * uWidth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
}
`;
// language=GLSL
const JOIN_FRAGMENT = /* glsl */ `
uniform float uPx;
uniform float uDash;
uniform float uGap;
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlong;
void main() {
  if (mod(vAlong / uPx, uDash + uGap) > uDash) discard;
  gl_FragColor = vec4(uColor, uOpacity);
  #include <colorspace_fragment>
}
`;

/**
 * The line, as large on the page at every zoom, with an arrowhead half way
 * along that says which way the talk goes - smaller with the smaller slide's number where that is (`h`, its height
 * on the page; presenting/slides `markScale`); as seen as `opacity` says,
 * frame by frame.
 */
export function Join({ from, to, h, opacity }: { from: Pt; to: Pt; h: number; opacity: () => number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uFrom: { value: new THREE.Vector2() },
          uTo: { value: new THREE.Vector2() },
          uWidth: { value: 1 },
          uPx: { value: 1 },
          uDash: { value: DASH_PX },
          uGap: { value: GAP_PX },
          uColor: { value: new THREE.Color(COLORS.base) },
          uOpacity: { value: JOIN },
        },
        vertexShader: JOIN_VERTEX,
        fragmentShader: JOIN_FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const ux = (to.x - from.x) / len;
  const uy = (to.y - from.y) / len;
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const head = useRef<THREE.Mesh>(null);
  const headMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const long = useRef(true);
  const line = useRef<THREE.Mesh>(null);
  // (its line thinner than a device pixel: a device pixel wide and as much fainter - components/drawnInk)
  const dpr = useThree((st) => st.viewport.dpr);
  const ink = useRef(1);
  useScreenSize(
    (screen) => {
      // (its pixel as its numbers': a page pixel, smaller with them where they are smaller with their slides)
      const px = pageLength(markScale(h, 2 * NUMBER_PX));
      // (a little apart from the frames at either end)
      const gap = Math.min(NUMBER_PX * px * 1.4, len / 3);
      material.uniforms.uFrom.value.set(from.x + ux * gap, from.y + uy * gap);
      material.uniforms.uTo.value.set(to.x - ux * gap, to.y - uy * gap);
      const drawn = thinLine(JOIN_PX * px, devicePx(1 / screen, dpr));
      material.uniforms.uWidth.value = drawn.width;
      ink.current = drawn.ink;
      material.uniforms.uPx.value = px;
      if (head.current) head.current.scale.setScalar(HEAD_PX * px);
      long.current = len > 6 * HEAD_PX * px;
    },
    [from.x, from.y, to.x, to.y, h, material, dpr],
  );
  usePartFrame(() => {
    const o = opacity();
    if (head.current) head.current.visible = long.current;
    material.uniforms.uOpacity.value = o * ink.current;
    if (headMaterial.current) headMaterial.current.opacity = o * 1.4;
  });
  return (
    <group>
      <mesh ref={line} material={material} renderOrder={38} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={head} position={[mid.x, mid.y, 0]} rotation={[0, 0, Math.atan2(uy, ux)]} renderOrder={39}>
        <circleGeometry args={[1, 3]} />
        <meshBasicMaterial ref={headMaterial} color={COLORS.base} transparent opacity={opacity() * 1.4} depthTest={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
