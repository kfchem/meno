/**
 * Meno's own elementary functions (./ownMath): the same bits in every engine, and within half an ulp and a hair of the true value.
 *
 * CI runs in one engine only, so what makes the bits the same in another is held here three ways: known answers, bit for bit, which
 * any engine must give again; the true value, worked out below in BigInt (exact integer arithmetic, so the same in every engine) from
 * each function's defining series, which every answer must round; and the tables the functions read, worked out again from the same
 * series and held to the bit. Beside them, the engine's own Math over many samples: never more than an ulp away (two for hypot, which
 * the engine itself takes up to two from the true value). `npm run layout-engines` compares whole drawings in the two engines, on a Mac.
 */
import { describe, expect, it } from "vitest";
import * as ownMath from "./ownMath";

// ---------------------------------------------------------------------------------------------------------------------------
// The true value, in fixed point: an integer V standing for V 2^-p

const abs = (a: bigint) => (a < 0n ? -a : a);
const bitLength = (a: bigint) => abs(a).toString(2).length;

/** atan(1/n), 2^p scaled, by its series. */
function atanInverse(n: bigint, p: bigint): bigint {
  let sum = 0n;
  let term = (1n << p) / n;
  for (let k = 1n, sign = 1n; term !== 0n; k += 2n, sign = -sign) {
    sum += (sign * term) / k;
    term /= n * n;
  }
  return sum;
}

/** pi, 2^p scaled (Machin's formula), to some bits past p. */
const piScaled = (p: bigint) => (16n * atanInverse(5n, p + 16n) - 4n * atanInverse(239n, p + 16n)) >> 16n;

/** A double as fixed point, exactly (for |x| at least 2^-p). */
function fixed(x: number, p: bigint): bigint {
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, Math.abs(x));
  const biased = bits.getUint32(0) >>> 20;
  const m = (BigInt(bits.getUint32(0) & 0xfffff) << 32n) | BigInt(bits.getUint32(4));
  const significand = biased === 0 ? m : m | (1n << 52n);
  const shift = BigInt(biased === 0 ? -1074 : biased - 1075) + p;
  const v = shift >= 0n ? significand << shift : significand >> -shift;
  return x < 0 ? -v : v;
}

/** The integer square root, rounded down. */
function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(bitLength(n) / 2) + 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

/** sin and cos, 2^p scaled, of R 2^-p with |R| below 1 (Taylor). */
function sinCosSmall(R: bigint, p: bigint): [bigint, bigint] {
  let s = 0n;
  let c = 0n;
  let term = 1n << p;
  for (let k = 0n; term !== 0n; k++) {
    const q = k % 4n;
    if (q === 0n) c += term;
    else if (q === 1n) s += term;
    else if (q === 2n) c -= term;
    else s -= term;
    term = (term * R) / ((k + 1n) << p); // (toward zero, so that a falling term reaches it from below as from above)
  }
  return [s, c];
}

/** sin and cos of a double, 2^p scaled: x reduced by pi/2 to as many bits as x is wide. */
function sinCos(x: number, p: bigint): [bigint, bigint] {
  const wide = p + 1100n;
  const X = fixed(x, wide);
  const half = piScaled(wide) / 2n;
  const k = (X + half / 2n) / half - (X + half / 2n < 0n && (X + half / 2n) % half !== 0n ? 1n : 0n);
  const r = (X - k * half) >> 1100n;
  const [s, c] = sinCosSmall(r, p);
  const q = ((k % 4n) + 4n) % 4n;
  return q === 0n ? [s, c] : q === 1n ? [c, -s] : q === 2n ? [-s, -c] : [-c, s];
}

/** atan of T 2^-p (any size): halved down to below 1/8 (atan t = 2 atan(t / (1 + sqrt(1 + t^2)))), then its series. */
function atanFixed(T: bigint, p: bigint): bigint {
  const one = 1n << p;
  if (T < 0n) return -atanFixed(-T, p);
  if (T > one) return piScaled(p) / 2n - atanFixed((one << p) / T, p);
  let t = T;
  let doubled = 0n;
  while (t > one / 8n) {
    t = (t << p) / (one + isqrt((one << p) + t * t));
    doubled++;
  }
  let sum = 0n;
  let term = t;
  const t2 = (t * t) >> p;
  for (let k = 1n, sign = 1n; term !== 0n; k += 2n, sign = -sign) {
    sum += (sign * term) / k;
    term = (term * t2) >> p;
  }
  return sum << doubled;
}

