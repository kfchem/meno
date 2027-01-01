import * as THREE from "three";
import { withFade, type FadeUniforms } from "./occlusionMaterial";
import { menoShader } from "./menoShader";

/**
 * What makes a molecule's other conformers paler than the one shown
 * (./together3d): their balls, sticks, lines and ribbons drawn by the same
 * materials as the molecule's, see-through - each instance as strong as its
 * `paleStrength`, all of them `paleLevel` of that - as one layer. A pass
 * that only writes their depth comes first, then their colours where
 * nothing of theirs is nearer: so what shows of them at any point is one
 * surface, seen through once to the page, however many lie behind it.
 *
 * They stand behind the molecules, and the paler the further (`BACK`): by
 * their depth alone, where they are seen staying as it is. So nothing of
 * theirs is ever laid over the one shown - a veil of oxygen's red over its
 * sulfur would make another element of it - and of the others the likeliest
 * is seen whole, not in scraps between the fainter; those as pale as each
 * other as near or far as they are.
 */
export type PaleUniforms = { paleLevel: { value: number } };

export const paleUniforms = (): PaleUniforms => ({ paleLevel: { value: 0 } });

/** How far behind the molecules the others stand, of the depth the page's camera sees (-1 to 1, the page at about 0): the strongest there could be, and how much further one of no strength. */
const BACK = { strongest: 0.3, paler: 0.6 };

/**
 * A shader taught to stand behind all that is drawn paler, while `u` is 1: the light round a molecule drawn paler - its outline, its chosen
 * atoms' rings - which is that molecule a little larger, in one colour, under it. Round one drawn at full strength only its rim shows; under
 * one that is seen through, all of it would. So it is drawn after the paler molecule's depth, and further off: nothing of it where that is.
 */
export function withStoodBack(shader: Shader, u: { value: number }): void {
  shader.uniforms.stoodBack = u;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float stoodBack;").replace(
    "#include <logdepthbuf_vertex>",
    `#include <logdepthbuf_vertex>
      if ( stoodBack > 0.0 ) gl_Position.z = min( gl_Position.z + ${(BACK.strongest + BACK.paler + 0.05).toFixed(3)} * gl_Position.w, 0.9999 * gl_Position.w );`,
  );
}

/** The material of such a light, in one flat colour. */
export function haloMaterial(u: { value: number }, colour?: THREE.Color): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false, toneMapped: false });
  if (colour) material.color.copy(colour);
  return menoShader(material, "halo", (shader) => withStoodBack(shader, u));
}

type Shader = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string };

/** A shader taught to be drawn pale, after all else it was taught; `faced`, its geometry a dome that always faces the viewer (`domeGeometry`). */
export function withPale(shader: Shader, u: PaleUniforms, faced = false): void {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `// (a point's depth the very same in both passes, whatever else the card leaves out of the one that writes no colours)
      invariant gl_Position;
      #include <common>
      attribute float paleStrength;
      varying float vPale;
      // (as the viewer sees it, in the molecule's own axes)
      vec3 paleFaced( vec3 v ) { return ( transpose( mat3( modelViewMatrix ) ) * v ) / max( length( modelViewMatrix[ 0 ].xyz ), 1e-9 ); }`,
    )
    .replace(
      "#include <logdepthbuf_vertex>",
      `#include <logdepthbuf_vertex>
      vPale = paleStrength;
      gl_Position.z = min( gl_Position.z + ( ${BACK.strongest.toFixed(3)} + ${BACK.paler.toFixed(3)} * ( 1.0 - paleStrength ) ) * gl_Position.w, 0.9999 * gl_Position.w );
      // (one not drawn - the frame shown, where the molecule itself stands: nowhere)
      if ( paleStrength <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );`,
    );
  if (faced) {
    shader.vertexShader = shader.vertexShader
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = paleFaced( objectNormal );")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = paleFaced( transformed );")
      .replace("vBallN = normal;", "vBallN = paleFaced( normal );");
  }
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float paleLevel;\nvarying float vPale;")
    .replace("#include <opaque_fragment>", "diffuseColor.a *= vPale * paleLevel;\n#include <opaque_fragment>");
}

/** A pale ribbon's material: its vertices' colours, faded with depth as the molecule's is. */
export function paleRibbonMaterial(u: PaleUniforms, fade: FadeUniforms): THREE.MeshStandardMaterial {
  return menoShader(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true }), "pale-ribbon", (shader) => {
    withFade(shader, fade);
    withPale(shader, u);
  });
}

/**
 * The half of a ball that is seen: a dome of radius 1 about z, `segments`
 * round and as fine from its top to its rim. Turned to the viewer by its
 * material (`withPale`), it is as round as a whole ball of as many
 * segments, at a quarter of the triangles or less - for the balls of a
 * hundred conformers.
 */
export function domeGeometry(segments: number): THREE.BufferGeometry {
  const rings = Math.max(2, Math.round(segments / 4));
  const at: number[] = [0, 0, 1];
  const index: number[] = [];
  for (let j = 1; j <= rings; j++) {
    const t = (j / rings) * (Math.PI / 2);
    for (let i = 0; i < segments; i++) {
      const a = (2 * Math.PI * i) / segments;
      at.push(Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t));
    }
  }
  const p = (j: number, i: number) => 1 + (j - 1) * segments + (i % segments);
  for (let i = 0; i < segments; i++) {
    index.push(0, p(1, i), p(1, i + 1));
    for (let j = 1; j < rings; j++) index.push(p(j, i), p(j + 1, i), p(j + 1, i + 1), p(j, i), p(j + 1, i + 1), p(j, i + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}
