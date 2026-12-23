import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import PlacedFramesChip from "./PlacedFramesChip";
import type { Molecule3D } from "../store/types";
import type { ChipFacts } from "../utils/chipSaid";
import { superposedFacts } from "../utils/superposedSaid";
import type { SuperposedGlide } from "../utils/superposedGlide";
import { FRAME_ORDER } from "../utils/page";
import { PAGE_PX } from "../utils/pageScale";
import { CHIP } from "../pageGl/chips";
import { follow } from "../../../theme/motion";

/** How gently the chip follows the lowest point of its structures as they turn, in seconds (as a molecule's frames' chip does). */
const CHIP_TAU = 0.12;
/** How far below it a chip of one of its structures hangs, and each further one below that: a chip shut, and room between the two, in the page's units. */
export const CHIP_ROW = (CHIP.line + 2 * (CHIP.pad + CHIP.border) + 4) * PAGE_PX;

/**
 * A superposition's chip, just below the lowest of its structures: the RMSD, and - clicked - each structure by its colour, with what it was
 * laid by (utils/superposedSaid). One chip for all of them, built as a molecule's frames' is.
 */
export default function SuperposedChip3D({
  laid,
  frames,
  glide,
  open,
}: {
  /** The structures, the first first. */
  laid: readonly Molecule3D[];
  frames: Readonly<Record<number, number>>;
  /** Where each is drawn, and how low it reaches (utils/superposedGlide): told there, in turn, where the chip hangs. */
  glide: SuperposedGlide;
  /** One of them pointed at or selected. */
  open: boolean;
}) {
  const { invalidate } = useThree();
  const group = useRef<THREE.Group>(null!);
  const low = useRef<number | null>(null);
  // (what it says follows from what they are and the frames they show, not from where they stand: made again for that alone, not as they turn)
  const of = laid.flatMap((m) => [m.superposed, m.atoms, m.frames, m.bonds, m.title, frames[m.id]]);
  const said = useRef<{ of: readonly unknown[]; facts: ChipFacts } | null>(null);
  if (!said.current || said.current.of.length !== of.length || said.current.of.some((x, i) => x !== of[i])) said.current = { of, facts: superposedFacts(laid, frames) };
  const { id } = laid[0].superposed!;
  // (once its structures are drawn in this frame of the page)
  useFrame((_, dt) => {
    const under = laid.flatMap((m) => glide.lows.get(m.id) ?? []);
    group.current.visible = under.length > 0;
    if (!under.length) return;
    const to = Math.min(...under.map((p) => p.y));
    low.current = low.current == null ? to : follow(low.current, to, Math.min(dt, 1 / 20), CHIP_TAU);
    // (first hung, too: its structures' own chips go under it)
    if (Math.abs(low.current - to) > 1e-3 || !glide.feet.has(id)) invalidate();
    group.current.position.set(under[0].x, low.current, 0);
    glide.feet.set(id, { x: under[0].x, y: low.current });
  }, FRAME_ORDER.molecules + 0.02);
  return (
    <group ref={group} visible={false}>
      <PlacedFramesChip chipKey={`superposed:${id}`} id={null} facts={said.current.facts} frame={0} open={open} onFrame={() => {}} />
    </group>
  );
}
