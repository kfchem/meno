import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import type { LayoutInput } from "../layout/perceive";
import { shuffled } from "../layout/testdata/shuffled";
import { measured } from "../../testing/timeouts";
import { identityText, type IdentityInput } from "./identity";
import { lonePairCentres } from "./lonePairCentres";
import { smilesWritten } from "./smiles";

/**
 * A centre with a lone pair - a small ring's N, a cage's, P, S, Se - keeps its @ or @@ in the SMILES Meno writes, whichever order the
 * structure's atoms are in. A reader takes such a centre two ways where the text begins with it or closes a ring at it, so Meno writes
 * neither (docs/FILE-IO.md): there is another way round the ring to write, unless every bond of a ring is on such a centre. Known
 * answers: each structure is one compound however its atoms are ordered, so its text read back is the compound it was written from.
 */

/** How many other orders of its atoms and bonds each structure is written in. */
const ORDERS = 200;

const compound = (g: LayoutInput) => identityText(g as IdentityInput);

const written = (g: LayoutInput) =>
  smilesWritten(
    g.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.tetra ? { tetra: { neighbours: [...a.tetra.neighbours], volume: a.tetra.volume } } : {}) })),
    g.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order })),
  );

/** `g` as it is and in its other orders. */
const orders = (g: LayoutInput) => [g, ...Array.from({ length: ORDERS }, (_, k) => shuffled(g, (k + 1) * 7919))];

/** Its texts, of all its orders, that leave a configuration out, and those that read back as another compound. */
function amiss(g: LayoutInput): { left: string[]; another: string[] } {
  const is = compound(g);
  const texts = orders(g).map(written);
  return {
    left: texts.filter((w) => w.unwritten.centres.length).map((w) => w.text),
    another: texts.filter((w) => compound(smilesInput(w.text)) !== is).map((w) => w.text),
  };
}

/** `g` with its atom `i`, if it has a configuration, turned over. */
const turnedOver = (g: LayoutInput, i: number): LayoutInput => ({ ...g, atoms: g.atoms.map((a, k) => (k === i && a.tetra ? { ...a, tetra: { ...a.tetra, volume: a.tetra.volume === 1 ? -1 : 1 } } : a)) });

/** The atoms of `g` that Meno takes for centres by a lone pair. */
function byLonePair(g: LayoutInput): number[] {
  const at = lonePairCentres(g.atoms.map((a) => ({ el: a.el, charge: a.charge, hs: a.hs })), g.bonds);
  return g.atoms.flatMap((_, i) => (at(i) ? [i] : []));
}

/** The structure of `smiles` with each of its lone pairs' centres given a configuration, in every way: all of them the first way, then each turn of them. */
function eachWay(smiles: string): LayoutInput[] {
  const g = smilesInput(smiles);
  const centres = byLonePair(g).filter((i) => !g.atoms[i].tetra);
  return Array.from({ length: 1 << centres.length }, (_, bits) => ({
    ...g,
    atoms: g.atoms.map((a, i) => {
      const k = centres.indexOf(i);
      return k < 0 ? a : { ...a, tetra: { neighbours: g.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])), volume: (bits >> k) & 1 ? (1 as const) : (-1 as const) } };
    }),
  }));
}