/** atan2 of Y and X, 2^p scaled (X, Y fixed point alike). */
function atan2Fixed(Y: bigint, X: bigint, p: bigint): bigint {
  const pi = piScaled(p);
  if (X === 0n) return Y > 0n ? pi / 2n : -pi / 2n;
  const a = atanFixed((Y << p) / X, p);
  if (X > 0n) return a;
  return Y >= 0n ? a + pi : a - pi;
}

/** ln of a positive A 2^-p: by powers of two to [1, 2), then 2 atanh((a - 1)/(a + 1)). */
function lnFixed(A: bigint, p: bigint): bigint {
  const one = 1n << p;
  const lnNear = (a: bigint) => {
    const s = ((a - one) << p) / (a + one);
    const s2 = (s * s) >> p;
    let sum = 0n;
    let term = s;
    for (let k = 1n; term !== 0n; k += 2n) {
      sum += term / k;
      term = (term * s2) >> p;
    }
    return 2n * sum;
  };
  let a = A;
  let e = 0n;
  while (a >= 2n * one) {
    a >>= 1n;
    e++;
  }
  while (a < one) {
    a <<= 1n;
    e--;
  }
  return lnNear(a) + e * lnNear(2n * one);
}

/** e to Z 2^-p: halved to below 1/16, its series, squared back. */
function expFixed(Z: bigint, p: bigint): bigint {
  const one = 1n << p;
  let z = Z;
  let halved = 0;
  while (abs(z) > one / 16n) {
    z /= 2n;
    halved++;
  }
  let sum = 0n;
  let term = one;
  for (let k = 1n; term !== 0n; k++) {
    sum += term;
    term = (term * z) / (k << p);
  }
  for (let i = 0; i < halved; i++) sum = (sum * sum) >> p;
  return sum;
}

/** How far a double is from the true value V 2^-p, in ulps of the true value. */
function ulpsOff(got: number, V: bigint, p: bigint): number {
  if (V === 0n) return got === 0 ? 0 : Infinity;
  const place = BigInt(bitLength(V) - 1) - 52n; // the ulp at V, 2^place in units of 2^-p
  const diff = fixed(got, p) - V;
  return place >= 0n ? Number((diff << 20n) / (1n << place)) / 2 ** 20 : Number(diff << -place);
}

// the precision of the reference: 200 bits past the point, far more than any double's 53
const P = 200n;
const ONE = 1n << P;
const sqrtOneLess = (X: bigint) => isqrt((ONE - ((X * X) >> P)) << P);

/** Each function's true value, 2^-P scaled. */
const TRUE: Record<string, (...args: number[]) => bigint> = {
  sin: (x) => sinCos(x, P)[0],
  cos: (x) => sinCos(x, P)[1],
  tan: (x) => {
    const [s, c] = sinCos(x, P + 64n);
    return (s << P) / c;
  },
  atan: (x) => atanFixed(fixed(x, P), P),
  atan2: (y, x) => {
    // (scaled alike, so that the very small and the very large keep their ratio)
    const q = P + 2200n;
    return atan2Fixed(fixed(y, q), fixed(x, q), P);
  },
  asin: (x) => atan2Fixed(fixed(x, P), sqrtOneLess(fixed(x, P)), P),
  acos: (x) => atan2Fixed(sqrtOneLess(fixed(x, P)), fixed(x, P), P),
  hypot: (...v) => {
    const q = P + 1100n;
    return isqrt(v.reduce((s, a) => s + fixed(a, q) * fixed(a, q), 0n)) >> 1100n;
  },
  cbrt: (x) => {
    const q = P + 1100n;
    const n = abs(fixed(x, q)) << (2n * q);
    let r = 1n << BigInt(Math.ceil(bitLength(n) / 3) + 1);
    for (;;) {
      const y = (2n * r + n / (r * r)) / 3n;
      if (y >= r) break;
      r = y;
    }
    return (x < 0 ? -r : r) >> 1100n;
  },
  pow: (x, y) => expFixed((fixed(y, P) * lnFixed(fixed(x, P), P)) >> P, P),
};

