/**
 * Which atoms a metal is bonded to where it stands (./metalBonds): known
 * compounds, each put together here from its bond lengths and angles, and
 * the atoms bound in it as its formula has them. `near` says what lies
 * within reach of the metal besides, which distance alone would bond.
 */
import { describe, expect, it } from "vitest";
import { bondedPairs, bondRadii, bondsByDistance, pairsInReach } from "../../utils/structureParsers";
import { leftOpen } from "./metalBonds";
import { metal } from "./perception/elements";

type V = readonly [number, number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const minus = (a: V, b: V): V => add(a, b, -1);
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => add([0, 0, 0], a, 1 / Math.hypot(...a));
const rad = (deg: number) => (deg * Math.PI) / 180;
/** A direction square to another. */
const square = (d: V): V => unit(cross(d, Math.abs(d[2]) < 0.9 * Math.hypot(...d) ? [0, 0, 1] : [1, 0, 0]));

const [X, Y, Z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const satisfies readonly V[];
const neg = (a: V): V => [-a[0], -a[1], -a[2]];
const SIX = [X, neg(X), Y, neg(Y), Z, neg(Z)];
const FOUR = ([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as V[]).map(unit);
const FLAT = [X, Y, neg(X), neg(Y)];
/** The corners of a cube. */
const EIGHT = [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => unit([x, y, z]))));

/** A molecule as it is put together, its first metal at the origin; each atom with the name the answer is given by. */
class Made {
  readonly atoms: { el: string; name: string; at: V }[] = [];
  constructor(...metals: [string, V?][]) {
    for (const [el, at] of metals) this.put(el, at ?? [0, 0, 0]);
  }
  put(el: string, at: V, name = el): V {
    this.atoms.push({ el, name, at });
    return at;
  }
  /** An atom at a distance from `a`, at an angle to `b`, turned from `c` about a-b, in degrees. */
  on(el: string, a: V, d: number, b: V, angle: number, c: V, turn: number, name = el): V {
    const u = unit(minus(b, a));
    const n = unit(cross(minus(c, b), u));
    const w = cross(u, n);
    const [t, f] = [rad(angle), rad(turn)];
    return this.put(el, add(add(add(a, u, d * Math.cos(t)), w, d * Math.sin(t) * Math.cos(f)), n, d * Math.sin(t) * Math.sin(f)), name);
  }
  /** Three atoms round `a` away from `b`: a methyl's hydrogens, a phosphine's carbons. */
  three(el: string, a: V, d: number, b: V, angle = 109.5, name = el, phase = 60): V[] {
    const c = add(b, square(minus(b, a)));
    return [0, 120, 240].map((k) => this.on(el, a, d, b, angle, c, phase + k, name));
  }
  methyl(dir: V, d: number, name = "C"): this {
    this.three("H", this.put("C", add([0, 0, 0], dir, d), name), 1.09, [0, 0, 0]);
    return this;
  }
  carbonyl(dir: V, d: number, m: V = [0, 0, 0]): this {
    this.put("C", add(m, dir, d));
    this.put("O", add(m, dir, d + 1.145), "Ofar");
    return this;
  }
  lone(el: string, dir: V, d: number, name = el): this {
    this.put(el, add([0, 0, 0], dir, d), name);
    return this;
  }
  water(dir: V, d: number): this {
    const o = this.put("O", add([0, 0, 0], dir, d));
    const s = square(dir);
    for (const k of [1, -1]) this.put("H", add(add(o, dir, 0.586), s, 0.757 * k), "Hwater");
    return this;
  }
  phosphine(dir: V, d: number): this {
    const p = this.put("P", add([0, 0, 0], dir, d));
    for (const c of this.three("C", p, 1.83, [0, 0, 0], 115, "Cmethyl")) this.three("H", c, 1.09, p);
    return this;
  }
  /** A ring bound by its face, its centre `h` along `dir`, its atoms `r` from it, each with a hydrogen but a nitrogen's. */
  ring(els: string, dir: V, h: number, r: number, m: V = [0, 0, 0]): this {
    const s = square(dir);
    const t = cross(dir, s);
    [...els].forEach((el, k) => {
      const f = (2 * Math.PI * k) / els.length;
      const out = add(add([0, 0, 0], s, Math.cos(f)), t, Math.sin(f));
      const c = add(m, dir, h);
      this.put(el, add(c, out, r));
      if (el === "C") this.put("H", add(c, out, r + 1.08), "Hring");
    });
    return this;
  }
  /**
   * A chelate of one atom's bite: `x` twice, each `d` from the metal and `r`
   * from the middle atom `e`, at which they make `angle`; behind it what it
   * also holds, `tail`, one straight behind or two aslant.
   */
  bite(x: string, e: string, dir: V, d: number, r: number, angle: number, tail: [string, number][] = [], name = `${e}middle`): V {
    const s = square(dir);
    const half = r * Math.sin(rad(angle / 2));
    const along = Math.sqrt(d * d - half * half);
    for (const k of [1, -1]) this.put(x, add(add([0, 0, 0], dir, along), s, k * half));
    const mid = this.put(e, add([0, 0, 0], dir, along + r * Math.cos(rad(angle / 2))), name);
    const t = cross(dir, s);
    tail.forEach(([el, l], k) => {
      const lean = tail.length === 1 ? 0 : k ? -54.75 : 54.75;
      this.put(el, add(add(mid, dir, l * Math.cos(rad(lean))), t, l * Math.sin(rad(lean))), `${el}tail`);
    });
    return mid;
  }
  /** A flat ligand, its atoms given in its own plane, the metal over `x`, `y` of it at `h`. */
  flat(x: number, y: number, h: number, ...atoms: [string, number, number, string?][]): this {
    for (const [el, ax, ay, name] of atoms) this.put(el, [ax - x, ay - y, -h], name);
    return this;
  }
  /** A group bound by one atom `x` of it: x - e, bent `angle` at x, and what e also holds, in one plane with the metal or turned out of it. */
  by(x: string, e: string, dir: V, d: number, r: number, angle: number, rest: [string, number][], name = `${e}behind`, turned = 0): V {
    const at = this.put(x, add([0, 0, 0], dir, d));
    const side = add(at, square(dir));
    const mid = this.on(e, at, r, [0, 0, 0], angle, add([0, 0, 0], square(dir)), 180, name);
    rest.forEach(([el, l], k) => this.on(el, mid, l, at, 120, side, turned + (k ? 180 : 0), `${el}rest`));
    return mid;
  }
}

const xyzOf = (m: Made) => m.atoms.flatMap((a) => [...a.at]);
const elsOf = (m: Made) => m.atoms.map((a) => a.el);
/** What is bonded to atom `i`, by name, counted: "C 10". */
function boundTo(m: Made, i: number, pairs: number[]): string {
  const n = new Map<string, number>();
  for (let k = 0; k < pairs.length; k += 2) {
    const [a, b] = [pairs[k], pairs[k + 1]];
    if (a !== i && b !== i) continue;
    const name = m.atoms[a === i ? b : a].name;
    n.set(name, (n.get(name) ?? 0) + 1);
  }
  return [...n].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, k]) => `${name} ${k}`).join(", ");
}

