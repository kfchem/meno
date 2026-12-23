/**
 * The page drawn as a mix of what it is with some of its things not there, and with others (./talkMotion `Mix`): each drawn whole and
 * taken as a picture, and the pictures added up, each by its share. Where they are alike, the page is as it was.
 */
import * as THREE from "three";
import { sameAway, type Away, type Mix } from "./talkMotion";
import { viewOf } from "../utils/sharedRenderer";

/** How many pictures are added up at the most: of a mix of more, those with the least shares are left out. */
const MOST = 8;

type Taken = { away: Away; texture: THREE.FramebufferTexture };

export class PageMix {
  /** The pictures taken since the page last changed otherwise, and others to take the next in. */
  private taken: Taken[] = [];
  private spare: THREE.FramebufferTexture[] = [];
  private size = "";
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material = mixing();
  private readonly sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);

  constructor(private readonly gl: THREE.WebGLRenderer) {
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
    this.gl.compile(this.scene, this.camera);
  }

  /**
   * The page drawn as `mix` says, each state of it put (`put`) and drawn; `still`, nothing else of it has changed since the last time,
   * and its pictures are taken once.
   */
  draw(mix: Mix, scene: THREE.Scene, camera: THREE.Camera, put: (away: Away) => void, still: boolean): void {
    this.fitted(still);
    // (with nothing to add up, as it is: but the first of a mix to come, or the last of one, its picture is taken, or there)
    if (mix.length === 1 && !still) {
      put(mix[0].away);
      this.gl.render(scene, camera);
      return;
    }
    const parts = mix.length > MOST ? [...mix].sort((a, b) => b.share - a.share).slice(0, MOST) : mix;
    // (those of no part of it any more are taken in again)
    for (const t of [...this.taken]) if (!parts.some((p) => sameAway(p.away, t.away))) this.letGo(t);
    const whole = parts.reduce((s, p) => s + p.share, 0);
    parts.forEach((p, i) => {
      let t = this.taken.find((x) => sameAway(x.away, p.away));
      if (!t) {
        put(p.away);
        this.gl.render(scene, camera);
        t = { away: p.away, texture: this.spare.pop() ?? this.made() };
        this.gl.copyFramebufferToTexture(t.texture);
        this.taken.push(t);
      }
      this.material.uniforms.page.value[i] = t.texture;
      this.material.uniforms.share.value[i] = p.share / whole;
    });
    for (let i = parts.length; i < MOST; i++) {
      this.material.uniforms.page.value[i] = this.material.uniforms.page.value[0];
      this.material.uniforms.share.value[i] = 0;
    }
    this.gl.render(this.scene, this.camera);
  }

  private letGo(t: Taken): void {
    this.taken = this.taken.filter((x) => x !== t);
    this.spare.push(t.texture);
  }

  /** The pictures taken let go where the page has changed, and the textures made anew where the canvas is another size or draws in another context. */
  private fitted(still: boolean): void {
    const at = this.gl.getDrawingBufferSize(new THREE.Vector2());
    const size = `${at.x}x${at.y} ${viewOf(this.gl)?.renewals ?? 0}`;
    if (!still || size !== this.size) for (const t of [...this.taken]) this.letGo(t);
    if (size === this.size) return;
    this.size = size;
    this.spare.forEach((t) => t.dispose());
    this.spare = [];
  }

  private made(): THREE.FramebufferTexture {
    const at = this.gl.getDrawingBufferSize(new THREE.Vector2());
    const t = new THREE.FramebufferTexture(at.x, at.y);
    // (the page's canvas has no alpha: a picture of it has none)
    t.format = THREE.RGBFormat as THREE.PixelFormat;
    t.internalFormat = "RGB8";
    return t;
  }

  dispose(): void {
    for (const t of [...this.taken.map((x) => x.texture), ...this.spare]) t.dispose();
    this.taken = [];
    this.spare = [];
    this.sheet.geometry.dispose();
    this.material.dispose();
  }
}

/** The pictures added up, each by its share: as they are on the screen, their colours neither turned nor mapped. */
function mixing(): THREE.ShaderMaterial {
  const of = Array.from({ length: MOST }, (_, i) => i);
  return new THREE.ShaderMaterial({
    uniforms: { page: { value: of.map(() => null) }, share: { value: of.map(() => 0) } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D page[${MOST}]; uniform float share[${MOST}]; varying vec2 at;
void main() { vec3 c = vec3(0.0); ${of.map((i) => `c += share[${i}] * texture2D(page[${i}], at).rgb;`).join(" ")} gl_FragColor = vec4(c, 1.0); }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}
