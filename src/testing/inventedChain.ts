/**
 * Small invented chains for tests, as a PDB entry gives them: residues by
 * name, each atom at the lengths and angles its bonds ask for and nothing
 * else meant by how the chain lies - the bonds' lengths and angles are
 * brought about by moving the atoms a little at a time (each two atoms a
 * bond or an angle apart towards that distance, the others apart), from
 * places drawn from a seed. No entry's coordinates are copied.
 */
import { chainHydrogens, chainsSurvey, type SiteKind } from "../lib/chem/chainHydrogens";
import { RESIDUES } from "../lib/chem/chainResidues";
import { readStructures, type FileMolecule3D } from "../lib/io/structures";

export type InventedResidue = {
  name: string;
  chain?: string;
  seq?: number;
  /** Atoms left out of the entry. */
  without?: string[];
  /** Not bonded to the residue before it: a gap. */
  gap?: true;
  /** Its last atom there too (OXT, OP3). */
  end?: true;
};
export type InventedLink = [number, string, number, string];
export type InventedMetal = { el: string; to: [number, string][] };
export type InventedExtra = {
  /** Bonds between residues beside the chain's own, each in a LINK record too, as an entry has them. */
  links?: InventedLink[];
  metals?: InventedMetal[];
  /** A water far from the chain. */
  water?: boolean;
  /** Waters each so far, in ångströms, from an atom, on the side its neighbours leave. */
  waters?: [number, string, number][];
  /** Residues with a second position of each atom. */
  second?: number[];
  /** Another residue found at one's place, in the other alternate location: of its atoms, those the first has. Listed after it, or in turn with it. */
  either?: { at: number; name: string; inTurn?: true };
  /** Lines before its atoms. */
  head?: string[];
};

type P = { x: number; y: number; z: number };
type Atom = P & { residue: number; name: string; el: string; metal?: true };

const LENGTH: Record<string, number> = { "C C": 1.53, "C N": 1.47, "C O": 1.43, "C S": 1.81, "S S": 2.04, "O P": 1.6, "C Se": 1.95, "N O": 1.4 };
const FLAT_LENGTH: Record<string, number> = { "C C": 1.39, "C N": 1.34, "C O": 1.24 };

