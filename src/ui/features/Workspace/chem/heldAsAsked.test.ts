// Conformers held to the stereoisomer asked for, on the page's own path: a cage drawn in perspective and made as its mirror image, with a
// search that holds only the centres its block states, and one that gives a wrong stereoisomer among right ones whatever it is asked.
import { describe, expect, it } from "vitest";
import { readMolfile } from "../../../../lib/chem/ctfile";
import type { ChemClient, Conformers } from "../../../../lib/roles/client";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { blocksOf, type Block } from "./blocks3d";
import { heldAsAsked, type AskedElement } from "./heldAsAsked";
import { conformersGrowing, conformersOf, heldTo } from "./make3d";
import { elementsOf, hasConfiguration, madeAs } from "./pageMirror";

const none = { centres: [], doubles: [] };
/** Cages whose centres their drawing gives by depth alone, each of the hand that is made as the other's mirror image. */
const CAGES = [
  ["norbornan-2-ol", "O[C@H]1C[C@@H]2CC[C@H]1C2"],
  ["borneol", "CC1(C)[C@@H]2CC[C@@]1(C)[C@@H](O)C2"],
  ["alpha-pinene", "CC1=CC[C@@H]2C[C@H]1C2(C)C"],
  ["cocaine", "COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C"],
] as const;

const blockOf = (smiles: string): Block => {
  const m = drawnFromSmiles(smiles);
  return blocksOf(m, m.atoms.map((a) => a.id))[0];
};
/** How many atoms a block has a wedge out of: the centres it states to a reader of wedges. */
const stated = (molblock: string) => new Set(readMolfile(molblock)!.bonds.flatMap((b) => (b.stereo === "up" || b.stereo === "down" ? [b.a1] : []))).size;
const turned = (f: readonly number[]) => f.map((v, k) => (k % 3 === 0 ? -v : v));

/**
 * A search for `block`: each answer's first conformer the one asked for, where the drawing's depth puts its atoms, and the rest its mirror
 * image, 20 kcal/mol lower - every time (`always`), or only where the block it is given states fewer centres than the drawing shows, and
 * then not at its first answer. It keeps what it was asked.
 */
function search(block: Block, always: boolean) {
  const ct = readMolfile(block.molblock)!;
  const at = ct.atoms.map((a, i) => [a.x, a.y, block.part.atoms[i]?.z ?? 0]);
  // (what the block's wedges go to that the drawing gives no depth against its centre, an H it has to carry one above all: before or behind it)
  for (const b of ct.bonds) if ((b.stereo === "up" || b.stereo === "down") && (block.part.atoms[b.a2]?.z ?? at[b.a1][2]) === at[b.a1][2]) at[b.a2][2] = at[b.a1][2] + (b.stereo === "up" ? 1 : -1);
  // (a centre the drawing's depth lies too flat about to tell by three of its neighbours: moved to its side)
  for (const x of elementsOf(block.part, none)!) {
    const c = at[x.place.atoms[0]];
    const z = c[2];
    for (let k = 1; !x.held(at.flat()) && k <= 20; k++) c[2] = z + (k % 2 ? 0.05 : -0.05) * (k + 1);
  }
  const right = at.flat();
  expect(hasConfiguration({ frames: [right] }, block.part, none)).toBe(true);
  const asked: { mirror: boolean; stated: number }[] = [];
  const request = async (_op: string, args: { molblock: string; count?: number }) => {
    const mirror = args.molblock !== block.molblock;
    asked.push({ mirror, stated: stated(args.molblock) });
    const one = mirror ? turned(right) : right;
    const strays = always || (stated(args.molblock) < stated(block.molblock) && asked.length > 1);
    const frames = Array.from({ length: Math.min(args.count ?? 4, 4) }, (_, k) => (strays && k ? turned(one) : one));
    return {
      isomers: [
        {
          atoms: ct.atoms.map((a) => ({ el: a.symbol, charge: a.charge ?? 0 })),
          bonds: ct.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })),
          frames,
          energies: frames.map((f) => (f === one ? 0 : -20 / 627.5)),
          cip: { atoms: {}, bonds: {} },
          smiles: "C",
          how: [],
        },
      ],
    };
  };
  return { chem: { request } as unknown as ChemClient, asked };
}

