/**
 * The double bonds of a tetrapyrrole's rings in one form before it is laid out (docs/LAYOUT-2D.md, *Rings of rings*): whichever of its forms
 * a compound is given in - twelve for a haem, counted out by the tests' own pairing (testdata/tetrapyrroles `everyForm`) - the same is read.
 */
import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import type { LayoutInput } from "./perceive";
import { metalOfTetrapyrrole } from "./tetrapyrrole";
import { tetrapyrrolesInOneForm } from "./tetrapyrroleForm";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";
import { CHLOROPHYLLS, everyForm, GROUPS, porphyrin, VITAMIN_B12, withoutItsMetal } from "./testdata/tetrapyrroles";
import { measured } from "../../testing/timeouts";

const HAEM = fromSmiles(porphyrin(GROUPS["haem b"], "[Fe]"));
const orders = (g: LayoutInput) => g.bonds.map((b) => b.order);
const doubles = (g: LayoutInput) => g.atoms.map((_, a) => g.bonds.filter((b) => b.order === 2 && (b.a === a || b.b === a)).length);

describe("a tetrapyrrole's double bonds in one form", () => {
  it("is the same from each: a haem's twelve, a free one's two, a chlorophyll's nine, vitamin B12's four", () => {
    for (const [name, g, count] of [["haem b", HAEM, 12], ["free", withoutItsMetal(fromSmiles(porphyrin(GROUPS["haem b"], "[Fe]"))), 12], ["with its H", fromSmiles(porphyrin(GROUPS["haem b"])), 2], ["chlorophyll a", fromSmiles(CHLOROPHYLLS["chlorophyll a"]), 9], ["vitamin B12", fromSmiles(VITAMIN_B12), 4]] as const) {
      const forms = everyForm(g);
      expect(forms.length, name).toBe(count);
      expect(new Set(forms.map((f) => orders(f).join())).size, name).toBe(count);
      const read = new Set(forms.map((f) => JSON.stringify(tetrapyrrolesInOneForm(f).form)));
      expect(read.size, name).toBe(1);
      // (one of the forms it can be given in: every atom but the N with as many double bonds as it had)
      expect(forms.map((f) => orders(f).join()), name).toContain(orders(JSON.parse([...read][0]) as LayoutInput).join());
    }
  });

  it("and is the same bonds in any order of the atoms: haem b's dimethyl ester", () => {
    const ester = fromSmiles(porphyrin(GROUPS["haem b"].map((g) => (g === "CCC(=O)O" ? `${g}C` : g)), "[Fe]"));
    // (where the double bonds are, told by one drawing of it)
    const doubled = (g: LayoutInput) => asSeen(tetrapyrrolesInOneForm(g).form, layout2D(g));
    expect(new Set([ester, ...SHUFFLE_SEEDS.slice(0, 4).map((seed) => shuffled(ester, seed))].map(doubled)).size).toBe(1);
  });

  it("whichever two of its N a haem's charges are written on, and whether or not a side is marked at a double bond of its ring", () => {
    const { ns } = metalOfTetrapyrrole(HAEM)!;
    const charged = (on: readonly number[]): LayoutInput => ({ ...HAEM, atoms: HAEM.atoms.map((a, i) => (on.includes(i) ? { ...a, charge: -1 } : a)) });
    const plain = JSON.stringify(tetrapyrrolesInOneForm(HAEM).form);
    for (const on of [[ns[0], ns[2]], [ns[1], ns[3]], [ns[0], ns[1]]]) expect(JSON.stringify(tetrapyrrolesInOneForm(charged(on)).form)).toBe(plain);
    const link = HAEM.bonds.find((b) => b.order === 2 && doubles(HAEM)[b.a] === 1 && ns.every((n) => HAEM.bonds.every((c) => ![c.a, c.b].includes(n) || ![c.a, c.b].includes(b.a) || ![c.a, c.b].includes(b.b))))!;
    const beside = (end: number, other: number) => HAEM.bonds.flatMap((b) => (b.a === end ? [b.b] : b.b === end ? [b.a] : [])).find((a) => a !== other)!;
    const marked = { ...HAEM, bonds: HAEM.bonds.map((b) => (b === link ? { ...b, stereo: { refs: [beside(b.a, b.b), beside(b.b, b.a)] as [number, number], cis: true } } : b)) };
    expect(JSON.stringify(tetrapyrrolesInOneForm(marked).form)).toBe(plain);
  });

  it("and each form keeps its bonds in one drawing, the ring alike all round: zinc octaethylporphyrin and porphine in ten orders of their atoms", () => {
    for (const smiles of [porphyrin(Array(8).fill("CC"), "[Zn]"), porphyrin(Array(8).fill(""), "[Zn]"), porphyrin(Array(8).fill(""))]) {
      for (const form of everyForm(fromSmiles(smiles)).slice(0, 6)) {
        const drawn = new Set([form, ...SHUFFLE_SEEDS.map((seed) => shuffled(form, seed))].map((g) => asSeen(g, layout2D(g))));
        expect(drawn.size, smiles).toBe(1);
      }
    }
  }, measured(1_000));

  it("leaves a molecule with no such ring as it is: a phthalimide, a peptide of four residues, a cyclam's nickel", () => {
    for (const smiles of ["O=C1NC(=O)c2ccccc12", "NCC(=O)NCC(=O)NCC(=O)NCC(=O)O", "C1CN2CCN3CCCN4CCN(C1)[Ni]234"]) {
      const g = fromSmiles(smiles);
      expect(tetrapyrrolesInOneForm(g).form, smiles).toBe(g);
    }
  });

  it("so that groups which differ in nothing else are drawn alike too: haem b's dimethyl ester and zinc octaethylporphyrin", () => {
    const ester = GROUPS["haem b"].map((g) => (g === "CCC(=O)O" ? `${g}C` : g));
    for (const smiles of [porphyrin(ester, "[Fe]"), porphyrin(Array(8).fill("CC"), "[Zn]")]) {
      const pictures = everyForm(fromSmiles(smiles)).map((g) => asSeen({ ...g, bonds: g.bonds.map((b) => ({ ...b, order: 1 })) }, layout2D(g)));
      expect(new Set(pictures).size, smiles).toBe(1);
    }
  }, measured(300));
});
