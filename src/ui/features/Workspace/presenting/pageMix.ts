/**
 * The page drawn as a mix of what it is with some of its things not there, and with others (./talkMotion `Mix`): each drawn whole and
 * taken as a picture, and the pictures added up, each by its share. Where they are alike, the page is as it was. A slide that comes by
 * a fade is so mixed with a picture `keep` took of the page as it was seen before, from where it was seen - or, where some of it is on
 * its way to the slide that comes, with the page drawn as it was seen from there (`held`); what is black about each of the two slides is
 * black in its picture, so that it goes and comes with them.
 */
import * as THREE from "three";
import { samePage, type Kept, type Mix, type Part } from "./talkMotion";
import type { Black } from "./stage";
import { viewOf } from "../utils/sharedRenderer";

/** How many pictures are added up at the most: of a mix of more, those with the least shares are left out. */
const MOST = 8;

type Taken = { of: Part; texture: THREE.FramebufferTexture };

export class PageMix {
  /** The pictures taken since the page last changed otherwise, and others to take the next in. */
  private taken: Taken[] = [];
  private spare: THREE.FramebufferTexture[] = [];
  /** The picture kept of the page as it was seen, and what is black of it. */
  private kept: { of: Kept; texture: THREE.FramebufferTexture; black: Black | null } | null = null;
  private size = "";
  private renewals = 0;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** The page's camera, where it was. */
  private readonly before = new THREE.OrthographicCamera();
  private readonly material = mixing();
  private readonly sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);

  /** `page`: how the page is drawn - as its things lie over one another (pageGl/levels `renderPage`). */
  constructor(
    private readonly gl: THREE.WebGLRenderer,
    private readonly page: (scene: THREE.Scene, camera: THREE.Camera) => void = (scene, camera) => gl.render(scene, camera),
  ) {
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
    this.gl.compile(this.scene, this.camera);
  }

  /**
   * The page drawn as `mix` says, each state of it put (`put`, for the camera it is then drawn by) and drawn; `still`, nothing else of
   * it has changed since the last time, and its pictures are taken once - but those with something on its way in them. `black`, what is
   * black of it as it now is, where the page itself is drawn with it.
   */
  draw(mix: Mix, scene: THREE.Scene, camera: THREE.OrthographicCamera, put: (part: Part, camera: THREE.OrthographicCamera) => void, still: boolean, black: Black | null = null): void {
    this.fitted(still);
    // (a picture kept that is no more - its renderer was made again - is left out)
    const seen = mix.filter((p) => !p.kept || this.kept?.of === p.kept);
    if (this.kept && !seen.some((p) => p.kept)) this.forget();
    if (!seen.length) return;
    // (with nothing to add up, as it is: but the first of a mix to come, or the last of one, its picture is taken, or there)
    const [only] = seen;
    if (seen.length === 1 && !only.kept && !only.held && !black && (!still || only.turned)) {
      put(only, camera);
      this.page(scene, camera);
      return;
    }
    const parts = seen.length > MOST ? [...seen].sort((a, b) => b.share - a.share).slice(0, MOST) : seen;
    // (those of no part of it any more are taken in again)
    for (const t of [...this.taken]) if (t.of.turned || !parts.some((p) => samePage(p, t.of))) this.letGo(t);
    const whole = parts.reduce((s, p) => s + p.share, 0);
    parts.forEach((p, i) => {
      this.material.uniforms.share.value[i] = p.share / whole;
      if (p.kept) return this.show(i, this.kept!.texture, this.kept!.black);
      let t = this.taken.find((x) => samePage(x.of, p));
      if (!t) {
        const by = p.held ? this.from(camera, p.held) : camera;
        put(p, by);
        this.page(scene, by);
        t = { of: p, texture: this.spare.pop() ?? this.made() };
        this.gl.copyFramebufferToTexture(t.texture);
        this.taken.push(t);
      }
      this.show(i, t.texture, p.held ? p.held.black : black);
    });
    for (let i = parts.length; i < MOST; i++) {
      this.show(i, this.material.uniforms.page.value[0], null);
      this.material.uniforms.share.value[i] = 0;
    }
    this.gl.render(this.scene, this.camera);
  }

  /** The page's `camera`, where it was. */
  private from(camera: THREE.OrthographicCamera, held: { x: number; y: number; zoom: number }): THREE.OrthographicCamera {
    const c = this.before.copy(camera, false);
    c.position.set(held.x, held.y, camera.position.z);
    c.zoom = held.zoom;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    return c;
  }

  /** The page as `draw` draws it now, kept as a picture for the mixes it is a part of (`Mix`); `black`, what is black of it besides. */
  keep(as: Kept, draw: () => void, black: Black | null): void {
    draw();
    const texture = this.spare.pop() ?? this.made();
    this.gl.copyFramebufferToTexture(texture);
    this.forget();
    this.kept = { of: as, texture, black };
  }

  private show(i: number, texture: THREE.Texture, black: Black | null): void {
    const { page, frame, dark } = this.material.uniforms;
    page.value[i] = texture;
    dark.value[i] = black?.dark ?? 0;
    if (!black) return;
    const { left, top, width, height } = black.frame;
    // (from the picture's bottom left, as a texture is read)
    frame.value[i].set(left / black.width, 1 - (top + height) / black.height, (left + width) / black.width, 1 - top / black.height);
  }

  private forget(): void {
    if (!this.kept) return;
    const { texture } = this.kept;
    const at = this.gl.getDrawingBufferSize(new THREE.Vector2());
    // (kept while the window was another size: of no use for the next)
    if (texture.image.width === at.x && texture.image.height === at.y) this.spare.push(texture);
    else texture.dispose();
    this.kept = null;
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
    // (what it held of the page as it was is gone with the context; the window only made another size, it is seen on, over it)
    const renewals = viewOf(this.gl)?.renewals ?? 0;
    if (renewals !== this.renewals) this.kept = null;
    this.renewals = renewals;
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
    this.kept?.texture.dispose();
    this.kept = null;
    this.taken = [];
    this.spare = [];
    this.sheet.geometry.dispose();
    this.material.dispose();
  }
}

/** The pictures added up, each by its share and black outside its frame as far as it is (`dark`): as they are on the screen, their colours neither turned nor mapped. */
function mixing(): THREE.ShaderMaterial {
  const of = Array.from({ length: MOST }, (_, i) => i);
  return new THREE.ShaderMaterial({
    uniforms: { page: { value: of.map(() => null) }, share: { value: of.map(() => 0) }, frame: { value: of.map(() => new THREE.Vector4(0, 0, 1, 1)) }, dark: { value: of.map(() => 0) } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D page[${MOST}]; uniform float share[${MOST}]; uniform vec4 frame[${MOST}]; uniform float dark[${MOST}]; varying vec2 at;
float seen(vec4 f, float d) { vec2 inside = step(f.xy, at) * step(at, f.zw); return 1.0 - d * (1.0 - inside.x * inside.y); }
void main() { vec3 c = vec3(0.0); ${of.map((i) => `c += share[${i}] * seen(frame[${i}], dark[${i}]) * texture2D(page[${i}], at).rgb;`).join(" ")} gl_FragColor = vec4(c, 1.0); }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}