const rounds = { window: 10, first: 4, most: 40 };
/** The page's three ways of asking, each the conformers it ends with. */
const WAYS: [string, (chem: ChemClient, block: Block) => Promise<Conformers>][] = [
  [
    "growing",
    async (chem, block) => {
      const g = await conformersGrowing(chem, chem, block, "one", {}, { calculations: {} } as never, rounds, () => false);
      let last = g.first[0];
      await g.rest((_k, c) => (last = c));
      return last;
    },
  ],
  ["at once", async (chem, block) => (await conformersOf(chem, chem, block, "one", {}, 4))[0]],
  ["at once, in rounds", async (chem, block) => (await conformersOf(chem, chem, block, "one", {}, 4, rounds))[0]],
];
const asideOf = (c: Conformers) => (c.how ?? []).filter((h) => h.label === "Stereo").map((h) => h.text);

describe("a cage drawn in perspective, made as its mirror image", () => {
  for (const [name, smiles] of CAGES)
    for (const [way, make] of WAYS) {
      it(`${name}, ${way}: the search is asked for every centre, and gives the one drawn alone`, async () => {
        const block = blockOf(smiles);
        expect(await madeAs(block.part, none)).toBe("mirror");
        const { chem, asked } = search(block, false);
        const made = await make(chem, block);
        expect(asked.every((a) => a.mirror && a.stated === stated(block.molblock))).toBe(true);
        expect(made.frames.every((f) => hasConfiguration({ frames: [f] }, block.part, none))).toBe(true);
        expect(asideOf(made)).toEqual([]);
      });

      it(`${name}, ${way}: of a search that gives its mirror image among its own, lower in energy, the one drawn is kept and the rest said to be set aside`, async () => {
        const block = blockOf(smiles);
        const { chem } = search(block, true);
        const made = await make(chem, block);
        expect(made.frames.length).toBeGreaterThan(0);
        expect(made.frames.every((f) => hasConfiguration({ frames: [f] }, block.part, none))).toBe(true);
        const said = asideOf(made);
        expect(said).toHaveLength(1);
        const [, aside, tried] = /^(\d+) of (\d+) came out as another stereoisomer: set aside$/.exec(said[0])!;
        expect(Number(aside)).toBe((Number(tried) * 3) / 4);
      });
    }
});

