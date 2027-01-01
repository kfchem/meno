/**
 * Whether a molecule read from its shape may as well have one or two electrons more or fewer (docs/WORKSPACE.md, *A drawing of a molecule in
 * 3D*): the same atoms with the same hydrogens, which no valence tells apart - tetracyanoquinodimethane and its two anions, a quinone diimine
 * and its diamide, a porphyrin's ring and its dianion. What the electrons do change is how long the bonds are that they are shared over. So
 * the lengths each conjugated part would have with the electrons it is read with, and with one and two more and fewer, are reckoned - its pi
 * electrons placed in the orbitals its bonds give it (Hueckel's method: one orbital to an atom, of its element's energy, overlapping its
 * neighbours' by how long the bond between is and how far it is turned; an atom that has more electrons than its own holds them less, one
 * that has fewer, more), a bond the shorter the more of them it shares, over and over until the lengths are those the orbitals ask - and held
 * against the molecule's own. Pure.
 *
 * The numbers of the method here are Meno's own: those that give best the 4,200 lengths of some 500 calculated structures whose electrons
 * are known, and the known ones of ten rings (benzene, furan, quinone ...). Taken from one half of the structures alone, they give the other
 * half's as well: two of three within 0.01 angstroms.
 */
import { AROMATIC, aromaticForm } from "./perception/aromatic";
import { smallestRings } from "./perception/rings";

type At = { el: string; x: number; y: number; z: number };
type Bond = { a: number; b: number; order: number };
type Orbital = readonly [energy: number, overlap: number];

/** An atom's orbital by its element, with one electron of its own (a pyridine's N, a ketone's O) or a pair (a pyrrole's N, a furan's O): its energy below a carbon's, and its overlap with one, in the method's units. */
const ORBITAL: Record<string, { one?: Orbital; pair?: Orbital }> = {
  C: { one: [0, 1] },
  B: { one: [-0.45, 0.73] },
  N: { one: [0.35, 0.97], pair: [-0.03, 0.61] },
  O: { one: [1.76, 1.73], pair: [1.37, 0.87] },
  F: { pair: [2.71, 0.52] },
  P: { one: [0.19, 0.77], pair: [0.75, 0.76] },
  S: { one: [0.54, 0.82], pair: [0.67, 0.7] },
  Cl: { pair: [1.48, 0.62] },
};
/** How much higher an orbital's energy is for each electron the atom has more than its own, in the same units. */
const HOLDS_LESS = 0.47;
/** A bond's length with none of the pi electrons in it, and how much shorter one whole pair makes it, in angstroms, by its two atoms: an oxygen of one bond (O1) or two (O2), a carbon in line (C=), a nitrile's. */
const LENGTH: Record<string, readonly [single: number, shorter: number]> = {
  "C C": [1.547, 0.225], "C C=": [1.516, 0.221], "C N": [1.462, 0.189], "C O1": [1.387, 0.191], "C O2": [1.419, 0.184], "C S": [1.818, 0.191], "N N": [1.458, 0.22],
};
/** How much of a pair a single and a double bond of the reading share to begin with; how fast the overlap falls with a bond's length, in angstroms; and the pair shared at which it is the table's. */
const START = { single: 0.3, double: 0.9 };
const FALLS = 0.536;
const USUAL = 0.65;
/** How often the lengths and the orbitals are taken from each other, and the most atoms of a part it is asked of. */
const ROUNDS = 12;
const SETTLED = 0.0005;
const MOST_ATOMS = 48;
/** The fewest bonds whose lengths tell. */
const FEWEST = 5;
/** How far a length lies from the one reckoned where the electrons are right, in angstroms, and how many bonds' word that has beside the part's own. */
const SPREAD = 0.012;
const WEIGHT = 4;
/** How much longer or shorter all lengths of a molecule may be together, in angstroms: one method's calculated ones are 0.01 shorter than another's, and a crystal's are shorter than a gas's. No electrons' sign. */
const TOGETHER = 0.01;
/**
 * How much better the lengths must fit one electron more or fewer, and two, for the reading not to be certain, as a likelihood's logarithm;
 * and one that takes from an ion the charge the file does not give (`uncharged`), a phenolate's which may be the radical: there the file's
 * word is the other's, and lengths twenty times likelier with it are enough. Measured: of some 790 readings with the right electrons 4 lie
 * past the bounds (squaric acid, heptazine, two anions).
 */
