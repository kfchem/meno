import * as THREE from "three";
import type { InstancedMesh } from "three";
import { boundInstances } from "../utils/instanceSphere";
import { menoShader } from "../utils/menoShader";

/**
 * Tell three.js that an instanced mesh's instances have moved.
 *
 * `instanceMatrix.needsUpdate` is enough for what is drawn, but not for what
 * can be picked. `InstancedMesh.raycast` first tests the ray against a
 * bounding sphere that three.js computes the first time anything asks for it -
 * a raycast, or the frustum test when the mesh is drawn - and then keeps. An
 * instance that has since moved outside that sphere is never hit, however
 * squarely the pointer lands on it. So the sphere is recomputed with every
 * move.
 */
export function commitInstanceMatrices(mesh: InstancedMesh): void {
  mesh.instanceMatrix.needsUpdate = true;
  boundInstances(mesh);
}

/**
 * Each of an instanced mesh's first `colors.length` instances in its own
 * colour - or `base`, where it has none - its material white so that it
 * tints none of them (layout2d's parts given a colour, docs/EDITOR-2D.md,
 * *Colour*). The material is made again the first time the mesh has
 * colours of its own, which three.js reads only as it makes it.
 */
export function colorInstances(mesh: InstancedMesh, colors: readonly (string | undefined)[], base: string): void {
  if (!colors.length) return;
  const had = mesh.instanceColor != null;
  // (each colour read from its CSS once, not once for each of the drawing's bonds at every frame of a drag)
  const read = new Map<string, THREE.Color>();
  colors.forEach((c, i) => {
    const css = c ?? base;
    let color = read.get(css);
    if (!color) read.set(css, (color = new THREE.Color(css)));
    mesh.setColorAt(i, color);
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  if (!had) for (const m of [mesh.material].flat()) m.needsUpdate = true;
}

/**
 * White for each of `n` instances, as an instanced mesh's own colours from
 * the start (`<instancedBufferAttribute attach="instanceColor" …/>`): a
 * mesh whose instances `colorInstances` colours. Its shader is then the
 * one it is drawn with once a colour comes, made as the page starts - not
 * made again in the frame the first drawing is drawn in, as it was where
 * the colours came only with it. White tints nothing, its material's colour
 * as it was.
 */
export const whiteInstances = (n: number): Float32Array => new Float32Array(3 * n).fill(1);

/**
 * Whole, each of `n` instances: an instanced mesh's own strengths from the start (`instanceStrength`, read by `widenedMaterial`,
 * `<instancedBufferAttribute attach="attributes-instanceStrength" …/>` on its geometry) - each as strong as its material makes it.
 */
export const wholeInstances = (n: number): Float32Array => new Float32Array(n).fill(1);

/**
 * Each of `items`' instances as strong as `of` gives it, 0 to 1 - a mark of a label's as strong as its letters (utils/appear
 * `lettersOf`) - written where it changed. Whether any is left weaker than whole.
 */
export function strengthInstances<T>(mesh: InstancedMesh, items: readonly T[], of: (item: T) => number): boolean {
  const strength = mesh.geometry.getAttribute("instanceStrength") as THREE.BufferAttribute | undefined;
  if (!strength) return false;
  const a = strength.array as Float32Array;
  let changed = false;
  let weak = false;
  for (let i = 0; i < items.length && i < a.length; i++) {
    const v = of(items[i]);
    if (v < 1) weak = true;
    if (a[i] !== v) {
      a[i] = v;
      changed = true;
    }
  }
  if (changed) strength.needsUpdate = true;
  return weak;
}

/**
 * A plain material for instances drawn across a line - a bond's plane, `y`
 * - or round, a cap's disc, `xy`, whose width is made wider or narrower
 * than laid out on the graphics card: `width.value` times, for nothing on
 * the main thread. A drawing laid out at another zoom than the view's - a
 * very large one waiting for a zoom to stop - keeps its lines as wide as a
 * layout at the view's would have them so (utils/largeZoom `lineWidening`).
 * And none drawn thinner than `device.value` world units, a device pixel
 * (0: no least): a thinner line is drawn that wide, made fainter by its
 * material (components/drawnInk). Each instance as strong as its own
 * `instanceStrength`, which its mesh's geometry must have (`wholeInstances`).
 */
export function widenedMaterial(
  across: "y" | "xy",
  params: THREE.MeshBasicMaterialParameters,
): { material: THREE.MeshBasicMaterial; width: { value: number }; device: { value: number } } {
  const width = { value: 1 };
  const device = { value: 0 };
  const material = new THREE.MeshBasicMaterial(params);
  // (an instance's own width: a line's plane is one across, a cap's disc two - each scaled by the instance)
  const across1 = across === "y" ? "1.0" : "2.0";
  menoShader(material, `widened-${across}`, (shader) => {
    shader.uniforms.uWidth = width;
    shader.uniforms.uDevice = device;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uWidth;\nuniform float uDevice;\n#ifdef USE_INSTANCING\n  attribute float instanceStrength;\n#endif\nvarying float vStrength;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
  float widen = uWidth;
  vStrength = 1.0;
  #ifdef USE_INSTANCING
    float own = ${across1} * length(instanceMatrix[1].xyz);
    if (own > 0.0) widen = max(widen, uDevice / own);
    vStrength = instanceStrength;
  #endif
  transformed.${across} *= widen;`,
      );
    // (each instance as strong as its own strength: `strengthInstances`)
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vStrength;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.a *= vStrength;");
  });
  return { material, width, device };
}
