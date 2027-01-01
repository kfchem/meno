/**
 * `kekulizedBySystem`, the strict reader's question of its aromatic bonds - can they be given single and double bonds as written, and
 * with what H - answered ring system by ring system, in time that grows with the molecule: the same answer as `kekulized`'s, over the
 * dictionary's, the layout bench's and hand-picked rings - which systems it leaves without a form, and each atom's H where it leaves none;
 * and its work on a long chain of rings, counted, of one order with the molecule's size.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stepsOf } from "../../../testing/steps";
import { readSmiles } from "../smiles";
import { ABBREVIATIONS } from "../abbreviations";
import { LIGANDS } from "../ligands";
import { REAGENTS } from "../reagents";
import { implicitHydrogens } from "./hydrogens";
import { metal } from "./elements";
import { kekulized, kekulizedBySystem, systemLeft, type KekuleAtom, type KekuleBond } from "./kekule";

const bench = (path: string) =>
  (JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8")).molecules as { smiles?: string }[]).flatMap((m) => (m.smiles ? [m.smiles] : []));

/** Rings picked for what they ask: an atom that may take a double bond or not, a cation, an N-H written or not, metals, fused systems. */
const BY_HAND = [
  "c1ccbcc1",
  "Cc1ccbcc1",
  "c1cc[n+]cc1",
  "C[n+]1ccccc1",
  "c1cc[o+]cc1",
  "c1cc[se+]cc1",
  "c1cc[te+]cc1",
  "c1ccncc1",
  "c1ccnc1",
  "c1cc[nH]c1",
  "c1cncn1",
  "c1ccc2ccccc2c1",
  "c1ccc2cc3ccccc3cc2c1",
  "c1ccc2c(c1)ccc1ccccc12",
  "c1cc2ccc3cccc4ccc(c1)c2c34",
  "c1ccc2[nH]ccc2c1",
  "c1ccc2nc3ccccc3cc2c1",
  "c1cc2cccc2cc1",
  "O=c1cccccc1",
  "c1ccccc1-c1ccccc1",
  "c1cccc1",
  "c1ccccc1c1cccc1",
  "c1cc[as]cc1",
  "[te]1cccc1",
  "c1ccc2c(c1)[nH]c1ccccc12",
  "Cl[Pd](Cl)(<-n1ccccc1)<-n1ccccc1",
  "c1ccc(cc1)[Fe]",
  "[Cu]<-n1ccccc1",
  "c1ccc:2(cc1).c23ccccc3",
];

/** Each atom's H, as the reader gives them from the orders: a bracket atom's as written, a plain one's by its bonds. */
function hydrogensBy(atoms: readonly (KekuleAtom & { hs?: number })[], bonds: readonly KekuleBond[], orders: readonly number[]): number[] {
  const sum = atoms.map(() => 0);
  const toMetals = atoms.map(() => 0);
  bonds.forEach((b, k) => {
    sum[b.a1] += orders[k];
    sum[b.a2] += orders[k];
    if (metal.has(atoms[b.a2].el)) toMetals[b.a1] += orders[k];
    if (metal.has(atoms[b.a1].el)) toMetals[b.a2] += orders[k];
  });
  return atoms.map((a, i) => a.hs ?? implicitHydrogens(a.el, sum[i], a.charge ?? 0, undefined, toMetals[i]));
}

