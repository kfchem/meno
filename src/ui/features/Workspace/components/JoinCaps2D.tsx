import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useDrawnLayout } from "./drawnLayoutContext";
import OnEachLevel from "./OnEachLevel";
import { colorInstances, wholeInstances, whiteInstances, widenedMaterial } from "./instances";
import { awayStrengths, useInkAway } from "./inkAway";
import { inkOnceWhileFaint, partStrengths, strengthInstances } from "./structureStrength";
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
function LevelJoinCaps() {
  const { layout, opts, atoms, growing, held } = useDrawnLayout();
  const inst = useRef<THREE.InstancedMesh>(null!);
  // (any of the drawing fainter than whole: painted once with the bonds - components/structureStrength)
  const faint = useRef(false);
  faint.current = !!(growing?.size || held?.size);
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
    inkOnceWhileFaint(drawn.material, faint.current);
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
    // (each as strong as its structure - coming into view or leaving, the whole of it alike: utils/appear `strengthOf`)
    strengthInstances(m, partStrengths(layout, "fills", fills.length, atoms, growing, held));
  }, [layout, countCap, tmpM, opts.bondColor, atoms, growing, held]);

  // (none of a structure not there in a talk)
  useInkAway((ink) => {
    const m = inst.current;
    if (m) strengthInstances(m, awayStrengths(partStrengths(layout, "fills", layout.fills.length, atoms, growing, held), ink?.owners.fills ?? [], ink));
  });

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

export default function JoinCaps2D() {
  return <OnEachLevel part={LevelJoinCaps} />;
}