/** An invented entry's text. */
export function inventedPdb(residues: InventedResidue[], extra: InventedExtra = {}): string {
  const atoms: Atom[] = [];
  const at = (r: number, n: string) => atoms.findIndex((a) => a.residue === r && a.name === n);
  const bonds: [number, number][] = [];
  const double = new Set<number>();
  residues.forEach((res, r) => {
    const kind = RESIDUES.get(res.name)!;
    const names = [...kind.atoms.keys(), ...(res.end ? [kind.type === "protein" ? "OXT" : "OP3"] : [])];
    names.forEach((name, k) => atoms.push({ residue: r, name, el: kind.atoms.get(name) ?? "O", x: r * 6 + rand(r, k, 0) * 4, y: rand(r, k, 1) * 4, z: rand(r, k, 2) * 4 }));
    for (const b of kind.bonds) {
      bonds.push([at(r, b.a), at(r, b.b)]);
      if (b.order === 2 && b.a !== "P") double.add(at(r, b.a)).add(at(r, b.b));
    }
    if (res.end) bonds.push(kind.type === "protein" ? [at(r, "C"), at(r, "OXT")] : [at(r, "P"), at(r, "OP3")]);
    if (r && !res.gap && (res.chain ?? "A") === (residues[r - 1].chain ?? "A")) bonds.push([at(r - 1, RESIDUES.get(residues[r - 1].name)!.links.after!), at(r, kind.links.before!)]);
  });
  for (const [r, a, s, b] of extra.links ?? []) bonds.push([at(r, a), at(s, b)]);
  for (const m of extra.metals ?? []) {
    const i = atoms.length;
    const [r, n] = m.to[0];
    atoms.push({ residue: -1, name: m.el.toUpperCase(), el: m.el, metal: true, x: atoms[at(r, n)].x + 1, y: atoms[at(r, n)].y + 5, z: atoms[at(r, n)].z });
    for (const [s, a] of m.to) bonds.push([at(s, a), i]);
  }
  const near = atoms.map(() => [] as number[]);
  for (const [p, q] of bonds) {
    near[p].push(q);
    near[q].push(p);
  }
  // (a nitrogen beside a double bond is flat with it)
  const flat = atoms.map((a, i) => double.has(i) || (a.el === "N" && near[i].some((j) => double.has(j))));
  /** The size of the least ring an angle a-b-c is in: 5 or 6, or none. */
  const ring = (a: number, b: number, c: number): number => {
    let edge = [a];
    const seen = new Set([a, b]);
    for (let n = 3; n <= 6; n++) {
      edge = edge.flatMap((i) => near[i]).filter((j) => !seen.has(j));
      if (edge.includes(c)) return n;
      edge.forEach((j) => seen.add(j));
    }
    return 0;
  };
  const angle = (a: number, b: number, c: number) => {
    const n = ring(a, b, c);
    if (flat[b]) {
      if (n) return ((n - 2) * 180) / n;
      return near[b].some((i) => near[b].some((j) => i !== j && ring(i, b, j) === 5)) && !(near[b].length === 3 && near[b].every((i) => near[b].every((j) => i === j || ring(i, b, j)))) ? 126 : 120;
    }
    if (atoms[b].el === "S") return 103;
    return n === 5 ? 104 : 109.5;
  };
  const lengthOf = (p: number, q: number) => {
    if (atoms[p].metal || atoms[q].metal) return 2.1;
    const key = [atoms[p].el, atoms[q].el].sort().join(" ");
    return (flat[p] && flat[q]) || (key === "C O" && (flat[p] || flat[q]) && near[atoms[p].el === "O" ? p : q].length === 1) ? FLAT_LENGTH[key] : LENGTH[key];
  };
  type Tie = [number, number, number, boolean];
  const ties: Tie[] = bonds.map(([p, q]) => [p, q, lengthOf(p, q), true]);
  const tied = new Set(bonds.map(([p, q]) => `${Math.min(p, q)} ${Math.max(p, q)}`));
  atoms.forEach((b, i) => {
    for (const p of near[i])
      for (const q of near[i]) {
        if (p >= q || tied.has(`${p} ${q}`)) continue;
        tied.add(`${p} ${q}`);
        if (b.metal || atoms[p].metal || atoms[q].metal) ties.push([p, q, 3.1, false]);
        else {
          const [u, v, w] = [lengthOf(p, i), lengthOf(i, q), (angle(p, i, q) * Math.PI) / 180];
          ties.push([p, q, Math.sqrt(u * u + v * v - 2 * u * v * Math.cos(w)), true]);
        }
      }
  });
  for (let p = 0; p < atoms.length; p++) for (let q = p + 1; q < atoms.length; q++) if (!tied.has(`${p} ${q}`)) ties.push([p, q, near[p].some((i) => near[i].some((j) => near[j].includes(q))) ? 2.75 : 3.3, false]);
  for (let step = 0; step < 1500; step++)
    for (const [p, q, d, both] of ties) {
      const [a, b] = [atoms[p], atoms[q]];
      const [x, y, z] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const now = Math.hypot(x, y, z) || 1e-6;
      if (!both && now >= d) continue;
      const k = ((now - d) / now) * (both ? 0.5 : 0.2 * Math.max(0, 1 - step / 1100));
      a.x += x * k;
      a.y += y * k;
      a.z += z * k;
      b.x -= x * k;
      b.y -= y * k;
      b.z -= z * k;
    }
  const lines: string[] = [...(extra.head ?? [])];
  for (const [r, a, s, b] of extra.links ?? []) {
    const [p, q] = [[r, a] as const, [s, b] as const].map(([k, n]) => `${` ${n}`.padEnd(4)} ${residues[k].name.padStart(3)} ${residues[k].chain ?? "A"}${String(residues[k].seq ?? k + 1).padStart(4)} `);
    lines.push(`LINK        ${p}${" ".repeat(15)}${q}     1555   1555`);
  }
  let serial = 0;
  const write = (record: string, name: string, alt: string, res: string, chain: string, seq: number, p: P, el: string, occupancy = 1) => lines.push(atomLine(++serial, { record, name, alt, res, chain, seq, at: p, el, occupancy }));
  atoms.forEach((a) => {
    if (a.metal) return;
    const res = residues[a.residue];
    if (res.without?.includes(a.name)) return;
    const either = extra.either?.at === a.residue ? extra.either : null;
    const two = extra.second?.includes(a.residue) || either;
    const seq = res.seq ?? a.residue + 1;
    write(res.name === "MSE" || RESIDUES.get(res.name)!.type === "cap" ? "HETATM" : "ATOM", a.name, two ? "A" : " ", res.name, res.chain ?? "A", seq, a, a.el, two ? 0.6 : 1);
    // (its second position a little way off, as another of a side chain's places is)
    if (either) {
      const other = () => atoms.filter((b) => b.residue === a.residue && RESIDUES.get(either.name)!.atoms.get(b.name) === b.el && (!either.inTurn || b === a));
      if (either.inTurn || atoms[atoms.indexOf(a) + 1]?.residue !== a.residue) for (const b of other()) write("ATOM", b.name, "B", either.name, res.chain ?? "A", seq, { x: b.x + 0.12, y: b.y, z: b.z }, b.el, 0.4);
    } else if (two) write("ATOM", a.name, "B", res.name, res.chain ?? "A", seq, { x: a.x + 0.4, y: a.y + 0.4, z: a.z }, a.el, 0.4);
  });
  atoms.forEach((a, i) => a.metal && write("HETATM", a.name, " ", a.name, "A", 900 + i, a, a.el));
  (extra.waters ?? []).forEach(([r, n, d], k) => {
    const i = at(r, n);
    const a = atoms[i];
    const away = near[i].reduce((s, j) => ({ x: s.x + a.x - atoms[j].x, y: s.y + a.y - atoms[j].y, z: s.z + a.z - atoms[j].z }), { x: 0, y: 0, z: 0 });
    const size = Math.hypot(away.x, away.y, away.z);
    write("HETATM", "O", " ", "HOH", "A", 950 + k, { x: a.x + (away.x / size) * d, y: a.y + (away.y / size) * d, z: a.z + (away.z / size) * d }, "O");
  });
  if (extra.water) write("HETATM", "O", " ", "HOH", "A", 990, { x: -12, y: -12, z: -12 }, "O");
  return `${lines.join("\n")}\nEND\n`;
}

