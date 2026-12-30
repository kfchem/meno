import { Text } from "troika-three-text";

/**
 * A run's letters as troika sets them: which of the sheet's letters they are, and the box each is drawn in, in the units of its size -
 * and with them what else troika reads of a text set. Set off the page's thread, so a frame or more after they are asked for.
 */
export type SetLetters = NonNullable<Text["textRenderInfo"]>;

/** The runs set, by font file and letters, each at the size it was first set at: at another size its boxes are as much larger. */
const known = new Map<string, { size: number; set: SetLetters }>();
/** The most runs kept: a drawing's labels have a few dozen between them, a page of words some hundreds; past it the oldest go first. */
const KNOWN_MOST = 4096;
/** Those of more letters than this - a paragraph - are not kept: each is one of its own. */
const LETTERS_MOST = 64;

const keyOf = (font: string | null, text: string) => `${font}\u0000${text}`;

/** `n` numbers `k` times as large, in a list of their own: troika writes over the ones it was given. */
const times = (n: Float32Array | readonly number[], k: number) => Float32Array.from(n, (v) => v * k);

/** The letters of `text` in the file `font` at `size`, where they have been set before, whatever the size. */
export function lettersAtHand(font: string | null, text: string, size: number): SetLetters | null {
  const k = known.get(keyOf(font, text));
  if (!k) return null;
  const by = size / k.size;
  return { ...k.set, glyphBounds: times(k.set.glyphBounds, by), glyphAtlasIndices: times(k.set.glyphAtlasIndices, 1), blockBounds: k.set.blockBounds.map((v) => v * by) };
}

/** Whether they have been set before. */
export const isAtHand = (font: string | null, text: string): boolean => known.has(keyOf(font, text));

/** Whether any letters have been set at all: none are, where troika does not answer (a page with no WebGL, a test). */
export const anySet = (): boolean => known.size > 0;

/**
 * One run of a batch (./textBatch): troika's text, but with the letters it was set with once - by it or by any other - taken at once the
 * next time, not asked for again off the page's thread and drawn a frame or two later. A label that becomes another is nearly always of
 * letters set before: the N of NH, an O and an H the other way about, the same at another size.
 */
export class RunText extends Text {
  sync(callback?: () => void): void {
    const now = this._needsSync && !this._isSyncing ? lettersAtHand(this.font, this.text, this.fontSize) : null;
    if (now) {
      this._needsSync = false;
      this._textRenderInfo = now;
      this.geometry.updateGlyphs(now.glyphBounds.slice(), now.glyphAtlasIndices.slice(), now.blockBounds, null, null);
      // (nobody is told: who asked sees them set)
      callback?.();
      return;
    }
    const [font, text, size] = [this.font, this.text, this.fontSize];
    super.sync(() => {
      const set = this.textRenderInfo;
      // (asked for again meanwhile, with other letters: those are not what these are)
      if (set?.glyphBounds && text.length <= LETTERS_MOST && !this._needsSync && !this._isSyncing && font === this.font && text === this.text && size === this.fontSize) keep(font, text, size, set);
      callback?.();
    });
  }
}

function keep(font: string | null, text: string, size: number, set: SetLetters): void {
  if (known.has(keyOf(font, text))) return;
  if (known.size >= KNOWN_MOST) known.delete(known.keys().next().value!);
  known.set(keyOf(font, text), { size, set: { ...set, glyphBounds: set.glyphBounds.slice(), glyphAtlasIndices: set.glyphAtlasIndices.slice() } });
}

/** `runs` set, each once, off the page's thread; `done` told once all of them are at hand. */
export function askLetters(runs: readonly { font: string; text: string; size: number }[], done: () => void): void {
  let left = 1;
  const one = () => void (--left || done());
  for (const r of runs) {
    if (isAtHand(r.font, r.text)) continue;
    left++;
    const t = new RunText();
    t.anchorX = "left";
    t.anchorY = "top-baseline";
    [t.font, t.text, t.fontSize] = [r.font, r.text, r.size];
    t.sync(() => {
      t.dispose();
      one();
    });
  }
  one();
}

/** None of them known any more (a test's). */
export const forgetLetters = (): void => known.clear();
