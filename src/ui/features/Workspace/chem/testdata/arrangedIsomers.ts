import type { Model } from "../../store/types";

/**
 * Compounds with a centre of four or six bonds, and every isomer of each by which of its groups are across from each other: a square
 * plane's two lines, an octahedron's three. The isomers of each counted by hand from the geometry - a pair of groups named for each
 * line, "Cl-Cl H-P H-P" - and not worked out by any code. An octahedron's hand is no isomer here (docs/WORKFLOWS-FOUNDATION.md).
 */
export type Arranged = {
  name: string;
  centre: string;
  charge?: number;
  /** Its groups, each a name of `GROUPS`. */
  groups: readonly string[];
  /** Its isomers: the groups across from each other, line by line. */
  isomers: readonly string[];
};

const octahedral = (name: string, centre: string, charge: number, groups: string, ...isomers: string[]): Arranged => ({ name, centre, ...(charge ? { charge } : {}), groups: groups.split(" "), isomers });

/** Square-planar complexes with a hydrogen on the metal, and three with none. */
export const SQUARE: readonly Arranged[] = [
  octahedral("PtHCl(PMe3)2", "Pt", 0, "H Cl P P", "H-P Cl-P", "H-Cl P-P"),
  octahedral("PdHBr(PMe3)2", "Pd", 0, "H Br P P", "H-P Br-P", "H-Br P-P"),
  octahedral("PtH2(PMe3)2", "Pt", 0, "H H P P", "H-P H-P", "H-H P-P"),
  octahedral("PtHMe(PMe3)2", "Pt", 0, "H Me P P", "H-P Me-P", "H-Me P-P"),
  octahedral("RhH(CO)(PMe3)2", "Rh", 0, "H CO P P", "H-P CO-P", "H-CO P-P"),
  octahedral("PtHCl(CO)(PMe3)", "Pt", 0, "H Cl CO P", "H-Cl CO-P", "H-CO Cl-P", "H-P Cl-CO"),
  octahedral("PtHBr(NH3)(PMe3)", "Pt", 0, "H Br N P", "H-Br N-P", "H-N Br-P", "H-P Br-N"),
  octahedral("[PtH(PMe3)3]+", "Pt", 1, "H P P P", "H-P P-P"),
  octahedral("[PtHCl3]2-", "Pt", -2, "H Cl Cl Cl", "H-Cl Cl-Cl"),
  octahedral("PtCl2(NH3)2", "Pt", 0, "Cl Cl N N", "Cl-N Cl-N", "Cl-Cl N-N"),
  octahedral("PtClBr(NH3)(PMe3)", "Pt", 0, "Cl Br N P", "Cl-Br N-P", "Cl-N Br-P", "Cl-P Br-N"),
];

/** Octahedral complexes, most with hydrogens on the metal. */
export const OCTAHEDRAL: readonly Arranged[] = [
  octahedral("IrH3(PMe3)3", "Ir", 0, "H H H P P P", "H-P H-P H-P", "H-H H-P P-P"),
  octahedral("RuH2(PMe3)4", "Ru", 0, "H H P P P P", "H-P H-P P-P", "H-H P-P P-P"),
  octahedral("FeH2(CO)4", "Fe", 0, "H H CO CO CO CO", "H-CO H-CO CO-CO", "H-H CO-CO CO-CO"),
  octahedral("IrH2Cl(PMe3)3", "Ir", 0, "H H Cl P P P", "H-H Cl-P P-P", "H-Cl H-P P-P", "H-P H-P Cl-P"),
  octahedral("IrHCl2(PMe3)3", "Ir", 0, "H Cl Cl P P P", "Cl-Cl H-P P-P", "H-Cl Cl-P P-P", "H-P Cl-P Cl-P"),
  octahedral("RuHCl(CO)(PMe3)3", "Ru", 0, "H Cl CO P P P", "H-P Cl-P CO-P", "H-P Cl-CO P-P", "Cl-P H-CO P-P", "CO-P H-Cl P-P"),
  octahedral("IrH2Cl(CO)(PMe3)2", "Ir", 0, "H H Cl CO P P", "H-H P-P Cl-CO", "H-H Cl-P CO-P", "P-P H-Cl H-CO", "H-P H-P Cl-CO", "H-P H-Cl CO-P", "H-P H-CO Cl-P"),
  octahedral("[RhH(NH3)5]2+", "Rh", 2, "H N N N N N", "H-N N-N N-N"),
  octahedral("[CoCl2(NH3)4]+", "Co", 1, "Cl Cl N N N N", "Cl-N Cl-N N-N", "Cl-Cl N-N N-N"),
  octahedral("CoCl3(NH3)3", "Co", 0, "Cl Cl Cl N N N", "Cl-N Cl-N Cl-N", "Cl-Cl Cl-N N-N"),
];

