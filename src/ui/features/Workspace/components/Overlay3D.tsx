import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import type * as THREE from "three";
import type { ChainRun } from "../../../../lib/chem/biopolymer";
import type { Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";
import type { FrameBonds, Look, Solid } from "../utils/molecule3d";
import { FRAME_ORDER } from "../utils/page";
import TogetherLayer, { TOGETHER_ORDER, type Alike } from "./togetherLayer";

/**
 * A molecule's other frames - its other conformers - drawn with the one it
 * shows, in the molecule's own look and paler (./togetherLayer): the
 * likelier a conformer is (`weights`, by Boltzmann; all alike, without), the
 * nearer to full strength - or, `byShare`, each in proportion to its share.
 * They fade in and out. In the molecule's own
 * frame, about its centre.
 *
 * Made only while they are shown, or fading out: off - as they nearly always
 * are - a molecule of a thousand frames, or a conformer set growing as its
 * search goes on, costs nothing as it is put on the page or grows. Their
 * shaders are made as they are first shown, in the background where the
 * browser can, and nothing of theirs is drawn until then: the page never
 * waits a frame on them.
 */
export default function Overlay3D({
  on,
  solid,
  drawn,
  style,
  look,
  fb,
  runs,
  weights,
  byShare,
  resting,
  like,
  order,
}: {
  on: boolean;
  solid: Solid;
  /** The molecule as it is drawn: its bonds those any of its frames has, with its sticks to its rings' centres. */
  drawn: Molecule3D;
  style: Style3D;
  look: Look;
  fb: FrameBonds | null;
  runs: readonly ChainRun[];
  weights?: readonly number[];
  /** Whether each is drawn as strong as its share. */
  byShare: boolean;
  /** The frame the molecule itself stands in now - null, on its way to another. */
  resting: RefObject<number | null>;
  /** The molecule's own finish, colours and lines as they are drawn now, and how much of it is seen (utils/stacks). */
  like: () => (Alike & { seenBy: number }) | null;
  /** The order the molecule is drawn in. */
  order: number;
}) {
  const { gl, camera, scene, invalidate } = useThree();
  const holder = useRef<THREE.Group>(null!);
  const layer = useRef<TogetherLayer | null>(null);
  useEffect(() => invalidate(), [on, solid, drawn, style, look, weights, byShare, invalidate]);
  useEffect(
    () => () => {
      layer.current?.dispose();
      layer.current = null;
    },
    [],
  );
  // (just after the molecule itself: what it is drawn with this frame, theirs is)
  useFrame((_, dt) => {
    if (!on && !layer.current) return;
    const now = like();
    if (!now) return;
    let l = layer.current;
    const made = !l;
    if (!l) {
      l = layer.current = new TogetherLayer(now);
      l.order = order + TOGETHER_ORDER;
      l.ready = false;
      holder.current.add(l.group);
    }
    const { moving, gone } = l.step({ on, drawn, solid, style, look, fb, runs, weights, byShare, resting: resting.current, like: now }, dt, now.seenBy);
    if (made) {
      const mine = l;
      const ready = () => {
        mine.ready = true;
        invalidate();
      };
      void Promise.resolve(gl.compileAsync(mine.group, camera, scene)).then(ready, ready);
    }
    if (gone) {
      l.dispose();
      layer.current = null;
    } else if (moving) invalidate();
  }, FRAME_ORDER.molecules + 0.01);
  return <group ref={holder} />;
}
