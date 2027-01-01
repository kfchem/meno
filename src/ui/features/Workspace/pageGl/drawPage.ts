import * as THREE from "three";
import { DURATION, easeInOut, frameClock } from "../../../theme/motion";
import type { EditorStore } from "../store";
import { anyLevel, reordered } from "../utils/pageOrder";
import { renderPage } from "./levels";

/** What of the canvas is asked of it here. */
type Canvas = { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera; invalidate: () => void; frameloop: string };

/** The page as it was before its order changed, going from over the page as it is. */
type Going = { picture: THREE.FramebufferTexture; clock: ReturnType<typeof frameClock>; last: number | null; view: number[] };

const GOING = new WeakMap<EditorStore, Going>();

const viewOf = (camera: THREE.Camera): number[] => [...camera.projectionMatrix.elements, ...camera.matrixWorld.elements];

/** The picture drawn over all of the canvas, dot for dot, as strong as `strength`. */
let sheet: { scene: THREE.Scene; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; camera: THREE.Camera } | null = null;
function sheetOf() {
  if (sheet) return sheet;
  const material = new THREE.ShaderMaterial({
    uniforms: { picture: { value: null }, strength: { value: 1 }, noPaper: { value: false } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    // (the colours as the canvas had them: nothing is worked out of them again; on no paper with how much of each there was, all of it that strong)
    fragmentShader: "uniform sampler2D picture; uniform float strength; uniform bool noPaper; varying vec2 at; void main() { vec4 was = texture2D(picture, at); gl_FragColor = noPaper ? was * strength : vec4(was.rgb, strength); }",
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return (sheet = { scene, mesh, camera: new THREE.Camera() });
}

/** `picture` drawn over what is in the viewport, all of it as strong as `strength`, dot for dot where it is as large. */
export function drawPicture(r: THREE.WebGLRenderer, picture: THREE.Texture, strength: number, noPaper = false): void {
  const { scene, mesh, camera } = sheetOf();
  mesh.material.uniforms.picture.value = picture;
  mesh.material.uniforms.strength.value = strength;
  mesh.material.uniforms.noPaper.value = noPaper;
  Object.assign(mesh.material, noPaper ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: strength } : { blending: THREE.NormalBlending });
  const { autoClear } = r;
  r.autoClear = false;
  r.render(scene, camera);
  r.autoClear = autoClear;
  mesh.material.uniforms.picture.value = null;
}

function gone(store: EditorStore): void {
  GOING.get(store)?.picture.dispose();
  GOING.delete(store);
}

/** How strong the page as it was is still seen `ms` after its order changed. */
export const strengthAt = (ms: number): number => 1 - easeInOut(ms / (DURATION.base * 1000));

/**
 * The page drawn as its things lie over one another (pageGl/levels) - and,
 * for a moment after that changed, as it was before, going from over it:
 * what is brought to the front comes there, at no jump. True while it goes.
 */
export function drawPage(store: EditorStore, r: THREE.WebGLRenderer, page: THREE.Scene, camera: THREE.Camera, levels = anyLevel(store.getState())): boolean {
  renderPage(r, page, camera, levels);
  const going = GOING.get(store);
  if (!going) return false;
  const now = performance.now();
  // (by the frames drawn: one slow to come - the first, made ready - takes it no further than one on time)
  going.clock.tick(going.last === null ? 0 : (now - going.last) / 1000);
  going.last = now;
  const strength = strengthAt(going.clock.now());
  // (the view moved, or the canvas is of another size: it is not where it was)
  const size = r.getDrawingBufferSize(new THREE.Vector2());
  const same = going.picture.image.width === size.x && going.picture.image.height === size.y && viewOf(camera).every((x, i) => x === going.view[i]);
  if (!same || strength <= 0) {
    gone(store);
    return false;
  }
  drawPicture(r, going.picture, strength, !!page.userData.noPaper);
  return true;
}

/**
 * Watches `store` for a change of what lies over what, on the canvas `get`
 * gives: at one - before the page is drawn as it is now - the page as it
 * was is drawn once more and kept, to go from over it (`drawPage`). What
 * stops it.
 */
export function watchOrder(store: EditorStore, get: () => Canvas): () => void {
  const stop = store.subscribe((now, was) => {
    if (!reordered(was, now)) return;
    const { gl, scene, camera, invalidate, frameloop } = get();
    // (a canvas not drawn now, its tab not the one shown)
    if (frameloop === "never") return;
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    if (!size.x || !size.y) return;
    gl.setScissorTest(false);
    drawPage(store, gl, scene, camera, anyLevel(was));
    const picture = new THREE.FramebufferTexture(size.x, size.y);
    gl.copyFramebufferToTexture(picture);
    gone(store);
    GOING.set(store, { picture, clock: frameClock(), last: null, view: viewOf(camera) });
    invalidate();
  });
  return () => {
    stop();
    gone(store);
  };
}
