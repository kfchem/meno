/**
 * Meno's own elementary functions - sin, cos, tan, asin, acos, atan, atan2, hypot, cbrt and pow - which give the same bits in
 * every JavaScript engine.
 *
 * The language leaves an engine free to round its own Math.sin, Math.atan2, Math.hypot, x ** 3 and the like as it will, and the
 * engines differ in the last bit: the Mac app's web view against the one the Windows app, the tests and CI run in. The 2D layout
 * weighs near-ties, so a last bit decides a drawing (docs/LAYOUT-2D.md, *The same drawing in every engine*). These are built only
 * from what every engine does exactly alike - + - * / and Math.sqrt, each rounded to nearest as IEEE 754 binary64 rounds it,
 * comparisons, Math.abs and Math.round, and BigInt arithmetic, which is exact - so each gives one answer everywhere.
 *
 * How, from the published methods: the argument is reduced exactly (Cody and Waite's split of pi/2 in pieces whose products are
 * exact; past a million, x times 2/pi worked out in BigInt to as many bits as it needs, as Payne and Hanek reduce it), then taken
 * to a point of a small table whose values are held to twice a double's precision (Tang's table-driven method), and the rest
 * summed in double-double arithmetic (Dekker's exact product, Knuth's exact sum) with Taylor series short enough there to be
 * exact to the last place. The result is rounded once, at the end: each is within half an ulp of the true value and a hair -
 * correctly rounded but for the rarest cases. pow, used where speed does not matter, is worked out in BigInt and correctly
 * rounded. Measured against the true value, worked out in BigInt, in ownMath.test.ts.
 *
 * The tables' values are the true sin, cos and atan at their points, rounded to nearest and then the rest rounded to nearest:
 * ownMath.test.ts works each out again from the series in BigInt and holds them to it, bit for bit, as it does pi's pieces.
 */

// ---------------------------------------------------------------------------------------------------------------------------
// Exact pieces

/** Veltkamp's splitter, 2^27 + 1: c = SPLITTER * a; hi = c - (c - a) leaves a's upper 26 bits in hi, the rest in a - hi. */
const SPLITTER = 134217729;

/**
 * Where the helpers hand back a value held to twice a double's precision - DD[HI] + DD[LO], |DD[LO]| at most half an ulp of DD[HI] - and
 * the reduced argument, RED[HI] + RED[LO]: typed arrays, which every engine reads and writes as fast as a local, and with no allocation.
 */
const DD = new Float64Array(2);
const RED = new Float64Array(2);
const HI = 0;
const LO = 1;