/** Main-group atoms of six bonds. */
export const MAIN_GROUP: readonly Arranged[] = [
  octahedral("SF6", "S", 0, "F F F F F F", "F-F F-F F-F"),
  octahedral("SF5Cl", "S", 0, "F F F F F Cl", "F-Cl F-F F-F"),
  octahedral("SF4Cl2", "S", 0, "F F F F Cl Cl", "F-Cl F-Cl F-F", "Cl-Cl F-F F-F"),
  octahedral("SF3Cl3", "S", 0, "F F F Cl Cl Cl", "F-Cl F-Cl F-Cl", "Cl-Cl F-Cl F-F"),
  octahedral("SF4ClBr", "S", 0, "F F F F Cl Br", "F-Cl F-Br F-F", "Cl-Br F-F F-F"),
  octahedral("SF3Cl2Br", "S", 0, "F F F Cl Cl Br", "Cl-Cl F-Br F-F", "Cl-Br F-Cl F-F", "F-Cl F-Cl F-Br"),
  octahedral("[PF5H]-", "P", -1, "F F F F F H", "F-H F-F F-F"),
  octahedral("[PF4H2]-", "P", -1, "F F F F H H", "F-H F-H F-F", "H-H F-F F-F"),
  octahedral("[PF4Cl2]-", "P", -1, "F F F F Cl Cl", "F-Cl F-Cl F-F", "Cl-Cl F-F F-F"),
  octahedral("[PF2Cl2Br2]-", "P", -1, "F F Cl Cl Br Br", "F-F Cl-Cl Br-Br", "F-F Cl-Br Cl-Br", "Cl-Cl F-Br F-Br", "Br-Br F-Cl F-Cl", "F-Cl Cl-Br F-Br"),
  octahedral("SeF4Cl2", "Se", 0, "F F F F Cl Cl", "F-Cl F-Cl F-F", "Cl-Cl F-F F-F"),
  octahedral("TeF4(OMe)2", "Te", 0, "F F F F OMe OMe", "F-OMe F-OMe F-F", "OMe-OMe F-F F-F"),
  octahedral("TeF5(OMe)", "Te", 0, "F F F F F OMe", "F-OMe F-F F-F"),
  octahedral("[SiF4Cl2]2-", "Si", -2, "F F F F Cl Cl", "F-Cl F-Cl F-F", "Cl-Cl F-F F-F"),
  octahedral("[SiF3Cl3]2-", "Si", -2, "F F F Cl Cl Cl", "F-Cl F-Cl F-Cl", "Cl-Cl F-Cl F-F"),
  octahedral("[GeF4Cl2]2-", "Ge", -2, "F F F F Cl Cl", "F-Cl F-Cl F-F", "Cl-Cl F-F F-F"),
  octahedral("[AsF4Cl2]-", "As", -1, "F F F F Cl Cl", "F-Cl F-Cl F-F", "Cl-Cl F-F F-F"),
  octahedral("[SbF3Cl3]-", "Sb", -1, "F F F Cl Cl Cl", "F-Cl F-Cl F-Cl", "Cl-Cl F-Cl F-F"),
  octahedral("[SnCl4Br2]2-", "Sn", -2, "Cl Cl Cl Cl Br Br", "Cl-Br Cl-Br Cl-Cl", "Br-Br Cl-Cl Cl-Cl"),
  octahedral("[SnCl4Me2]2-", "Sn", -2, "Cl Cl Cl Cl Me Me", "Cl-Me Cl-Me Cl-Cl", "Me-Me Cl-Cl Cl-Cl"),
  octahedral("[AlF4Cl2]3-", "Al", -3, "F F F F Cl Cl", "F-Cl F-Cl F-F", "Cl-Cl F-F F-F"),
];