const make = (m: Made, f: (m: Made) => void): Made => (f(m), m);
const BENT = (deg: number): V[] => [1, -1].map((k) => [Math.sin(rad(deg / 2)) * k, 0, Math.cos(rad(deg / 2))] as V);
/** Four hydrogens round a boron, `n` of them towards the metal. */
const borohydride = (m: Made, dir: V, d: number, n: 2 | 3) => {
  const b = m.put("B", add([0, 0, 0], dir, d), "B");
  const s = square(dir);
  const t = cross(dir, s);
  if (n === 3) {
    m.put("H", add(b, dir, 1.18), "Hfar");
    for (const k of [0, 120, 240]) m.put("H", add(add(add(b, dir, -1.25 * Math.cos(rad(68))), s, 1.25 * Math.sin(rad(68)) * Math.cos(rad(k))), t, 1.25 * Math.sin(rad(68)) * Math.sin(rad(k))));
  } else for (const k of [1, -1]) {
    m.put("H", add(add(b, dir, -1.28 * Math.cos(rad(56))), s, k * 1.28 * Math.sin(rad(56))));
    m.put("H", add(add(b, dir, 1.19 * Math.cos(rad(60))), t, k * 1.19 * Math.sin(rad(60))), "Hfar");
  }
};
/** An ethyl whose far carbon and one of its hydrogens come near the metal: M-C-C bent to `angle`. */
const agosticEthyl = (m: Made, dir: V, d: number, angle: number, ch = 1.13) => {
  const c = m.put("C", add([0, 0, 0], dir, d));
  const side = square(dir);
  const far = m.on("C", c, 1.5, [0, 0, 0], angle, side, 180, "Cfar");
  m.on("H", c, 1.09, [0, 0, 0], 115, far, 118, "Hnear");
  m.on("H", c, 1.09, [0, 0, 0], 115, far, -118, "Hnear");
  // (the hydrogen towards the metal, its bond a little long)
  m.on("H", far, ch, c, 113, [0, 0, 0], 0, "Hagostic");
  m.on("H", far, 1.09, c, 111, [0, 0, 0], 121, "Hfar");
  m.on("H", far, 1.09, c, 111, [0, 0, 0], -121, "Hfar");
};
/** A four-membered ring of the metal and three carbons, flat: M-C `d`, C-C `r`, C-C-C `angle`. */
const fourRing = (m: Made, dir: V, d: number, r: number, angle: number, hydrogens: boolean) => {
  const mid = m.bite("C", "C", dir, d, r, angle, [], "Cacross");
  if (!hydrogens) return;
  const t = cross(dir, square(dir));
  for (const k of [1, -1]) {
    m.put("H", add(add(mid, dir, 0.62), t, 0.89 * k), "Hacross");
    for (const { at, name } of [...m.atoms]) if (name === "C" && Math.abs(Math.hypot(...at) - d) < 1e-9) m.put("H", add(add(at, unit(minus(at, mid)), 0.5), t, 0.97 * k), "Hring");
  }
};