/** a * b exactly, as DD[HI] + DD[LO] (Dekker): |a|, |b| below 2^996 and the product's error not below the smallest normal. */
function twoProd(a: number, b: number): void {
  const p = a * b;
  let c = SPLITTER * a;
  const ah = c - (c - a);
  const al = a - ah;
  c = SPLITTER * b;
  const bh = c - (c - b);
  const bl = b - bh;
  DD[HI] = p;
  DD[LO] = ah * bh - p + ah * bl + al * bh + al * bl;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Constants (each checked bit for bit by ownMath.test.ts against pi worked out in BigInt)

/** pi/2 in four pieces: the first three of 33 bits each, so that k times each is exact for |k| below 2^20; the fourth the rest. */
const PIO2_1 = 1.5707963267341256;
const PIO2_2 = 6.077100506303966e-11;
const PIO2_3 = 2.0222662487111665e-21;
const PIO2_4 = 8.4784276603689e-32;
/** 2/pi rounded: only to choose k, which need not be the nearest. */
const TWO_OVER_PI = 0.6366197723675814;
/** pi and pi/2, each rounded and then the rest rounded. */
const PI_HI = 3.141592653589793;
const PI_LO = 1.2246467991473532e-16;
const PIO2_HI = 1.5707963267948966;
const PIO2_LO = 6.123233995736766e-17;
/** Past this the reduction by pi/2's pieces would lose exactness: about 2^20 pi/2. */
const MEDIUM = 1647099;

/** sin(j/32) and cos(j/32), j = 0..26, each as its nearest double and then the rest: [sin, its rest, cos, its rest]. */
const SINCOS = new Float64Array([
  0, 0, 1, 0, 0.03124491398532608, -1.562781562225433e-18, 0.9995117584851364, -3.418806487972947e-17, 0.0624593178423802,
  -2.040259504585711e-18, 0.9980475107000991, 3.3232291674141346e-17, 0.09361273123551289, 1.4628632005878733e-18, 0.9956086864580017,
  3.312922430932991e-17, 0.12467473338522769, -2.925947496057858e-18, 0.992197667229329, 4.754870575189364e-17, 0.15561499277355603,
  8.886053372342288e-18, 0.9878177838164719, 4.91917302237681e-17, 0.18640329676226988, 2.3493796901281573e-18, 0.9824733131012553,
  -3.919920375420088e-17, 0.21700958109501015, 1.1170071073364376e-17, 0.9761694738686353, -7.850690609285027e-18, 0.24740395925452294,
  -7.53102495590706e-18, 0.9689124217106447, 5.071436662403936e-17, 0.2775567516463363, 1.7674070262791822e-17, 0.9607092430155619,
  -2.807827063516729e-17, 0.30743851458038085, 1.1004366442765296e-19, 0.9515679480481722, -3.8614834675674123e-17, 0.33702006902225307,
  1.0312279860787216e-17, 0.9414974631278811, -4.8523830236797095e-18, 0.36627252908604757, -9.938814562106524e-18, 0.9305076219123143,
  4.488760003328074e-18, 0.39516733024093426, -1.9613487871414228e-17, 0.9186091557949183, -4.0564150104514996e-17, 0.42367625720393803,
  -2.331800700068871e-17, 0.9058136834259364, 4.2864666490805214e-17, 0.4517714714916838, -8.234073942098903e-18, 0.8921336993669944,
  2.3160655211380166e-17, 0.479425538604203, -5.103969860556013e-18, 0.8775825618903728, -4.2623149864279997e-17, 0.5066114548142574,
  -3.269413423618168e-17, 0.8621744799348805, 4.4132427578105805e-18, 0.5333026735360201, 5.129318115032044e-17, 0.8459244992310679,
  1.549506647350329e-17, 0.5594731312473669, 1.575565514488728e-17, 0.8288484876093257, 1.1163935406617444e-17, 0.5850972729404622,
  -5.4883972461161805e-17, 0.8109631195052179, -3.091333486122179e-17, 0.6101500770757914, -1.479826990758988e-17, 0.7922858596771786,
  -2.9049779312834576e-17, 0.6346070800152693, -3.4568582392624965e-17, 0.7728349461524715, 4.231014921891023e-17, 0.6584443999105676,
  -3.7736386700306717e-17, 0.7526293724180665, -1.2970993013150526e-17, 0.6816387600233341, 4.410467313197903e-17, 0.7316888688738209,
  -1.0475824306512768e-17, 0.7041675114545337, -3.94095700584825e-17, 0.7100338835660797, 1.505272211891291e-17, 0.7260086552607126,
  -1.573621815339587e-17, 0.6876855622205048, 3.5430696752823923e-17,
]);

/** Each table sin and cos split as Veltkamp splits it, for exact products: [sin's upper half, lower, cos's upper, lower]. */
const SINCOS_SPLIT = new Float64Array(SINCOS.length);
for (let j = 0; j < SINCOS.length; j += 4) {
  for (const k of [0, 2]) {
    const v = SINCOS[j + k];
    const c = SPLITTER * v;
    const hi = c - (c - v);
    SINCOS_SPLIT[j + k] = hi;
    SINCOS_SPLIT[j + k + 1] = v - hi;
  }
}

/** atan(j/16), j = 0..16, each as its nearest double and then the rest. */
const ATAN = new Float64Array([
  0, 0, 0.06241880999595735, -1.5490756308295046e-18, 0.12435499454676144, -3.1253241424539383e-18, 0.18534794999569476,
  4.180692268843079e-18, 0.24497866312686414, 1.0698755618734451e-17, 0.3028848683749714, -1.1010827903001369e-17, 0.35877067027057225,
  -2.4623815582638635e-17, 0.4124104415973873, -1.587652227770689e-17, 0.4636476090008061, 2.2698777452961687e-17, 0.5123894603107377,
  -2.5462781472855804e-17, 0.5585993153435624, -5.4556305485916264e-18, 0.6022873461349642, 2.950430737228402e-17, 0.6435011087932844,
  1.5834785051444286e-17, 0.6823165548747481, 6.943223671560008e-18, 0.7188299996216245, -2.1478388444456983e-17, 0.7531512809621944,
  -2.4256934659182068e-17, 0.7853981633974483, 3.061616997868383e-17,
]);

/** Taylor's coefficients: sin t - t = t^3 (S3 + t^2 (S5 + t^2 S7)), cos t - 1 = t^2 (C2 + t^2 (C4 + t^2 (C6 + t^2 C8))). */
const S3 = -1 / 6;
const S5 = 1 / 120;
const S7 = -1 / 5040;
const C2 = -1 / 2;
const C4 = 1 / 24;
const C6 = -1 / 720;
const C8 = 1 / 40320;
/** atan u - u = u^3 (A3 + u^2 (A5 + ... + u^2 A13)), for |u| up to 1/32. */
const A3 = -1 / 3;
const A5 = 1 / 5;
const A7 = -1 / 7;
const A9 = 1 / 9;
const A11 = -1 / 11;
const A13 = 1 / 13;

/** The bits of a double, read and written by DataView: exact in every engine. */
const BITS = new DataView(new ArrayBuffer(8));

/** 2^n, -1074 <= n <= 1023, by its bits. */
function twoTo(n: number): number {
  if (n < -1022) return twoTo(n + 64) * twoTo(-64); // exact: the result is a power of two the doubles hold
  BITS.setUint32(0, (n + 1023) * 1048576);
  BITS.setUint32(4, 0);
  return BITS.getFloat64(0);
}

const TWO_M60 = twoTo(-60);
const TWO_500 = twoTo(500);
const TWO_M500 = twoTo(-500);
const TWO_450 = twoTo(450);
const TWO_M450 = twoTo(-450);
const TWO_M600 = twoTo(-600);
const TWO_600 = twoTo(600);
const TWO_900 = twoTo(900);
const TWO_M900 = twoTo(-900);
const TWO_M200 = twoTo(-200);
const TWO_200 = twoTo(200);
const TWO_M256 = twoTo(-256);

/** The constants and tables, for ownMath.test.ts to work out again and hold to the bit. */
export const CONSTANTS = {
  PIO2_PIECES: [PIO2_1, PIO2_2, PIO2_3, PIO2_4],
  TWO_OVER_PI,
  PI: [PI_HI, PI_LO],
  PIO2: [PIO2_HI, PIO2_LO],
  SINCOS,
  ATAN,
} as const;

// ---------------------------------------------------------------------------------------------------------------------------
// Reduction by pi/2

/** x reduced by pi/2, as RED[HI] + RED[LO]; returns k, which way round the quarter turns go (k & 3). x finite. */
function reduce(x: number): number {
  if (Math.abs(x) >= MEDIUM) return reduceFar(x);
  const k = Math.round(x * TWO_OVER_PI);
  // x - k (PIO2_1 + PIO2_2 + PIO2_3 + PIO2_4): k times each of the first three exact, the first difference too (Sterbenz)
  const a = x - k * PIO2_1;
  const b = -k * PIO2_2;
  let s = a + b;
  let v = s - a;
  let e = a - (s - v) + (b - v);
  const c = -k * PIO2_3;
  const s2 = s + c;
  v = s2 - s;
  e += s - (s2 - v) + (c - v);
  e -= k * PIO2_4;
  s = s2 + e;
  RED[HI] = s;
  RED[LO] = e - (s - s2);
  return k;
}

/** 2/pi times 2^TWO_OVER_PI_BITS, rounded down: worked out the first time an argument past a million comes. */
let twoOverPiScaled: bigint | null = null;
/** pi/2 times 2^128, rounded. */
let pio2Scaled = 0n;
const TWO_OVER_PI_BITS = 1200n;

/** atan(1/n) times 2^bits, by its series (n > 1). */
function atanInverseScaled(n: bigint, bits: bigint): bigint {
  let sum = 0n;
  let term = (1n << bits) / n;
  const n2 = n * n;
  for (let k = 1n, sign = 1n; term !== 0n; k += 2n, sign = -sign) {
    sum += (sign * term) / k;
    term /= n2;
  }
  return sum;
}

/** The bits of a double: [the integer m and the power e with |x| = m 2^e exactly], x finite and nonzero. */
function significandAndPower(x: number): [bigint, number] {
  BITS.setFloat64(0, Math.abs(x));
  const hi = BITS.getUint32(0);
  const lo = BITS.getUint32(4);
  const biased = hi >>> 20;
  const top = hi & 0xfffff;
  const m = (BigInt(biased === 0 ? top : top | 0x100000) << 32n) | BigInt(lo);
  return [m, biased === 0 ? -1074 : biased - 1075];
}

/** x reduced by pi/2 past a million: x times 2/pi worked out in BigInt to 128 bits past its point (Payne and Hanek). */
function reduceFar(x: number): number {
  if (twoOverPiScaled === null) {
    // pi by Machin's formula, to the bits 2/pi needs and some
    const bits = TWO_OVER_PI_BITS + 64n;
    const pi = 16n * atanInverseScaled(5n, bits) - 4n * atanInverseScaled(239n, bits);
    twoOverPiScaled = (1n << (2n * bits + 1n - 64n)) / pi;
    pio2Scaled = (pi + (1n << (bits - 128n))) >> (bits - 128n + 1n);
  }
  const [m, e] = significandAndPower(x);
  // x 2/pi = m twoOverPiScaled 2^(e - 1200): its whole number mod 4 and 128 bits of what follows the point
  const product = m * twoOverPiScaled;
  const point = TWO_OVER_PI_BITS - BigInt(e);
  let k = Number((product >> point) & 3n);
  let f = (product >> (point - 128n)) & ((1n << 128n) - 1n);
  if (f >= 1n << 127n) {
    f -= 1n << 128n;
    k += 1;
  }
  // the fraction times pi/2, both 2^128 scaled: the reduced argument times 2^256, as a double and the rest
  const r = f * pio2Scaled;
  const near = Number(r); // rounded to nearest, as the language has it; a whole number
  RED[HI] = near * TWO_M256;
  RED[LO] = Number(r - BigInt(near)) * TWO_M256;
  if (x < 0) {
    RED[HI] = -RED[HI];
    RED[LO] = -RED[LO];
    k = -k;
  }
  return k;
}

// ---------------------------------------------------------------------------------------------------------------------------
// sin and cos of a reduced argument, as DD[HI] + DD[LO]

/** sin(rh + rl), |rh| up to pi/4 and a little: DD[HI] + DD[LO]. */
function sinReduced(rh: number, rl: number): void {
  const neg = rh < 0;
  const a = neg ? -rh : rh;
  const al = neg ? -rl : rl;
  const j = Math.round(a * 32);
  const t = a - j / 32; // exact: within 1/64 of j/32 (Sterbenz)
  const t2 = t * t;
  const sm = t * t2 * (S3 + t2 * (S5 + t2 * S7));
  let s: number;
  let low: number;
  if (j === 0) {
    s = t;
    low = al + sm;
  } else {
    // sin(c + u) = sin c + cos c u + sin c (cos u - 1) + cos c (sin u - u), u = t + al, cos c u taken exactly
    const i = 4 * j;
    const cm = t2 * (C2 + t2 * (C4 + t2 * (C6 + t2 * C8))) - t * al;
    const sh = SINCOS[i];
    const ch = SINCOS[i + 2];
    const c = SPLITTER * t;
    const th = c - (c - t);
    const tl = t - th;
    const chh = SINCOS_SPLIT[i + 2];
    const chl = SINCOS_SPLIT[i + 3];
    const p = ch * t;
    const pe = chh * th - p + chh * tl + chl * th + chl * tl;
    s = sh + p;
    low = p - (s - sh) + pe + SINCOS[i + 1] + SINCOS[i + 3] * t + ch * (al + sm) + sh * cm;
  }
  const r = s + low;
  DD[LO] = low - (r - s);
  DD[HI] = r;
  if (neg) {
    DD[HI] = -DD[HI];
    DD[LO] = -DD[LO];
  }
}

/** cos(rh + rl), |rh| up to pi/4 and a little: DD[HI] + DD[LO]. */
function cosReduced(rh: number, rl: number): void {
  const neg = rh < 0;
  const a = neg ? -rh : rh;
  const al = neg ? -rl : rl;
  const j = Math.round(a * 32);
  const t = a - j / 32;
  const t2 = t * t;
  const cm = t2 * (C2 + t2 * (C4 + t2 * (C6 + t2 * C8))) - t * al;
  let s: number;
  let low: number;
  if (j === 0) {
    s = 1;
    low = cm;
  } else {
    // cos(c + u) = cos c - sin c u + cos c (cos u - 1) - sin c (sin u - u), sin c u taken exactly
    const i = 4 * j;
    const sm = t * t2 * (S3 + t2 * (S5 + t2 * S7));
    const sh = SINCOS[i];
    const ch = SINCOS[i + 2];
    const c = SPLITTER * t;
    const th = c - (c - t);
    const tl = t - th;
    const shh = SINCOS_SPLIT[i];
    const shl = SINCOS_SPLIT[i + 1];
    const p = sh * t;
    const pe = shh * th - p + shh * tl + shl * th + shl * tl;
    s = ch - p;
    low = ch - s - p - pe + SINCOS[i + 3] - SINCOS[i + 1] * t - sh * (al + sm) + ch * cm;
  }
  const r = s + low;
  DD[LO] = low - (r - s);
  DD[HI] = r;
}

// ---------------------------------------------------------------------------------------------------------------------------
// atan of a ratio, as DD[HI] + DD[LO]

/** atan(th + tl), 0 <= th <= 1 and a little: DD[HI] + DD[LO]. */
function atanReduced(th: number, tl: number): void {
  const j = Math.round(th * 16);
  let q: number;
  let ql: number;
  if (j === 0) {
    q = th;
    ql = tl;
  } else {
    // atan t = atan c + atan u, u = (t - c) / (1 + t c), c = j/16: u worked out to twice a double's precision
    const cj = j / 16;
    const nh = th - cj; // exact (Sterbenz)
    const p = th * cj;
    const c = SPLITTER * th;
    const hh = c - (c - th);
    const pe = hh * cj - p + (th - hh) * cj; // exact: cj has five bits at most
    const dh = 1 + p;
    const dl = 1 - dh + p + pe + tl * cj;
    q = nh / dh;
    twoProd(q, dh);
    ql = (nh - DD[HI] - DD[LO] + tl - q * dl) / dh;
  }
  const u2 = q * q;
  const corr = q * u2 * (A3 + u2 * (A5 + u2 * (A7 + u2 * (A9 + u2 * (A11 + u2 * A13))))) - ql * u2;
  const ah = ATAN[2 * j];
  const s = ah + q;
  const low = q - (s - ah) + ATAN[2 * j + 1] + ql + corr;
  const r = s + low;
  DD[LO] = low - (r - s);
  DD[HI] = r;
}

/** atan((nh + nl) / (dh + dl)), 0 <= n <= d (or a hair over), d positive and below 2^500: DD[HI] + DD[LO]. */
function atanRatio(nh: number, nl: number, dh: number, dl: number): void {
  const th = nh / dh;
  let tl = 0;
  if (nh > TWO_M900) {
    twoProd(th, dh);
    tl = (nh - DD[HI] - DD[LO] + nl - th * dl) / dh;
  }
  atanReduced(th, tl);
}

/** pi/2 - (DD[HI] + DD[LO]), as DD[HI] + DD[LO]. */
function fromQuarter(): void {
  const s = PIO2_HI - DD[HI];
  const low = PIO2_HI - s - DD[HI] + (PIO2_LO - DD[LO]);
  DD[HI] = s + low;
  DD[LO] = low - (DD[HI] - s);
}

/** pi - (DD[HI] + DD[LO]), as DD[HI] + DD[LO]. */
function fromHalf(): void {
  const s = PI_HI - DD[HI];
  const low = PI_HI - s - DD[HI] + (PI_LO - DD[LO]);
  DD[HI] = s + low;
  DD[LO] = low - (DD[HI] - s);
}

// ---------------------------------------------------------------------------------------------------------------------------
// The functions

/** The sine of x (radians), as Math.sin. */
export function sin(x: number): number {
  const a = Math.abs(x);
  if (a < 0.7853981633974483) {
    if (a < 3.725290298461914e-9) return x; // sin x = x to the last place, -0 kept
    sinReduced(x, 0);
    return DD[HI];
  }
  if (!(a < Infinity)) return NaN;
  const k = reduce(x) & 3;
  if (k & 1) cosReduced(RED[HI], RED[LO]);
  else sinReduced(RED[HI], RED[LO]);
  return k & 2 ? -DD[HI] : DD[HI];
}

/** The cosine of x (radians), as Math.cos. */
export function cos(x: number): number {
  const a = Math.abs(x);
  if (a < 0.7853981633974483) {
    cosReduced(a, 0);
    return DD[HI];
  }
  if (!(a < Infinity)) return NaN;
  const k = reduce(x) & 3;
  if (k & 1) sinReduced(RED[HI], RED[LO]);
  else cosReduced(RED[HI], RED[LO]);
  return (k + 1) & 2 ? -DD[HI] : DD[HI];
}

/** The tangent of x (radians), as Math.tan: sin over cos, each to twice a double's precision. */
export function tan(x: number): number {
  const a = Math.abs(x);
  if (a < 3.725290298461914e-9) return x;
  if (!(a < Infinity)) return NaN;
  let k = 0;
  if (a < 0.7853981633974483) {
    RED[HI] = x;
    RED[LO] = 0;
  } else {
    k = reduce(x) & 1;
  }
  sinReduced(RED[HI], RED[LO]);
  const sh = DD[HI];
  const sl = DD[LO];
  cosReduced(RED[HI], RED[LO]);
  const ch = DD[HI];
  const cl = DD[LO];
  // tan = sin/cos, or -cos/sin a quarter turn on
  const nh = k ? -ch : sh;
  const nl = k ? -cl : sl;
  const dh = k ? sh : ch;
  const dl = k ? sl : cl;
  const q = nh / dh;
  twoProd(q, dh);
  return q + (nh - DD[HI] - DD[LO] + nl - q * dl) / dh;
}

/** The angle of the point (x, y) from the x axis, in (-pi, pi], as Math.atan2(y, x). */
export function atan2(y: number, x: number): number {
  const ay = Math.abs(y);
  const ax = Math.abs(x);
  if (!(ay < Infinity && ax < Infinity && ay > 0 && ax > 0)) return atan2Special(y, x);
  const swap = ay > ax;
  let n = swap ? ax : ay;
  let d = swap ? ay : ax;
  if (!swap && x > 0) {
    const t = n / d;
    if (t < TWO_M60) return y < 0 ? -t : t; // atan t = t to the last place
  }
  // brought near 1, where the exact products below neither overflow nor underflow
  if (d > TWO_500) {
    n *= TWO_M600;
    d *= TWO_M600;
  } else if (d < TWO_M500) {
    n *= TWO_600;
    d *= TWO_600;
  }
  atanRatio(n, 0, d, 0);
  if (swap) fromQuarter();
  if (x < 0) fromHalf();
  return y < 0 ? -DD[HI] : DD[HI];
}

/** atan2 where either is zero, infinite or not a number, as the language has it. */
function atan2Special(y: number, x: number): number {
  if (y !== y || x !== x) return NaN;
  const pos = !(y < 0 || (y === 0 && 1 / y < 0));
  const sign = (v: number) => (pos ? v : -v);
  const xNeg = x < 0 || (x === 0 && 1 / x < 0);
  if (y === 0) return xNeg ? sign(PI_HI) : y;
  if (x === 0) return sign(PIO2_HI);
  if (y === Infinity || y === -Infinity) {
    if (x === Infinity) return sign(0.7853981633974483);
    if (x === -Infinity) return sign(2.356194490192345);
    return sign(PIO2_HI);
  }
  // x infinite, y finite and not zero
  return xNeg ? sign(PI_HI) : sign(0);
}

/** The arctangent of x, in [-pi/2, pi/2], as Math.atan. */
export function atan(x: number): number {
  const a = Math.abs(x);
  if (a < 3.725290298461914e-9) return x; // and -0
  if (!(a <= 1)) {
    if (a !== a) return NaN;
    if (a > 1.152921504606847e18) return x > 0 ? PIO2_HI : -PIO2_HI; // pi/2 - 1/x rounds to pi/2 past 2^60
    // pi/2 - atan(1/x), 1/x to twice a double's precision
    const th = 1 / a;
    twoProd(th, a);
    atanReduced(th, (1 - DD[HI] - DD[LO]) / a);
    fromQuarter();
  } else {
    atanReduced(a, 0);
  }
  return x < 0 ? -DD[HI] : DD[HI];
}

/** The square root of 1 - a^2, 0 <= a <= 1, to twice a double's precision (1 - a^2 taken exactly first): RED[HI] + RED[LO]. */
function rootOfOneLessSquare(a: number): void {
  twoProd(a, a);
  const p = DD[HI];
  const pe = DD[LO];
  const s = 1 - p;
  const v = s - 1;
  const e = 1 - (s - v) + (-p - v) - pe;
  const wh = s + e;
  const wl = e - (wh - s);
  if (wh <= 0) {
    RED[HI] = 0;
    RED[LO] = 0;
    return;
  }
  const rh = Math.sqrt(wh);
  twoProd(rh, rh);
  RED[HI] = rh;
  RED[LO] = (wh - DD[HI] - DD[LO] + wl) / (2 * rh);
}

/** The arcsine of x, in [-pi/2, pi/2], as Math.asin: atan2(x, sqrt(1 - x^2)), the root to twice a double's precision. */
export function asin(x: number): number {
  const a = Math.abs(x);
  if (a < 3.725290298461914e-9) return x;
  if (!(a <= 1)) return NaN;
  rootOfOneLessSquare(a);
  const rh = RED[HI];
  if (a <= rh) atanRatio(a, 0, rh, RED[LO]);
  else {
    atanRatio(rh, RED[LO], a, 0);
    fromQuarter();
  }
  return x < 0 ? -DD[HI] : DD[HI];
}

/** The arccosine of x, in [0, pi], as Math.acos: atan2(sqrt(1 - x^2), x), the root to twice a double's precision. */
export function acos(x: number): number {
  const a = Math.abs(x);
  if (!(a <= 1)) return NaN;
  rootOfOneLessSquare(a);
  const rh = RED[HI];
  if (rh <= a) atanRatio(rh, RED[LO], a, 0);
  else {
    atanRatio(a, 0, rh, RED[LO]);
    fromQuarter();
  }
  if (x < 0) fromHalf();
  return DD[HI];
}

/** sqrt(a^2 + b^2), a >= b >= 0, a in [2^-500, 2^500]: the sum of squares exact to twice a double's precision, one Newton step. */
function hypotOfTwo(a: number, b: number): number {
  let c = SPLITTER * a;
  const ah = c - (c - a);
  const al = a - ah;
  const p = a * a;
  const pe = ah * ah - p + 2 * ah * al + al * al;
  c = SPLITTER * b;
  const bh = c - (c - b);
  const bl = b - bh;
  const q = b * b;
  const qe = bh * bh - q + 2 * bh * bl + bl * bl;
  const s = p + q;
  const se = p - s + q + (pe + qe);
  const r = Math.sqrt(s);
  c = SPLITTER * r;
  const rh = c - (c - r);
  const rl = r - rh;
  const rr = r * r;
  const rre = rh * rh - rr + 2 * rh * rl + rl * rl;
  return r + (s - rr - rre + se) / (2 * r);
}

/** sqrt(a^2 + b^2 + c^2), as hypotOfTwo, a the largest. */
function hypotOfThree(a: number, b: number, c: number): number {
  let k = SPLITTER * a;
  let h = k - (k - a);
  let l = a - h;
  const p = a * a;
  let se = h * h - p + 2 * h * l + l * l;
  k = SPLITTER * b;
  h = k - (k - b);
  l = b - h;
  const q = b * b;
  se += h * h - q + 2 * h * l + l * l;
  k = SPLITTER * c;
  h = k - (k - c);
  l = c - h;
  const w = c * c;
  se += h * h - w + 2 * h * l + l * l;
  let s = p + q;
  let v = s - p;
  se += p - (s - v) + (q - v);
  const s2 = s + w;
  v = s2 - s;
  se += s - (s2 - v) + (w - v);
  s = s2;
  const r = Math.sqrt(s);
  k = SPLITTER * r;
  h = k - (k - r);
  l = r - h;
  const rr = r * r;
  const rre = h * h - rr + 2 * h * l + l * l;
  return r + (s - rr - rre + se) / (2 * r);
}

/** The length of (a, b) or of (a, b, c), as Math.hypot with two or three arguments. */
export function hypot(a: number, b: number, c?: number): number {
  if (c !== undefined) return hypotOf3(a, b, c);
  a = Math.abs(a);
  b = Math.abs(b);
  if (a < b) {
    const t = a;
    a = b;
    b = t;
  }
  if (!(a <= TWO_450 && a >= TWO_M450)) {
    if (a === Infinity || b === Infinity) return Infinity;
    if (a !== a || b !== b) return NaN;
    if (a === 0) return 0;
    if (a > TWO_450) return hypotOfTwo(a * TWO_M600, b * TWO_M600) * TWO_600;
    return hypotOfTwo(a * TWO_900, b * TWO_900) * TWO_M900;
  }
  return hypotOfTwo(a, b);
}

function hypotOf3(a: number, b: number, c: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  c = Math.abs(c);
  if (a === Infinity || b === Infinity || c === Infinity) return Infinity;
  if (a !== a || b !== b || c !== c) return NaN;
  // the largest first
  if (a < b) {
    const t = a;
    a = b;
    b = t;
  }
  if (a < c) {
    const t = a;
    a = c;
    c = t;
  }
  if (a === 0) return 0;
  if (a > TWO_450) return hypotOfThree(a * TWO_M600, b * TWO_M600, c * TWO_M600) * TWO_600;
  if (a < TWO_M450) return hypotOfThree(a * TWO_900, b * TWO_900, c * TWO_900) * TWO_M900;
  return hypotOfThree(a, b, c);
}

/** The length of a vector of any number of parts, as Math.hypot(...values). */
export function hypotOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  if (values.length === 1) return Math.abs(values[0]);
  if (values.length === 2) return hypot(values[0], values[1]);
  if (values.length === 3) return hypotOf3(values[0], values[1], values[2]);
  let most = 0;
  let nan = false;
  for (const v of values) {
    const a = Math.abs(v);
    if (a === Infinity) return Infinity;
    if (a !== a) nan = true;
    else if (a > most) most = a;
  }
  if (nan) return NaN;
  if (most === 0) return 0;
  const k = most > TWO_450 ? TWO_M600 : most < TWO_M450 ? TWO_900 : 1;
  // the squares summed to twice a double's precision, in the order given, then one Newton step from the root
  let s = 0;
  let se = 0;
  for (const v of values) {
    const a = Math.abs(v) * k;
    const c = SPLITTER * a;
    const h = c - (c - a);
    const l = a - h;
    const p = a * a;
    se += h * h - p + 2 * h * l + l * l;
    const s2 = s + p;
    const w = s2 - s;
    se += s - (s2 - w) + (p - w);
    s = s2;
  }
  const r = Math.sqrt(s);
  const c = SPLITTER * r;
  const h = c - (c - r);
  const l = r - h;
  const rr = r * r;
  return (r + (s - rr - (h * h - rr + 2 * h * l + l * l) + se) / (2 * r)) / k;
}