type Group = { atoms: readonly { el: string; charge?: number; valence?: number }[]; bonds: readonly [number, number, number][]; smiles: string };
/** A group: its atoms, the one on the centre first, its bonds, and how a SMILES writes it as a branch. */
export const GROUPS: Readonly<Record<string, Group>> = {
  H: { atoms: [{ el: "H" }], bonds: [], smiles: "[H]" },
  F: { atoms: [{ el: "F" }], bonds: [], smiles: "F" },
  Cl: { atoms: [{ el: "Cl" }], bonds: [], smiles: "Cl" },
  Br: { atoms: [{ el: "Br" }], bonds: [], smiles: "Br" },
  Me: { atoms: [{ el: "C" }], bonds: [], smiles: "C" },
  OMe: { atoms: [{ el: "O" }, { el: "C" }], bonds: [[0, 1, 1]], smiles: "OC" },
  N: { atoms: [{ el: "N", valence: 4 }], bonds: [], smiles: "[NH3]" },
  P: { atoms: [{ el: "P" }, { el: "C" }, { el: "C" }, { el: "C" }], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]], smiles: "P(C)(C)C" },
  CO: { atoms: [{ el: "C", charge: -1 }, { el: "O", charge: 1 }], bonds: [[0, 1, 3]], smiles: "[C-]#[O+]" },
};

/** The places round the centre, by the number of its bonds: which are across from each other, 0 and 1, 2 and 3, 4 and 5. */
export type Placed = { compound: Arranged; /** the group at each place */ at: readonly string[] };

/** Each isomer of `compound`, its groups at their places: a line's two at places 2k and 2k + 1. */
export const isomersOf = (compound: Arranged): Placed[] => compound.isomers.map((lines) => ({ compound, at: lines.split(" ").flatMap((line) => line.split("-")) }));

/** A run of numbers in [0, 1), the same from the same seed. */
export function numbers(seed: number): () => number {
  let x = seed * 7919 + 13;
  return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** `list` in another order. */
export function mixed<T>(list: readonly T[], next: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The isomer drawn: four groups on the X, six as six spokes, each line's two across, the lines and the ends of each in an order of
 * `next`'s, the atoms and bonds listed in another. `counted`: that many of its H's left off, counted on the centre by its valence.
 */
export function drawnAs({ compound, at }: Placed, next: () => number, counted = 0): Model {
  const lines = mixed(Array.from({ length: at.length / 2 }, (_, k) => [at[2 * k], at[2 * k + 1]]), next).map((l) => mixed(l, next));
  const first = at.length === 4 ? 45 : 30;
  const step = 360 / at.length;
  const spokes = lines.flatMap(([p, q], k) => [
    { group: p, t: first + k * step },
    { group: q, t: first + k * step + 180 },
  ]);
  let off = counted;
  const shown = spokes.filter((s) => s.group !== "H" || off-- <= 0);
  type Put = { el: string; x: number; y: number; charge?: number; valence?: number };
  const atoms: Put[] = [{ el: compound.centre, x: 0, y: 0, ...(compound.charge ? { charge: compound.charge } : {}), ...(counted ? { valence: at.length } : {}) }];
  const bonds: { a: number; b: number; order: number }[] = [];
  for (const { group, t } of shown) {
    const g = GROUPS[group];
    const base = atoms.length;
    const rad = (t * Math.PI) / 180;
    const o = { x: 1.5 * Math.cos(rad), y: 1.5 * Math.sin(rad) };
    g.atoms.forEach((a, k) => {
      const out = rad + (k - (g.atoms.length === 2 ? 1 : 2)) * (Math.PI / 3);
      atoms.push({ ...a, ...(k ? { x: o.x + 1.5 * Math.cos(out), y: o.y + 1.5 * Math.sin(out) } : o) });
    });
    bonds.push({ a: 0, b: base, order: 1 });
    for (const [p, q, order] of g.bonds) bonds.push({ a: base + p, b: base + q, order });
  }
  const order = mixed(
    atoms.map((_, i) => i),
    next,
  );
  const id = new Map(order.map((i, k) => [i, k + 1]));
  return {
    atoms: order.map((i) => ({ id: id.get(i)!, r: 0.9, ...atoms[i] })),
    bonds: mixed(bonds, next).map((b, k) => {
      const [a, c] = mixed([id.get(b.a)!, id.get(b.b)!], next);
      return { id: 1000 + k, a, b: c, order: b.order, stereo: "none" };
    }),
  } as Model;
}

/** The isomer in 3D: its groups on a square plane's or an octahedron's places, turned as `next` has it, its atoms in another order. */
export function in3d({ compound, at }: Placed, next: () => number): { atoms: { el: string; charge?: number }[]; bonds: { a1: number; a2: number; order: number }[]; xyz: number[] } {
  const axes = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const [p, q, r] = [next() * 6, next() * 6, next() * 6];
  const turned = ([x, y, z]: number[]) => {
    [x, y] = [x * Math.cos(p) - y * Math.sin(p), x * Math.sin(p) + y * Math.cos(p)];
    [y, z] = [y * Math.cos(q) - z * Math.sin(q), y * Math.sin(q) + z * Math.cos(q)];
    return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r), z];
  };
  const atoms: { el: string; charge?: number; at: number[] }[] = [{ el: compound.centre, ...(compound.charge ? { charge: compound.charge } : {}), at: [0, 0, 0] }];
  const bonds: { a1: number; a2: number; order: number }[] = [];
  at.forEach((group, k) => {
    const v = axes[k >> 1].map((x) => (k % 2 ? -x : x));
    const side = axes[((k >> 1) + 1) % 3];
    const other = axes[((k >> 1) + 2) % 3];
    const g = GROUPS[group];
    const base = atoms.length;
    g.atoms.forEach((a, j) => {
      const t = (2 * Math.PI * j) / 3 + 0.3;
      const place = j ? v.map((x, i) => (g.atoms.length === 2 ? 3.4 * x : 2.8 * x + 1.5 * (Math.cos(t) * side[i] + Math.sin(t) * other[i]))) : v.map((x) => 2.2 * x);
      atoms.push({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), at: turned(place) });
    });
    bonds.push({ a1: 0, a2: base, order: 1 });
    for (const [x, y, order] of g.bonds) bonds.push({ a1: base + x, a2: base + y, order });
  });
  const order = mixed(
    atoms.map((_, i) => i),
    next,
  );
  const to = new Map(order.map((i, k) => [i, k]));
  return {
    atoms: order.map((i) => ({ el: atoms[i].el, ...(atoms[i].charge ? { charge: atoms[i].charge } : {}) })),
    bonds: mixed(bonds, next).map((b) => ({ a1: to.get(b.a1)!, a2: to.get(b.a2)!, order: b.order })),
    xyz: order.flatMap((i) => atoms[i].at),
  };
}

