import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useDrawnLayout } from "./drawnLayoutContext";
import { colorInstances, strengthInstances, wholeInstances, whiteInstances, widenedMaterial } from "./instances";
import { lettersOf } from "../utils/appear";
import { lineWidening } from "../utils/largeZoom";
import { drawnInk, inkOnce } from "./drawnInk";

/**
 * The round caps where bonds meet and where they end, from the shared layout.
 * An atom being dragged is laid out where it is being dragged to, so its caps
 * go with it.
 *
 * All of them are one mesh, each cap an instance of the same disc: a drawing
 * has a cap at nearly every atom, and a mesh - a geometry and a material -
 * for each made a drawing of thousands of atoms take seconds to put up and
 * every frame of it slow to draw.
 */
export default function JoinCaps2D() {
  const { layout, opts, atoms, growing, leaving } = useDrawnLayout();
  const inst = useRef<THREE.InstancedMesh>(null!);
  // (as wide as the lines they cap: utils/largeZoom)
  const drawn = useMemo(
    () => widenedMaterial("xy", { color: "#ffffff", toneMapped: false, transparent: true, opacity: 1, depthTest: false, depthWrite: false }),
    [],
  );
  useEffect(() => () => drawn.material.dispose(), [drawn]);
  // (none narrower than a device pixel, and as faint as the bonds: components/drawnInk)
  useFrame(({ camera, viewport }) => {
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    drawn.width.value = lineWidening(opts, layout.zoom, zoom);
    const { device, ink } = drawnInk(opts, zoom, viewport.dpr);
    drawn.device.value = device;
    inkOnce(drawn.material, ink);
  });
  const tmpM = useMemo(() => new THREE.Matrix4(), []);
  // Room for as many caps as the drawing has, grown as it does - never
  // shrunk, so that an edit does not make the mesh again - and made in the
  // same render as the layout that needs it, so that no frame is drawn with
  // too few.
  const room = useRef(64);
  while (room.current < layout.fills.length) room.current *= 2;
  const countCap = room.current;
  const white = useMemo(() => whiteInstances(countCap), [countCap]);
  const whole = useMemo(() => wholeInstances(countCap), [countCap]);
  // (whether any is weaker than whole: a radical's dot of a structure on its way in or out)
  const weak = useRef(false);
  const placed = useRef<{ mesh: THREE.InstancedMesh | null; caps: unknown[] }>({ mesh: null, caps: [] });

  useLayoutEffect(() => {
    const m = inst.current;
    if (!m) return;
    const fills = layout.fills;
    m.count = fills.length;
    // (a cap the layout kept - its structure not laid out again - is where it was)
    if (placed.current.mesh !== m) placed.current = { mesh: m, caps: [] };
    const was = placed.current.caps;
    for (let i = 0; i < fills.length; i++) {
      const c = fills[i];
      if (was[i] === c) continue;
      was[i] = c;
      tmpM.makeScale(c.r, c.r, 1).setPosition(c.c.x, c.c.y, 0);
      m.setMatrixAt(i, tmpM);
    }
    m.instanceMatrix.needsUpdate = true;
    // (each in its own colour, where it has one)
    colorInstances(m, fills.map((c) => c.color), opts.bondColor ?? "black");
    // (a radical's dot as strong as its atom's letters - held back as its structure comes in, gone ahead as it goes: utils/appear)
    if (growing?.size || weak.current) weak.current = strengthInstances(m, fills, (c) => (c.label == null ? 1 : lettersOf(atoms[c.label]?.id ?? NaN, growing, leaving)));
  }, [layout, countCap, tmpM, opts.bondColor, atoms, growing, leaving]);

  return (
    <instancedMesh
      ref={inst}
      key={countCap}
      args={[undefined as any, undefined as any, countCap]}
      count={0}
      frustumCulled={false}
      renderOrder={9}
    >
      <circleGeometry args={[1, 24]}>
        {/* (each whole until its strength is set: utils `wholeInstances`) */}
        <instancedBufferAttribute attach="attributes-instanceStrength" args={[whole, 1]} />
      </circleGeometry>
      <primitive object={drawn.material} attach="material" dispose={null} />
      {/* (its colours there from the start: utils `whiteInstances`) */}
      <instancedBufferAttribute attach="instanceColor" args={[white, 3]} />
    </instancedMesh>
  );
}