/** The cube root of x, as Math.cbrt: Newton's steps from a first guess, the last to twice a double's precision. */
export function cbrt(x: number): number {
  if (x === 0 || !(Math.abs(x) < Infinity)) return x;
  const neg = x < 0;
  let a = neg ? -x : x;
  // a = f 2^(3q), f in [1, 8): by its power of two
  let scale = 1;
  if (a < TWO_M450) {
    a *= TWO_600;
    scale = TWO_M200;
  } else if (a > TWO_450) {
    a *= TWO_M600;
    scale = TWO_200;
  }
  BITS.setFloat64(0, a);
  const e = (BITS.getUint32(0) >>> 20) - 1023;
  const q = Math.floor(e / 3);
  const f = a * twoTo(-3 * q); // exact
  // first guess good to a few per cent on [1, 8), then Newton: y <- y - (y^3 - f) / (3 y^2)
  let y = 1 + f * (0.3333 - f * 0.0185);
  for (let i = 0; i < 6; i++) y -= (y * y * y - f) / (3 * y * y);
  // the cube to twice a double's precision, and one more step from it
  twoProd(y, y);
  const sh = DD[HI];
  const sl = DD[LO];
  twoProd(sh, y);
  const cubeLow = DD[LO] + sl * y;
  y += (f - DD[HI] - cubeLow) / (3 * y * y);
  const r = y * twoTo(q) * scale;
  return neg ? -r : r;
}

