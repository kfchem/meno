import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { writeMolfile } from "../../../../../lib/chem/molWriter";
import { signedVolume } from "../../../../../lib/chem/perception/stereo/geometry";
import { layout2D } from "../../../../../lib/layout/engine";
import type { LayoutInput } from "../../../../../lib/layout/perceive";
import type { Tetrahedral } from "../../../../../lib/layout/stereo";
import { fromSmiles } from "../../../../../lib/layout/testdata/fromSmiles";
import type { Bond, Model, Molecule3D } from "../../store/types";
import { forFlatReaders } from "../drawing";

/**
 * The plugin's part of a SMILES placed - reading it and drawing it flat - stood in for as chem/fromSmiles.stereo.test.ts stands in
 * for it: Meno's own reading of the SMILES, an H written as an atom ("[H]") taken as its centre's own, as a SMILES reader takes it,
 * and the engine's flat drawing, the H it draws on a ring fusion written out as an atom with its wedge, each charge as the SMILES
 * writes it - as a MOL file, and no configuration beside it. The seed of the one door's gate (chem/cleanUp.door.ts) and of its known answers (chem/oneDoor.test.ts).
 */
export function flatMolfile(smiles: string): string {
  const input = withoutH(fromSmiles(smiles));
  const out = layout2D(input);
  const k = NOMINAL_BOND_LENGTH;
  const atoms = input.atoms.map((a, i) => atom(i + 1, out.x[i] * k, out.y[i] * k, a.el, a.charge));
  const bonds: Bond[] = input.bonds.map((b, i) => ({ id: 1000 + i, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 }));
  const hOf = new Map(
    out.hydrogens.map((h) => {
      const id = 500 + atoms.length;
      atoms.push(atom(id, h.at.x * k, h.at.y * k, "H"));
      bonds.push({ id: id + 1000, a: h.on + 1, b: id, order: 1 });
      return [h.on, id] as const;
    }),
  );
  for (const w of out.wedges) {
    const to = w.to === -1 ? hOf.get(w.from)! : w.to + 1;
    const i = bonds.findIndex((b) => (b.a === w.from + 1 && b.b === to) || (b.a === to && b.b === w.from + 1));
    bonds[i] = { ...bonds[i], stereo: w.stereo, narrow: w.from + 1 };
  }
  // (a cage the engine draws in perspective, said with wedges: a file is flat)
  const drawn: Model = {
    atoms: atoms.map((a, i) => ({
      ...a,
      ...(i < input.atoms.length && out.depth[i] != null ? { z: out.depth[i]! * k } : {}),
      ...(i < input.atoms.length && out.solid[i] && input.atoms[i].tetra ? { stereoCentre: true } : {}),
    })),
    bonds,
  };
  const flat = forFlatReaders(drawn);
  return writeMolfile({ atoms: flat.atoms.map(({ id, x, y, el, charge }) => atom(id, x, y, el, charge)), bonds: flat.bonds });
}

/** No plugin at hand to draw a molecule in 3D (chem/make3d `formulaOf`). */
export const noPlugin = async () => null;

/**
 * The structure `smiles` says as a molecule in 3D to draw as a formula (chem/make3d `formulaOf`), every hydrogen an atom of it: its atoms
 * where the engine's flat drawing has them, moved off the page until each centre's places show the sense the SMILES gives it clearly, as
 * they are read (lib/chem/perception/stereo/from3d `plainSenseAt`) - its bonds as long as single ones, its angles not (nothing asks: its
 * bonds' orders are given). The bench has no allene, whose axis a flat drawing would lose.
 */
