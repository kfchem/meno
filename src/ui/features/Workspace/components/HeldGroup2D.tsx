import { useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { useEditor, useEditorStore } from "../store";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ATOM_HOVER_RING_RADIUS_RATIO } from "../constants";
import { useDrawingStyle } from "../useDrawingStyle";
import { HELD_FADE_MS, heldShows, type Held } from "./held";
import { holdProgress } from "../longPress";
import { HeldLight } from "./HeldLight";
import { heldParts, heldReach, type HeldParts } from "./heldGroup";
import { ROUND } from "./roundLight";
import { RoundMaterial } from "./RoundMaterial";
import { BAND_OF_DISC, SELECTION_SHADE } from "./selectionShade";
import { UNDER_INK } from "../pageGl/levels";

type Pt = { x: number; y: number };

/**
 * A long press being held on a thing other than an atom or a bond
 * (`pressHold.group`, utils/holdPress): what it would take lit, spreading
 * out from where it is pressed - its structures as an atom's hold lights
 * one (HoldProgress2D), each other thing as a picture's does (HeldLight) -
 * reaching all of it just as the hold takes it. Let go early, it goes again.
 */
export default function HeldGroup2D() {
  const hold = useEditor((s) => s.pressHold);
  const store = useEditorStore();
  const style = useDrawingStyle();
  const { camera, invalidate } = useThree();
  // (what is shown, kept to fade once the hold is over - let go early, as it was then)
  const shown = useRef<{ hold: object; from: Pt; parts: HeldParts; reach: number; held: Held } | null>(null);
  const [now, setNow] = useState(() => performance.now());
  const group = hold?.group;
  if (hold && group && shown.current?.hold !== hold) {
    const parts = heldParts(store.getState(), group.of, style, (camera as THREE.OrthographicCamera).zoom ?? 1);
    shown.current = { hold, from: group.from, parts, reach: heldReach(parts, group.from), held: { start: hold.start } };
  }
  useFrame(() => {
    const s = shown.current;
    if (!s) return;
    const t = performance.now();
    if (hold !== s.hold && s.held.let == null) s.held = { ...s.held, let: t };
    if (!heldShows(s.held, t)) shown.current = null;
    setNow(t);
    invalidate();
  });
  const s = shown.current;
  if (!s) return null;
  const u = holdProgress(s.held.start, now, s.held.let);
  const fade = s.held.let == null ? 1 : Math.max(0, 1 - (now - s.held.let) / HELD_FADE_MS);
  if (fade <= 0) return null;
  // (a part lit as the light's edge passes it: its distance from the press against how far the light has come)
  const soft = 0.12 * s.reach;
  const front = (s.reach + soft) * (1 - (1 - u) ** 3);
  const lit = (p: Pt) => Math.min(1, Math.max(0, (front - Math.hypot(p.x - s.from.x, p.y - s.from.y)) / soft)) * fade;
  const r = ATOM_HOVER_RING_RADIUS_RATIO * NOMINAL_BOND_LENGTH;
  return (
    <group>
      {s.parts.atoms.map((a) => (
        <mesh key={`ga-${a.id}`} position={[a.x, a.y, -0.041]} renderOrder={-2}>
          <circleGeometry args={[r, 32]} />
          <meshBasicMaterial {...UNDER_INK} color={SELECTION_SHADE} transparent opacity={lit(a)} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      {s.parts.bonds.map((b) => (
        <mesh
          key={`gb-${b.id}`}
          position={[(b.a.x + b.b.x) / 2, (b.a.y + b.b.y) / 2, -0.046]}
          rotation={[0, 0, Math.atan2(b.b.y - b.a.y, b.b.x - b.a.x)]}
          geometry={ROUND}
          scale={[Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y) + r * BAND_OF_DISC, r * BAND_OF_DISC, 1]}
          renderOrder={-2}
        >
          {/* (to the middle of its atoms, its ends round there) */}
          <RoundMaterial {...UNDER_INK} color={SELECTION_SHADE} transparent opacity={Math.min(lit(b.a), lit(b.b))} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      {s.parts.boxes.map((b, i) => (
        <HeldLight key={`gx-${i}`} b={b} at={s.from} held={s.held} now={now} reach={s.reach} />
      ))}
    </group>
  );
}