const NEARER = { one: 6, two: 5, uncharged: 3 };

/** An aromatic six-ring's bonds all alike, in angstroms, as a force field and a refinement held to usual lengths leave them: longer and shorter ones evened, which is no sign of other electrons. */
const EVENED: Record<string, number> = { "C C": 1.4, "C N": 1.345 };
/** How much better than so evened an ion's lengths must fit; measured: the ions 5.9 and more, the compounds as they are 3.6. */
const THAN_EVENED = 4.5;

/** The atoms of each conjugated part whose bonds' lengths fit one or two electrons more or fewer than `bonds` and `charges` give it better than its own; `among`, whether an atom may be of one. */
export function electronsNear(atoms: readonly At[], bonds: readonly Bond[], charges: readonly number[], among: (atom: number) => boolean = () => true): number[] {
  return conjugated(atoms, bonds, charges, among).flatMap((part) => {
    const told = part.told;
    // (the electrons that would leave it no charge, where it has one)
    const net = part.atoms.reduce((sum, i) => sum + charges[i], 0);
    if (told.length < FEWEST) return [];
    const spare = WEIGHT * SPREAD ** 2;
    const off = (lengths: readonly number[]) => {
      const by = told.map((j) => lengths[j] - part.observed[j]);
      return by.reduce((sum, x) => sum + x * x, spare) - by.reduce((sum, x) => sum + x, 0) ** 2 / (told.length + (SPREAD / TOGETHER) ** 2);
    };
    const reckoned = part.expected(0)!;
    const own = off(reckoned);
    const evened = off(reckoned.map((x, j) => part.evened[j] ?? x));
    const better = (other: number, than = own) => ((told.length + WEIGHT) / 2) * Math.log(than / other);
    // (no other could fit so much better, were its lengths the molecule's own)
    if (better(spare) < Math.min(...Object.values(NEARER))) return [];
    return [-2, -1, 1, 2].some((more) => {
      const lengths = part.expected(more);
      return !!lengths && better(off(lengths)) > (net && more === net ? NEARER.uncharged : Math.abs(more) === 1 ? NEARER.one : NEARER.two) && better(off(lengths), evened) > THAN_EVENED;
    }) ? part.atoms : [];
  });
}

/** A conjugated part: its atoms, their pi electrons, and its bonds; these' lengths, which of them tell (`told`), and what each is in an aromatic six-ring's `evened` out; and the lengths it would have with `more` electrons than its own, where it can have them. */
export type Conjugated = { atoms: number[]; electrons: number; bonds: number[]; observed: number[]; told: number[]; evened: (number | undefined)[]; expected: (more: number) => number[] | null };

