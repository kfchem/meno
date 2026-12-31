/**
 * How far to go along one line downhill: a step at which the value has fallen enough and the slope has eased enough, the two conditions of
 * P. Wolfe (SIAM Rev. 1969, 11, 226-235), the second for the slope's size. The step is bracketed, then the bracket is narrowed about its
 * lowest end, as J. Nocedal and S. J. Wright describe it (Numerical Optimization, 2nd ed., Springer 2006, section 3.5). Near a minimum the
 * value changes by less than a number can hold while its slope is still good: there the slope alone decides, by the approximate conditions
 * of W. W. Hager and H. Zhang (SIAM J. Optim. 2005, 16, 170-192).
 */

/** A point of the line: how far along it, the value there and its slope along the line. */
export type Point = { t: number; value: number; slope: number };

/** The share of the fall the first slope promises that a step must bring. */
const FALL = 1e-4;
/** The share of the first slope that may be left at the step's end. */
const EASED = 0.9;
/** Where the value is as good as unchanged: the slope past the lowest point may be this share of the first at most (Hager and Zhang's 1 - 2 delta, delta 0.1). */
const PAST = 0.8;
/** How much of a value is rounding: values nearer than this share of the first (and of 1) are taken as alike. */
const ROUNDING = 1e-13;
/** The most points looked at on one line. */
const MOST_POINTS = 40;
/** Each further step while the value only falls: at least and at most this many times the last. */
const [LEAST_ON, MOST_ON] = [1.5, 6];
/** A new point stays this share of the bracket away from its ends. */
const INSIDE = 0.1;

const real = (p: Point) => Number.isFinite(p.value) && Number.isFinite(p.slope);

/** Where the cubic through two points and their slopes is lowest; none where it has no lowest point (Nocedal and Wright, equation 3.59). */
function cubicLowest(p: Point, q: Point): number | null {
  const d1 = p.slope + q.slope - (3 * (p.value - q.value)) / (p.t - q.t);
  const under = d1 * d1 - p.slope * q.slope;
  if (!(under >= 0)) return null;
  const d2 = q.t > p.t ? Math.sqrt(under) : -Math.sqrt(under);
  const t = q.t - ((q.t - p.t) * (q.slope + d2 - d1)) / (q.slope - p.slope + 2 * d2);
  return Number.isFinite(t) ? t : null;
}

/**
 * The step found on the line whose value and slope at a distance `at` gives, from `start` (its `t` 0, its slope below 0), `first` tried
 * first and `most` the farthest. The point given back is the one looked at last (so that what the caller worked out there still stands), or
 * none where no lower point was found. A point with no value - infinite, or not a number - is too far.
 */
export function lineSearch(at: (t: number) => Point, start: Point, first: number, most: number): Point | null {
  const noise = ROUNDING * Math.max(1, Math.abs(start.value));
  const alike = (p: Point, q: Point) => Math.abs(p.value - q.value) <= noise;
  const fallen = (p: Point) => p.value <= start.value + FALL * p.t * start.slope || (alike(p, start) && p.slope <= -PAST * start.slope);
  let low = start;
  let high: Point | null = null;
  let t = Math.min(first, most);
  let last = start;
  for (let k = 0; k < MOST_POINTS; k++) {
    const p = (last = at(t));
    if (!real(p) || !fallen(p) || (p.value > low.value && !alike(p, low))) high = p;
    else {
      if (Math.abs(p.slope) <= -EASED * start.slope || (!high && t >= most)) return p;
      if (high ? p.slope * (high.t - low.t) >= 0 : p.slope >= 0) high = low;
      low = p;
    }
    if (!high) {
      const on = cubicLowest(start, low);
      t = Math.min(most, Math.min(MOST_ON * low.t, Math.max(LEAST_ON * low.t, on !== null && on > low.t ? on : MOST_ON * low.t)));
      continue;
    }
    const width: number = high.t - low.t;
    if (!(Math.abs(width) > 1e-16 * Math.max(1, Math.abs(low.t)))) break;
    // (between two values that are alike the slopes say where; and every third time the middle, so that the bracket always closes)
    const between: number | null = !real(high) || k % 3 === 2 ? null : alike(high, low) && high.slope * low.slope < 0 ? low.t - (low.slope * width) / (high.slope - low.slope) : cubicLowest(low, high);
    const share: number = between === null ? (real(high) ? 0.5 : 0.2) : (between - low.t) / width;
    t = low.t + Math.min(1 - INSIDE, Math.max(INSIDE, share)) * width;
  }
  // (no point met both conditions: the lowest found is still a step down)
  if (!(low.value < start.value)) return null;
  return last.t === low.t ? low : at(low.t);
}
