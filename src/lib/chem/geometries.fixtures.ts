/**
 * Geometries made up for tests, of any structure a SMILES gives, every
 * hydrogen an atom: bonded atoms at a bond's length, atoms two bonds apart
 * at the angle their middle atom has, a double bond's ends flat, and the
 * rest kept from each other - near enough to a molecule's for which way round
 * each centre stands to be told, and no more.
 */
import type { Molecule } from "./molecule";
import { readSmiles } from "./smiles";
import { plainHydrogens } from "./smilesMeaning";

const RADII: Record<string, number> = { H: 0.31, C: 0.76, N: 0.71, O: 0.66, F: 0.6, Cl: 1.0, Br: 1.15, S: 1.05, P: 1.07, Si: 1.11 };

/** Numbers from 0 to 1, the same ones each time for a seed. */
export function numbers(seed: number): () => number {
  let s = seed * 7919 + 13;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** The structure `smiles` gives, standing as `seed` has it: which hand an open centre takes, and which side a double bond, is the seed's too. */
export function standing(smiles: string, seed = 1): Molecule {
  const read = readSmiles(smiles);
  const atoms: Molecule["atoms"] = read.atoms.map(({ el, charge, isotope }) => ({ el, x: 0, y: 0, z: 0, ...(charge ? { charge } : {}), ...(isotope ? { isotope } : {}) }));
  const bonds: Molecule["bonds"] = read.bonds.map(({ a1, a2, order }) => ({ a1, a2, order }));
  read.atoms.forEach(({ el, hs }, i) => {
    const sum = bonds.reduce((t, b) => t + (b.a1 === i || b.a2 === i ? b.order : 0), 0);
    for (let k = hs ?? plainHydrogens(el, sum) ?? 0; k > 0; k--) {
      atoms.push({ el: "H", x: 0, y: 0, z: 0 });
      bonds.push({ a1: i, a2: atoms.length - 1, order: 1 });
    }
  });
  const n = atoms.length;
  const near = atoms.map((_, i) => bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])));
  const doubles = atoms.map((_, i) => bonds.filter((b) => b.order === 2 && (b.a1 === i || b.a2 === i)).length);
  const length = (a: number, b: number) => RADII[atoms[a].el] + RADII[atoms[b].el];
  // (each pair's distance: one, or the nearer of two - or the least it may be)
  const apart = new Map<number, number[]>();
  const pair = (a: number, b: number) => Math.min(a, b) * n + Math.max(a, b);
  for (const { a1, a2 } of bonds) apart.set(pair(a1, a2), [length(a1, a2)]);
  near.forEach((ns, c) => {
    const flat = ns.length === 3 && doubles[c] === 1 && atoms[c].el !== "S";
    const cos = Math.cos(((flat ? 120 : ns.length === 2 && doubles[c] === 2 ? 180 : 109.47) * Math.PI) / 180);
    ns.forEach((a, i) =>
      ns.slice(i + 1).forEach((b) => {
        const [r, s] = [length(a, c), length(b, c)];
        if (!apart.has(pair(a, b))) apart.set(pair(a, b), [Math.sqrt(r * r + s * s - 2 * r * s * cos)]);
      }),
    );
  });
  for (const { a1, a2, order } of bonds) {
    if (order !== 2 || near[a1].length > 3 || near[a2].length > 3) continue;
    for (const a of near[a1])
      for (const b of near[a2]) {
        if (a === a2 || b === a1 || a === b || apart.has(pair(a, b))) continue;
        const [r, s, t] = [length(a, a1), length(b, a2), length(a1, a2)];
        const along = t + (r + s) / 2;
        const across = [Math.abs(r - s), r + s].map((x) => (x * Math.sqrt(3)) / 2);
        apart.set(pair(a, b), across.map((y) => Math.hypot(along, y)));
      }
  }
  const next = numbers(seed);
  const at = atoms.map(() => [0, 1, 2].map(() => (next() - 0.5) * 2 * Math.cbrt(n)));
  for (let round = 0; round < 1500; round++) {
    let most = 0;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const v = [0, 1, 2].map((k) => at[b][k] - at[a][k]);
        const d = Math.hypot(...v) || 1e-6;
        const told = apart.get(a * n + b);
        const least = atoms[a].el === "H" && atoms[b].el === "H" ? 2 : 2.4;
        if (!told && d >= least) continue;
        const want = told ? told.reduce((x, y) => (Math.abs(y - d) < Math.abs(x - d) ? y : x)) : least;
        if (told) most = Math.max(most, Math.abs(want - d));
        for (let k = 0; k < 3; k++) {
          const move = (0.4 * (want - d) * v[k]) / d;
          at[a][k] -= move;
          at[b][k] += move;
        }
      }
    if (most < 0.005 && round > 50) break;
  }
  return { atoms: atoms.map((a, i) => ({ ...a, x: at[i][0], y: at[i][1], z: at[i][2] })), bonds };
}