/**
 * The isomer as a SMILES, its groups written in an order of `next`'s and its centre marked @SP or @OH - `marked` finds the numbers whose
 * pairs, of six places in the order written, are those asked, one of which `next` takes. `null` for it: no mark.
 */
export function smilesOf({ compound, at }: Placed, next: () => number, marked: ((mark: string, places: readonly number[]) => [number, number][] | null) | null): string {
  const order = mixed(
    at.map((_, k) => k),
    next,
  );
  const [first, ...rest] = order;
  const cls = at.length === 4 ? "SP" : "OH";
  const key = (pairs: readonly (readonly [number, number])[]) => pairs.map(([p, q]) => (p < q ? `${p},${q}` : `${q},${p}`)).sort().join(" ");
  const wanted = key(Array.from({ length: at.length / 2 }, (_, k) => [2 * k, 2 * k + 1] as const));
  const numbersOf = Array.from({ length: cls === "SP" ? 3 : 30 }, (_, k) => k + 1).filter((n) => marked && key(marked(`${cls}${n}`, order)!) === wanted);
  const mark = marked ? `@${cls}${numbersOf[Math.floor(next() * numbersOf.length)]}` : "";
  const charge = compound.charge ? `${compound.charge > 0 ? "+" : "-"}${Math.abs(compound.charge)}` : "";
  // (the first group written from its far end is not needed: each is written as a branch, the first before the centre by its own atom)
  const lead = { H: "[H]", F: "F", Cl: "Cl", Br: "Br", Me: "C", OMe: "CO", N: "[NH3]", P: "CP(C)(C)", CO: "[O+]#[C-]" }[at[first]]!;
  return `${lead}[${compound.centre}${mark}${charge}]${rest.map((k, j) => (j === rest.length - 1 ? GROUPS[at[k]].smiles : `(${GROUPS[at[k]].smiles})`)).join("")}`;
}
