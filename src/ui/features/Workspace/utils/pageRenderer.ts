/**
 * The page's renderer: one for every workspace open, on one canvas, which
 * goes to the workspace in front (`showPage`) and is drawn there before the
 * screen is - so that a workspace shown again is there at once, and those
 * behind hold no WebGL context (./sharedRenderer). Each workspace has its
 * own canvas all the same: it takes the pointer and the keys, and is what
 * places are measured from; the page's lies over it, the pointer passing
 * through. As a workspace is left for another, the picture of its page stays
 * on its own canvas for as long as it fades out of view.
 */
import * as THREE from "three";
import { SharedRenderer, ViewOf, viewOf } from "./sharedRenderer";

type Renderer = THREE.WebGLRenderer;

/** How long the picture of a page left is kept: longer than a tab's fading in over it (ui/views/Deck). */
const STILL_MS = 1000;

/** An attribute of an element round a workspace whose picture is kept, once its page is left, till the page is there again: one of a site's page, seen beside the page in front (web/workspace/editor). */
export const STILL_KEPT = "data-still-kept";

/** How the page's context draws: opaque, its edges smoothed, with a stencil, for what blends once where its shapes overlap (components/blendOnce). */
const PAGE_CONTEXT = { antialias: true, alpha: false, depth: true, stencil: true, powerPreference: "high-performance" } as const;

function pageRenderer(): Renderer {
  const canvas = document.createElement("canvas");
  Object.assign(canvas.style, { display: "block", position: "absolute", left: "0", top: "0", pointerEvents: "none" });
  canvas.setAttribute("aria-hidden", "true");
  return new THREE.WebGLRenderer({ canvas, ...PAGE_CONTEXT });
}

class PageRenderer extends SharedRenderer {
  /** The view the canvas is with. */
  private shown: PageView | null = null;

  ready(view: ViewOf, r: Renderer): boolean {
    if (view !== this.shown) return false;
    fitTo(view, r);
    return true;
  }

  /** What is seen of `view`, while the canvas is with it. */
  seen(view: PageView, box: { left: number; top: number; width: number; height: number }, most: number): HTMLCanvasElement | null {
    return view === this.shown ? view.seen(this.sound(), box, most) : null;
  }

  /** The canvas to `view`: the page it leaves keeping its picture while it is still seen. */
  show(view: PageView): void {
    if (view === this.shown) return;
    const r = this.sound();
    this.shown?.keepStill(r);
    this.shown = view;
    // (the shadow map is the pages' one, and holds those of the page left: `pageShadow`)
    view.castAnew();
    view.canvas.after(r.domElement);
  }

  protected replaced(was: Renderer, now: Renderer): void {
    if (this.shown) was.domElement.replaceWith(now.domElement);
  }

  leave(view: ViewOf): void {
    super.leave(view);
    if (view !== this.shown) return;
    this.shown = null;
    const r = this.now;
    r?.domElement.remove();
    // (no page shown: none of the memory a page's canvas takes)
    r?.setDrawingBufferSize(1, 1, 1);
  }
}

/** The canvas of `r` as large as `view`. */
function fitTo(view: ViewOf, r: Renderer): void {
  const size = r.getSize(new THREE.Vector2());
  if (size.x === view.width && size.y === view.height && r.getPixelRatio() === view.ratio) return;
  r.setDrawingBufferSize(view.width, view.height, view.ratio);
  Object.assign(r.domElement.style, { width: `${view.width}px`, height: `${view.height}px` });
}

const page = new PageRenderer(pageRenderer);

/** A workspace's page, as it is drawn: on the page's canvas while the workspace is in front, on none behind. */
class PageView extends ViewOf {
  /** Draws the page at once. */
  frame: () => void = () => undefined;
  private still: ReturnType<typeof setTimeout> | undefined;

  constructor(readonly canvas: HTMLCanvasElement) {
    super(page, canvas, 1);
  }

