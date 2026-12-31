/**
 * One compound, one key (./stereoIn3d): many conformers of each, found by Meno's own search (./conformers3d) and brought to rest in its own
 * force field (./forcefield), read with the orders of their bonds and with none, as a file of coordinates gives them. And as many keys as a
 * structure has stereoisomers where its drawing leaves them open: the numbers are counted by hand.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { plainReference, structureOf } from "./conformers3d/plainGeometry.fixtures";
import { readyFor, tries } from "./conformers3d/tries";
import { fieldFor } from "./forcefield/fieldFor";
import { settled } from "./forcefield/settle";
import { numbers } from "./geometries.fixtures";
import { stereoIn3d, type StereoIn3d } from "./stereoIn3d";

type Solid = { atoms: { el: string; charge?: number }[]; bonds: { a1: number; a2: number; order: number }[]; xyz: number[] };

/** `count` conformers of the structure `smiles` says: at rest in the field, or, `asFound`, as the search's first half left them. */
function conformers(smiles: string, count: number, asFound = false): Solid[] {
  const s = structureOf(smiles);
  const ready = readyFor(s, plainReference(s));
  if ("refused" in ready) throw new Error(ready.refused);
  const chosen = fieldFor(s, "MMFF94s");
  if ("refused" in chosen) throw new Error(chosen.refused.join());
  const atoms = s.atoms.map(({ el, charge }) => ({ el, ...(charge ? { charge } : {}) }));
  const bonds = s.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order }));
  const out: Solid[] = [];
  for (const t of tries(ready, { seed: 1, wanted: count, most: 3 * count })) {
    if (!t.places) continue;
    const end = asFound ? { places: t.places } : settled((x, g) => chosen.field.energy(x, g), t.places, { steps: 300 });
    if ("refused" in end) throw new Error(end.refused.join());
    out.push({ atoms, bonds, xyz: [...end.places] });
  }
  expect(out).toHaveLength(count);
  return out;
}

/** The same places, every bond single and no charge given; each coordinate moved by up to `by` angstroms, as another method's would be. */
const bare = (m: Solid, by = 0, next = numbers(7)): Solid => ({ atoms: m.atoms.map(({ el }) => ({ el })), bonds: m.bonds.map((b) => ({ ...b, order: 1 })), xyz: m.xyz.map((v) => v + 2 * by * (next() - 0.5)) });

/** What is read of it: its key, or, where that is no answer, why. */
const read = (m: Solid, stated?: [number, number][]) => {
  const r: StereoIn3d = stereoIn3d(m.atoms, m.bonds, m.xyz, stated);
  if ("error" in r) return r.error;
  return r.elements.every((e) => e.specified) ? r.key : `open: ${JSON.stringify(r.elements.filter((e) => !e.specified))}`;
};
const keysOf = (ms: readonly Solid[], stated?: [number, number][]) => [...new Set(ms.map((m) => read(m, stated)))];

const BINOL = "Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12";