describe("aromatic bonds given single and double bonds system by system, as the reader asks", () => {
  it("answers as the whole molecule's search does: the system left without a form, and each atom's H", () => {
    const all = [
      ...BY_HAND,
      ...ABBREVIATIONS.map((a) => a.smiles),
      ...LIGANDS.map((l) => l.smiles),
      ...REAGENTS.flatMap((r) => (r.smiles ? [r.smiles] : [])),
      ...bench("scripts/layout/molecules.json"),
      ...bench("scripts/layout/heldout.json"),
    ];
    let aromatic = 0;
    const differ: string[] = [];
    for (const smiles of all) {
      const r = readSmiles(smiles, { aromatic: "lenient", overBonded: "read" });
      if (!r.bonds.some((b) => b.order === 4)) continue;
      aromatic++;
      const [by, whole] = [kekulizedBySystem(r.atoms, r.bonds), kekulized(r.atoms, r.bonds)];
      const left = [systemLeft(r.bonds, by.left), systemLeft(r.bonds, whole.left)];
      if (JSON.stringify(left[0]) !== JSON.stringify(left[1])) differ.push(`${smiles}: left ${JSON.stringify(left[0])}, the whole search ${JSON.stringify(left[1])}`);
      else if (!left[0] && JSON.stringify(hydrogensBy(r.atoms, r.bonds, by.orders)) !== JSON.stringify(hydrogensBy(r.atoms, r.bonds, whole.orders)))
        differ.push(`${smiles}: H ${hydrogensBy(r.atoms, r.bonds, by.orders)}, the whole search ${hydrogensBy(r.atoms, r.bonds, whole.orders)}`);
    }
    expect(differ).toEqual([]);
    // (most of them aromatic: the comparison is of something)
    expect(aromatic).toBeGreaterThan(150);
  });

  it("refuses what the whole search refuses, and reads what it reads - a borabenzene's B, its H hanging on its double bond, by that search", () => {
    for (const [smiles, refused] of [
      ["c1cccc1", true],
      ["c1ccnc1", true],
      ["c1cc[nH]c1", false],
      ["c1ccbcc1", false],
      ["c1cc[se+]cc1", false],
    ] as const) {
      const r = readSmiles(smiles, { aromatic: "lenient" });
      expect(kekulizedBySystem(r.atoms, r.bonds).left.length > 0, smiles).toBe(refused);
    }
    // (two B side by side in a ring of four C: a first pass through the C alone would pair them and leave each B its H; the whole search
    //  gives the two B their double bond, as it gives any atom that may take one where the ring has room - so the reader does too)
    for (const smiles of ["c1cccbb1", "b1bccc1"]) {
      const r = readSmiles(smiles, { aromatic: "lenient" });
      const [by, whole] = [kekulizedBySystem(r.atoms, r.bonds), kekulized(r.atoms, r.bonds)];
      expect(hydrogensBy(r.atoms, r.bonds, by.orders), smiles).toEqual(hydrogensBy(r.atoms, r.bonds, whole.orders));
    }
    expect(readSmiles("c1cccbb1").hydrogens).toEqual([1, 1, 1, 1, 0, 0]);
  });

  // Counted, not timed (docs/TESTING.md, *Work, not time*): a search - by system, or the whole molecule's - looks for each atom's free
  // partners with `filter`, and those calls are counted. By system, twice the rings are twice the steps; the whole search, which goes
  // over every atom again for each double bond it gives, four times. Seen to fail with `kekulized` in the place of `kekulizedBySystem`.
  it("gives a chain of rings its bonds in steps of one order with its length: twice the rings, twice the steps, not four times", () => {
    // (a para-polyphenylene of n rings: each ring's six bonds aromatic, a single bond from its 4th atom to the next ring's 1st)
    const steps = (n: number) => {
      const atoms = Array.from({ length: 6 * n }, () => ({ el: "C" }));
      const bonds = Array.from({ length: n }, (_, r) => [
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ a1: 6 * r + k, a2: 6 * r + ((k + 1) % 6), order: 4 })),
        ...(r + 1 < n ? [{ a1: 6 * r + 3, a2: 6 * (r + 1), order: 1 }] : []),
      ]).flat();
      return stepsOf((counted) => void kekulizedBySystem(counted(atoms), counted(bonds)));
    };
    // (84 493 steps at 250 rings and 168 993 at 500; the whole search 3.8 million and 14.9 million)
    expect(steps(500) / steps(250)).toBeLessThan(2.2);
  });

  it("lets the reader read a chain of rings in as few: twice the rings, twice the steps, not four times", () => {
    const steps = (n: number) => stepsOf(() => void readSmiles(`${"c1ccc(cc1)".repeat(n - 1)}c1ccccc1`));
    // (121 019 steps at 250 rings and 242 019 at 500)
    expect(steps(500) / steps(250)).toBeLessThan(2.2);
  });
});