const own = ownMath as unknown as Record<string, (...args: number[]) => number>;

const BITS = new DataView(new ArrayBuffer(8));
const bitsOf = (v: number) => {
  BITS.setFloat64(0, v);
  return BITS.getUint32(0).toString(16).padStart(8, "0") + BITS.getUint32(4).toString(16).padStart(8, "0");
};
/** How many doubles apart two finite doubles of the same sign are. */
const stepsApart = (a: number, b: number) => {
  BITS.setFloat64(0, Math.abs(a));
  const p = (BigInt(BITS.getUint32(0)) << 32n) | BigInt(BITS.getUint32(4));
  BITS.setFloat64(0, Math.abs(b));
  const q = (BigInt(BITS.getUint32(0)) << 32n) | BigInt(BITS.getUint32(4));
  return Number(abs(p - q));
};

// ---------------------------------------------------------------------------------------------------------------------------

/** Known answers: the function, its arguments, the bits of the answer (each also the true value rounded to nearest, checked below). */
const KNOWN: [string, number[], string][] = [
  ["sin", [0.5], "3fdeaee8744b05f0"],
  ["sin", [1], "3feaed548f090cee"],
  ["sin", [-2], "bfed18f6ead1b446"],
  ["sin", [3], "3fc210386db6d55b"],
  ["sin", [Math.PI], "3ca1a62633145c07"],
  ["sin", [10], "bfe1689ef5f34f52"],
  ["sin", [100], "bfe03425b78c4db8"],
  ["sin", [1647098.5], "bfe79884537efa1d"],
  ["sin", [1647100.25], "3fe979b57311710c"],
  ["sin", [1e22], "bfeb453ab76bf397"],
  ["sin", [1e300], "bfea2c16b010e385"],
  ["sin", [1e-5], "3ee4f8b588e1e8a2"],
  ["cos", [0.5], "3fec1528065b7d50"],
  ["cos", [1], "3fe14a280fb5068c"],
  ["cos", [-2], "bfdaa22657537205"],
  ["cos", [Math.PI / 2], "3c91a62633145c07"],
  ["cos", [10], "bfead9ac890c6b1f"],
  ["cos", [1647100.25], "3fe35d6fcaa96582"],
  ["cos", [1e22], "3fe0be2cef01c8f4"],
  ["cos", [1e300], "bfe2699022adc4c1"],
  ["tan", [0.5], "3fe17b4f5bf3474a"],
  ["tan", [1.5], "402c33ed50b88777"],
  ["tan", [-2], "40017af62e0950f8"],
  ["tan", [1e10], "bfe1de000f443f50"],
  ["atan", [0.3], "3fd2a73a661eaf06"],
  ["atan", [-2], "bff1b6e192ebbe44"],
  ["atan", [1e10], "3ff921fb543d4de0"],
  ["atan", [0.03], "3f9eb5f644234b83"],
  ["atan2", [1, 1], "3fe921fb54442d18"],
  ["atan2", [1, -1], "4002d97c7f3321d2"],
  ["atan2", [-0.5, -2], "c0072c43f4b1650a"],
  ["atan2", [3, 0.001], "3ff9209dcdc8c77a"],
  ["atan2", [2e300, 3e-300], "3ff921fb54442d18"],
  ["atan2", [0.8660254037844386, 0.5], "3ff0c152382d7365"],
  ["atan2", [-1e-20, 1], "bbc79ca10c924223"],
  ["atan2", [1e-20, -1], "400921fb54442d18"],
  ["asin", [0.5], "3fe0c152382d7366"],
  ["asin", [-0.99999], "bff90fa9f3695aa5"],
  ["asin", [1], "3ff921fb54442d18"],
  ["asin", [1e-5], "3ee4f8b588e4e940"],
  ["acos", [0.5], "3ff0c152382d7366"],
  ["acos", [-1], "400921fb54442d18"],
  ["acos", [0.9999999999], "3eeda88066815a95"],
  ["acos", [-0.3], "3ffe0200bbc96ad8"],
  ["hypot", [3, 4], "4014000000000000"],
  ["hypot", [1, 1], "3ff6a09e667f3bcd"],
  ["hypot", [1e300, 1e300], "7e40e4d50f99b211"],
  ["hypot", [3e-310, 4e-310], "00005c0ab9347ed7"],
  ["hypot", [1.849592685699463, 1.7098736763000488], "400426a0a203bd6a"],
  ["hypot", [1, 2, 2], "4008000000000000"],
  ["hypot", [0.1, 0.2, 0.3], "3fd7f254dab9cc3a"],
  ["cbrt", [27], "4008000000000000"],
  ["cbrt", [2], "3ff428a2f98d728b"],
  ["cbrt", [-1e-300], "ab2bff2ee48e0530"],
  ["cbrt", [1e300], "54b249ad2594c37d"],
  ["pow", [2, 0.5], "3ff6a09e667f3bcd"],
  ["pow", [3, 0.35], "3ff7809e0675423f"],
  ["pow", [10, -3], "3f50624dd2f1a9fc"],
  ["pow", [0.7, 0.9], "3fe7369f7d10f686"],
];