  /** Its page's picture on its own canvas, for a moment or, asked so (`STILL_KEPT`), till it is shown again, where it is on the screen. */
  keepStill(r: Renderer): void {
    if (!this.canvas.getClientRects().length) return;
    // (drawn once more: a canvas's picture can be read only until the screen has it)
    this.frame();
    const { width, height } = r.domElement;
    this.canvas.width = width;
    this.canvas.height = height;
    this.canvas.getContext("2d")?.drawImage(r.domElement, 0, 0);
    clearTimeout(this.still);
    if (!this.canvas.closest(`[${STILL_KEPT}]`)) this.still = setTimeout(() => this.letStillGo(), STILL_MS);
  }

  /** What is seen in `box` - the canvas's CSS pixels - as a picture no wider than `most` pixels; null where its page is not on the screen. */
  seen(r: Renderer, box: { left: number; top: number; width: number; height: number }, most: number): HTMLCanvasElement | null {
    if (!this.canvas.getClientRects().length || box.width < 1 || box.height < 1) return null;
    this.frame();
    const ratio = r.domElement.width / Math.max(this.width, 1);
    const scale = Math.min(ratio, most / box.width);
    const to = document.createElement("canvas");
    to.width = Math.max(1, Math.round(box.width * scale));
    to.height = Math.max(1, Math.round(box.height * scale));
    const ctx = to.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(r.domElement, box.left * ratio, box.top * ratio, box.width * ratio, box.height * ratio, 0, 0, to.width, to.height);
    return to;
  }

  letStillGo(): void {
    clearTimeout(this.still);
    this.still = undefined;
    if (this.canvas.width > 1) this.canvas.width = this.canvas.height = 1;
  }
}

/** The map the pages' shadows are cast in, and the lights that cast them there. */
const shadow: { map: THREE.WebGLRenderTarget | null; lights: Set<THREE.DirectionalLight> } = { map: null, lights: new Set() };

/**
 * `light`, on the page drawn with `gl`, casts its shadows in the one map
 * the pages have, made as the first of them casts: 32 MB on the graphics
 * card at 2048 texels a side, whatever is on the page - for each workspace
 * open, were it each light's own - and only the page in front is drawn,
 * which casts its own anew as it comes there (`PageRenderer.show`). Every
 * such light's map is to be as large. What it gives back lets the light go,
 * and the map with the last of them. A renderer that is no page's: the
 * light keeps a map of its own.
 */
export function pageShadow(gl: Renderer, light: THREE.DirectionalLight): () => void {
  if (!(viewOf(gl) instanceof PageView)) return () => undefined;
  light.shadow.map?.dispose();
  shadow.lights.add(light);
  Object.defineProperty(light.shadow, "map", { configurable: true, enumerable: true, get: () => shadow.map, set: (map: THREE.WebGLRenderTarget | null) => void (shadow.map = map) });
  return () => {
    Object.defineProperty(light.shadow, "map", { configurable: true, enumerable: true, writable: true, value: null });
    shadow.lights.delete(light);
    if (shadow.lights.size) return;
    shadow.map?.dispose();
    shadow.map = null;
  };
}

/** The renderer of a workspace whose own canvas is `canvas`; throws where there is no WebGL. */
export function pageGl(canvas: HTMLCanvasElement): Renderer {
  page.renderer();
  return new PageView(canvas).gl;
}

/** A picture of what is on the page's canvas now within `box` - in its CSS pixels, from its top left - no wider than `most` pixels: none of a workspace that is not in front. */
export function pageSeen(gl: Renderer, box: { left: number; top: number; width: number; height: number }, most: number): HTMLCanvasElement | null {
  const view = viewOf(gl);
  return view instanceof PageView ? page.seen(view, box, most) : null;
}

/**
 * The workspace drawn with `gl` (`pageGl`) is in front: the page's canvas
 * its own, and its page - drawn by `frame` - on it at once; or, `made` just
 * now, with nothing in it to draw yet, at its first frame.
 */
export function showPage(gl: Renderer, frame: () => void, made = false): void {
  const view = viewOf(gl);
  if (!(view instanceof PageView)) return;
  view.frame = () => {
    try {
      frame();
    } catch (e) {
      // (as in any other frame: said, and the workspace shown none the less)
      setTimeout(() => {
        throw e;
      });
    }
  };
  page.show(view);
  if (!made) view.frame();
  view.letStillGo();
}
