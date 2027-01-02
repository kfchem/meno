import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import PlacedFramesChip from "./PlacedFramesChip";
import { useEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { chipsUnder } from "../workflow/selectionSet";
import { chipsPlace, drawnIn } from "../utils/chipsPlace";
import { labelReachOf } from "../utils/labelHits";
import type { ChipFacts } from "../utils/chipSaid";
import { superposedFacts } from "../utils/superposedSaid";
import type { SuperposedGlide } from "../utils/superposedGlide";
import { FRAME_ORDER } from "../utils/page";
import { follow, frameStep } from "../../../theme/motion";

/** How gently the chip follows the lowest point of its structures as they turn, in seconds (as a molecule's frames' chip does). */
const CHIP_TAU = 0.12;

/**
 * A superposition's chip, just below the lowest of its structures - or beside or over them, where a drawing lies there (utils/chipsPlace),
 * gone to as the structures are drawn, dragged or turned: the RMSD, and - clicked - each structure by its colour, with what it was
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
  /** Where each is drawn, and how far it reaches (utils/superposedGlide): told there, in turn, where the chip hangs. */
  glide: SuperposedGlide;
  /** One of them pointed at or selected. */
  open: boolean;
}) {
  const { invalidate } = useThree();
  const store = useEditorStore();
  const group = useRef<THREE.Group>(null!);
  // (across, from the middle of the first, which it goes along with at once)
  const hung = useRef<{ aside: number; y: number } | null>(null);
  // (what it says follows from what they are and the frames they show, not from where they stand: made again for that alone, not as they turn)
  const of = laid.flatMap((m) => [m.superposed, m.atoms, m.frames, m.bonds, m.title, m.energies, m.shares, m.failed, m.chipHidden, frames[m.id]]);
  // (how much room it takes, its structures' own chips under it)
  const size = useRef({ wide: 0, high: 0 });
  const said = useRef<{ of: readonly unknown[]; facts: ChipFacts } | null>(null);
  if (!said.current || said.current.of.length !== of.length || said.current.of.some((x, i) => x !== of[i])) {
    said.current = { of, facts: superposedFacts(laid, frames) };
    size.current = chipsUnder(laid[0], laid, frames);
  }
  const { id } = laid[0].superposed!;
  // (the atoms of the first, and where its middle was: with others its middle is another, and the chip goes to under it from where it hangs)
  const about = useRef({ atoms: laid[0].atoms, x: NaN });
  // (once its structures are drawn in this frame of the page)
  useFrame((_, dt) => {
    const under = laid.flatMap((m) => glide.lows.get(m.id) ?? []);
    group.current.visible = under.length > 0;
    if (!under.length) return;
    const seen = { x0: Math.min(...under.map((p) => p.x0)), x1: Math.max(...under.map((p) => p.x1)), y0: Math.min(...under.map((p) => p.y)), y1: Math.max(...under.map((p) => p.top)) };
    const [{ x }] = under;
    // (the drawings as they lie now, one dragged under them too)
    const { model } = store.getState();
    const to = chipsPlace(seen, x, size.current, drawnIn(model, labelReachOf(store)?.values()));
    const [aside, at] = [to.x - x, hung.current];
    const step = frameStep(dt);
    if (at && about.current.atoms !== laid[0].atoms && !Number.isNaN(about.current.x)) at.aside += about.current.x - x;
    about.current = { atoms: laid[0].atoms, x };
    hung.current = at ? { aside: follow(at.aside, aside, step, CHIP_TAU), y: follow(at.y, to.y, step, CHIP_TAU) } : { aside, y: to.y };
    // (first hung, too: its structures' own chips go under it)
    if (Math.abs(hung.current.y - to.y) > 1e-3 || Math.abs(hung.current.aside - aside) > 1e-3 || !glide.feet.has(id)) invalidate();
    group.current.position.set(x + hung.current.aside, hung.current.y, 0);
    glide.feet.set(id, { x: x + hung.current.aside, y: hung.current.y });
  }, FRAME_ORDER.molecules + 0.02);
  return (
    <group ref={group} visible={false}>
      <PlacedFramesChip chipKey={`superposed:${id}`} id={null} hides={laid.map((m) => m.id)} hidden={laid.every((m) => m.chipHidden)} facts={said.current.facts} frame={0} open={open} onFrame={() => {}} />
    </group>
  );
}