describe("Meno's own elementary functions: known answers, bit for bit", () => {
  it.each(KNOWN)("%s(%j) has the bits %s", (f, args, bits) => {
    expect(bitsOf(own[f](...args))).toBe(bits);
  });

  // (the reference works to 2^-200: answers far below it, and those of arguments far below it, are left to the bits above)
  it.each(KNOWN.filter(([f, args]) => Math.abs(own[f](...args)) > 1e-30 && args.every((a) => Math.abs(a) > 1e-30)))(
    "%s(%j) is the true value rounded to nearest",
    (f, args) => {
      expect(Math.abs(ulpsOff(own[f](...args), TRUE[f](...args), P))).toBeLessThanOrEqual(0.5);
    },
  );

  it("hypot and hypotOf take any number of parts, as the engine's hypot does", () => {
    expect(ownMath.hypotOf([])).toBe(0);
    expect(ownMath.hypotOf([-3])).toBe(3);
    expect(ownMath.hypotOf([3, 4])).toBe(5);
    expect(ownMath.hypotOf([1, 2, 2])).toBe(3);
    expect(ownMath.hypotOf([1, 1, 1, 1])).toBe(2);
    expect(ownMath.hypotOf([2, 3, 6, 0, 0])).toBe(7);
    expect(bitsOf(ownMath.hypotOf([0.1, 0.2, 0.3]))).toBe(bitsOf(ownMath.hypot(0.1, 0.2, 0.3)));
    expect(ownMath.hypotOf([1e300, 1e300, 1e300, 1e300])).toBe(2e300);
    expect(ownMath.hypotOf([NaN, Infinity])).toBe(Infinity);
    expect(ownMath.hypotOf([NaN, 1, 2, 3])).toBeNaN();
  });

  it("sq and powInt multiply as written, so every engine rounds each product alike", () => {
    expect(ownMath.sq(0.1)).toBe(0.1 * 0.1);
    expect(ownMath.sq(-3)).toBe(9);
    expect(ownMath.powInt(0.1, 3)).toBe(0.1 * (0.1 * 0.1));
    expect(ownMath.powInt(2, 52)).toBe(4503599627370496);
    expect(ownMath.powInt(3, 4)).toBe(81);
    expect(ownMath.powInt(7, 0)).toBe(1);
    expect(ownMath.powInt(1.5, 5)).toBe(1.5 * 1.5 * (1.5 * 1.5) * 1.5);
  });

  it("gives what the language gives where an argument is zero, infinite or not a number", () => {
    const cases: [string, number[], number][] = [
      ["sin", [-0], -0],
      ["sin", [Infinity], NaN],
      ["sin", [NaN], NaN],
      ["cos", [-0], 1],
      ["cos", [-Infinity], NaN],
      ["tan", [-0], -0],
      ["tan", [Infinity], NaN],
      ["atan", [-0], -0],
      ["atan", [Infinity], Math.PI / 2],
      ["atan", [-Infinity], -Math.PI / 2],
      ["atan", [NaN], NaN],
      ["asin", [-0], -0],
      ["asin", [1.5], NaN],
      ["acos", [1], 0],
      ["acos", [-1.5], NaN],
      ["atan2", [0, 0], 0],
      ["atan2", [-0, 0], -0],
      ["atan2", [0, -0], Math.PI],
      ["atan2", [-0, -0], -Math.PI],
      ["atan2", [0, -1], Math.PI],
      ["atan2", [-0, -1], -Math.PI],
      ["atan2", [1, 0], Math.PI / 2],
      ["atan2", [-1, -0], -Math.PI / 2],
      ["atan2", [Infinity, Infinity], Math.PI / 4],
      ["atan2", [-Infinity, -Infinity], (-3 * Math.PI) / 4],
      ["atan2", [Infinity, 1], Math.PI / 2],
      ["atan2", [1, Infinity], 0],
      ["atan2", [-1, Infinity], -0],
      ["atan2", [1, -Infinity], Math.PI],
      ["atan2", [NaN, 1], NaN],
      ["hypot", [Infinity, NaN], Infinity],
      ["hypot", [NaN, 1], NaN],
      ["hypot", [-0, -0], 0],
      ["hypot", [0, -5], 5],
      ["cbrt", [-0], -0],
      ["cbrt", [-Infinity], -Infinity],
      ["cbrt", [-8], -2],
      ["pow", [NaN, 0], 1],
      ["pow", [2, NaN], NaN],
      ["pow", [-8, 1 / 3], NaN],
      ["pow", [-2, 3], -8],
      ["pow", [-0, -3], -Infinity],
      ["pow", [0, -2], Infinity],
      ["pow", [1, Infinity], NaN],
      ["pow", [0.5, Infinity], 0],
      ["pow", [2, -Infinity], 0],
      ["pow", [-Infinity, 3], -Infinity],
    ];
    for (const [f, args, want] of cases) expect([f, args, own[f](...args)]).toEqual([f, args, want]);
  });
});

