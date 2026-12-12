import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { writeMolfile } from "../../../../../lib/chem/molWriter";
import { layout2D } from "../../../../../lib/layout/engine";
import type { LayoutInput } from "../../../../../lib/layout/perceive";
import type { Tetrahedral } from "../../../../../lib/layout/stereo";
import { fromSmiles } from "../../../../../lib/layout/testdata/fromSmiles";
import type { Bond, Model } from "../../store/types";
import { editorModelOf, processFileContent } from "../../utils/io";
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

/**
 * The structure `smiles` says as a molecule in 3D to draw as a formula (chem/make3d `formulaOf`), and the plugin that draws it: its heavy
 * atoms where the seed's flat drawing has them, in the page's plane (the bench has no allene, whose axis that would lose), the whole of
 * it without its H's; the plugin's drawing of it the seed's own (`flatMolfile`), with no configuration beside it.
 */
export async function seedIn3d(smiles: string): Promise<{ molecule: object; chem: { request: () => Promise<{ molblock: string; perceived: true }> } }> {
  const molblock = flatMolfile(smiles);
  const seed = editorModelOf((await processFileContent("seed.mol", molblock)).model);
  const heavy = seed.atoms.filter((a) => a.el !== "H");
  const at = new Map(heavy.map((a, i) => [a.id, i]));
  const molecule = {
    id: 1,
    at: { x: 0, y: 0 },
    atoms: heavy.map((a) => ({ el: a.el, charge: a.charge ?? 0, x: a.x, y: a.y, z: 0 })),
    bonds: seed.bonds.filter((b) => at.has(b.a) && at.has(b.b)).map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order })),
    wholeWithoutH: true,
  };
  return { molecule, chem: { request: async () => ({ molblock, perceived: true }) } };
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