// ---------------------------------------------------------------------------------------------------------------------------
// pow, in BigInt

/** The bits pow works to past the point. */
const POW_BITS = 160n;
const POW_ONE = 1n << POW_BITS;
/** ln 2 times 2^POW_BITS, worked out the first time pow is asked. */
let ln2Scaled = 0n;

/** ln(f) times 2^POW_BITS for f = F 2^-POW_BITS in [1/sqrt 2, sqrt 2]: 2 atanh((f - 1)/(f + 1)) by its series. */
function lnNearOne(F: bigint): bigint {
  const s = ((F - POW_ONE) << POW_BITS) / (F + POW_ONE);
  const s2 = (s * s) >> POW_BITS;
  let sum = 0n;
  let term = s;
  for (let k = 1n; term !== 0n; k += 2n) {
    sum += term / k;
    term = (term * s2) / POW_ONE; // (toward zero, so that a falling term reaches it from below as from above)
  }
  return 2n * sum;
}

/** x^y, as Math.pow: y ln x worked out in BigInt to 160 bits past the point, and e to that, then rounded once. */
export function pow(x: number, y: number): number {
  if (y !== y) return NaN;
  if (y === 0) return 1;
  if (x !== x) return NaN;
  const ay = Math.abs(y);
  if (ay === Infinity) {
    const ax = Math.abs(x);
    if (ax === 1) return NaN;
    return ax > 1 === y > 0 ? Infinity : 0;
  }
  const yInteger = Math.floor(ay) === ay;
  const yOdd = yInteger && ay < 9007199254740992 && ay % 2 === 1;
  const negX = x < 0 || (x === 0 && 1 / x < 0);
  if (x === 0 || x === Infinity || x === -Infinity) {
    const r = (x === 0) === y < 0 ? Infinity : 0;
    return negX && yOdd ? -r : r;
  }
  if (x < 0 && !yInteger) return NaN;
  const r = powPositive(Math.abs(x), y);
  return x < 0 && yOdd ? -r : r;
}