/** Samples, the same each run: a small linear congruential generator. */
function sampler(seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  return {
    uniform: (lo: number, hi: number) => lo + (hi - lo) * next(),
    // spread evenly over the powers of ten from 10^lo to 10^hi, with either sign
    wide: (lo: number, hi: number) => (next() < 0.5 ? -1 : 1) * 10 ** (lo + (hi - lo) * next()),
  };
}

describe("Meno's own elementary functions: within half an ulp and a hair of the true value", () => {
  // (measured over 4000 samples a function and range: at most 0.5000 ulp, the true value rounded to nearest but at the closest ties)
  const r = sampler(20261216);
  const sets: [string, () => number[]][] = [
    ["sin", () => [r.uniform(-10, 10)]],
    ["sin", () => [r.wide(-8, 6)]],
    ["cos", () => [r.uniform(-10, 10)]],
    ["cos", () => [r.wide(-8, 6)]],
    ["tan", () => [r.uniform(-3, 3)]],
    ["atan", () => [r.wide(-8, 8)]],
    ["atan2", () => [r.uniform(-4, 4), r.uniform(-4, 4)]],
    ["atan2", () => [r.wide(-3, 3), r.wide(-3, 3)]],
    ["asin", () => [r.uniform(-1, 1)]],
    ["asin", () => [Math.sign(r.uniform(-1, 1)) * (1 - Math.abs(r.wide(-14, -1)))]],
    ["acos", () => [r.uniform(-1, 1)]],
    ["hypot", () => [r.uniform(-4, 4), r.uniform(-4, 4)]],
    ["hypot", () => [r.wide(-3, 3), r.wide(-3, 3), r.wide(-3, 3)]],
    ["cbrt", () => [r.wide(-6, 6)]],
    ["pow", () => [r.uniform(0, 3), [0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1][Math.floor(r.uniform(0, 11))]]],
  ];
  it.each(sets.map(([f, gen], i) => [f, i, gen] as const))("%s (sample set %i)", (f, _i, gen) => {
    let worst = 0;
    for (let k = 0; k < 150; k++) {
      const args = gen();
      worst = Math.max(worst, Math.abs(ulpsOff(own[f](...args), TRUE[f](...args), P)));
    }
    expect(worst).toBeLessThan(0.502);
  });
});