/** Name, the molecule, which atom is asked of, what binds it, and what else lies within reach. */
type Known = [string, Made, string, string?, number?];
const KNOWN: Known[] = [
  // carbon by its face
  ["ferrocene: ten carbons", make(new Made(["Fe"]), (m) => m.ring("CCCCC", Z, 1.66, 1.21).ring("CCCCC", neg(Z), 1.66, 1.21)), "C 10"],
  ["dibenzenechromium: twelve", make(new Made(["Cr"]), (m) => m.ring("CCCCCC", Z, 1.61, 1.42).ring("CCCCCC", neg(Z), 1.61, 1.42)), "C 12"],
  ["uranocene: sixteen", make(new Made(["U"]), (m) => m.ring("CCCCCCCC", Z, 1.92, 1.83).ring("CCCCCCCC", neg(Z), 1.92, 1.83)), "C 16"],
  ["(C8H8)Ti(C5H5), the widest ring nearest: thirteen", make(new Made(["Ti"]), (m) => m.ring("CCCCCCCC", Z, 1.46, 1.83).ring("CCCCC", neg(Z), 2.03, 1.21)), "C 13"],
  ["lanthanum's Cp, its carbons at 2.80: five, and its O", make(new Made(["La"]), (m) => m.ring("CCCCC", Z, 2.53, 1.21).lone("O", neg(Z), 2.55)), "C 5, O 1"],
  ["the same C8H8 set askew, its farthest carbon farther off than those beside it: eight", make(new Made(["Ti"]), (m) =>
    m.flat(0.15, 0, 1.46, ...[0, 1, 2, 3, 4, 5, 6, 7].map((k): [string, number, number] => ["C", 1.83 * Math.cos(rad(45 * k)), 1.83 * Math.sin(rad(45 * k))]))), "C 8"],
  ["azaferrocene: the pyrrolyl's N and its four carbons", make(new Made(["Fe"]), (m) => m.ring("NCCCC", Z, 1.66, 1.19).ring("CCCCC", neg(Z), 1.66, 1.21)), "C 9, N 1"],
  ["lanthanum's pyrrolyl by its face, at 2.86", make(new Made(["La"]), (m) => m.ring("NCCCC", Z, 2.6, 1.19)), "C 4, N 1"],
  ["a triazine by its face, each carbon between two N", make(new Made(["La"]), (m) => m.ring("NCNCNC", Z, 2.55, 1.34)), "C 3, N 3"],
  ["Zeise's anion: three Cl and both carbons of ethene", make(new Made(["Pt"]), (m) => {
    for (const d of [X, Y, neg(Y)]) m.lone("Cl", d, 2.32);
    for (const k of [1, -1]) {
      const c = m.put("C", [-2.02, 0, 0.6875 * k]);
      for (const y of [1, -1]) m.put("H", add(c, [-0.2, 0.91 * y, 0.55 * k]), "Hethene");
    }
  }), "C 2, Cl 3"],
  ["allylpalladium chloride: all three carbons", make(new Made(["Pd"]), (m) => {
    m.lone("Cl", [-0.72, 0.7, 0], 2.41).lone("Cl", [-0.72, -0.7, 0], 2.41);
    const mid = m.put("C", [1.95, 0, 0.72]);
    m.put("H", add(mid, [0.55, 0, 0.93]), "Hallyl");
    for (const k of [1, -1]) m.put("C", [1.72, 1.2 * k, 0.05]);
  }), "C 3, Cl 2"],
  ["a zirconium allyl, its middle carbon farther off than its ends: three", make(new Made(["Zr"]), (m) => m.flat(0, -1.53, 1.977, ["C", 1.206, -0.7], ["C", 0, 0], ["C", -1.206, -0.7])), "C 3"],
  ["a zirconium 1-azaallyl, its middle carbon the farthest off: its N and two carbons", make(new Made(["Zr"]), (m) => m.flat(0.3315, -2.174, 1.31, ["N", 1.195, -0.69], ["C", 0, 0], ["C", -1.195, -0.69])), "C 2, N 1"],
  ["thioacrolein's Fe(CO)3, the carbon by its S farther off than the next: its S and three carbons, and three", make(new Made(["Fe"]), (m) => {
    m.flat(0.085, -1.436, 1.502, ["S", -1.545, -0.822], ["C", 0, 0], ["C", 1.245, -0.662], ["C", 1.344, -2.078]);
    for (const k of [0, 120, 240]) m.carbonyl(unit([Math.cos(rad(k)), Math.sin(rad(k)), 0.6]), 1.8);
  }), "C 6, S 1"],
  ["the same with a chlorine on its middle carbon", make(new Made(["Zr"]), (m) => m.flat(0, -1.53, 1.977, ["C", 1.206, -0.7], ["C", 0, 0], ["C", -1.206, -0.7], ["Cl", 0, 1.74, "Clfar"])), "C 3"],
  ["an enone's Fe(CO)3: its O and three carbons, and three", make(new Made(["Fe"]), (m) => {
    m.flat(0.68, 1.15, 1.58, ["O", -0.586, 1.149], ["C", 0, 0], ["C", 1.43, 0], ["C", 2.097, 1.254], ["C", -0.69, -1.33, "Cmethyl"], ["H", 1.97, -0.94, "Hfar"], ["H", 3.18, 1.27, "Hfar"], ["H", 1.55, 2.19, "Hfar"]);
    for (const k of [0, 120, 240]) m.carbonyl(unit([Math.cos(rad(k)), Math.sin(rad(k)), 0.6]), 1.8);
  }), "C 6, O 1"],
  ["a zirconocene's propargyl, its middle carbon farther off than one of its neighbours: three", make(new Made(["Zr"]), (m) => {
    const c = m.put("C", [2.438, 0, 0]);
    m.on("C", c, 1.26, [0, 0, 0], 71.4, Y, 0);
    m.on("C", c, 1.34, [0, 0, 0], 84.1, Y, 180);
  }), "C 3"],
  ["trimethylenemethane's Fe(CO)3: four carbons and three", make(new Made(["Fe"]), (m) => {
    m.put("C", [0, 0, 1.94]);
    for (const k of [0, 120, 240]) {
      m.put("C", [1.4 * Math.cos(rad(k)), 1.4 * Math.sin(rad(k)), 1.62]);
      m.carbonyl(unit([Math.cos(rad(k + 60)), Math.sin(rad(k + 60)), -0.75]), 1.8);
    }
  }), "C 7"],
  // carbon by itself
  ["Ni(CO)4: four carbons, no O", make(new Made(["Ni"]), (m) => FOUR.forEach((d) => m.carbonyl(d, 1.838))), "C 4"],
  ["Cr(CO)6: six", make(new Made(["Cr"]), (m) => SIX.forEach((d) => m.carbonyl(d, 1.915))), "C 6"],
  ["Fe2(CO)9: three bridging, three terminal, and the other iron", make(new Made(["Fe"], ["Fe", [0, 0, 2.523]]), (m) => {
    for (const k of [0, 120, 240]) {
      const out: V = [Math.cos(rad(k)), Math.sin(rad(k)), 0];
      m.put("C", add([0, 0, 1.2615], out, 1.573));
      m.put("O", add([0, 0, 1.2615], out, 1.573 + 1.176), "Ofar");
      const side: V = [Math.cos(rad(k + 60)), Math.sin(rad(k + 60)), 0];
      m.carbonyl(unit(add(side, Z, -0.7)), 1.838).carbonyl(unit(add(side, Z, 0.7)), 1.838, [0, 0, 2.523]);
    }
  }), "C 6, Fe 1"],
  ["Cp2ZrMe2: ten and two, none of their hydrogens", make(new Made(["Zr"]), (m) => {
    BENT(132).forEach((d) => m.ring("CCCCC", d, 2.23, 1.21));
    BENT(96).forEach(([a, , c]) => m.methyl([0, a, -c], 2.28));
  }), "C 12"],
  ["a ruthenium carbene, RuCl2(PMe3)2(=CHPh)", make(new Made(["Ru"]), (m) => {
    m.phosphine(X, 2.41).phosphine(neg(X), 2.41).lone("Cl", Y, 2.39).lone("Cl", neg(Y), 2.39);
    const c = m.put("C", [0, 0, 1.84]);
    m.on("H", c, 1.09, [0, 0, 0], 118, X, 0, "Hcarbene");
    m.on("C", c, 1.46, [0, 0, 0], 127, X, 180, "Cphenyl");
  }), "C 1, Cl 2, P 2"],
  ["an N-heterocyclic carbene's gold, its carbon between two N", make(new Made(["Au"]), (m) => {
    m.lone("Cl", neg(X), 2.29);
    const c = m.put("C", [1.98, 0, 0]);
    for (const k of [1, -1]) m.on("N", c, 1.35, [0, 0, 0], 127.5, Y, k === 1 ? 0 : 180, "Nbeside");
  }), "C 1, Cl 1"],
  ["the same carbene's potassium, 3.0 Å off: its carbon", make(new Made(["K"]), (m) => {
    const c = m.put("C", [3.0, 0, 0]);
    for (const k of [0, 180]) m.on("N", c, 1.36, [0, 0, 0], 128, Y, k, "Nring");
  }), "C 1"],
  ["a palladacycle, benzylamine's: its aryl carbon and its N", make(new Made(["Pd"]), (m) => {
    m.lone("Cl", neg(X), 2.4).lone("Cl", neg(Y), 2.32);
    m.put("C", [1.98, 0, 0]);
    m.put("N", [0.29, 2.06, 0]);
    m.put("C", [2.527, 1.289, 0], "Caryl");
    m.put("C", [2.78, -1.15, 0], "Caryl");
    m.put("C", [1.7, 2.54, 0.2], "Cbenzyl");
    m.put("C", [-0.3, 2.62, 1.25], "Cmethyl");
    m.put("C", [-0.4, 2.6, -1.2], "Cmethyl");
  }), "C 1, Cl 2, N 1"],
  ["methylmagnesium bromide in ether: C, Br and two O", make(new Made(["Mg"]), (m) => {
    m.methyl(FOUR[0], 2.09).lone("Br", FOUR[1], 2.44);
    for (const d of [FOUR[2], FOUR[3]]) {
      const o = m.put("O", add([0, 0, 0], d, 2.03));
      for (const t of [90, -90]) m.three("H", m.on("C", o, 1.44, [0, 0, 0], 122, X, t, "Cether"), 1.09, o);
    }
  }), "Br 1, C 1, O 2"],
  ["dimethylzinc: two", make(new Made(["Zn"]), (m) => m.methyl(X, 1.93).methyl(neg(X), 1.93)), "C 2"],
  ["methyllithium's tetramer: three carbons and three lithiums each", make(new Made(), (m) => {
    // (Li-Li 2.68 and Li-C 2.31: two tetrahedra, one in the other)
    const [li, c] = [2.68 * Math.sqrt(3 / 8), 2.26];
    FOUR.forEach((d) => m.put("Li", add([0, 0, 0], d, li)));
    FOUR.forEach((d) => m.three("H", m.put("C", add([0, 0, 0], d, -c)), 1.1, [0, 0, 0], 111, "Hmethyl"));
  }), "C 3, Li 3"],
  ["Al2Me6: two bridging, two terminal, and the other aluminium", make(new Made(["Al"], ["Al", [2.606, 0, 0]]), (m) => {
    for (const k of [1, -1]) {
      const c = m.put("C", [1.303, 0, 1.698 * k]);
      m.three("H", c, 1.09, [1.303, 0, 0], 111, "Hbridging", 90);
      for (const [at, s] of [[0, -1], [2.606, 1]] as const) m.three("H", m.put("C", [at + s * 1.05, 1.655 * k, 0]), 1.09, [at, 0, 0]);
    }
  }), "Al 1, C 4"],
  ["a methyl held between zirconium and boron", make(new Made(["Zr"]), (m) => {
    BENT(132).forEach((d) => m.ring("CCCCC", d, 2.21, 1.21));
    const c = m.put("C", [0, 0, -2.55], "C");
    m.put("B", [0, 0, -4.22], "Bbehind");
    for (const k of [0, 120, 240]) m.put("H", add(c, [1.07 * Math.cos(rad(k)), 1.07 * Math.sin(rad(k)), 0.1]), "Hbetween");
  }), "C 11"],
  ["methylcobalamin: four N, the methyl and the base's N", make(new Made(["Co"]), (m) => {
    FLAT.forEach((d) => m.by("N", "C", d, 1.9, 1.38, 125, [["C", 1.44], ["C", 1.39]]));
    m.methyl(Z, 1.98);
    m.by("N", "C", neg(Z), 2.16, 1.36, 124, [["N", 1.33], ["H", 1.08]]);
  }), "C 1, N 5"],
  // eta-2, by a carbon and an O at once
  ["a zirconium acyl, eta-2: its C and its O", make(new Made(["Zr"]), (m) => {
    BENT(130).forEach((d) => m.ring("CCCCC", d, 2.23, 1.21));
    // (Zr-C 2.197, Zr-O 2.290, C-O 1.211)
    const c = m.put("C", [0, 0.45, -2.15]);
    m.put("O", [0, -0.75, -2.17]);
    m.put("C", add(c, [0, 1.12, -0.98]), "Cmethyl");
  }), "C 11, O 1"],
  ["carbon dioxide on nickel, eta-2: C and one O", make(new Made(["Ni"]), (m) => {
    m.phosphine([-0.6, 0.8, 0], 2.2).phosphine([-0.6, -0.8, 0], 2.15);
    const c = m.put("C", [1.8, -0.38, 0]);
    m.put("O", [1.86, 0.84, 0]);
    m.put("O", add(c, [0.72, -0.92, 0]), "Ofar");
  }), "C 1, O 1, P 2"],
  ["formaldehyde on titanium, eta-2: C and O", make(new Made(["Ti"]), (m) => {
    BENT(136).forEach((d) => m.ring("CCCCC", d, 2.1, 1.21));
    const c = m.put("C", [0, 0.72, -2.08]);
    m.put("O", [0, -0.69, -1.8]);
    for (const k of [1, -1]) m.put("H", add(c, [0.92 * k, 0.3, -0.5]), "Hformaldehyde");
  }), "C 11, O 1"],
  // hydrogen
  // (radii 1.33 and 0.75: 2.35 is 1.13 of them together. Its hydrogen and two sulfurs round the side away from the lithium, a sulfur of the
  //  next molecule on it)
  ["lithiated bis(methylthio)methane, its carbon 2.35 from the lithium", make(new Made(["Li"]), (m) => {
    const c = m.put("C", [2.35, 0, 0]);
    m.on("H", c, 1.09, [0, 0, 0], 107, Y, 0);
    for (const turn of [120, -120]) m.on("C", m.on("S", c, 1.79, [0, 0, 0], 108, Y, turn, "Sfar"), 1.8, c, 100, [0, 0, 0], 180, "Cfar");
    m.lone("S", neg(X), 2.5);
  }), "C 1, S 1"],
  ["a lithium over the flat carbon of a dithioester, 2.35 from it: not bonded to it", make(new Made(["Li"]), (m) => {
    const c = m.put("C", [2.35, 0, 0], "Cfar");
    for (const turn of [0, 120]) m.on("S", c, 1.7, [0, 0, 0], 95, Y, turn, "Sfar");
    m.three("H", m.on("C", c, 1.5, [0, 0, 0], 95, Y, -120, "Cfar"), 1.09, c, 109.5, "Hfar");
    m.lone("S", neg(X), 2.5);
  }), "S 1", "Cfar 1, S 1"],
  ["a lithium on a CH2 beside such a carbon, on the side its groups are: the CH2 alone", make(new Made(["Li"]), (m) => {
    const c = m.put("C", [2.35, 0, 0], "Cfar");
    for (const turn of [120, -120]) m.on("S", c, 1.7, [0, 0, 0], 88, Y, turn, "Sfar");
    const ch2 = m.on("C", c, 1.5, [0, 0, 0], 60, Y, 0);
    for (const turn of [60, -60]) m.on("H", ch2, 1.09, c, 109.5, [0, 0, 0], 180 + turn, "Hfar");
  }), "C 1", "C 1, Cfar 1"],
  ["a carbon with a methyl and two sulfurs, 2.35 from a lithium, in a file with no hydrogens: it may have its own there", make(new Made(["Li"]), (m) => {
    const c = m.put("C", [2.35, 0, 0], "Cfar");
    m.on("C", c, 1.53, [0, 0, 0], 108, Y, 0, "Cfar");
    for (const turn of [120, -120]) m.on("S", c, 1.8, [0, 0, 0], 108, Y, turn, "Sfar");
    m.lone("S", neg(X), 2.5);
  }), "S 1", "Cfar 1, S 1"],
  ["methyl dithioacetate on iron, eta-2: its C and one S", make(new Made(["Fe"]), (m) => {
    const c = m.put("C", [1.98, 0, 0]);
    m.on("S", c, 1.74, [0, 0, 0], 76.5, Y, 0);
    m.on("S", c, 1.75, [0, 0, 0], 122, Y, 130, "Sfar");
    m.on("C", c, 1.51, [0, 0, 0], 118, Y, -130, "Cfar");
  }), "C 1, S 1"],
  ["HCo(CO)4: the hydride and four carbons", make(new Made(["Co"]), (m) => {
    m.lone("H", Z, 1.556).carbonyl(neg(Z), 1.764);
    for (const k of [0, 120, 240]) m.carbonyl(unit([Math.cos(rad(k)), Math.sin(rad(k)), 0.18]), 1.818);
  }), "C 4, H 1"],
  ["W(CO)3(PMe3)2(H2): the two hydrogens of H2, side on", make(new Made(["W"]), (m) => {
    m.phosphine(X, 2.49).phosphine(neg(X), 2.49).carbonyl(Y, 2.0).carbonyl(neg(Y), 2.0).carbonyl(Z, 1.97);
    for (const k of [1, -1]) m.put("H", [0.41 * k, 0, -1.85]);
  }), "C 3, H 2, P 2"],
  ["Cr(CO)5(H2), its two hydrogens still near enough to be bonded: both", make(new Made(["Cr"]), (m) => {
    for (const d of [X, neg(X), Y, neg(Y), Z]) m.carbonyl(d, 1.9);
    for (const k of [1, -1]) m.put("H", [0.385 * k, 0, -1.75]);
  }), "C 5, H 2"],
  ["ReH9: nine", make(new Made(["Re"]), (m) => {
    for (const k of [0, 120, 240]) {
      m.lone("H", [-Math.cos(rad(k)), -Math.sin(rad(k)), 0], 1.68);
      for (const z of [1, -1]) m.lone("H", unit([Math.cos(rad(k)), Math.sin(rad(k)), 1.0 * z]), 1.68);
    }
  }), "H 9"],
  ["a hydride between two chromiums", make(new Made(["Cr"], ["Cr", [3.4, 0, 0]]), (m) => {
    m.put("H", [1.7, 0.32, 0]);
    for (const d of [neg(X), Y, neg(Y), Z, neg(Z)]) m.carbonyl(d, 1.88).carbonyl(d === SIX[1] ? X : neg(d), 1.88, [3.4, 0, 0]);
  }), "C 5, H 1"],
  ["Al(BH4)3: six bridging hydrogens, no boron", make(new Made(["Al"]), (m) => [0, 120, 240].forEach((k) => borohydride(m, [Math.cos(rad(k)), Math.sin(rad(k)), 0], 2.14, 2))), "H 6", "B 3, H 6"],
  ["(R3P)2Cu(BH4), its hydrogens just out of reach: its boron, not nothing", make(new Made(["Cu"]), (m) => {
    borohydride(m, X, 2.184, 2);
    for (const k of [1, -1]) m.phosphine(unit([-0.5, 0.87 * k, 0]), 2.28);
  }), "B 1, P 2"],
  ["Zr(BH4)4 with its hydrogens at 2.24, just out of reach: four borons, not nothing", make(new Made(["Zr"]), (m) => FOUR.forEach((d) => borohydride(m, d, 2.385, 3))), "B 4"],
  ["Zr(BH4)4: twelve, no boron", make(new Made(["Zr"]), (m) => FOUR.forEach((d) => borohydride(m, d, 2.31, 3))), "H 12", "B 4, H 12"],
  ["a silane on manganese, side on: its H and its Si", make(new Made(["Mn"]), (m) => {
    // (its Si-H 1.70 Å, long, a bond still: the silicon with four of its own)
    const si = m.put("Si", [2.42, 0, 0]);
    m.put("H", [1.142, 1.121, 0]);
    m.three("Cl", si, 2.08, [0, 0, 0], 114, "Clfar");
  }), "H 1, Si 1"],
  ["a germane, the same: its H and its Ge", make(new Made(["Mn"]), (m) => {
    const ge = m.put("Ge", [2.5, 0, 0]);
    m.put("H", [1.135, 1.127, 0]);
    m.three("Cl", ge, 2.18, [0, 0, 0], 114, "Clfar");
  }), "Ge 1, H 1"],
  // agostic: drawn neither to the hydrogen nor to its carbon
  ["the ethyl of EtTiCl3 with its phosphines: its near carbon alone", make(new Made(["Ti"]), (m) => {
    agosticEthyl(m, X, 2.13, 85);
    for (const d of [neg(X), Z, neg(Z)]) m.lone("Cl", d, 2.35);
  }), "C 1, Cl 3", "C 1, Cfar 1, Cl 3"],
  ["the ethyl of Cp2ZrEt+: its near carbon alone", make(new Made(["Zr"]), (m) => {
    BENT(132).forEach((d) => m.ring("CCCCC", d, 2.2, 1.21));
    agosticEthyl(m, [0, 0.3, -0.954], 2.29, 84.7, 1.19);
  }), "C 11", "C 11, Cfar 1, Hagostic 1"],
  ["a tantalum alkylidene, its C-H bent to the metal: the carbon alone", make(new Made(["Ta"]), (m) => {
    m.lone("Cl", Y, 2.35).lone("Cl", neg(Y), 2.35).lone("Cl", neg(X), 2.35);
    const c = m.put("C", [1.89, 0, 0]);
    m.on("H", c, 1.13, [0, 0, 0], 78, Z, 0, "Hagostic");
    m.on("C", c, 1.5, [0, 0, 0], 168, Z, 180, "Cbutyl");
  }), "C 1, Cl 3", "C 1, Cl 3, Hagostic 1"],
  // the ring across
  ["a ruthenacyclobutane: its two near carbons", make(new Made(["Ru"]), (m) => {
    fourRing(m, X, 1.97, 1.58, 117, true);
    m.lone("Cl", Z, 2.35).lone("Cl", neg(Z), 2.35);
  }), "C 2, Cl 2", "C 2, Cacross 1, Cl 2"],
  ["the same with no hydrogens given", make(new Made(["Ru"]), (m) => {
    fourRing(m, X, 1.97, 1.58, 117, false);
    m.lone("Cl", Z, 2.35).lone("Cl", neg(Z), 2.35);
  }), "C 2, Cl 2", "C 2, Cacross 1, Cl 2"],
  ["a zirconacyclobutane folded by 25 degrees, no hydrogens given: its two near carbons", make(new Made(["Zr"]), (m) =>
    m.flat(0, -2.548, 0.766, ["C", 1.246, -0.905], ["C", -1.246, -0.905], ["C", 0, 0, "Cacross"])), "C 2", "C 2, Cacross 1"],
  ["a tungstenacyclobutadiene", make(new Made(["W"]), (m) => {
    m.bite("C", "C", X, 1.9, 1.46, 119, [["C", 1.5]], "Cacross");
    for (const d of [Z, neg(Z), neg(X)]) m.lone("Cl", d, 2.33);
  }), "C 2, Cl 3", "C 2, Cacross 1, Cl 3"],
  // the middle of a bite
  ["calcium in an EF hand: two O of a glutamate, one each of three aspartates, a C=O and a water", make(new Made(["Ca"]), (m) => {
    m.bite("O", "C", X, 2.48, 1.25, 122, [["C", 1.52]]);
    for (const d of [Y, neg(Y), Z]) m.by("O", "C", d, 2.35, 1.25, 140, [["O", 1.25], ["C", 1.52]]);
    m.by("O", "C", neg(X), 2.33, 1.23, 160, [["N", 1.33], ["C", 1.52]]);
    m.water(neg(Z), 2.4);
  }), "O 7", "Cmiddle 1, O 7"],
  ["ytterbium acetate: three pairs of O and two waters", make(new Made(["Yb"]), (m) => {
    for (const k of [0, 120, 240]) m.bite("O", "C", [Math.cos(rad(k)), Math.sin(rad(k)), 0], 2.4, 1.26, 119, [["C", 1.5]]);
    m.water(Z, 2.35).water(neg(Z), 2.35);
  }), "O 8", "Cmiddle 3, O 8"],
  ["lanthanum nitrate: O, not N", make(new Made(["La"]), (m) => SIX.slice(0, 4).forEach((d) => m.bite("O", "N", d, 2.52, 1.26, 117, [["O", 1.22]]))), "O 8", "Nmiddle 4, O 8"],
  ["calcium carbonate's pair of O", make(new Made(["Ca"]), (m) => m.bite("O", "C", X, 2.42, 1.29, 118, [["O", 1.28]])), "O 2", "Cmiddle 1, O 2"],
  ["a zirconium amidinate: its two N", make(new Made(["Zr"]), (m) => {
    m.bite("N", "C", X, 2.24, 1.33, 112, [["C", 1.5]]);
    m.lone("Cl", Z, 2.42).lone("Cl", neg(Z), 2.42);
  }), "Cl 2, N 2", "Cl 2, Cmiddle 1, N 2"],
  ["a calcium triazenide: its outer two N", make(new Made(["Ca"]), (m) => m.bite("N", "N", X, 2.38, 1.31, 113)), "N 2", "N 2, Nmiddle 1"],
  ["a phosphate on calcium by two O: not its P", make(new Made(["Ca"]), (m) => m.bite("O", "P", X, 2.45, 1.53, 105, [["O", 1.53], ["O", 1.57]])), "O 2", "O 2, Pmiddle 1"],
  ["a sulfate on lanthanum by two O: not its S", make(new Made(["La"]), (m) => m.bite("O", "S", X, 2.6, 1.49, 105, [["O", 1.45], ["O", 1.45]])), "O 2", "O 2, Smiddle 1"],
  ["a perchlorate on calcium by two O: not its Cl", make(new Made(["Ca"]), (m) => m.bite("O", "Cl", X, 2.6, 1.46, 105, [["O", 1.42], ["O", 1.42]])), "O 2", "Clmiddle 1, O 2"],
  ["caesium ozonide: its outer two O", make(new Made(["Cs"]), (m) => m.bite("O", "O", X, 3.0, 1.35, 113.5)), "O 2", "O 2, Omiddle 1"],
  // the same, the metal over the plane
  ["a carboxylate with its calcium over it: both O", make(new Made(["Ca"]), (m) =>
    m.flat(0, -2.107, 1.768, ["O", 1.083, -0.625], ["O", -1.083, -0.625], ["C", 0, 0, "Cmiddle"], ["C", 0, 1.52, "Cmethyl"])), "O 2", "Cmiddle 1, O 2"],
  ["the same of a formate, its hydrogen not given", make(new Made(["Ca"]), (m) =>
    m.flat(0, -2.0, 1.68, ["O", 1.083, -0.625], ["O", -1.083, -0.625], ["C", 0, 0, "Cmiddle"])), "O 2", "Cmiddle 1, O 2"],
  ["a dithiocarboxylate with its caesium over it: both S", make(new Made(["Cs"]), (m) =>
    m.flat(0, -2.546, 2.546, ["S", 1.47, -0.85], ["S", -1.47, -0.85], ["C", 0, 0, "Cmiddle"], ["C", 0, 1.5, "Cmethyl"])), "S 2", "Cmiddle 1, S 2"],
  ["an amidinate with its calcium over it, a hydrogen on each N: both N", make(new Made(["Ca"]), (m) =>
    m.flat(0, -2.21, 1.55, ["N", 1.15, -0.65], ["N", -1.15, -0.65], ["C", 0, 0, "Cmiddle"], ["H", 1.655, -1.525, "Hamide"], ["H", -1.655, -1.525, "Hamide"], ["C", 0, 1.5, "Cmethyl"])), "N 2", "Cmiddle 1, Hamide 2, N 2"],
  ["the same with a methyl on each N", make(new Made(["Ca"]), (m) =>
    m.flat(0, -2.21, 1.55, ["N", 1.15, -0.65], ["N", -1.15, -0.65], ["C", 0, 0, "Cmiddle"], ["C", 2.41, 0.08, "Cmethyl"], ["C", -2.41, 0.08, "Cmethyl"], ["C", 0, 1.5, "Cmethyl"])), "N 2", "Cmiddle 1, N 2"],
  ["glycol on calcium by both O, its hydrogens not given: the two O", make(new Made(["Ca"]), (m) =>
    m.flat(0, -2.112, 1.9, ["O", 1.249, -1.344], ["C", 0.76, 0, "Cbehind"], ["C", -0.76, 0, "Cbehind"], ["O", -1.249, -1.344])), "O 2", "Cbehind 2, O 2"],
  // behind the atom that binds
  ["a carboxylate on calcium by one O, its carbon near: the O", make(new Made(["Ca"]), (m) => m.by("O", "C", X, 2.2, 1.25, 112, [["O", 1.25], ["C", 1.52]], "Cbehind", 90)), "O 1", "Cbehind 1, O 1"],
  ["an amide on calcium by its O, its carbon near: the O", make(new Made(["Ca"]), (m) => m.by("O", "C", X, 2.2, 1.23, 112, [["N", 1.33], ["C", 1.52]], "Cbehind", 90)), "O 1", "Cbehind 1, O 1"],
  ["a nitrate on lanthanum by one O: the O", make(new Made(["La"]), (m) => m.by("O", "N", X, 2.4, 1.28, 104, [["O", 1.23], ["O", 1.23]], "Nbehind", 90)), "O 1", "Nbehind 1, O 1"],
  ["a sulfinate on lanthanum by one O: the O", make(new Made(["La"]), (m) => m.by("O", "S", X, 2.45, 1.52, 112, [["O", 1.47], ["C", 1.8]], "Sbehind", 90)), "O 1", "O 1, Sbehind 1"],
  ["an alcohol on calcium by its O, its hydrogens not given: the O", make(new Made(["Ca"]), (m) => m.by("O", "C", X, 2.3, 1.43, 95, [["C", 1.52]])), "O 1", "Cbehind 1, O 1"],
  ["an amine on calcium by its N, its hydrogens not given: the N", make(new Made(["Ca"]), (m) => m.by("N", "C", X, 2.35, 1.47, 95, [["C", 1.52]])), "N 1", "Cbehind 1, N 1"],
  ["ytterbium's bis(trimethylsilyl)amide: N, not Si", make(new Made(["Yb"]), (m) => {
    const n = m.put("N", [2.2, 0, 0]);
    for (const t of [90, -90]) m.three("C", m.on("Si", n, 1.72, [0, 0, 0], 113, Y, t, "Sibehind"), 1.87, n, 110, "Cmethyl");
  }), "N 1", "N 1, Sibehind 2"],
  // sites of proteins, ions in water
  ["trimethyl phosphite on lead, 2.9 Å off: its P", make(new Made(["Pb"]), (m) => {
    m.three("O", m.put("P", [2.9, 0, 0]), 1.6, [0, 0, 0], 117, "Ofar");
  }), "P 1"],
  ["hydrazine on samarium, eta-2, its second N farther off: both", make(new Made(["Sm"]), (m) => {
    const a = m.put("N", [2.5, 0, 0]);
    const b = m.on("N", a, 1.45, [0, 0, 0], 84, Y, 0);
    for (const k of [115, -115]) {
      m.on("H", a, 1.02, b, 107, [0, 0, 0], k, "Hfar");
      m.on("H", b, 1.02, a, 107, [0, 0, 0], k, "Hfar");
    }
  }), "N 2"],
  ["a zinc finger: two S and two N", make(new Made(["Zn"]), (m) => {
    for (const d of FOUR.slice(0, 2)) m.by("S", "C", d, 2.31, 1.81, 107, [["C", 1.53]]);
    for (const d of FOUR.slice(2)) m.by("N", "C", d, 2.05, 1.32, 126, [["N", 1.33], ["H", 1.08]]);
  }), "N 2, S 2"],
  ["iron by two histidines, a carboxylate and three waters", make(new Made(["Fe"]), (m) => {
    m.by("N", "C", X, 2.15, 1.32, 126, [["N", 1.33], ["H", 1.08]]);
    m.by("N", "C", Y, 2.15, 1.32, 126, [["N", 1.33], ["H", 1.08]]);
    m.by("O", "C", Z, 2.05, 1.26, 130, [["O", 1.25], ["C", 1.52]]);
    m.water(neg(X), 2.12).water(neg(Y), 2.12).water(neg(Z), 2.12);
  }), "N 2, O 4"],
  ["manganese held by both O of a carboxylate", make(new Made(["Mn"]), (m) => {
    m.bite("O", "C", X, 2.17, 1.26, 120, [["C", 1.52]]);
    for (const d of SIX.slice(2)) m.water(d, 2.15);
  }), "O 6"],
  ["a blue copper: two N and the near S", make(new Made(["Cu"]), (m) => {
    m.by("N", "C", unit([1, 0, 0]), 2.02, 1.32, 126, [["N", 1.33], ["H", 1.08]]);
    m.by("N", "C", unit([-0.4, 0.92, 0]), 2.02, 1.32, 126, [["N", 1.33], ["H", 1.08]]);
    m.by("S", "C", unit([-0.5, -0.86, 0]), 2.13, 1.81, 107, [["C", 1.53]]);
    m.by("S", "C", Z, 2.9, 1.8, 100, [["C", 1.52]], "Cfar");
  }), "N 2, S 1"],
  ["a haem with carbon monoxide: four N, its carbon and a histidine", make(new Made(["Fe"]), (m) => {
    FLAT.forEach((d) => {
      const n = m.put("N", add([0, 0, 0], d, 2.0));
      for (const t of [0, 180]) m.on("C", n, 1.38, [0, 0, 0], 127, add(n, square(d)), t, "Cpyrrole");
    });
    m.carbonyl(Z, 1.77);
    m.by("N", "C", neg(Z), 2.08, 1.32, 126, [["N", 1.33], ["H", 1.08]]);
  }), "C 1, N 5"],
  ["an Fe4S4 cluster: four S and the three other irons", make(new Made(), (m) => {
    const fe = FOUR.map((d) => m.put("Fe", add([0, 0, 0], d, 2.74 * Math.sqrt(3 / 8))));
    FOUR.forEach((d) => m.put("S", add([0, 0, 0], d, -2.2)));
    fe.forEach((at) => {
      const s = m.put("S", add(at, unit(at), 2.26));
      m.on("C", s, 1.82, at, 104, X, 40, "Cthiolate");
    });
  }), "Fe 3, S 4"],
  ["magnesium in six waters: none of their hydrogens", make(new Made(["Mg"]), (m) => SIX.forEach((d) => m.water(d, 2.07))), "O 6"],
  ["sodium in six waters", make(new Made(["Na"]), (m) => SIX.forEach((d) => m.water(d, 2.42))), "O 6"],
  ["potassium in eight", make(new Made(["K"]), (m) => EIGHT.forEach((d) => m.water(d, 2.8))), "O 8"],
  ["calcium in eight", make(new Made(["Ca"]), (m) => EIGHT.forEach((d) => m.water(d, 2.46))), "O 8"],
  ["a water whose hydrogen is set towards its calcium: the O", make(new Made(["Ca"]), (m) => {
    const o = m.put("O", [2.5, 0, 0]);
    m.put("H", add(o, [-0.8, 0.52, 0]), "Hwater");
    m.put("H", add(o, [0.24, -0.93, 0]), "Hwater");
  }), "O 1", "Hwater 1, O 1"],
  ["a guanidinium's carbon right under a calcium, its three N farther off: nothing", make(new Made(["Ca"]), (m) =>
    m.flat(0, 0, 2.9, ["C", 0, 0, "Cguanidinium"], ["N", 0, 1.33], ["N", 1.152, -0.665], ["N", -1.152, -0.665])), "", "Cguanidinium 1"],
  ["a lysine's ammonium beside a potassium: nothing", make(new Made(["K"]), (m) => {
    const c: V = [4.34, 0, 0];
    m.three("H", m.put("N", [2.85, 0, 0], "Nammonium"), 1.03, c, 109.5, "Hammonium");
    m.put("C", c, "Cfar");
  }), "", "Hammonium 3, Nammonium 1"],
  ["an amine's hydrogens on lithium: the N", make(new Made(["Li"]), (m) => {
    const n = m.put("N", [2.0, 0, 0]);
    m.put("H", add(n, [-0.35, 0.95, 0]), "Hamine");
    m.put("H", add(n, [0.3, -0.5, 0.83]), "Hamine");
  }), "N 1", "Hamine 1, N 1"],
];

