import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { useDrawnLayout } from "./drawnLayoutContext";
import OnEachLevel from "./OnEachLevel";
import { colorInstances, wholeInstances, whiteInstances, widenedMaterial } from "./instances";
import { awayStrengths, useInkAway } from "./inkAway";
import { inkOnceWhileFaint, partStrengths, strengthInstances } from "./structureStrength";
import { lineWidening } from "../utils/largeZoom";
import { drawnInk, inkOnce } from "./drawnInk";

/** The drawing's lines, from the shared layout: bonds, hashes, waves. */
function LevelBonds() {
  const { layout, opts, atoms, growing, held } = useDrawnLayout();
  // (any of the drawing fainter than whole: a structure coming into view or leaving - its ink painted once, components/structureStrength)
  const faint = useRef(false);
  faint.current = !!(growing?.size || held?.size);
  const invalidate = useThree((s) => s.invalidate);
  // (as wide as a layout at the view's zoom would have them, laid out at another: utils/largeZoom;
  // none thinner than a device pixel, and the drawing's ink as much fainter, painted once: components/drawnInk)
  const drawn = useMemo(() => widenedMaterial("y", { color: "#ffffff", vertexColors: false, toneMapped: false, transparent: true }), []);
  useEffect(() => () => drawn.material.dispose(), [drawn]);
  useFrame(({ camera, viewport }) => {
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    drawn.width.value = lineWidening(opts, layout.zoom, zoom);
    const { device, ink } = drawnInk(opts, zoom, viewport.dpr);
    drawn.device.value = device;
    inkOnce(drawn.material, ink);
    inkOnceWhileFaint(drawn.material, faint.current);
  });
  const inst = useRef<THREE.InstancedMesh>(null!);
  const tmpM = useMemo(() => new THREE.Matrix4(), []);
  const tmpQ = useMemo(() => new THREE.Quaternion(), []);
  // (each instance's line as it was placed, and under what zoom: a line the
  // layout kept - its structure not laid out again - is where it was)
  const placed = useRef<{ mesh: THREE.InstancedMesh | null; zoom: number; lines: unknown[] }>({ mesh: null, zoom: 0, lines: [] });
  // Capacity: a wavy bond's segment count grows with bond length and zoom
  // and is unbounded, and a hashed bond emits a segment per hash when ends
  // are round. Start from a generous per-line estimate and grow below if a
  // layout ever needs more room, rather than overflowing the instanced
  // mesh's buffer, which blanks the whole canvas.
  const [countCap, setCountCap] = useState(() =>
    Math.max(layout.lines.length * 2, 64),
  );
  const white = useMemo(() => whiteInstances(countCap), [countCap]);
  const whole = useMemo(() => wholeInstances(countCap), [countCap]);

  // (placed in the same commit as the layout they come from, as the joins and the wedges are: placed after it, a frame drawn
  // between would show this layout's joins on the last one's lines - stray dots, where a structure grows or goes)
  useLayoutEffect(() => {
    const m = inst.current;
    if (!m) return;
    const segs = layout.lines;
    if (segs.length > countCap) {
      // Grow and bail; the effect runs again once the larger mesh is up.
      setCountCap(Math.max(segs.length, countCap * 2));
      return;
    }
    const zoom = Math.max(layout.zoom, 1e-6);
    m.count = segs.length;
    if (placed.current.mesh !== m || placed.current.zoom !== zoom) placed.current = { mesh: m, zoom, lines: [] };
    const was = placed.current.lines;
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    const axis = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (was[i] === s) continue;
      was[i] = s;
      const dx = s.x2 - s.x1,
        dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // A line's width comes in pixels at the zoom the layout was built for;
      // keep a small world minimum under it.
      const MIN_WORLD_THICK = Math.max(1e-3, NOMINAL_BOND_LENGTH * 0.02);
      const thickWorld = Math.max(s.widthPx / zoom, MIN_WORLD_THICK);
      tmpQ.setFromAxisAngle(axis, ang);
      tmpM.compose(at.set((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2, 0), tmpQ, size.set(len, thickWorld, 1));
      m.setMatrixAt(i, tmpM);
    }
    m.instanceMatrix.needsUpdate = true;
    // (each in its own colour, where it has one)
    colorInstances(m, segs.map((s) => s.color), opts.bondColor ?? "black");
    // (each as strong as its structure - coming into view or leaving, the whole of it alike: utils/appear `strengthOf`)
    strengthInstances(m, partStrengths(layout, "lines", segs.length, atoms, growing, held));
    // (drawn again with them: a large drawing's frame may have been drawn
    // before this ran - a stack of a thousand records laid out as a grid -
    // and nothing else would draw it again until the view moved)
    invalidate();
  }, [layout, countCap, tmpM, tmpQ, opts.bondColor, invalidate, atoms, growing, held]);

  // (none of a structure not there in a talk)
  useInkAway((ink) => {
    const m = inst.current;
    if (m) strengthInstances(m, awayStrengths(partStrengths(layout, "lines", layout.lines.length, atoms, growing, held), ink?.owners.lines ?? [], ink));
  });

  return (
    <instancedMesh
      ref={inst}
      key={countCap}
      args={[undefined as any, undefined as any, countCap]}
      frustumCulled={false}
    >
      <planeGeometry args={[1, 1]}>
        {/* (each whole until its strength is set: utils `wholeInstances`) */}
        <instancedBufferAttribute attach="attributes-instanceStrength" args={[whole, 1]} />
      </planeGeometry>
      <primitive object={drawn.material} attach="material" dispose={null} />
      {/* (its colours there from the start: utils `whiteInstances`) */}
      <instancedBufferAttribute attach="instanceColor" args={[white, 3]} />
    </instancedMesh>
  );
}

export function Bonds2D() {
  return <OnEachLevel part={LevelBonds} />;
}