/** a / b rounded down, b positive. */
const floorDiv = (a: bigint, b: bigint): bigint => {
  const q = a / b;
  return a < 0n && q * b !== a ? q - 1n : q;
};

/** a^y for a finite and positive, y finite and not zero. */
function powPositive(a: number, y: number): number {
  if (a === 1) return 1;
  if (ln2Scaled === 0n) ln2Scaled = lnNearOne(2n * POW_ONE); // 2 atanh(1/3) = ln 2
  // a = f 2^power, f within a factor sqrt 2 of 1
  const [m, e] = significandAndPower(a);
  const width = m.toString(2).length;
  let F = m << (POW_BITS - BigInt(width - 1)); // f in [1, 2)
  let power = BigInt(e + width - 1);
  if (F * F > 2n * POW_ONE * POW_ONE) {
    F >>= 1n;
    power += 1n;
  }
  const lnA = lnNearOne(F) + power * ln2Scaled;
  // z = y ln a, y = my 2^ey exactly
  const [my, ey] = significandAndPower(y);
  let z = lnA * my;
  z = ey >= 0 ? z << BigInt(ey) : z >> BigInt(-ey);
  if (y < 0) z = -z;
  // past these the result is infinite or zero however it rounds: e^710 > 2^1024, e^-746 < 2^-1076
  if (z > 710n * POW_ONE) return Infinity;
  if (z < -746n * POW_ONE) return 0;
  // e^z = 2^k e^r, |r| <= ln 2 / 2, e^r by its series
  const k = floorDiv(z + ln2Scaled / 2n, ln2Scaled);
  const r = z - k * ln2Scaled;
  let sum = 0n;
  let term = POW_ONE;
  for (let i = 1n; term !== 0n; i++) {
    sum += term;
    term = (term * r) / (POW_ONE * i);
  }
  return scaledToDouble(sum, Number(k) - Number(POW_BITS));
}

