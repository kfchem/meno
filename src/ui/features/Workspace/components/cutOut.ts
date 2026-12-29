/**
 * What stands for the page's white where the page has none (../pageParts `PageGround`): a solid shade that goes over from white to its
 * colour, so that where its parts overlap it is even, is on a transparent page as much of its colour as it has come to, and nothing of
 * the white: it takes the place of what is under it as the white does, its share of white a hole in the page.
 */
import * as THREE from "three";
import { menoShader } from "../utils/menoShader";

/** What `material.userData.cut` holds: 1, its white cut out; 0, as on white (pageGl/levels, for the pass that shades what is drawn). */
export type Cut = { value: number };

/** `material`, one solid colour or an instance's each, on its way from white to `own`, with its white cut out. */
export function cutOut<M extends THREE.MeshBasicMaterial>(material: M, own: THREE.Color): M {
  const cut: Cut = { value: 1 };
  material.userData = { ...material.userData, cut };
  // (blended though not "transparent", which would put it in the later pass: Fills2D)
  Object.assign(material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor });
  return menoShader(material, "cutOut", (shader) => {
    Object.assign(shader.uniforms, { cut, own: { value: own } });
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float cut;\nuniform vec3 own;").replace(
      "#include <premultiplied_alpha_fragment>",
      `if ( cut > 0.0 ) {
        vec3 far = vec3( 1.0 ) - own;
        float come = clamp( dot( vec3( 1.0 ) - diffuseColor.rgb, far ) / max( dot( far, far ), 1e-6 ), 0.0, 1.0 );
        gl_FragColor = vec4( linearToOutputTexel( vec4( own, 1.0 ) ).rgb * come, come );
      }`,
    );
  });
}