export function seedIn3d(smiles: string): Molecule3D {
  const input = withoutH(fromSmiles(smiles));
  const out = layout2D(input);
  const heavy = input.atoms.length;
  const places = input.atoms.map((_, i) => [out.x[i] * 1.5, out.y[i] * 1.5, 0] as [number, number, number]);
  const bonds = input.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order as number }));
  const around = input.atoms.map((_, i) => input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const hOf = new Map<number, number>();
  input.atoms.forEach((a, i) => {
    // (away from its atom's other bonds: where a double bond's H is)
    const away = around[i].reduce((s, n) => [s[0] - out.x[n] + out.x[i], s[1] - out.y[n] + out.y[i]], [0, 0]);
    const length = Math.hypot(...away) || 1;
    for (let k = 0; k < (a.hs ?? 0); k++) {
      if (!hOf.has(i)) hOf.set(i, places.length);
      bonds.push({ a1: i, a2: places.length, order: 1 });
      places.push([places[i][0] + away[0] / length, places[i][1] + away[1] / length, 0]);
      around[i].push(places.length - 1);
    }
  });
  const centres = input.atoms.flatMap((a, c) => {
    if (!a.tetra) return [];
    const told = a.tetra.neighbours.map((n) => (n === -1 ? hOf.get(c) ?? -1 : n));
    // (`least`: a sulfoxide's three groups stand well off one plane, or it is read as flat; a lone pair last, as an H's is: none of the atoms round it)
    const rank = (x: number) => (x === -1 ? around[c].length : around[c].indexOf(x));
    const turned = told.flatMap((x, i) => told.slice(i + 1).filter((y) => rank(x) > rank(y))).length % 2 === 1;
    const [p, q, r, s] = around[c];
    // (every three of four, each in the order that gives a tetrahedron's one sign)
    const threes = s == null ? [[p, q, r]] : [[p, q, r], [p, s, q], [p, r, s], [q, s, r]];
    return threes.map((near) => ({ c, near, sense: turned ? -a.tetra!.volume : a.tetra!.volume, least: s == null ? 0.6 : 0.3 }));
  });
  // (each atom round a centre that does not show its sense yet, moved as turns it soonest)
  for (let round = 0; round < 5000; round++) {
    let settled = true;
    for (const { c, near, sense, least } of centres) {
      const toward = (i: number) => {
        const u = [0, 1, 2].map((k) => places[i][k] - places[c][k]) as [number, number, number];
        return u.map((x) => x / Math.hypot(...u)) as [number, number, number];
      };
      const volume = () => sense * signedVolume(toward(near[0]), toward(near[1]), toward(near[2]), [0, 0, 0]);
      const now = volume();
      if (now > least) continue;
      settled = false;
      const moved = [...near, c].flatMap((i) => [0, 1, 2].map((k) => [i, k]));
      const slopes = moved.map(([i, k]) => {
        places[i][k] += 0.01;
        const slope = volume() - now;
        places[i][k] -= 0.01;
        return slope;
      });
      const steepest = Math.hypot(...slopes) || 1;
      moved.forEach(([i, k], j) => (places[i][k] += (0.05 * slopes[j]) / steepest));
    }
    if (settled) break;
    if (round === 4999) throw new Error(`no places with every centre's sense for ${smiles}`);
  }
  return {
    id: 1,
    at: { x: 0, y: 0 },
    atoms: places.map(([x, y, z], i) => ({ el: i < heavy ? input.atoms[i].el : "H", charge: (i < heavy && input.atoms[i].charge) || 0, x, y, z })),
    bonds,
  };
}

const atom = (id: number, x: number, y: number, el: string, charge?: number) => ({ id, x, y, r: 0.9, el, ...(charge ? { charge } : {}) });

/** `input` with each H written as an atom taken as its centre's own: an implicit H, -1 in the configuration. */
function withoutH(input: LayoutInput): LayoutInput {
  const degree = degreesOf(input);
  const isH = (i: number) => input.atoms[i].el === "H" && degree[i] === 1;
  const kept = input.atoms.map((_, i) => i).filter((i) => !isH(i));
  const at = new Map(kept.map((i, k) => [i, k]));
  const extra = input.atoms.map(() => 0);
  for (const b of input.bonds) {
    if (isH(b.a)) extra[b.b]++;
    else if (isH(b.b)) extra[b.a]++;
  }
  const centres = centresOf(input);
  return {
    atoms: kept.map((i, k) => {
      const { tetra: _t, ...a } = input.atoms[i];
      return { ...a, hs: (a.hs ?? 0) + extra[i], ...(centres[k] ? { tetra: centres[k] } : {}) };
    }),
    bonds: input.bonds
      .filter((b) => !isH(b.a) && !isH(b.b))
      .map(({ stereo, ...b }) => ({
        ...b,
        a: at.get(b.a)!,
        b: at.get(b.b)!,
        ...(stereo && at.has(stereo.refs[0]) && at.has(stereo.refs[1]) ? { stereo: { ...stereo, refs: [at.get(stereo.refs[0])!, at.get(stereo.refs[1])!] as const } } : {}),
      })),
  };
}

function degreesOf(input: LayoutInput): number[] {
  const degree = input.atoms.map(() => 0);
  for (const b of input.bonds) {
    degree[b.a]++;
    degree[b.b]++;
  }
  return degree;
}

/** Its centres' configurations, an H written as an atom taken as the centre's own: last, as -1, by the other atoms' order. */
function centresOf(input: LayoutInput): (Tetrahedral | undefined)[] {
  const degree = degreesOf(input);
  const isH = (i: number) => input.atoms[i].el === "H" && degree[i] === 1;
  const kept = input.atoms.map((_, i) => i).filter((i) => !isH(i));
  const at = new Map(kept.map((i, k) => [i, k]));
  return kept.map((i) => {
    const t = input.atoms[i].tetra;
    if (!t) return undefined;
    const order = t.neighbours.map((n) => (n === -1 || isH(n) ? -1 : at.get(n)!));
    const h = order.indexOf(-1);
    if (h < 0) return { neighbours: order, volume: t.volume };
    // (each place the H moves to get last turns the sense)
    const moves = order.length - 1 - h;
    return { neighbours: [...order.slice(0, h), ...order.slice(h + 1), -1], volume: (moves % 2 ? -t.volume : t.volume) as 1 | -1 };
  });
}