/** v 2^p rounded to the nearest double (ties to even), v positive. */
function scaledToDouble(v: bigint, p: number): number {
  const width = v.toString(2).length;
  // the place of the last bit kept: 53 bits, fewer below the smallest normal
  let last = width - 53 + p;
  if (last < -1074) last = -1074;
  if (last > 971) return Infinity;
  const drop = BigInt(last - p);
  let kept: bigint;
  if (drop > 0n) {
    kept = v >> drop;
    const rest = v - (kept << drop);
    const half = 1n << (drop - 1n);
    if (rest > half || (rest === half && (kept & 1n) === 1n)) kept += 1n;
  } else {
    kept = v << -drop;
  }
  // kept below 2^54 and 2^last a double: their product is the double itself, or infinite past the largest
  return Number(kept) * twoTo(last);
}

// ---------------------------------------------------------------------------------------------------------------------------
// Exact arithmetic, for clarity at the places that would write **

/** x times itself, rounded as every engine rounds a product (where the language leaves x ** 2 to each engine). */
export const sq = (x: number): number => x * x;

/** x to a whole power n (n >= 0), by squaring: the same steps, so the same bits, everywhere; exact where the result is a whole number below 2^53. */
export function powInt(x: number, n: number): number {
  let r = 1;
  let b = x;
  for (let k = n; k > 0; k = Math.floor(k / 2)) {
    if (k % 2 === 1) r *= b;
    b *= b;
  }
  return r;
}
