/**
 * Measurements' values on molecules in 3D drawn by WebGL (docs/WORKSPACE.md,
 * *Measurements*): what the canvas draws them with, and every picture of a
 * molecule in 3D - a copy, an export, a still - the one drawing of them.
 */
import * as THREE from "three";
import plexRegular from "../../../../assets/fonts/IBMPlexSans-Regular.ttf?url";
import { readOrNot } from "../../../fonts/fileWait";
import { ShapeLayer } from "./shapeLayer";
import { TextLayer } from "./textLayer";
import { valueChipDrawn, type ValueChip } from "./valueChip";

/**
 * Chips of measurements' values (./valueChip), drawn by the page's own WebGL
 * - their boxes by its shapes' shader (./shapeLayer), their words by its
 * batches of letters (./textLayer) - `order` among the rest and over it, at
 * the page's z, their depth not tested. `set` gives it what it draws, `view`
 * how the page is seen: on the canvas its zoom and the screen's device
 * pixels; in a picture, its pixels to the page's unit. `drawn` is asked for
 * a frame as their letters are set.
 */
export class ValueChipsGl {
  readonly root = new THREE.Group();
  private readonly shapes: ShapeLayer;
  private readonly texts: TextLayer;

  constructor(order: number, drawn: () => void = () => {}) {
    this.shapes = new ShapeLayer(order);
    this.texts = new TextLayer(order + 0.5, drawn);
    this.root.add(this.shapes.mesh, this.texts.root);
  }

  set(chips: readonly ValueChip[]): void {
    const drawn = chips.map(valueChipDrawn);
    this.shapes.set(drawn.flatMap((d) => d.boxes));
    this.texts.set(drawn.map((d) => d.text));
  }

  view(zoom: number, dpr: number): void {
    this.shapes.view(zoom, dpr);
  }

  /** Whether their letters are still being set: until they are, a picture of them is not drawn. */
  setting(): boolean {
    return this.texts.setting();
  }

  /** Once their letters are set: true; false, where they are not within `mostMs`. */
  settled(mostMs = SETTLE_MOST_MS): Promise<boolean> {
    if (!this.setting()) return Promise.resolve(true);
    return new Promise((done) => {
      let stop = () => {};
      const timer = setTimeout(() => {
        stop();
        done(!this.setting());
      }, mostMs);
      stop = this.texts.onSynced(() => {
        // (a chunk's members packed after its members' letters are set: asked again on the next turn)
        queueMicrotask(() => {
          if (this.setting()) return;
          clearTimeout(timer);
          stop();
          done(true);
        });
      });
    });
  }

  dispose(): void {
    this.shapes.dispose();
    this.texts.dispose();
  }
}

/** How long a picture waits for its values' letters at the most - the typeface read the first time - before it is not made. */
const SETTLE_MOST_MS = 10_000;

/**
 * The app's typeface, Plex Sans, ready to measure words in (./texts
 * `textWidth`), as a value's chip is as wide as its words: where the page
 * has it loaded already (App.css), that; where it does not - a page of
 * Meno's picture code alone - the TrueType file the page's WebGL draws its
 * words from, given to the page. One that never comes is not waited for past
 * `FILE_WAIT_MS`.
 */
export const plexReady = (): Promise<void> => readOrNot(plexLoaded());

async function plexLoaded(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts || typeof FontFace === "undefined") return;
  const spec = '400 11px "IBM Plex Sans"';
  try {
    if ((await document.fonts.load(spec)).length) return;
    const face = new FontFace("IBM Plex Sans", `url(${plexRegular})`, { weight: "400" });
    document.fonts.add(face);
    await face.load();
  } catch {
    // (none: words measured by Plex's own advances - ./texts)
  }
}

/** The boxes of the values each canvas drew last (components/ValueChips3D), in the page's units: what a fit takes in. */
const drawnOn = new WeakMap<HTMLCanvasElement, readonly { x0: number; y0: number; x1: number; y1: number }[]>();

export function valueChipsDrawnOn(canvas: HTMLCanvasElement, boxes: readonly { x0: number; y0: number; x1: number; y1: number }[]): void {
  drawnOn.set(canvas, boxes);
}

/** The values the canvas `canvas` drew last, their boxes in the page's units. */
export function valueChipsOn(canvas: HTMLCanvasElement): readonly { x0: number; y0: number; x1: number; y1: number }[] {
  return drawnOn.get(canvas) ?? [];
}