describe("a lone pair's centre keeps its configuration in the SMILES written, in any order of the atoms", () => {
  it.each([
    // (an N in a three-membered ring with an O, N or halogen on it turns over so slowly that its two forms are isomers: by hand, two
    //  centres and no symmetry, four stereoisomers of 1-chloro-2-methylaziridine)
    ["1-chloro-2-methylaziridine, its methyl and Cl on two sides of the ring", "C[C@H]1[N@](Cl)C1"],
    ["and on one side", "C[C@H]1[N@@](Cl)C1"],
    ["1-chloro-2,2-dimethylaziridine, its N the one centre", "C1[N@](Cl)C1(C)C"],
    ["an N-methoxy aziridine", "C1[N@](OC)C1(C)C"],
    ["an oxaziridine", "CC1(CC)[N@](C)O1"],
    ["an oxaziridine with a centre at C too", "C[C@H]1[N@](C(C)(C)C)O1"],
    ["a diaziridine with one of its N given", "C[N@](N1C)C1(C)CC"],
    // (both N held by the CH2 between them: two forms, mirror images)
    ["Troger's base", "C([N@](C1)c2ccc(C)cc23)[N@](C3)c4ccc(C)cc41"],
    ["its mirror image", "C([N@@](C1)c2ccc(C)cc23)[N@@](C3)c4ccc(C)cc41"],
    ["a phosphine", "C[P@](CC)c1ccccc1"],
    ["a phosphirane", "C[C@H]1[P@](C)C1"],
    ["a phospholane", "C[C@H]1[P@](C)CCC1"],
    ["a sulfoxide", "C[S@](=O)CC"],
    ["a ring's sulfoxide", "C[C@H]1CCC[S@]1=O"],
    ["a thiirane's oxide", "C[C@H]1C[S@]1=O"],
    ["a ring's sulfonium", "C[C@H]1[S@+](C)CCC1"],
    ["a selenoxide", "C[Se@](=O)c1ccccc1"],
    // (each of the molecules of one text begins it anew, or follows a dot: none with its centre)
    ["two sulfoxides", "C[S@](=O)CC.C[S@@](=O)CC"],
    ["two aziridines and a third", "C[C@H]1[N@](Cl)C1.C[C@@H]1[N@](Cl)C1.C1[N@](Cl)C1(C)C"],
  ])("%s: %s", { timeout: measured(1_500) }, (_, smiles) => {
    const g = smilesInput(smiles);
    expect(amiss(g)).toEqual({ left: [], another: [] });
    // (and turned over at that centre it is another compound, so that a mark lost or turned would have been seen)
    const all = byLonePair(g).filter((i) => g.atoms[i].tetra);
    expect(all.length).toBeGreaterThan(0);
    for (const i of all) expect(compound(turnedOver(g, i))).not.toBe(compound(g));
  });

  // (an N where rings meet cannot turn over. Its configuration goes with the carbons' where the cage has any, as in quinine; given of itself,
  //  either way, it is written)
  it.each([
    ["2-methylquinuclidine", "CC1CC2CCN1CC2", 2],
    ["quinine", "C=C[C@H]1CN2CC[C@H]1C[C@H]2[C@@H](O)c1ccnc2ccc(OC)cc12", 2],
    ["a methyl-1-azabicyclo[2.2.1]heptane", "CC1CN2CCC1C2", 2],
    ["a methyl-1-azabicyclo[3.2.1]octane", "CC1CC2CCN(C1)C2", 2],
    ["2-methyl-1,4-diazabicyclo[2.2.2]octane, both its N", "CC1CN2CCN1CC2", 4],
    ["2-methyl-1,4-diazabicyclo[2.2.1]heptane, both its N", "CC1CN2CCN1C2", 4],
    ["a phosphorus where rings meet", "CC1CP2CCC1C2", 2],
    ["an N-fluoro aziridine on a six-membered ring", "FN1C2CCCCC12", 2],
    ["two N-chloro aziridines on one chain", "ClN1CC1CC1CN1Cl", 4],
    ["two oxaziridines that share their carbon", "CN1OC11ON1C", 4],
  ])("%s, its N or P given either way: %s", { timeout: measured(3_000) }, (_, smiles, ways) => {
    const each = eachWay(smiles);
    expect(each).toHaveLength(ways);
    for (const g of each) expect(amiss(g)).toEqual({ left: [], another: [] });
  });

  // (every bond of a diaziridine's ring is on one of its two N, so whichever closes it, closes it at an N: with both given, one is not
  //  written, whatever the text. So by hand: of three N in a ring, two; of a cage's N, as few as leave no ring all of whose bonds
  //  are on the others - one of triazaadamantane's three, two of hexamethylenetetramine's four)
  it.each([
    ["a diaziridine", "CN1N(C)C1(C)CC", 1],
    ["a triaziridine", "CN1N(C)N1C", 2],
    ["1,2-diphosphirane", "CP1P(C)C1", 1],
    ["1,3-diphosphetane", "CP1CP(C)C1", 1],
    ["two such rings that share a P", "CP1CP2CP(C)C12", 1],
    ["two pairs of such rings", "CP1CP2CP(C)C12CCC34P(C)CP3CP4C", 2],
    ["1,3,5-triazaadamantane", "CC12CN3CN(C1)CN(C3)C2", 1],
    ["hexamethylenetetramine", "C1N2CN3CN1CN(C2)C3", 2],
  ])("%s with all given has as few left out as can be, each said, and the rest right: %s", { timeout: measured(3_000) }, (_, smiles, fewest) => {
    const g = eachWay(smiles)[0];
    for (const h of orders(g)) {
      const { text, unwritten } = written(h);
      expect(unwritten.centres, text).toHaveLength(fewest);
      const said = new Set(unwritten.centres);
      const kept: LayoutInput = { ...h, atoms: h.atoms.map((a, i) => (said.has(i) ? { ...a, tetra: undefined } : a)) };
      expect(compound(smilesInput(text)), text).toBe(compound(kept));
    }
  });

  it.each([
    ["ethyl(methyl)chloramine", "CCN(C)Cl"],
    ["1,2-dimethylaziridine", "C[C@H]1N(C)C1"],
    ["1,2-dimethylpyrrolidine", "C[C@H]1N(C)CCC1"],
  ])("%s, whose N turns over freely, is given no configuration at it: %s", { timeout: measured(1_500) }, (_, smiles) => {
    const g = smilesInput(smiles);
    expect(byLonePair(g)).toEqual([]);
    expect(amiss(g)).toEqual({ left: [], another: [] });
    for (const h of orders(g)) expect(written(h).text).not.toMatch(/\[N/);
  });
});