/** A number between nought and one, the same each time for the same three. */
function rand(a: number, b: number, c: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + 1) * 43758.5453;
  return s - Math.floor(s);
}

/** An invented entry as Meno opens it: its atoms and bonds, and its chains. */
export function inventedChain(...a: Parameters<typeof inventedPdb>): FileMolecule3D & { biopolymer: NonNullable<FileMolecule3D["biopolymer"]> } {
  const m = readStructures("pdb", "invented.pdb", inventedPdb(...a)).molecules3d?.[0];
  return m as FileMolecule3D & { biopolymer: NonNullable<FileMolecule3D["biopolymer"]> };
}

/** An atom as an entry lists it. */
export type ListedAtom = { record?: string; name: string; alt?: string; res: string; chain?: string; seq: number; at: P; el: string; occupancy?: number };

function atomLine(serial: number, { record = "ATOM", name, alt = " ", res, chain = "A", seq, at, el, occupancy = 1 }: ListedAtom): string {
  const shown = el.length === 1 && name.length < 4 ? ` ${name.padEnd(3)}` : name.padEnd(4);
  const n = (v: number, w: number, d: number) => v.toFixed(d).padStart(w);
  return `${record.padEnd(6)}${String(serial).padStart(5)} ${shown}${alt}${res.padStart(3)} ${chain}${String(seq).padStart(4)}    ${n(at.x, 8, 3)}${n(at.y, 8, 3)}${n(at.z, 8, 3)}${n(occupancy, 6, 2)}${n(10, 6, 2)}          ${el.toUpperCase().padStart(2)}`;
}

/** An entry of atoms as they are listed, as Meno opens it. */
export function listedEntry(atoms: readonly ListedAtom[], head: readonly string[] = []): ReturnType<typeof inventedChain> {
  const text = [...head, ...atoms.map((a, i) => atomLine(i + 1, a)), "END", ""].join("\n");
  return readStructures("pdb", "listed.pdb", text).molecules3d![0] as ReturnType<typeof inventedChain>;
}

/** An invented chain that has its hydrogens, as Meno gives them (lib/chem/chainHydrogens; a site as it stands at first, a histidine's on its delta nitrogen, or by kind), as atoms to list: the heavy ones, and the hydrogens. */
export function wholeChain(residues: InventedResidue[], by: Partial<Record<SiteKind, string>> = {}, extra: InventedExtra = {}): { heavy: ListedAtom[]; hydrogens: ListedAtom[] } {
  const m = inventedChain(residues, extra);
  const { names, residueOf, residues: its } = m.biopolymer;
  const listed = (i: number, name: string, el: string, { x, y, z }: P): ListedAtom => {
    const r = its[residueOf[i]];
    return { record: r.standard ? "ATOM" : "HETATM", name, res: r.name, chain: r.chain, seq: r.seq, at: { x, y, z }, el };
  };
  const { hydrogens } = chainHydrogens(m, chainsSurvey(m).sites.map((s) => by[s.kind] ?? s.start ?? "delta"))!;
  return { heavy: m.atoms.map((a, i) => listed(i, names[i], a.el, a)), hydrogens: hydrogens.map((h) => listed(h.on, h.name, "H", h)) };
}

/** Each residue's hydrogens after its other atoms, as an entry lists them. */
export function byResidue({ heavy, hydrogens }: { heavy: readonly ListedAtom[]; hydrogens: readonly ListedAtom[] }): ListedAtom[] {
  const same = (a: ListedAtom, b: ListedAtom | undefined) => a.seq === b?.seq && a.chain === b.chain;
  return heavy.flatMap((a, i) => (same(a, heavy[i + 1]) ? [a] : [a, ...hydrogens.filter((h) => same(h, a))]));
}
