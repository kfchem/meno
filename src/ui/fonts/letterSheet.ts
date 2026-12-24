/**
 * The sheet every letter drawn in WebGL is on: troika-three-text draws each
 * letter once, by a WebGL context of its own, and every text on every page
 * reads it from there. The system's web view can take that context away for
 * good (Workspace/utils/sharedRenderer), and troika waits for it to come
 * back: from then on no letter not drawn before could be, and a page that
 * had not used the sheet yet had none at all. So a sheet lost is put on
 * another canvas, and its letters - troika keeps their outlines - are drawn
 * there again.
 */
import type * as THREE from "three";
import { invalidate } from "@react-three/fiber";

/** As troika asks for its sheet's context: the first to ask says how it is. */
const SHEET_CONTEXT = { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, depth: false } as const;

/** Waited before a context that could not be made is asked for again: longer each time, no longer than `RETRY_MOST_MS`. */
const RETRY_MS = 250;
const RETRY_MOST_MS = 8000;
/** How often it is looked whether the letters are drawn again, and how long. */
const LOOK_MS = 50;
const LOOK_MOST_MS = 20_000;

const kept = new WeakSet<THREE.Texture>();

/**
 * `sheet` - the texture a text has its letters from, once they are set
 * (troika's `textRenderInfo.sdfTexture`) - kept: its letters drawn again
 * where its context is taken away.
 */
export function keepLetterSheet(sheet: THREE.Texture | undefined | null): void {
  if (!sheet || kept.has(sheet)) return;
  kept.add(sheet);
  // (troika's own canvas, which it goes on asking: what it asks of it is asked of the one there is now)
  const asked = sheet.image as HTMLCanvasElement;
  let now = asked;
  const watch = () => now.addEventListener("webglcontextlost", () => anew(0), { once: true });
  const anew = (tries: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = now.width;
    canvas.height = now.height;
    if (!canvas.getContext("webgl", SHEET_CONTEXT)) {
      setTimeout(() => anew(tries + 1), Math.min(RETRY_MS * 2 ** tries, RETRY_MOST_MS));
      return;
    }
    // (troika hears of the context lost from its own canvas alone)
    if (now !== asked) asked.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    now = canvas;
    Object.defineProperties(asked, {
      width: { configurable: true, get: () => now.width, set: (n: number) => void (now.width = n) },
      height: { configurable: true, get: () => now.height, set: (n: number) => void (now.height = n) },
      getContext: { configurable: true, value: (...a: Parameters<HTMLCanvasElement["getContext"]>) => now.getContext(...a) },
    });
    sheet.image = canvas;
    watch();
    const before = sheet.version;
    asked.dispatchEvent(new Event("webglcontextrestored"));
    drawnAgain(sheet, before);
  };
  watch();
}

/** Every page drawn again once `sheet`'s letters are: at another version of it than `before`. */
function drawnAgain(sheet: THREE.Texture, before: number, waited = 0): void {
  if (sheet.version !== before) invalidate();
  else if (waited < LOOK_MOST_MS) setTimeout(() => drawnAgain(sheet, before, waited + LOOK_MS), LOOK_MS);
}
