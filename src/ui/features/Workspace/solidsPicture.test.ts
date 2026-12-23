/**
 * The bitmap an EMF takes of molecules in 3D (render3d `solidsImageOn`,
 * `solidsPicture`): the PNG as the canvas writes it, every pixel of it, and
 * the pixels GDI is given - the canvas's own, or fewer where the EMF would
 * come to more than Windows' clipboard takes. A test has no canvas: one that
 * says its size, what was drawn on it and what was read of it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOST_EMF_BYTES } from "../../../lib/chem/emf";
import { solidsImageOn, solidsPicture } from "./render3d";

type Drew = { from: unknown; to: number[] };
/** A canvas `width` by `height`: its pixels as many as were asked for, held as none so that a large one costs nothing. */
function canvas(width = 0, height = 0, png: Uint8Array | null = new Uint8Array([137, 80, 78, 71])) {
  const drew: Drew[] = [];
  const read: number[][] = [];
  const c = {
    width,
    height,
    drew,
    read,
    toBlob: (done: (b: Blob | null) => void) => done(png && new Blob([png as Uint8Array<ArrayBuffer>], { type: "image/png" })),
    getContext: () => ({
      drawImage: (from: unknown, ...to: number[]) => void drew.push({ from, to }),
      getImageData: (...at: number[]) => (read.push(at), { data: { length: at[2] * at[3] * 4 } }),
    }),
  };
  return c as typeof c & HTMLCanvasElement;
}
const bounds = { min: { x: 0, y: 0 }, max: { x: 4, y: 3 } };

afterEach(() => vi.unstubAllGlobals());

describe("the bitmap of molecules in 3D in an EMF", () => {
  it("is every pixel of the canvas, read from it as it is, where the EMF can hold them", () => {
    const made: unknown[] = [];
    vi.stubGlobal("document", { createElement: () => (made.push(1), canvas()) });
    const drawn = canvas(866, 641);
    const png = new Uint8Array(100_000);
    const p = solidsPicture({ canvas: drawn, bounds }, png, 5_000);
    expect(p).toMatchObject({ width: 866, height: 641, rgbaSize: { width: 866, height: 641 }, bounds });
    expect(p.png).toBe(png);
    expect(p.rgba.length).toBe(866 * 641 * 4);
    expect(drawn.read).toEqual([[0, 0, 866, 641]]);
    expect(made).toEqual([]);
  });

  it("is fewer pixels of the whole picture for a large protein's, the PNG and its size left as they are", () => {
    const made: ReturnType<typeof canvas>[] = [];
    vi.stubGlobal("document", { createElement: () => (made.push(canvas()), made[made.length - 1]) });
    const drawn = canvas(8149, 5776);
    const png = new Uint8Array(9_000_000);
    const p = solidsPicture({ canvas: drawn, bounds }, png, 500_000);
    expect([p.width, p.height]).toEqual([8149, 5776]);
    expect(p.png).toBe(png);
    const { width, height } = p.rgbaSize!;
    expect(500_000 + png.length + 4 * width * height).toBeLessThanOrEqual(MOST_EMF_BYTES);
    expect(p.rgba.length).toBe(width * height * 4);
    // (the large canvas never read whole: 188 million bytes, for the page to hold)
    expect(drawn.read).toEqual([]);
    // (one canvas of that size, the whole picture drawn onto all of it)
    expect(made).toHaveLength(1);
    expect([made[0].width, made[0].height]).toEqual([width, height]);
    expect(made[0].drew).toEqual([{ from: drawn, to: [0, 0, width, height] }]);
    expect(made[0].read).toEqual([[0, 0, width, height]]);
  });

  it("is set on the layout as the PNG the canvas writes, and given as its bytes - refused where the canvas writes none", async () => {
    vi.stubGlobal(
      "FileReader",
      class {
        result: string | null = null;
        onload: (() => void) | null = null;
        readAsDataURL(blob: Blob) {
          void blob.arrayBuffer().then((b) => {
            this.result = `data:${blob.type};base64,${btoa(String.fromCharCode(...new Uint8Array(b)))}`;
            this.onload?.();
          });
        }
      },
    );
    const layout: { solidsImage?: { href: string; bounds: typeof bounds } } = {};
    expect(Array.from(await solidsImageOn({ canvas: canvas(2, 2), bounds }, layout))).toEqual([137, 80, 78, 71]);
    expect(layout.solidsImage).toEqual({ href: "data:image/png;base64,iVBORw==", bounds });
    const none: typeof layout = {};
    await expect(solidsImageOn({ canvas: canvas(2, 2, null), bounds }, none)).rejects.toThrow("PNG");
    expect(none).toEqual({});
  });
});
