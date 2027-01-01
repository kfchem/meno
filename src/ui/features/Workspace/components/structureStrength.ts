import * as THREE from "three";
import type { InstancedMesh } from "three";
import type { Layout } from "../../../../lib/chem/layout2d";
import { strengthOf } from "../utils/appear";

/**
 * How strong each of the layout's `kind` - its lines, shapes, filled circles, rings' circles or what lies behind it, `n` of them - is drawn: as its structure is (utils/appear
 * `strengthOf`: by its first atom, `atoms[part.atom]`, the size `growing` gives it and whether it is `held`), each told by where its
 * structure's part of the list ends (lib/chem/layout2d `parts`) - and as faint again as the layout itself has it (`faint`: on its way from one shape to another). Null where every one is whole - nothing coming in or going; whole,
 * one of a drawing laid out whole, which tells no parts.
 */
export function partStrengths(
  layout: Pick<Layout, "parts" | "faint">,
  kind: "lines" | "polys" | "fills" | "circles" | "under",
  n: number,
  atoms: readonly { id: number }[],
  growing?: ReadonlyMap<number, number>,
  held?: ReadonlySet<number>,
): Float32Array | null {
  const faint = layout.faint?.[kind];
  if (!growing?.size && !held?.size) return faint ?? null;
  const out = new Float32Array(n).fill(1);
  let from = 0;
  for (const p of layout.parts ?? []) {
    const to = Math.min(p[kind], n);
    const s = strengthOf(atoms[p.atom]?.id ?? NaN, growing, held);
    if (s !== 1) out.fill(s, from, to);
    from = to;
  }
  if (faint) for (let i = 0; i < n; i++) out[i] *= faint[i] ?? 1;
  return out;
}

/** The first atom of the structure each of the layout's rings' circles is part of, by id, as `partStrengths` tells how strong it is; NaN for one of a drawing that tells no parts. */
export function circleAtoms(layout: Pick<Layout, "parts" | "circles">, atoms: readonly { id: number }[]): number[] {
  const out = new Array<number>((layout.circles ?? []).length).fill(NaN);
  let from = 0;
  for (const p of layout.parts ?? []) {
    out.fill(atoms[p.atom]?.id ?? NaN, from, p.circles);
    from = p.circles;
  }
  return out;
}

/** Each of `mesh`'s instances as strong as `strengths` gives it (whole, where it gives none), written where it changed. */
export function strengthInstances(mesh: InstancedMesh, strengths: Float32Array | null): void {
  const attr = mesh.geometry.getAttribute("instanceStrength") as THREE.BufferAttribute | undefined;
  if (!attr) return;
  const a = attr.array as Float32Array;
  let changed = false;
  for (let i = 0; i < mesh.count && i < a.length; i++) {
    const v = strengths ? (strengths[i] ?? 1) : 1;
    if (a[i] !== v) {
      a[i] = v;
      changed = true;
    }
  }
  if (changed) attr.needsUpdate = true;
}

/** The stencil's value the drawing's ink writes where it is painted once while it is fainter (`inkOnceWhileFaint`): not the move preview's (components/blendOnce). */
export const FAINT_INK_REF = 2;

/**
 * A material of the drawing's ink painted once while any of the drawing is fainter than whole (`faint`: a structure coming into view or
 * leaving - utils/appear `strengthOf`): the first of its ink to reach a pixel writes the stencil there and the rest of the drawing's ink
 * at that pixel is turned away, so that where its bonds meet, and their caps over them, it is no darker than along a bond - as the move
 * preview blends once (components/blendOnce), by a value of its own. The stencil is cleared with the frame. As it was, whole.
 */
export function inkOnceWhileFaint(material: THREE.Material, faint: boolean): void {
  if (material.stencilWrite === faint) return;
  material.stencilWrite = faint;
  material.stencilRef = FAINT_INK_REF;
  material.stencilFunc = faint ? THREE.NotEqualStencilFunc : THREE.AlwaysStencilFunc;
  material.stencilFail = THREE.KeepStencilOp;
  material.stencilZFail = THREE.KeepStencilOp;
  material.stencilZPass = faint ? THREE.ReplaceStencilOp : THREE.KeepStencilOp;
}