describe("Meno's own elementary functions: beside the engine's own", () => {
  // (the engine's own is within about an ulp of the true value - its atan2 up to 1.2, measured - so on these samples the two are at
  // most one double apart; its hypot, up to 1.8 off, two)
  const r = sampler(16122026);
  const sets: [string, () => number[], number][] = [
    ["sin", () => [r.uniform(-20, 20)], 1],
    ["cos", () => [r.uniform(-20, 20)], 1],
    ["tan", () => [r.uniform(-1.5, 1.5)], 1],
    ["atan", () => [r.wide(-6, 6)], 1],
    ["atan2", () => [r.uniform(-4, 4), r.uniform(-4, 4)], 1],
    ["asin", () => [r.uniform(-1, 1)], 1],
    ["acos", () => [r.uniform(-1, 1)], 1],
    ["hypot", () => [r.uniform(-4, 4), r.uniform(-4, 4)], 2],
    ["hypot", () => [r.uniform(-4, 4), r.uniform(-4, 4), r.uniform(-4, 4)], 2],
    ["cbrt", () => [r.wide(-6, 6)], 1],
  ];
  it.each(sets)("%s", (f, gen, most) => {
    const engine = Math as unknown as Record<string, (...args: number[]) => number>;
    let worst = 0;
    for (let k = 0; k < 20000; k++) {
      const args = gen();
      const a = own[f](...args);
      const b = engine[f](...args);
      if (a !== 0 || b !== 0) worst = Math.max(worst, Math.sign(a) === Math.sign(b) ? stepsApart(a, b) : Infinity);
    }
    expect(worst).toBeLessThanOrEqual(most);
  });
});

describe("Meno's own elementary functions: their tables and constants, worked out again", () => {
  const C = ownMath.CONSTANTS;
  /** V 2^-p as the nearest double, and the rest as the nearest double (the conversion from BigInt rounds to nearest). */
  const asPair = (V: bigint, p: bigint): [number, number] => {
    const hi = Number(V) * 2 ** -Number(p);
    return [hi, Number(V - fixed(hi, p)) * 2 ** -Number(p)];
  };
  const p = 300n;
  const halfPi = piScaled(p) / 2n;

  it("pi/2 in four pieces: the first three its leading bits, 33 at a time; the fourth the rest", () => {
    const top33 = (V: bigint) => {
      const drop = BigInt(bitLength(V) - 33);
      return (V >> drop) << drop;
    };
    const p1 = top33(halfPi);
    const p2 = top33(halfPi - p1);
    const p3 = top33(halfPi - p1 - p2);
    expect(C.PIO2_PIECES.map((v) => fixed(v, p))).toEqual([p1, p2, p3, fixed(asPair(halfPi - p1 - p2 - p3, p)[0], p)]);
  });

  it("pi, pi/2 and 2/pi", () => {
    expect(C.PI).toEqual(asPair(piScaled(p), p));
    expect(C.PIO2).toEqual(asPair(halfPi, p));
    expect(C.TWO_OVER_PI).toBe(asPair((1n << (2n * p)) / halfPi, p)[0]);
  });

  it("sin and cos of j/32, j = 0..26", () => {
    const want = Array.from({ length: 27 }, (_, j) => sinCosSmall((BigInt(j) << p) / 32n, p).flatMap((v) => asPair(v, p)));
    expect([...C.SINCOS]).toEqual(want.flat());
  });

  it("atan of j/16, j = 0..16", () => {
    const want = Array.from({ length: 17 }, (_, j) => asPair(atanFixed((BigInt(j) << p) / 16n, p), p));
    expect([...C.ATAN]).toEqual(want.flat());
  });
});
