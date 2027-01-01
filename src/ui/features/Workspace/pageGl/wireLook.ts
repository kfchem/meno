/**
 * How a wire is drawn (docs/WORKFLOWS.md, *Wires*): its colour, whether it
 * runs, and the shader that widens its ribbon and dashes it. A wire into a
 * running step runs whether or not it is pointed at or selected - those take
 * only its colour, as they take any wire's.
 */
import type { Color } from "three";
import { DURATION, EASE, EASE_LEAVE, eased } from "../../../theme/motion";

export function wireLook(of: { running: boolean; lit: boolean; failed: boolean }, colours: { wire: string; lit: string; failed: string }): { moving: boolean; color: string } {
  return { moving: of.running, color: of.lit ? colours.lit : of.failed ? colours.failed : colours.wire };
}

/**
 * A wire's colour, `drawn`, as far along its way at `now` (ms) as its ease is:
 * a quick time from `at`, coming with EASE where it is `lit` and going with
 * EASE_LEAVE else. Whether another frame is wanted: at the end the colour is
 * the target itself (a mix at its end misses it by a hair), and none is.
 */
export function easeWire(drawn: Color, t: { from: Color; to: Color; at: number; lit: boolean }, now: number): boolean {
  if (drawn.equals(t.to)) return false;
  const u = Math.min(1, (now - t.at) / (DURATION.quick * 1000));
  if (u >= 1) {
    drawn.copy(t.to);
    return false;
  }
  drawn.copy(t.from).lerp(t.to, eased(t.lit ? EASE : EASE_LEAVE, u));
  return true;
}

/** A wire's numbers as its shader reads them: half its width and its ink as it is drawn; its dash and gap (world units), how far they have gone, and how much of a dashed wire it is (0 solid, 1 dashed). */
export type WireUniforms = {
  ribbonHalf: { value: number };
  ribbonInk: { value: number };
  dashLength: { value: number };
  dashGap: { value: number };
  dashAt: { value: number };
  dashed: { value: number };
};

export const wireUniforms = (dashed = 0): WireUniforms => ({
  ribbonHalf: { value: 0 },
  ribbonInk: { value: 1 },
  dashLength: { value: 1 },
  dashGap: { value: 1 },
  dashAt: { value: 0 },
  dashed: { value: dashed },
});

/**
 * A ribbon's shader widened by half its width (`ribbonNormal`, `ribbonHalf`), its ink a share of its colour's,
 * and its gaps as faint as it is dashed: a wire comes to be dashed, and solid again, without a switch.
 */
export function patchWire(shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }, u: WireUniforms): void {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec2 ribbonNormal;\nattribute float along;\nuniform float ribbonHalf;\nvarying float vAlong;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.xy += ribbonNormal * ribbonHalf;\nvAlong = along;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float ribbonInk;\nuniform float dashLength;\nuniform float dashGap;\nuniform float dashAt;\nuniform float dashed;\nvarying float vAlong;")
    .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= ribbonInk;\nif (mod(vAlong - dashAt, dashLength + dashGap) > dashLength) diffuseColor.a *= 1.0 - dashed;");
}