/** The parts of a molecule its pi electrons are shared over, as its bonds' orders have them. */
export function conjugated(atoms: readonly At[], bonds: readonly Bond[], charges: readonly number[], among: (atom: number) => boolean = () => true): Conjugated[] {
  const around: [to: number, bond: number][][] = atoms.map(() => []);
  bonds.forEach((b, k) => { around[b.a].push([b.b, k]); around[b.b].push([b.a, k]); });
  const multiple = (i: number) => around[i].some(([, k]) => bonds[k].order > 1);
  // (a sulfonyl's S and a phosphoryl's P share none)
  const expanded = (i: number) => (atoms[i].el === "S" && around[i].length > 2) || (atoms[i].el === "P" && around[i].length > 3);
  const doubles = (i: number) => around[i].filter(([, k]) => bonds[k].order === 2).length;
  /** Whether an atom is the middle of two double bonds, one to each side, which stand across from each other: a ketene's carbon, an azide's N. */
  const middle = (i: number) => (atoms[i].el === "C" || atoms[i].el === "N") && around[i].length === 2 && doubles(i) === 2;
  /** The pi electrons an atom gives; null, where it takes no part. */
  const gives = atoms.map((a, i): number | null => {
    if (!ORBITAL[a.el] || !among(i) || expanded(i)) return null;
    // (a sulfur of two double bonds, a sulfinylamine's, gives both its electrons to one orbital)
    if (multiple(i) && a.el === "S" && doubles(i) === 2) return 2;
    // (a ketene's oxygen, an azide's last N: in the plane that goes on from the middle atom's other bond it has a pair)
    if (multiple(i)) return a.el !== "C" && around[i].length === 1 && middle(around[i][0][0]) ? 2 : 1;
    if (a.el === "B") return around[i].length < 4 ? 0 : null;
    if (a.el === "C") return around[i].length === 3 && charges[i] ? (charges[i] > 0 ? 0 : 2) : null;
    return charges[i] <= 0 && around[i].some(([to]) => multiple(to) && !expanded(to)) ? 2 : null;
  });
  const v = (p: number, q: number) => [atoms[q].x - atoms[p].x, atoms[q].y - atoms[p].y, atoms[q].z - atoms[p].z];
  const length = (k: number) => Math.hypot(...v(bonds[k].a, bonds[k].b));
  /** How much of its overlap a bond's turn leaves it: all of it, flat; none, its groups across from each other. */
  const flatness = (k: number) => {
    const { a, b } = bonds[k];
    const axis = v(a, b);
    let [sum, count] = [0, 0];
    for (const [p] of around[a]) for (const [q] of around[b]) {
      if (p === b || q === a) continue;
      const [x, y] = [cross(v(a, p), axis), cross(axis, v(b, q))];
      const size = Math.hypot(...x) * Math.hypot(...y);
      // (a neighbour in line with the bond says nothing of its turn)
      if (size < 0.2) continue;
      sum += Math.abs(x[0] * y[0] + x[1] * y[1] + x[2] * y[2]) / size;
      count++;
    }
    return count ? sum / count : 1;
  };
  const inLine = (i: number) => atoms[i].el === "C" && around[i].reduce((sum, [, k]) => sum + bonds[k].order - 1, 0) > 1;
  const usual = (k: number) => {
    const [a, b] = [bonds[k].a, bonds[k].b];
    if (inLine(a) || inLine(b)) return bonds[k].order === 1 && inLine(a) !== inLine(b) && atoms[a].el === atoms[b].el ? LENGTH["C C="] : undefined;
    return LENGTH[[a, b].map((i) => (atoms[i].el === "O" ? `O${around[i].length > 1 ? 2 : 1}` : atoms[i].el)).sort().join(" ")];
  };
  const orbital = (i: number): Orbital => {
    const { one, pair } = ORBITAL[atoms[i].el];
    const lends = atoms[i].el === "N" || atoms[i].el === "P" ? around[i].length > 2 : around[i].length > 1;
    return (lends && pair) || one || pair!;
  };

  const aromatic = aromaticForm({ atoms: atoms.map((a, i) => ({ el: a.el, charge: charges[i] })), bonds }).bonds;
  const sixes = smallestRings(atoms.length, bonds.map((b) => [b.a, b.b] as const)).filter((ring) => ring.length === 6 && ring.every((i) => gives[i] != null));
  const evenedAt = (k: number) => {
    const { a, b } = bonds[k];
    return aromatic[k].order === AROMATIC && sixes.some((ring) => ring.includes(a) && ring.includes(b)) ? EVENED[[atoms[a].el, atoms[b].el].sort().join(" ")] : undefined;
  };

  // (an allene's middle atom, both its neighbours with others beside them, has an orbital for each: the second by its number and all the atoms' more)
  const n = atoms.length;
  const twice = atoms.map((_, i) => middle(i) && around[i].every(([to]) => around[to].length > 1 && gives[to] != null));
  const orbitalTo = (i: number, to: number) => (twice[i] && to === around[i][1][0] ? n + i : i);
  const seen = new Uint8Array(2 * n);
  const out: Conjugated[] = [];
  for (let s = 0; s < 2 * n; s++) {
    if (seen[s] || gives[s % n] == null || (s >= n && !twice[s % n])) continue;
    const part = [s];
    seen[s] = 1;
    for (const x of part) for (const [to] of around[x % n]) {
      if (gives[to] == null || orbitalTo(x % n, to) !== x) continue;
      const next = orbitalTo(to, x % n);
      if (!seen[next]) { seen[next] = 1; part.push(next); }
    }
    if (part.length < 2 || part.length > MOST_ATOMS) continue;
    const at = new Map(part.map((i, k) => [i, k]));
    const on = bonds.flatMap((b, k) => (at.has(orbitalTo(b.a, b.b)) && at.has(orbitalTo(b.b, b.a)) ? [k] : []));
    const kinds = on.map(usual);
    const observed = on.map(length);
    const own = part.map((x) => orbital(x % n));
    // (its own electrons, whichever way its charges are written: a pyridinium's N has a pyrrole's two; a middle atom's charge is both its orbitals')
    const itsOwn = part.map((x) => gives[x % n]! + charges[x % n] / (middle(x % n) || around[x % n].some(([to]) => middle(to)) ? 2 : 1));
    const ends = on.map((k) => [at.get(orbitalTo(bonds[k].a, bonds[k].b))!, at.get(orbitalTo(bonds[k].b, bonds[k].a))!] as const);
    const most = on.map((k, j) => own[ends[j][0]][1] * own[ends[j][1]][1] * flatness(k));
    const electrons = part.reduce((sum, x) => sum + gives[x % n]!, 0);
    const shortened = (j: number, shared: number) => (kinds[j] ? kinds[j]![0] - kinds[j]![1] * shared : observed[j]);
    out.push({
      atoms: [...new Set(part.map((x) => x % n))], electrons, bonds: on, observed, told: kinds.flatMap((k, j) => (k ? [j] : [])), evened: on.map(evenedAt),
      expected: (more) => {
        const count = electrons + more;
        if (count < 0 || count > 2 * part.length) return null;
        let lengths = on.map((k, j) => shortened(j, bonds[k].order > 1 ? START.double : START.single));
        let has = itsOwn;
        for (let round = 0; round < ROUNDS; round++) {
          const h = part.map((_, k) => { const row = new Float64Array(part.length); row[k] = own[k][0] + HOLDS_LESS * (itsOwn[k] - has[k]); return row; });
          ends.forEach(([p, q], j) => { h[p][q] = h[q][p] = most[j] * Math.exp((shortened(j, USUAL) - lengths[j]) / FALLS); });
          const { values, vectors } = eigen(h);
          // (the lowest orbital is that of the highest value: energies are below a carbon's)
          const order = [...values.keys()].sort((p, q) => values[q] - values[p]);
          const now = part.map((_, p) => { let sum = 0; for (let k = 0; 2 * k < count; k++) sum += Math.min(2, count - 2 * k) * vectors[p][order[k]] ** 2; return sum; });
          has = round ? now.map((x, k) => (x + has[k]) / 2) : now;
          const before = lengths;
          lengths = on.map((_, j) => {
            const [p, q] = ends[j];
            let shared = 0;
            for (let k = 0; 2 * k < count; k++) shared += Math.min(2, count - 2 * k) * vectors[p][order[k]] * vectors[q][order[k]];
            return shortened(j, shared);
          });
          if (lengths.every((x, j) => Math.abs(x - before[j]) < SETTLED)) break;
        }
        return lengths;
      },
    });
  }
  return out;
}

