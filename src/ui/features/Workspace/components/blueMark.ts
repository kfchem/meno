import * as THREE from "three";
import { ALPHA, COLORS } from "../../../theme/colors";
import { BLEND_ONCE } from "./blendOnce";
import { easeOutCubic } from "./ringTiming";
import { UNDER_INK } from "../pageGl/levels";

/**
 * The one blue of what the pointer does on the drawing (docs/LOOK.md,
 * *Highlights*): what it is on - the ring behind an atom, the band behind a
 * bond - and whatever it moves or draws out - the lines of a drag and the
 * dots at their ends (components/dragLines), the arc of a bond at 120
 * degrees. All of them take their colour, their strength and the way they
 * blend from here, so that one going over into another is the same blue all
 * the way.
 */

/**
 * The settings of a mark's material. The marks blend into each pixel once,
 * between them all (components/blendOnce): where a line runs over the ring
 * behind its atom it is no darker than beside it. Its strength is set as it
 * comes and goes (`markStrength`), with its depth (`markDepth`).
 */
export const BLUE_MARK = {
  color: COLORS.highlight,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  depthTest: true,
  toneMapped: false,
  ...UNDER_INK,
  ...BLEND_ONCE,
} as const satisfies THREE.MeshBasicMaterialParameters;

/**
 * How strong a mark is `u` of its way in (0 out, 1 in): the highlight's
 * strength once it is in, however many marks there are. `ink`: the share of
 * a device pixel a line thinner than one has (pageGl/units `thinLine`).
 */
export const markStrength = (u: number, ink = 1): number => ALPHA.highlight * easeOutCubic(Math.min(1, Math.max(0, u))) * ink;

/** Where the marks lie: behind the drawing's lines, over the selection's shade (selectionShade `SELECTION_DEPTH`). */
const NEAREST = -0.02;
const SPAN = 0.01;

/**
 * The depth a mark of `strength` lies at: the stronger, the deeper - and so
 * the sooner drawn. Of two that meet, the first drawn has the pixel, so the
 * stronger is seen whole: one on its way out leaves no pale stripe over one
 * coming in, nor the other way about.
 */
export const markDepth = (strength: number): number => NEAREST - SPAN * Math.min(1, Math.max(0, strength));
