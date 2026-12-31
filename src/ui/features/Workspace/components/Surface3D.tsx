import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Grid } from "../../../../lib/calc/results";
import type { Vec3 } from "../utils/isosurface";
import { shapeMaterial, SurfaceShape } from "../utils/surfaceShape";
import { placedGrid, surfaceSeen } from "../utils/surfaces";

/** How far the way it is seen may turn before its triangles are put in order again: about a fifth of a degree. */
const RESORT_COS = Math.cos((0.2 * Math.PI) / 180);

// (where it is looked at from, turned into the surface's own axes)
const inverse = new THREE.Matrix4();
const look = new THREE.Vector3();
const eye = new THREE.Vector3();

/** One triangle: what a surface's mesh has till its first shape comes. */
function noShape(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "color"]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(9), 3));
  return g.setIndex(new THREE.BufferAttribute(new Uint32Array(3), 1));
}

/** Whether the system is asked for less motion: a surface is then there, another and gone at once. */
const lessMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A grid's surface, in its molecule (lib/calc/results `Grid`): where its
 * values come to `iso` - and a two-signed grid's, where they come to its
 * negative too - in the two colours of the 3D style, seen through: its
 * triangles drawn from the farthest to the nearest, put in order again as
 * it turns, so that a lobe behind another shows through it as it should,
 * whichever phase each is (drawn as two meshes, one phase was always laid
 * over the other). Worked out off the main thread (../utils/surfaces), the
 * last value asked for winning. Whatever changed - its value, its grid, what
 * colours it - it goes there by its shape, each frame a surface between the
 * two (../utils/surfaceShape); it grows from its places of greatest value,
 * and draws back into them as its grid is let go. Under a hand on its
 * value's slider (`held`) it follows the hand, with no ease behind it;
 * `atOnce`, in a talk - and where the system is asked for less motion -, it
 * is there and gone whole. Coloured by another grid (`colour`: lib/calc/results
 * `SurfaceColour`), it is one surface, each point in the colour the other
 * grid's value there takes on the scale, and not seen through.
 */
export default function Surface3D({
  grid,
  centre,
  iso,
  plus,
  minus,
  colour,
  held,
  atOnce,
  renderOrder,
}: {
  /** The grid; none, its surface going. */
  grid: Grid | null;
  /** Its molecule's centre in the frame it belongs to, in ångströms: what the molecule is drawn about. */
  centre: Vec3;
  iso: number;
  plus: string;
  minus: string;
  /** The grid that colours it, and the values its scale runs between; none, its two phases' colours. */
  colour?: { grid: Grid; from: number; to: number } | null;
  /** Whether it was a hand on its slider that dragged it to this value, asked as the value changes. */
  held?: (iso: number) => boolean;
  /** With nothing half-way: a talk's. */
  atOnce?: boolean;
  renderOrder: number;
}) {
  const { invalidate, camera, gl, scene } = useThree();
  const [shape] = useState(() => new SurfaceShape((seen, pair, at, signal) => surfaceSeen(seen, pair, at, signal), invalidate, plus, minus));
  const [material] = useState(() => shapeMaterial(shape.uniforms));
  const [none] = useState(noShape);
  // (one going has no grid any more)
  const [there, setThere] = useState(!!grid);
  if (grid && !there) setThere(true);
  const mesh = useRef<THREE.Mesh>(null);
  // its shader: asked for in the mesh's second frame - the first comes with the choosing itself - and there: nothing is drawn till then, so that no frame waits for it
  const shader = useRef<"new" | "none" | "asked" | "there">("new");

  const [cx, cy, cz] = centre;
  const by = colour?.grid;
  const from = colour?.from;
  const to = colour?.to;
  const hand = useRef(held);
  hand.current = held;
  const whole = useRef(atOnce);
  whole.current = atOnce;
  // (what a hand drags the value of: another grid or colouring is a step, whatever its value)
  const lastOf = useRef<{ grid: Grid; by?: Grid } | null>(null);
  useEffect(() => {
    const same = !!grid && lastOf.current?.grid === grid && lastOf.current.by === by;
    lastOf.current = grid && { grid, by };
    if (mesh.current) shape.seenAlong(lookAt(mesh.current, camera));
    const at: Vec3 = [cx, cy, cz];
    const coloured = by && from != null && to != null ? { grid: placedGrid(by, at), from, to } : undefined;
    // (one coloured by another grid is one surface, whatever the sign of its own)
    shape.become(grid && { grid: placedGrid(grid, at), iso, signed: !!grid.signed && !coloured, ...(coloured ? { colour: coloured } : {}) }, same && !!hand.current?.(iso), whole.current || lessMotion());
    invalidate();
  }, [shape, camera, grid, cx, cy, cz, iso, by, from, to, invalidate]);

  // (let go when it leaves)
  useEffect(
    () => () => {
      shape.clear();
      material.dispose();
      none.dispose();
    },
    [shape, material, none],
  );

  useEffect(() => {
    shape.colours(plus, minus);
    invalidate();
  }, [shape, plus, minus, invalidate]);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    if (shader.current === "new") {
      shader.current = "none";
      if (!atOnce) return invalidate();
    }
    if (shader.current === "none") {
      shader.current = "asked";
      const ready = () => {
        shader.current = "there";
        invalidate();
      };
      void Promise.resolve(gl.compileAsync(m, camera, scene)).then(ready, ready);
    }
    if (shader.current !== "there" && !atOnce) return void (m.visible = false);
    const moves = shape.step(dt);
    m.visible = !!shape.geometry;
    if (shape.geometry) {
      m.geometry = shape.geometry;
      material.opacity = shape.opacity;
    }
    // (put in order again where it has turned)
    shape.order(lookAt(m, camera), RESORT_COS);
    if (moves) invalidate();
    if (!grid && shape.gone) setThere(false);
  });

  if (!there) return null;
  return <mesh ref={mesh} visible={false} geometry={none} material={material} renderOrder={renderOrder} frustumCulled={false} raycast={() => {}} />;
}

/** The way a mesh is looked along, in its own axes. */
function lookAt(m: THREE.Mesh, camera: THREE.Camera): Vec3 {
  m.updateWorldMatrix(true, false);
  inverse.copy(m.matrixWorld).invert();
  // (the way the camera looks; from where it is, for one in perspective)
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    look.copy(m.geometry.boundingSphere!.center).sub(eye).normalize();
  } else {
    camera.getWorldDirection(look).transformDirection(inverse);
  }
  return [look.x, look.y, look.z];
}

/** A surface of one triangle, drawn nowhere: what a surface's shader is made ready by before the first is shown (./WarmShaders3D). */
export function WarmSurface() {
  const [mesh] = useState(() => new THREE.Mesh(noShape(), shapeMaterial({ drawnIn: { value: 0 } })));
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}