describe("a metal's bonds, by where its atoms stand", () => {
  for (const [name, m, bound, near = bound, i = 0] of KNOWN)
    it(name, () => {
      const [xyz, els] = [xyzOf(m), elsOf(m)];
      const reach = pairsInReach(xyz, bondRadii(els));
      const pairs = bondedPairs(xyz, els);
      expect(boundTo(m, i, reach)).toBe(near);
      expect(boundTo(m, i, pairs)).toBe(bound);
      // (every other pair stays, in its place: two metals, two atoms neither of them one - and H2's own bond, on a metal longer than its radii reach)
      const of = (list: number[]) => list.flatMap((_, k) => (k % 2 || metal.has(els[list[k]]) !== metal.has(els[list[k + 1]]) ? [] : [`${list[k]}-${list[k + 1]}`]));
      const h2 = name.startsWith("W(CO)3(PMe3)2(H2)") ? ["33-34"] : [];
      expect(of(pairs)).toEqual([...of(reach), ...h2]);
    });

  it("are the same whichever way round the atoms are listed, and in a big structure, cube by cube", () => {
    const water = Array.from({ length: 500 }, (_, k) => ({ el: "O", x: 50 + 3 * (k % 10), y: 3 * (Math.floor(k / 10) % 10), z: 3 * Math.floor(k / 100) }));
    const written = (atoms: readonly { el: string; x: number; y: number; z: number; was: number }[]) =>
      bondsByDistance(atoms).map((b) => [atoms[b.a1].was, atoms[b.a2].was].sort((p, q) => p - q).join("-")).sort();
    for (const [, m] of KNOWN) {
      const atoms = m.atoms.map(({ el, at: [x, y, z] }, was) => ({ el, x, y, z, was }));
      const want = written(atoms);
      expect(written([...atoms].reverse())).toEqual(want);
      expect(written([...water.map((w) => ({ ...w, was: -1 })), ...atoms])).toEqual(want);
    }
  });

  it("follow a methyl from iodine to palladium: on both while its bond to iodine is long, on the metal alone once it has let go", () => {
    const at = (ci: number, pdc: number) => {
      const m = new Made(["Pd"]);
      const c = m.put("C", [pdc, 0, 0]);
      for (const k of [0, 120, 240]) m.put("H", add(c, [0, 1.08 * Math.cos(rad(k)), 1.08 * Math.sin(rad(k))]), "H");
      m.put("I", [pdc + ci, 0, 0]);
      return m;
    };
    const both = (m: Made) => {
      const pairs = bondedPairs(xyzOf(m), elsOf(m));
      return [boundTo(m, 0, pairs), boundTo(m, 1, pairs)];
    };
    expect(both(at(2.16, 2.3))).toEqual(["", "H 3, I 1"]);
    expect(both(at(2.4, 2.2))).toEqual(["C 1", "H 3, I 1, Pd 1"]);
    expect(both(at(2.7, 2.1))).toEqual(["C 1", "H 3, Pd 1"]);
  });

  it("hold a manganese's long bonds to oxygen, to 2.30; from there to 2.71 say neither, and past it none", () => {
    // (Mn(H2O)6 3+, high-spin d4: four short, two drawn out)
    const aqua = (axial: number) => FLAT.reduce((m, dir) => m.water(dir, 1.93), new Made(["Mn"])).water(Z, axial).water(neg(Z), axial);
    const [near, far] = ["Hwater 2, Mn 1", "Hwater 2"];
    const ofLast = (m: Made, pairs: number[]) => boundTo(m, 13, pairs);
    for (const [axial, bound, open] of [[2.12, 6, 0], [2.21, 6, 0], [2.3, 6, 0], [2.31, 4, 2], [2.45, 4, 2], [2.7, 4, 2], [2.72, 4, 0]] as const) {
      const m = aqua(axial);
      const [xyz, els] = [xyzOf(m), elsOf(m)];
      const pairs = bondedPairs(xyz, els);
      expect([axial, boundTo(m, 0, pairs)]).toEqual([axial, `O ${bound}`]);
      expect(ofLast(m, pairs)).toBe(bound === 6 ? near : far);
      expect(leftOpen(pairs, xyz, els).map(({ d }) => d.toFixed(2))).toEqual(Array(open).fill(axial.toFixed(2)));
      expect(bondsByDistance(m.atoms.map(({ el, at: [x, y, z] }) => ({ el, x, y, z }))).map((b) => [b.a1, b.a2])).toEqual(pairs.flatMap((a, k) => (k % 2 ? [] : [[a, pairs[k + 1]]])));
    }
    // (a reach a step is given is the one asked)
    expect(boundTo(aqua(2.21), 0, bondedPairs(xyzOf(aqua(2.21)), elsOf(aqua(2.21)), undefined, 1.19))).toBe("O 4");
  });

  it("tell H2 on a metal from two hydrides by the hydrogens' distance, and say neither from 1.0 to 1.6", () => {
    // (W(CO)3(PR3)2(H2): each hydrogen 1.89 from the tungsten)
    const kubas = (hh: number, el = "W", d = 1.89) => {
      const m = new Made([el]);
      const h = Math.sqrt(d * d - (hh * hh) / 4);
      m.put("H", [hh / 2, 0, h]);
      m.put("H", [-hh / 2, 0, h]);
      return m.carbonyl(X, 2.0).carbonyl(neg(X), 2.0).carbonyl(neg(Z), 2.0);
    };
    for (const [hh, bonded, open] of [[0.74, true, 0], [0.82, true, 0], [0.89, true, 0], [0.99, true, 0], [1.01, false, 1], [1.36, false, 1], [1.59, false, 1], [1.61, false, 0], [1.9, false, 0]] as const) {
      const m = kubas(hh);
      const pairs = bondedPairs(xyzOf(m), elsOf(m));
      expect([hh, boundTo(m, 1, pairs)]).toEqual([hh, bonded ? "H 1, W 1" : "W 1"]);
      expect(leftOpen(pairs, xyzOf(m), elsOf(m))).toHaveLength(open);
    }
    // (away from a metal, as before: and two hydrogens of a methyl on one, or of a borohydride, are none of this)
    const apart = [0, 0, 0, 0.9, 0, 0, 9, 0, 0];
    expect(bondedPairs(apart, ["H", "H", "W"])).toEqual([]);
    const ch = new Made(["Ti"]).methyl(X, 2.1);
    expect(leftOpen(bondedPairs(xyzOf(ch), elsOf(ch)), xyzOf(ch), elsOf(ch))).toEqual([]);
    const si = [0, 0, 0, 1.6, 0.6, 0, 1.6, -0.6, 0, 2.6, 0, 0];
    expect(leftOpen(bondedPairs(si, ["Fe", "H", "H", "Si"]), si, ["Fe", "H", "H", "Si"])).toEqual([]);
  });

  it("join no two alkali metals that each hold an atom of another kind: two sites of a potassium, and join K2, and other metals, as before", () => {
    // (two of a channel's sites 3.30 apart, a square of oxygens between them and one beyond each)
    const square2 = (z: number): [string, V][] => FLAT.map((d) => ["O", add(add([0, 0, 0], d, 2.2), Z, z)]);
    const channel: [string, V][] = [["K", [0, 0, 0]], ["K", [0, 0, 3.3]], ...square2(-1.65), ...square2(1.65), ...square2(4.95)];
    const of = (atoms: [string, V][]) => bondedPairs(atoms.flatMap(([, at]) => at), atoms.map(([el]) => el));
    const bonded = (atoms: [string, V][], i: number) => of(atoms).flatMap((a, k, all) => (k % 2 ? [] : a === i ? [atoms[all[k + 1]][0]] : all[k + 1] === i ? [atoms[a][0]] : []));
    expect(bonded(channel, 0)).toEqual(Array(8).fill("O"));
    expect(bonded(channel, 1)).toEqual(Array(8).fill("O"));
    expect(of([["K", [0, 0, 0]], ["K", [0, 0, 3.9]]])).toEqual([0, 1]);
    // (one alone holding an oxygen: the other's electron is not said to be gone)
    expect(bonded([["K", [0, 0, 0]], ["K", [0, 0, 3.9]], ["O", [0, 0, -2.6]]], 0)).toEqual(["K", "O"]);
    expect(bonded([["Fe", [0, 0, 0]], ["Fe", [0, 0, 2.6]], ["O", [0, 0, -1.8]], ["O", [0, 0, 4.4]]], 0)).toEqual(["Fe", "O"]);
  });

  it("are the pairs in reach themselves where there is no metal", () => {
    const [xyz, els] = [[0, 0, 0, 1.09, 0, 0], ["C", "H"]];
    expect(bondedPairs(xyz, els)).toEqual([0, 1]);
  });
});