const COMPOUNDS: Record<string, [name: string, smiles: string][]> = {
  "a biaryl or an anilide, no axis stated": [
    ["BINOL", BINOL],
    ["2,2'-dimethylbiphenyl", "Cc1ccccc1-c1ccccc1C"],
    ["o-terphenyl", "c1ccc(-c2ccccc2-c2ccccc2)cc1"],
    ["an aryl pyridine with a centre", "C[C@H](O)c1ccccc1-c1ccccn1"],
    ["N-ethyl-N-(2-ethyl-6-methylphenyl)acetamide", "CC(=O)N(CC)c1c(C)cccc1CC"],
  ],
  "an amide and its kin": [
    ["N-ethyl-N-methylacetamide", "CCN(C)C(C)=O"],
    ["Ac-Ala-Ala-NHMe", "CNC(=O)[C@H](C)NC(=O)[C@H](C)NC(C)=O"],
    ["Ac-Pro-NHMe", "CNC(=O)[C@@H]1CCCN1C(C)=O"],
    ["1-formyl-2-methylpiperidine", "C[C@H]1CCCCN1C=O"],
    ["a sulfonamide", "CCN(C)S(=O)(=O)c1ccccc1"],
    ["N,N'-dimethylacetamidine", "CNC(C)=NC"],
  ],
  "an amine, whose N turns over": [
    ["N-ethyl-N-methylpropylamine", "CCCN(C)CC"],
    ["1,2-dimethylpiperidine", "C[C@H]1CCCCN1C"],
    ["nicotine", "CN1CCC[C@H]1c1cccnc1"],
    ["1,2-dimethylaziridine", "CN1C[C@@H]1C"],
    ["a hydrazine", "CCN(C)N(C)CC"],
    ["an ammonium ion with a hydrogen", "CC[NH+](C)CCO"],
  ],
  "a sulfoxide and its kin": [
    ["ethyl methyl sulfoxide", "CC[S@](C)=O"],
    ["ethyl p-tolyl sulfoxide", "Cc1ccc([S@@](=O)CC)cc1"],
    ["a sulfinamide", "CC(C)(C)[S@](=O)NC"],
    ["2-methylthiane 1-oxide", "C[C@H]1CCCC[S@@]1=O"],
  ],
  "a phosphine and its kin": [
    ["ethylmethylphenylphosphine", "CC[P@](C)c1ccccc1"],
    ["its oxide", "CC[P@](C)(=O)c1ccccc1"],
    ["a diphosphine", "C[P@](CC[P@@](C)c1ccccc1)c1ccccc1"],
    ["a phosphorothioate", "CO[P@](=S)([O-])OCC"],
    ["ethyl methyl phosphate", "CCOP(=O)([O-])OC"],
  ],
  "a cage": [
    ["camphor", "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2"],
    ["quinuclidin-3-ol", "O[C@H]1CN2CCC1CC2"],
    ["a tropane ester", "CC(=O)O[C@H]1C[C@H]2CC[C@@H](C1)N2C"],
    ["adamantan-2-ol", "OC1C2CC3CC(C2)CC1C3"],
    ["cubane", "C12C3C4C1C5C2C3C45"],
    ["quinine", "C=C[C@H]1CN2CC[C@H]1C[C@H]2[C@H](O)c1ccnc2ccc(OC)cc12"],
  ],
  "a ring": [
    ["menthol", "CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O"],
    ["beta-D-glucopyranose", "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
    ["cis-1,2-dimethylcyclohexane, whose two chairs are mirror images", "C[C@H]1CCCC[C@H]1C"],
    ["cis-decalin", "C1CC[C@H]2CCCC[C@H]2C1"],
    ["cyclononane", "C1CCCCCCCC1"],
  ],
  "a large ring with an E alkene, which turns over inside it": [
    ["(E)-cyclononene", "C1CCC/C=C/CCC1"],
    ["(E)-cyclodecene", "C1CCCC/C=C/CCC1"],
    ["(E)-cyclododecene", "C1CCCCCC/C=C/CCC1"],
    ["(E,E)-cyclodeca-1,5-diene", "C1C/C=C/CC/C=C/CC1"],
    ["a lactone of fourteen", "C[C@H]1CCCCC/C=C/CCCCC(=O)O1"],
  ],
  "a double bond, or a helicene that turns over": [
    ["(Z)-stilbene", "C(=C\\c1ccccc1)\\c1ccccc1"],
    ["an oxime ether", "CC/C(C)=N/OC"],
    ["an azobenzene", "c1ccc(/N=N/c2ccccc2C)cc1"],
    ["an enaminone", "CN(C)/C=C/C(C)=O"],
    ["[5]helicene", "c1ccc2c(c1)ccc1ccc3ccc4ccccc4c3c12"],
  ],
};

describe("every conformer of a compound has one key", () => {
  describe.each(Object.entries(COMPOUNDS))("of %s", (_, those) => {
    it.each(those)("%s", (_name, smiles) => {
      const found = conformers(smiles, 12);
      expect(keysOf([...found, ...found.map((m) => bare(m))])).toEqual([read(found[0])]);
      expect(read(found[0])).toMatch(/^[0-9a-f]{16}(\|q-?\d+)?$/);
    }, measured(600));
  });

  // (as the search's first half leaves them: at rest in the field, an allene's two ends lie in one plane)
  it.each([["penta-2,3-diene", "CC=[C@]=CC"], ["5-chloropenta-3,4-dien-1-ol", "OCCC=[C@@]=CCl"], ["hexa-2,3,4-triene", "C/C=C=C=C/C"]])("of a cumulene: %s", (_, smiles) => {
    expect(keysOf(conformers(smiles, 12, true))).toHaveLength(1);
  });

  it("the two hands of BINOL are both among them, and are told apart as soon as its drawing states the axis", () => {
    const found = conformers(BINOL, 12);
    expect([keysOf(found).length, keysOf(found, [[10, 11]]).length]).toEqual([1, 2]);
  }, measured(400));

  // (each a different mesomer in one geometry and another, by lengths a hundredth of an angstrom apart)
  it.each([
    ["N-ethyl-N'-methylguanidinium", "CCNC(N)=[NH+]C"],
    ["N-ethyl-N'-methylacetamidinium", "CCNC(C)=[NH+]C"],
    ["an amidinium with no hydrogen on its N", "CCN(C)C=[N+](C)C"],
    ["arginine, a zwitterion", "N[C@@H](CCCNC(N)=[NH2+])C(=O)[O-]"],
    ["1-ethyl-3-methylimidazolium", "CCn1cc[n+](C)c1"],
    ["5-methyltetrazolate", "Cc1nn[n-]n1"],
  ])("of an ion whose charge its atoms share, its orders and charge read from its places: %s", (_, smiles) => {
    const found = conformers(smiles, 12);
    const next = numbers(3);
    expect(keysOf([...found, ...[0, 0.01, 0.02].flatMap((by) => found.map((m) => bare(m, by, next)))])).toHaveLength(1);
  }, measured(300));
});

describe("a structure drawn with nothing given has as many keys as stereoisomers", () => {
  it.each([
    ["butan-2-ol", "CC(O)CC", 2],
    ["tartaric acid, one of them meso", "OC(=O)C(O)C(O)C(=O)O", 3],
    ["1,2-dimethylcyclohexane, cis one compound and trans two", "CC1CCCCC1C", 3],
    ["1,4-dimethylcyclohexane", "CC1CCC(C)CC1", 2],
    ["hexa-2,4-diene", "CC=CC=CC", 3],
    ["butan-2-one oxime", "CCC(C)=NO", 2],
    ["an azoxy compound, its two N each a side", "CC[N+]([O-])=NC", 2],
    ["dicyclohexylidenemethane, an allene whose ends are each alike", "C1CCC(=C=C2CCCCC2)CC1", 1],
    ["ethyl methyl sulfoxide", "CCS(C)=O", 2],
    ["ethylmethylphenylphosphine", "CCP(C)c1ccccc1", 2],
    ["N-ethyl-N-methylpropylamine", "CCCN(C)CC", 1],
    ["1-chloro-2-methylaziridine, whose N does not turn over", "CC1CN1Cl", 4],
    ["2-norbornanol", "OC1CC2CCC1C2", 4],
    ["Troger's base", "CC1=CC2=C(C=C1)N3CC4=C(C=CC(=C4)C)N(C2)C3", 2],
    ["cyclododecene", "C1CCCCCC=CCCCC1", 2],
    ["BINOL", BINOL, 1],
  ] as [string, string, number][])("%s", (_, smiles, isomers) => {
    const found = conformers(smiles, 40);
    expect(keysOf(found)).toHaveLength(isomers);
    expect(new Set(found.map((m) => `${read(m)} ${read(bare(m))}`)).size).toBe(isomers);
  }, measured(700));

  it("penta-2,3-diene, 2", () => expect(keysOf(conformers("CC=C=CC", 20, true))).toHaveLength(2));
});
