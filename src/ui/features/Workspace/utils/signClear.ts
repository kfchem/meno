import { segmentMeetsBox } from "../../../../lib/chem/layout2d";
import { NOTES_MARK_GAP_PX, NOTES_MARK_PX } from "./molecule3d";
import { PAGE_PX } from "./pageScale";

type P = { x: number; y: number };
type Seg = { x1: number; y1: number; x2: number; y2: number };

/** What a sign is kept off: the drawing's letters, each its outline (convex, in order round), and its lines. */
export type InkNear = { letters: readonly (readonly P[])[]; lines: readonly Seg[] };

const SIGN = NOTES_MARK_PX * PAGE_PX;
const GAP = NOTES_MARK_GAP_PX * PAGE_PX;
/** The steps a sign is moved by - fine, so that it does not hop as an atom is dragged past it -, and how many of them out and up it may go: a sign and a half, so that it stays the curve's. */
const STEP = SIGN / 12;
const STEPS = 18;
/** How far from a letter or a line a sign is kept. */
const CLEAR = SIGN / 8;

/** The places a sign may be moved to from its corner, out to the right and up, the nearest first; of two as near, the one further up. */
const WAYS: readonly P[] = Array.from({ length: (STEPS + 1) ** 2 }, (_, k) => ({ x: (k % (STEPS + 1)) * STEP, y: Math.floor(k / (STEPS + 1)) * STEP })).sort(
  (p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y) || q.y - p.y,
);

/** How far from the corner `at` ink can be for its sign to come on it, wherever it is moved to. */
export const SIGN_REACH = GAP + SIGN + STEPS * STEP + CLEAR;

/**
 * Where the sign of a curved arrow stands (components/PushArrows2D): beside the top right corner `at` of its curve, as that of any other
 * thing is, or, where it would lie there on a letter or a line of the drawing - an O the curve ends at, a bond it goes round -, the nearest
 * place out and up from there that is clear of them; clear of the letters alone, where none is of both; and at its corner where none is.
 */
export function signClear(at: P, { letters, lines }: InkNear): P {
  const box = ({ x, y }: P) => ({ minX: at.x + x + GAP - CLEAR, maxX: at.x + x + GAP + SIGN + CLEAR, minY: at.y + y - SIGN - CLEAR, maxY: at.y + y + CLEAR });
  const onLetter = (way: P) => {
    const b = box(way);
    return letters.some((hull) => {
      // (the sign is smaller than a letter: within one, its edges cross none of the letter's)
      const inside = hull.map((p, i) => {
        const q = hull[(i + 1) % hull.length];
        return Math.sign((q.x - p.x) * ((b.minY + b.maxY) / 2 - p.y) - (q.y - p.y) * ((b.minX + b.maxX) / 2 - p.x));
      });
      return new Set(inside).size === 1 || hull.some((p, i) => segmentMeetsBox(p, hull[(i + 1) % hull.length], b));
    });
  };
  const onLine = (way: P) => lines.some((l) => segmentMeetsBox({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }, box(way)));
  const off = WAYS.filter((way) => !onLetter(way));
  const way = off.find((w) => !onLine(w)) ?? off[0] ?? { x: 0, y: 0 };
  return { x: at.x + way.x, y: at.y + way.y };
}