const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];

/** The values and vectors of a symmetric matrix (`a`, written over), the vectors as columns: made tridiagonal by reflections, then diagonal by turns, each taking its last value out (implicit shifts). */
export function eigen(a: Float64Array[]): { values: Float64Array; vectors: Float64Array[] } {
  const n = a.length;
  const z = Array.from({ length: n }, (_, i) => { const row = new Float64Array(n); row[i] = 1; return row; });
  // each column's part below its first subdiagonal reflected away: A -> PAP, Z -> ZP, P = 1 - 2uu' / u'u
  const u = new Float64Array(n);
  const w = new Float64Array(n);
  for (let c = 0; c < n - 2; c++) {
    let size = 0;
    for (let i = c + 1; i < n; i++) size += a[i][c] ** 2;
    if (size - a[c + 1][c] ** 2 < 1e-24) continue;
    const to = a[c + 1][c] > 0 ? -Math.sqrt(size) : Math.sqrt(size);
    for (let i = c + 1; i < n; i++) u[i] = a[i][c];
    u[c + 1] -= to;
    const half = size - a[c + 1][c] * to;
    let along = 0;
    for (let i = c + 1; i < n; i++) {
      let sum = 0;
      for (let j = c + 1; j < n; j++) sum += a[i][j] * u[j];
      w[i] = sum / half;
      along += w[i] * u[i];
    }
    along /= 2 * half;
    for (let i = c + 1; i < n; i++) w[i] -= along * u[i];
    for (let i = c + 1; i < n; i++) for (let j = c + 1; j < n; j++) a[i][j] -= u[i] * w[j] + w[i] * u[j];
    a[c + 1][c] = a[c][c + 1] = to;
    for (let i = c + 2; i < n; i++) a[i][c] = a[c][i] = 0;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = c + 1; j < n; j++) sum += z[i][j] * u[j];
      sum /= half;
      for (let j = c + 1; j < n; j++) z[i][j] -= sum * u[j];
    }
  }
  const d = Float64Array.from({ length: n }, (_, i) => a[i][i]);
  const e = Float64Array.from({ length: n }, (_, i) => (i + 1 < n ? a[i + 1][i] : 0));
  const small = (k: number) => Math.abs(e[k]) < 1e-11 * (Math.abs(d[k]) + Math.abs(d[k + 1]) + 1);
  for (let last = n - 1, tries = 0; last > 0; ) {
    if (small(last - 1) || tries > 60) { e[last - 1] = 0; last--; tries = 0; continue; }
    tries++;
    let first = last - 1;
    while (first > 0 && !small(first - 1)) first--;
    // (the shift: the value of the last two by two nearest its corner)
    const g = (d[last - 1] - d[last]) / 2;
    const f = e[last - 1] ** 2;
    const shift = d[last] - f / (g + (g < 0 ? -1 : 1) * Math.sqrt(g * g + f));
    let [x, y] = [d[first] - shift, e[first]];
    for (let k = first; k < last; k++) {
      const r = Math.hypot(x, y) || 1;
      const [co, si] = [x / r, y / r];
      if (k > first) e[k - 1] = r;
      const [p, q, s] = [d[k], d[k + 1], e[k]];
      d[k] = co * co * p + 2 * co * si * s + si * si * q;
      d[k + 1] = si * si * p - 2 * co * si * s + co * co * q;
      e[k] = co * si * (q - p) + (co * co - si * si) * s;
      if (k + 1 < last) { x = e[k]; y = si * e[k + 1]; e[k + 1] *= co; }
      for (let i = 0; i < n; i++) { const [b, c] = [z[i][k], z[i][k + 1]]; z[i][k] = co * b + si * c; z[i][k + 1] = co * c - si * b; }
    }
  }
  return { values: d, vectors: z };
}