describe("what a conformer is held to", () => {
  /** A chain with one centre and one double bond. */
  const PENTENOL = "C[C@H](O)/C=C/C";
  it("a plain centre and a double bond, the mirror image's centre the other way and its double bond the same", () => {
    const part = drawnFromSmiles(PENTENOL);
    const flat = part.atoms.map((a) => [a.x, a.y, 0]);
    const held = heldTo(part, none);
    // (flat: the double bond's two sides as drawn, the centre neither way)
    expect(held.kept({ frames: [flat.flat()] }).frames).toHaveLength(1);
    expect(held.rows()).toEqual([]);
    const lift = (z: number) => flat.map((p, i) => [p[0], p[1], part.atoms[i].el === "O" ? z : 0]).flat();
    const [one, other] = [lift(1), lift(-1)];
    const right = hasConfiguration({ frames: [one] }, part, none) ? one : other;
    const wrong = right === one ? other : one;
    expect(hasConfiguration({ frames: [wrong] }, part, none)).toBe(false);
    const own = heldTo(part, none);
    expect(own.kept({ frames: [right, wrong, right], energies: [3, 1, 2] })).toEqual({ frames: [right, right], energies: [3, 2] });
    const mirror = heldTo(part, none, true);
    expect(mirror.kept({ frames: [right, wrong] }).frames).toEqual([wrong]);
    // (its double bond's far end turned over the line of the bond: Z, set aside)
    const k = part.bonds.find((b) => b.order === 2)!;
    const [a, b] = [k.a, k.b].map((id) => part.atoms.findIndex((x) => x.id === id));
    const end = part.atoms.findIndex((x, i) => i !== a && i !== b && x.el === "C" && part.bonds.filter((y) => y.a === x.id || y.b === x.id).length === 1 && part.bonds.some((y) => [y.a, y.b].includes(x.id) && ([y.a, y.b].includes(k.a) || [y.a, y.b].includes(k.b))));
    const z = [...right];
    const [ax, ay, bx, by] = [z[3 * a], z[3 * a + 1], z[3 * b], z[3 * b + 1]];
    const t = ((z[3 * end] - ax) * (bx - ax) + (z[3 * end + 1] - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2);
    z[3 * end] = 2 * (ax + t * (bx - ax)) - z[3 * end];
    z[3 * end + 1] = 2 * (ay + t * (by - ay)) - z[3 * end + 1];
    const doubles = heldTo(part, none);
    expect(doubles.kept({ frames: [right, z] }).frames).toEqual([right]);
    expect(doubles.rows()).toEqual([{ label: "Stereo", text: "1 of 2 came out as another stereoisomer: set aside" }]);
  });

  /** `smiles` drawn, its bond between the atoms at places `a` and `b` on a wedge or a hash out of `a`. */
  const wedged = (smiles: string, marks: [number, number, "up" | "down"][]) => {
    const m = drawnFromSmiles(smiles);
    const id = (i: number) => m.atoms[i].id;
    return { ...m, bonds: m.bonds.map((x) => marks.reduce((y, [a, b, stereo]) => ([x.a, x.b].includes(id(a)) && [x.a, x.b].includes(id(b)) ? { ...y, a: id(a), b: id(b), stereo } : y), x)) };
  };
  /** Frames of `part`, flat but for the atom at `up`, before the page, and at `down`, behind it - and the same seen from behind. */
  const bothWays = (part: ReturnType<typeof wedged>, up: number, down: number) => [1, -1].map((s) => part.atoms.flatMap((a, i) => [a.x, a.y, i === up ? s : i === down ? -s : 0]));

  it("a wedge at a carbon that is no centre asks nothing: two methyls on a wedge and a hash, a cyclohexanol's OH - either way round is the molecule drawn", () => {
    const gem = wedged("CC(C)(CC)CCO", [[1, 0, "up"], [1, 2, "down"]]);
    const cyclohexanol = wedged("OC1CCCCC1", [[1, 0, "up"]]);
    for (const [part, frames] of [[gem, bothWays(gem, 0, 2)], [cyclohexanol, bothWays(cyclohexanol, 0, -1)]] as const) {
      const held = heldTo(part, none);
      expect(held.kept({ frames }).frames).toHaveLength(2);
      expect(held.rows()).toEqual([]);
    }
    // (4-methylcyclohexanol, cis or trans: its two centres, each with two sides of the ring alike, tell the two apart, and are asked)
    const cis = wedged("OC1CCC(C)CC1", [[1, 0, "up"], [4, 5, "up"]]);
    const frame = (o: number, c: number) => cis.atoms.flatMap((a, i) => [a.x, a.y, i === 0 ? o : i === 5 ? c : 0]);
    expect(heldTo(cis, none).kept({ frames: [frame(1, 1), frame(1, -1)] }).frames).toEqual([frame(1, 1)]);
  });

  it("an answer none of which is as asked is given whole, for its asker to make another way or say so; those of it are set aside once one is", () => {
    const asked: AskedElement[] = [{ place: { of: "atom", atoms: [0] }, told: "other", held: (f) => f[0] > 0 }];
    const held = heldAsAsked(asked, () => "");
    const first = { frames: [[-1], [-2]] };
    expect(held.kept(first)).toBe(first);
    expect(held.rows()).toEqual([]);
    expect(held.kept({ frames: [[1], [-3]] })).toEqual({ frames: [[1]] });
    expect(held.among({ frames: [[-1], [-2], [1]] })).toEqual({ frames: [[1]] });
    expect(held.rows()).toEqual([{ label: "Stereo", text: "3 of 4 came out as another stereoisomer: set aside" }]);
    // (a later answer with none as asked brings none)
    expect(held.kept({ frames: [[-5]], energies: [1] })).toEqual({ frames: [], energies: [] });
  });
});
