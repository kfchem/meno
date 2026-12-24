import * as ownMath from "../ownMath";
import type { LabelFont } from "./labelFonts";

/**
 * How near a count stands to the bracket it counts: P(OMe)3's 3 as near to
 * its bracket as PPh3's is to its h, at the nearest point of the two.
 *
 * A letter's own width leaves room at its side for a letter of its own
 * height. A closing bracket bends away from what follows it, at the foot
 * most of all, where the count stands: set by the widths alone the count
 * stands apart from it.
 */

/** The letter whose gap to a count is the measure: an upright stem at its right, of a group counted without a bracket (PPh3). */
const MEASURE = "h";

const CLOSING = /[)\]]$/;

type Run = { text: string; sub?: boolean; sup?: boolean; mark?: unknown };

/** How a count is set: how large, and how far below the line, in ems of the label (`LabelSet`). */
type CountSet = { subscriptSize: number; subscriptDrop: number };

/** What is worked out, by typeface: thrown away with it, when more of its letters are read. */
const known = new WeakMap<LabelFont, Map<string, number>>();

/** How much nearer than its bracket's own width has it `count` is set, in ems of the label: 0 where it is no count after a closing bracket. */
export function countNearer(font: LabelFont, before: Run | undefined, count: Run | undefined, set: CountSet): number {
  if (!before || !count?.sub || before.sub || before.sup || before.mark || !CLOSING.test(before.text)) return 0;
  const bracket = before.text[before.text.length - 1];
  const first = [...count.text][0] ?? "";
  if (!first.trim()) return 0;
  let of = known.get(font);
  if (!of) known.set(font, (of = new Map()));
  const key = `${bracket}${first} ${set.subscriptSize} ${set.subscriptDrop}`;
  let nearer = of.get(key);
  if (nearer === undefined) of.set(key, (nearer = worked(font, bracket, first, set)));
  return nearer;
}

function worked(font: LabelFont, bracket: string, first: string, set: CountSet): number {
  const count = font.hull(first).map((p) => ({ x: p.x * set.subscriptSize, y: p.y * set.subscriptSize - set.subscriptDrop }));
  /** The gap at its nearest, the count set `nearer` than the letter's width. */
  const gap = (letter: string, nearer = 0) => {
    const at = font.advance(letter) - nearer;
    return between(font.hull(letter), count.map((p) => ({ x: p.x + at, y: p.y })));
  };
  const wanted = gap(MEASURE);
  if (!(gap(bracket) > wanted)) return 0;
  // (the nearer it is set, the less the gap: halved down to where the two are the same)
  let less = 0;
  let more = font.advance(bracket);
  for (let k = 0; k < 24; k++) {
    const middle = (less + more) / 2;
    if (gap(bracket, middle) > wanted) less = middle;
    else more = middle;
  }
  return less;
}

/** How far apart two outlines are at their nearest; outlines that do not meet. */
function between(a: ReturnType<LabelFont["hull"]>, b: ReturnType<LabelFont["hull"]>): number {
  let least = Infinity;
  for (const [these, those] of [[a, b], [b, a]])
    for (const p of these)
      those.forEach((q, i) => {
        const r = those[(i + 1) % those.length];
        const along = { x: r.x - q.x, y: r.y - q.y };
        const long = along.x * along.x + along.y * along.y;
        const t = long ? Math.max(0, Math.min(1, ((p.x - q.x) * along.x + (p.y - q.y) * along.y) / long)) : 0;
        least = Math.min(least, ownMath.hypot(p.x - q.x - t * along.x, p.y - q.y - t * along.y));
      });
  return least;
}
