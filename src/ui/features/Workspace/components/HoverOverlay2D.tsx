import * as THREE from "three";
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import { COLORS, ALPHA } from "../../../theme/colors";
import { useDrawnLayout } from "./drawnLayoutContext";
import { bandStep, bandWidth, bondBand, bondIn, easeOutCubic, type BandClock } from "./hoverBand";

/** How long a band takes to come in, and to go, and a pulse to run, in seconds. */
const DUR_IN = 0.16;
const DUR_OUT = 0.12;
const PULSE = 0.16;

type Band = {
  u: number;
  pulse: number;
  mesh: THREE.Mesh | null;
  drawnAt: string;
  /** The layout its bond was last found in, and where: its atoms' places, and its own (-1 where it is not there). */
  found: { in: unknown; i1: number; i2: number; k: number } | null;
  /** Its own clock: its motion counted in the time between its own frames (`bandStep`). */
  clock: BandClock;
};

/**
 * The band behind the bond under the pointer. Each band has its own way in:
 * one coming in as the pointer reaches a bond while the one it left goes
 * out, and one turned back half way going back from where it was. A click
 * that changes the bond pulses its band - narrower, brighter, and back -
 * without starting it over. Once in, a band rests, and nothing is drawn
 * again for it until something changes.
 */
export default function HoverOverlay2D() {
  // (what it reads, and only that: the whole state renders it again at every change of anything)
  const model = useEditor((s) => s.model);
  const hovered = useEditor((s) => s.hovered);
  const hoverPulse = useEditor((s) => s.hoverPulse);
  const drawn = useDrawnLayout();
  // (where a band's bond is in the layout: looked for once each time the
  // layout changes, for the one or two bands there are - no index of every
  // atom and bond made at every frame of a drag)
  const find = (band: Band, id: number) => {
    if (band.found?.in === drawn) return band.found;
    return (band.found = { in: drawn, ...bondIn(drawn, model.bonds.find((b) => b.id === id)) });
  };
  const invalidate = useThree((s) => s.invalidate);
  const bands = useRef(new Map<number, Band>());
  const pulsed = useRef(hoverPulse.nonce);
  const [, setFrame] = useState(0);

  const hb = hovered.bondId;
  if (hb != null && !bands.current.has(hb)) bands.current.set(hb, { u: 0, pulse: 0, mesh: null, drawnAt: "", found: null, clock: { last: null } });
  // a pulse on the hovered bond runs from its start, the band where it is
  if (hoverPulse.nonce !== pulsed.current) {
    pulsed.current = hoverPulse.nonce;
    const b = hoverPulse.id != null ? bands.current.get(hoverPulse.id) : undefined;
    if (b) b.pulse = 1;
  }
  useEffect(() => () => bands.current.forEach((b) => b.mesh?.geometry.dispose()), []);

  useFrame(() => {
    let moving = false;
    const now = performance.now();
    for (const [id, band] of bands.current) {
      const inward = id === hovered.bondId;
      // (its own time, not the frame's: a first frame after a zoom or a pause starts it, and never takes it in at once)
      const dt = bandStep(band.clock, now, (inward ? band.u < 1 : band.u > 0) || band.pulse > 0);
      const u = Math.min(1, Math.max(0, band.u + (inward ? dt / DUR_IN : -dt / DUR_OUT)));
      if (u !== band.u || band.clock.last != null) {
        band.u = u;
        moving = true;
      }
      if (band.pulse > 0) {
        band.pulse = Math.max(0, band.pulse - dt / PULSE);
        moving = true;
      }
      if (u === 0 && !inward) {
        band.mesh?.geometry.dispose();
        bands.current.delete(id);
        moving = true;
        continue;
      }
      const mesh = band.mesh;
      if (!mesh) continue;
      // (a pulse: narrower and brighter, and back, over its run)
      const swing = Math.sin(Math.PI * band.pulse);
      const w = bandWidth(band.u, band.pulse);
      const opacity = Math.min(1, ALPHA.highlight * easeOutCubic(band.u) * (1 + 0.35 * swing));
      // the band round the bond as it is drawn, and an η3-allyl's curve with it (hoverBand `bondBand`)
      const bond = model.bonds.find((b) => b.id === id);
      const shape = bond ? bondBand(drawn, model.bonds, bond, find(band, id), w) : null;
      if (!shape) {
        mesh.visible = false;
        continue;
      }
      if (shape.key !== band.drawnAt) {
        band.drawnAt = shape.key;
        const old = mesh.geometry;
        mesh.geometry = new THREE.ShapeGeometry(shape.outlines().map((o) => new THREE.Shape(o.map((p) => new THREE.Vector2(p.x, p.y)))));
        old?.dispose();
      }
      (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
      mesh.visible = opacity > 0.005;
    }
    if (moving) {
      setFrame((f) => f + 1);
      invalidate();
    }
  });

  return (
    <group>
      {[...bands.current.keys()].map((id) => (
        // Behind the drawing: depth-tested behind its lines, and drawn before
        // the shapes and caps that draw over it (Wedges2D, JoinCaps2D)
        <mesh
          key={id}
          ref={(m) => {
            const band = bands.current.get(id);
            if (band) band.mesh = m;
          }}
          position={[0, 0, -0.02]}
          visible={false}
        >
          <meshBasicMaterial
            color={COLORS.highlight}
            transparent
            opacity={0}
            depthTest={true}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
