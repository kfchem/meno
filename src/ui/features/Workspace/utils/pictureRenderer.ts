/**
 * The renderer pictures are drawn with - each copy and export of molecules
 * in 3D (../render3d), the styles' still pictures and their live previews
 * (StyleEditor) - one for all of them, kept (./sharedRenderer). Each draws
 * in its own view of it, as if it were alone: between a large picture's
 * steps a preview turns on, and neither shows in the other.
 */
import * as THREE from "three";
import { SharedRenderer, ViewOf } from "./sharedRenderer";

type Renderer = THREE.WebGLRenderer;

/**
 * How a picture's context holds its drawing: clear round the molecules,
 * smoothed, kept to be read - and its colours premultiplied by their alpha,
 * which is how a smoothed edge leaves the GPU (a pixel half covered by a ball
 * holds half its colour and half its alpha) and how a surface seen through is
 * blended. Read as colours not premultiplied, every edge came out darker than
 * what it is the edge of: a grey line round a light atom on a white slide, one
 * pixel of the picture wide - so the wider, the lower the picture's resolution.
 */
export const PICTURE_CONTEXT = { alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: true } as const;

class PictureRenderer extends SharedRenderer {
  /** How many hold the canvas as large as it has been (`picturesHeldOpen`). */
  open = 0;

  ready(view: ViewOf, r: Renderer): boolean {
    const { width, height } = view.deviceSize;
    if (width < 1 || height < 1) return false;
    const size = r.getSize(new THREE.Vector2());
    if (view instanceof PreviewView) {
      // (in a corner of the canvas, where it is larger: made another size for each of several drawn in turn, it would be made anew at every frame)
      if (size.x < width || size.y < height) r.setDrawingBufferSize(Math.max(size.x, width), Math.max(size.y, height), 1);
      r.setViewport(0, 0, width, height);
      r.setScissor(0, 0, width, height);
      r.setScissorTest(true);
    } else if (this.open) {
      // (in its upper left corner, from where a picture is read)
      if (size.x < width || size.y < height) r.setDrawingBufferSize(Math.max(size.x, width), Math.max(size.y, height), 1);
      const below = Math.max(size.y, height) - height;
      r.setViewport(0, below, width, height);
      r.setScissor(0, below, width, height);
      r.setScissorTest(true);
    } else if (size.x !== view.width || size.y !== view.height || r.getPixelRatio() !== view.ratio) {
      r.setDrawingBufferSize(view.width, view.height, view.ratio);
    }
    return true;
  }

  drawn(view: ViewOf, r: Renderer): void {
    if (view instanceof PreviewView) view.take(r.domElement);
  }

  /** The canvas no larger than nothing: a large picture's memory let go of, once none is being drawn. */
  rest(): void {
    if (!this.open) this.now?.setDrawingBufferSize(1, 1, 1);
  }
}

const pictures = new PictureRenderer(() => new THREE.WebGLRenderer({ ...PICTURE_CONTEXT }));

/** A preview: drawn with the pictures' renderer, and seen on its own canvas. */
class PreviewView extends ViewOf {
  constructor(readonly canvas: HTMLCanvasElement) {
    super(pictures, canvas, 0);
  }

  /** What was drawn of it, in `from`'s lower left corner, onto its canvas. */
  take(from: HTMLCanvasElement): void {
    const { width, height } = this.deviceSize;
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(from, 0, from.height - height, width, height, 0, 0, width, height);
  }
}

/** The renderer of a live preview seen on `canvas`; throws where there is no WebGL. */
export function previewGl(canvas: HTMLCanvasElement): Renderer {
  pictures.renderer();
  return new PreviewView(canvas).gl;
}

/** A picture's renderer: `gl` to draw it with, its canvas read after each drawing; `whole`, whether all it drew is there to be read; `done`, once it is drawn. */
export type PictureGl = { gl: Renderer; whole: () => boolean; done: () => void };

/** A renderer to draw a picture with; throws where there is no WebGL. */
export function pictureGl(): PictureGl {
  pictures.sound();
  const view = new ViewOf(pictures, null, 0);
  return {
    gl: view.gl,
    whole: () => view.renewals === 0 && !pictures.renderer().getContext().isContextLost(),
    done: () => pictures.leave(view),
  };
}

let last: Promise<unknown> = Promise.resolve();
let waiting = 0;

/**
 * The pictures' canvas made `px` by `px` pixels now, and no smaller after each picture until what this gives is called: for pictures
 * made one after another while something moves on the page - a talk's (../presenting/presenterPictures). A canvas made another size
 * stops the page for several frames, its memory let go of or asked for; a picture drawn in a part of one that is there does not.
 */
export function picturesHeldOpen(px: number): () => void {
  pictures.open++;
  try {
    const r = pictures.sound();
    const size = r.getSize(new THREE.Vector2());
    if (size.x < px || size.y < px) r.setDrawingBufferSize(Math.max(size.x, px), Math.max(size.y, px), 1);
  } catch {
    // (no WebGL: no picture is drawn either)
  }
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    pictures.open--;
    if (waiting === 0) pictures.rest();
  };
}

/** `draw`, a picture's drawing, once those asked for before it are drawn: one at a time, each as large as it is. */
export function inPictureTurn<T>(draw: () => Promise<T>): Promise<T> {
  waiting++;
  const turn = last.then(draw).finally(() => {
    if (--waiting === 0) pictures.rest();
  });
  last = turn.catch(() => undefined);
  return turn;
}