/** The atoms on `b`'s side of its bond to `a`: null where a ring joins the two. */
function sideOf(m: Molecule, a: number, b: number): Set<number> | null {
  const side = new Set([b]);
  for (const x of side) for (const { a1, a2 } of m.bonds) {
    const y = a1 === x ? a2 : a2 === x ? a1 : -1;
    if (y < 0 || (x === b && y === a)) continue;
    if (y === a) return null;
    side.add(y);
  }
  return side;
}

/** Another conformer of `m`: each single bond that is in no ring turned, by as much as `seed` gives - so that every centre and every double bond stands as it stood. */
export function turned(m: Molecule, seed: number): Molecule {
  const next = numbers(seed);
  const atoms = m.atoms.map((a) => ({ ...a }));
  for (const { a1, a2, order } of m.bonds) {
    const side = order === 1 ? sideOf(m, a1, a2) : null;
    if (!side || side.size < 2 || side.size > m.atoms.length - 2) continue;
    const [p, q] = [atoms[a1], atoms[a2]];
    const by = 2 * Math.PI * next();
    const l = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    const [x, y, z] = [(q.x - p.x) / l, (q.y - p.y) / l, (q.z - p.z) / l];
    const [c, s] = [Math.cos(by), Math.sin(by)];
    for (const i of side) {
      const [u, v, w] = [atoms[i].x - p.x, atoms[i].y - p.y, atoms[i].z - p.z];
      const along = (x * u + y * v + z * w) * (1 - c);
      atoms[i].x = p.x + u * c + (y * w - z * v) * s + x * along;
      atoms[i].y = p.y + v * c + (z * u - x * w) * s + y * along;
      atoms[i].z = p.z + w * c + (x * v - y * u) * s + z * along;
    }
  }
  return { atoms, bonds: m.bonds };
}

/** Structures that turn about their bonds, and with much in them alike: each by its name. */
export const FLEXIBLE: readonly (readonly [name: string, smiles: string])[] = [
  ["ethanol", "CCO"],
  ["2-butanol", "CC(O)CC"],
  ["triethylamine", "CCN(CC)CC"],
  ["3-ethylpentane", "CCC(CC)CC"],
  ["isobutane", "CC(C)C"],
  ["neopentane", "CC(C)(C)C"],
  ["cyclohexanol", "OC1CCCCC1"],
  ["cyclohexane", "C1CCCCC1"],
  ["1,2-dimethylcyclohexane", "CC1CCCCC1C"],
  ["decalin", "C1CCC2CCCCC2C1"],
  ["cyclodecane", "C1CCCCCCCCC1"],
  ["dimethyl sulfoxide", "CS(=O)C"],
  ["methyl phenyl sulfoxide", "CS(=O)C1=CC=CC=C1"],
  ["glycerol", "OCC(O)CO"],
  ["2-butene", "CC=CC"],
  ["2-methyl-1-butene", "CCC(C)=C"],
  ["triphenylmethane", "C1=CC=CC=C1C(C2=CC=CC=C2)C3=CC=CC=C3"],
  ["N-methylpiperidine", "CN1CCCCC1"],
  ["N,N-dimethylformamide", "CN(C)C=O"],
  ["dimethyl tartrate", "COC(=O)C(O)C(O)C(=O)OC"],
  ["tert-butyl glycinate", "CC(C)(C)OC(=O)CN"],
  ["N-methylguanidine", "CN=C(N)N"],
  ["dimethyl(2-hydroxyethyl)ammonium", "C[NH+](C)CCO"],
  ["diethyl phosphate", "CCOP(=O)([O-])OCC"],
  ["nitromethane", "C[N+](=O)[O-]"],
  ["alanylalanine", "CC(N)C(=O)NC(C)C(=O)O"],
  ["ethanol, one hydrogen a deuterium", "[2H]C(C)O"],
  ["2,2'-dimethylbiphenyl", "CC1=CC=CC=C1C2=CC=CC=C2C"],
  ["diethyl ether", "CCOCC"],
  ["dimethyl malonate", "COC(=O)CC(=O)OC"],
  ["three waters", "O.O.O"],
  ["methanol and two waters", "CO.O.O"],
];
