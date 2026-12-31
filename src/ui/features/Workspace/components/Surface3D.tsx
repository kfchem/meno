import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Grid } from "../../../../lib/calc/results";
import type { Vec3 } from "../utils/isosurface";
import { shaderFailed } from "../utils/menoShader";
import { LAYERS_SHADER, layeredMaterial, SurfaceLayers } from "../utils/surfaceLayers";
import { surfaceOf } from "../utils/surfaces";

/** How far the way it is seen may turn before its triangles are put in order again: about a fifth of a degree. */
const RESORT_COS = Math.cos((0.2 * Math.PI) / 180);

// (where it is looked at from, turned into the surface's own axes)
const inverse = new THREE.Matrix4();
const look = new THREE.Vector3();
const eye = new THREE.Vector3();

/**
 * A grid's surface, in its molecule (lib/calc/results `Grid`): where its
 * values come to `iso` - and a two-signed grid's, where they come to its
 * negative too - in the two colours of the 3D style, seen through: its
 * triangles drawn from the farthest to the nearest, put in order again as
 * it turns, so that a lobe behind another shows through it as it should,
 * whichever phase each is (drawn as two meshes, one phase was always laid
 * over the other). Worked out off the main thread (../utils/surfaces), the
 * last value asked for winning; till it is there the one drawn stays, and
 * then goes over to it (../utils/surfaceLayers), whatever changed: its
 * value, its grid, what colours it. Under a hand on its value's slider
 * (`held`) it follows the hand, with no ease behind it. It fades in, and
 * out as its grid is let go; `atOnce`, in a talk, it is there and gone
 * whole. Coloured by another grid (`colour`: lib/calc/results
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
  /** The grid; none, its surface fading out. */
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
  const [layers] = useState(() => new SurfaceLayers(plus, minus));
  const [material] = useState(() => layeredMaterial(layers.uniforms));
  // (what is drawn, as React has it: the layers' own)
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);
  const mesh = useRef<THREE.Mesh>(null);
  // its shader: asked for with the first surface, and there - nothing is drawn till then, so that no frame waits for it
  const shader = useRef<"none" | "asked" | "there">("none");
  // one surface worked out at a time: the value last asked for, once the
  // one under way is done - a slider dragged asks for many - and none for
  // a grid no longer shown
  const mounted = useRef(true);
  const left = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const wanted = useRef<{ grid: Grid; centre: Vec3; iso: number; colour?: { grid: Grid; from: number; to: number }; held: boolean } | null>(null);
  const showing = useRef<Grid | null>(grid);
  showing.current = grid;
  const [cx, cy, cz] = centre;
  const pump = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    // (as many on their way as are drawn at once: the next is asked for as they are one)
    while (mounted.current && wanted.current && (wanted.current.held || layers.room)) {
      const want = wanted.current;
      wanted.current = null;
      try {
        left.current = new AbortController();
        const m = await surfaceOf(want.grid, want.centre, want.iso, want.colour, left.current.signal);
        if (!mounted.current || showing.current !== want.grid) continue;
        layers.become(m.plus, m.minus, want.held || shaderFailed(LAYERS_SHADER));
        // (at once, not as React comes to it: a frame between would draw the one let go)
        if (mesh.current) mesh.current.geometry = layers.geometry!;
        setGeometry(layers.geometry);
        invalidate();
      } catch {
        // (gone, or a grid whose surface was not worked out: nothing shown)
      }
    }
    busy.current = false;
  }, [invalidate, layers]);

  const by = colour?.grid;
  const from = colour?.from;
  const to = colour?.to;
  const hand = useRef(held);
  hand.current = held;
  // (what a hand drags the value of: another grid or colouring is a step, whatever its value)
  const lastOf = useRef<{ grid: Grid; by?: Grid } | null>(null);
  useEffect(() => () => left.current?.abort(), [grid]);
  useEffect(() => {
    // (faded out too, where there is none)
    invalidate();
    const same = !!grid && lastOf.current?.grid === grid && lastOf.current.by === by;
    lastOf.current = grid && { grid, by };
    if (!grid) return void (wanted.current = null);
    wanted.current = { grid, centre: [cx, cy, cz], iso, ...(by && from != null && to != null ? { colour: { grid: by, from, to } } : {}), held: same && !!hand.current?.(iso) };
    void pump();
  }, [grid, cx, cy, cz, iso, by, from, to, pump, invalidate]);

  // (let go when it leaves)
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      layers.clear();
      material.dispose();
    };
  }, [layers, material]);

  useEffect(() => {
    layers.colours(plus, minus);
    invalidate();
  }, [layers, plus, minus, invalidate]);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m || !layers.geometry) return;
    if (shader.current === "none") {
      shader.current = "asked";
      const there = () => {
        shader.current = "there";
        invalidate();
      };
      void Promise.resolve(gl.compileAsync(m, camera, scene)).then(there, there);
    }
    if (shader.current !== "there" && !atOnce) return void (m.visible = false);
    const moves = layers.step(!!grid, dt, atOnce);
    m.visible = layers.strengths.some((s) => s > 0);
    // (its shader failed: drawn plain, one at a time)
    material.opacity = shaderFailed(LAYERS_SHADER) ? (layers.strengths[layers.drawn - 1] ?? 0) : 1;
    if (!layers.geometry) setGeometry(null);
    else if (m.visible) order(m);
    if (moves) invalidate();
    if (wanted.current && layers.room) void pump();
  });

  /** Its triangles put in order, farthest first, as it is seen now - where it has turned since it last was. */
  const order = (m: THREE.Mesh) => {
    m.updateWorldMatrix(true, false);
    inverse.copy(m.matrixWorld).invert();
    // (the way the camera looks; from where it is, for one in perspective)
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
      m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
      look.copy(m.geometry.boundingSphere!.center).sub(eye).normalize();
    } else {
      camera.getWorldDirection(look).transformDirection(inverse);
    }
    layers.order([look.x, look.y, look.z], RESORT_COS);
  };

  if (!geometry) return null;
  return <mesh ref={mesh} visible={false} geometry={geometry} material={material} renderOrder={renderOrder} frustumCulled={false} raycast={() => {}} />;
}

/** A surface of one triangle, drawn nowhere: what a surface's shader is made ready by before the first is shown (./WarmShaders3D). */
export function WarmSurface() {
  const [mesh] = useState(() => {
    const layers = new SurfaceLayers();
    layers.become({ positions: new Float32Array(9), normals: new Float32Array(9) }, null);
    return new THREE.Mesh(layers.geometry!, layeredMaterial(layers.uniforms));
  });
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}
