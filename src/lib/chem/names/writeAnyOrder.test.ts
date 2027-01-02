/** A structure has one name, whatever order its atoms come in: a place the rules leave to a choice is settled by what is there, not by the drawing. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { writeClassName, writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;

/** The same structure with its atoms and bonds in another order: every `step`th, from the `from`th. */
function reordered(m: IdentityInput, step: number, from: number): IdentityInput {
  const order = (n: number) => {
    const left = [...Array(n).keys()];
    return left.slice().map((_, k) => left.splice((from + k * step) % left.length, 1)[0]);
  };
  const atoms = order(m.atoms.length);
  const at = (a: number) => (a < 0 ? a : atoms.indexOf(a));
  return {
    ...m,
    atoms: atoms.map((i) => { const { tetra, ...a } = m.atoms[i]; return tetra ? { ...a, tetra: { ...tetra, neighbours: tetra.neighbours.map(at) } } : a; }),
    bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
  };
}
const said = (m: IdentityInput) => {
  const w = writeNames(m);
  return "none" in w ? [] : w.names.map(({ name, preferred }) => (preferred ? `${name} (preferred)` : name));
};

function inEveryOrder(smiles: string, named: (m: IdentityInput) => string[], names: string[]) {
  const m = input(smiles);
  expect(named(m)).toEqual(names);
  for (const [step, from] of [[1, 3], [3, 1], [5, 2], [7, 4], [11, 0], [2, 5]]) {
    const other = reordered(m, step, from);
    expect(identity(other).text).toBe(identity(m).text);
    expect(named(other)).toEqual(names);
  }
}

describe("a residue with two alkyl groups on its carbon 2 (P-45.2.1)", () => {
  // (on the chain that leaves two groups, whatever is on its nitrogen, so that mirror images differ in their letter alone)
  it.each([
    ["CC[C@](C)(NC(=O)CN)C(=O)NCC(=O)O", "glycyl-2,3-dimethyl-L-alanylglycine"], ["CC[C@@](C)(NC(=O)CN)C(=O)NCC(=O)O", "glycyl-2,3-dimethyl-D-alanylglycine"],
    ["CC[C@](C)(NC(C)=O)C(=O)NC", "N2-acetyl-N1,2,3-trimethyl-L-alaninamide"], ["CC[C@@](C)(NC(C)=O)C(=O)NC", "N2-acetyl-N1,2,3-trimethyl-D-alaninamide"],
    ["CC[C@](N)(CCC)C(=O)NCC(=O)O", "2,3-diethyl-L-alanylglycine"], ["CC[C@@](N)(CCC)C(=O)NCC(=O)O", "2,3-diethyl-D-alanylglycine"],
  ])("%s", (smiles, name) => expect(said(input(smiles))[0]).toBe(name));
});

describe("one name in every order of the atoms", () => {
  it.each([
    // (the places are alike in the acid: P-15.2.1.2)
    ["COC(=O)c1ccc(cc1)C(=O)OCC", ["ethyl methyl benzene-1,4-dicarboxylate (preferred)"]],
    ["COC(=O)c1ccc(C(=O)OCC)c(Cl)c1", ["1-ethyl 4-methyl 2-chlorobenzene-1,4-dicarboxylate (preferred)"]],
    // (three of them, or hands in the acid: numbered, the low place to the group cited first, P-14.4 (g))
    ["COC(=O)c1cc(cc(c1)C(=O)OCC)C(=O)OC", ["1-ethyl 3,5-dimethyl benzene-1,3,5-tricarboxylate (preferred)"]],
    ["COC(=O)[C@H]1CC[C@@H](C1)C(=O)OCC", ["1-ethyl 3-methyl (1S,3S)-cyclopentane-1,3-dicarboxylate"]],
    // (two acids alike)
    ["CC(=O)OCC(C)OC(C)=O", ["propane-1,2-diyl diacetate (preferred)"]],
    ["CS(=O)(=O)OCC(C)OS(C)(=O)=O", ["propane-1,2-diyl dimethanesulfonate (preferred)"]],
    // (two nitrogens on one carbon)
    ["NCNCNC", ["N-(aminomethyl)-N'-methylmethanediamine"]],
    ["CNCN", ["N-methylmethanediamine"]],
    // (a parent that is its own mirror image)
    ["CN1[C@@H]2CC[C@H]1CC(=O)C2", ["tropan-3-one", "(1R,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-one"]],
    // (a parent numbered alike from either side, with a hand in what it carries; and one that is a mirror image in each way)
    ["CN1[C@@H]2CC[C@H]1C[C@@H](C2)OC(=O)[C@@H](O)C", ["tropan-3β-yl (2S)-2-hydroxypropanoate", "(1R,3s,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-yl (2S)-2-hydroxypropanoate"]],
    ["CN1[C@H]2C[C@H](O)[C@@H]1CC(=O)C2", ["ent-6α-hydroxytropan-3-one", "(1S,5S,6S)-6-hydroxy-8-methyl-8-azabicyclo[3.2.1]octan-3-one"]],
    // (an amino acid laid in two ways: the ring of tyrosine, either of two nitrogens on one carbon; low places to the group cited first, P-45.2.3; two chains of as many residues)
    ["N[C@@H](Cc1cc(Br)c(O)c(F)c1)C(=O)O", ["3-bromo-5-fluoro-L-tyrosine", "(2S)-2-amino-3-(3-bromo-5-fluoro-4-hydroxyphenyl)propanoic acid"]],
    // (its hand is said: without one it has no name by the amino acid's word)
    ["COC(=O)[C@](C)(NC(C)=O)NC(=O)CC", ["methyl N-acetyl-2-propanamido-L-alaninate", "methyl (2R)-2-acetamido-2-propanamidopropanoate"]],
    ["C[C@H](N)C(=O)NCC(=O)NCCNC(=O)[C@H](C)NC(=O)CN", ["L-alanyl-N1-{2-[(2S)-2-(2-aminoacetamido)propanamido]ethyl}glycinamide", "(2S)-2-(2-aminoacetamido)-N-(2-{2-[(2S)-2-aminopropanamido]acetamido}ethyl)propanamide"]],
    // (more small rings than a smallest set has)
    ["C12CC3CCC1CC3CC2", ["tricyclo[4.4.0.0^3,8]decane (preferred)"]],
    ["C12C3C1C4C2C5C3C45", ["pentacyclo[3.3.0.0^2,4.0^3,7.0^6,8]octane (preferred)"]],
    ["C1CC2(CC3)CCC3(CC2)CCCCCCCCC1", ["tricyclo[11.2.2.2^1,13]nonadecane (preferred)"]],
    // (ions: the acid of carbon is the ending and those of phosphorus and sulfur are prefixes, P-41, P-72.6.1; the charge of an ester of phosphorus with phosphonato on it is said behind, P-65.6.2.3.2)
    ["O=C([O-])CC(F)C(=O)OP(=O)([O-])[O-]", ["3-fluoro-4-oxo-4-(phosphonatooxy)butanoate"]],
    ["O=C([O-])C(F)COP(=O)([O-])OP(=O)([O-])OC", ["2-fluoro-3-[({[methoxy(oxido)phosphoryl]oxy}(oxido)phosphoryl)oxy]propanoate"]],
    ["FC(OP(=O)([O-])[O-])CCOP(=O)([O-])[O-]", ["1-fluoro-3-(phosphonatooxy)propyl phosphate(4-)"]],
    // (some acids of a kind with their hydrons and some without: the ion on the senior parent has the ending, the longer chain or the ring, P-44.3.2, P-44.1.2.2)
    ["O=C([O-])CCN(CC(=O)[O-])CC(=O)O", ["3-[(carboxylatomethyl)(carboxymethyl)amino]propanoate"]],
    ["O=C([O-])CN(CC(=O)O)c1ccc(cc1)C(=O)[O-]", ["4-[(carboxylatomethyl)(carboxymethyl)amino]benzoate"]],
    // (a bridged fused system where either of two rows alike can be the bridge: what is on them has the lowest places, P-25.4.3.3, P-31.1.4)
    ["ClC1CC2CCC1c1ccccc12", ["2-chloro-1,2,3,4-tetrahydro-1,4-ethanonaphthalene (preferred)"]],
    ["ClC1=CC2C=CC1c1ccccc12", ["2-chloro-1,4-dihydro-1,4-ethenonaphthalene (preferred)"]],
    ["ClC1=CC2CCC1c1ccccc12", ["2-chloro-1,4-dihydro-1,4-ethanonaphthalene (preferred)"]],
    ["CC1CC2CCC13CCCCC3C2", ["4-methyloctahydro-2H-2,4a-ethanonaphthalene"]],
    ["C=C1CC23CCC(=O)C(C)C2CC1CC3", ["8-methyl-3-methylideneoctahydro-7H-2,4a-ethanonaphthalen-7-one"]],
    ["FC1CC23CCC1CC2c1ccccc1C3", ["2-fluoro-1,2,3,4,4a,9-hexahydro-3,9a-ethanofluorene"]],
    // (a cage with one of its hands drawn: the others follow from it one after the other, each by its short bridges)
    ["C[C@]12CC3OC1CC3C2", ["(1S,3S,5S,7S)-5-methyl-2-oxatricyclo[3.3.0.0^3,7]octane"]],
    ["O[C@]12CC3CC1C(C2)C3", ["(1S,3S,5S,6S)-tricyclo[3.2.1.0^3,6]octan-3-ol (preferred)"]],
    // (the hand drawn at 5 alone says nothing: its two arms to 1 are alike until 4 has a hand, so no letter is lost)
    ["C[C@@]12CCC3(CC1)CC2CO3", ["5-methyl-2-oxatricyclo[3.2.2.1^1,4]decane"]],
    // (rings of six, seven and eight about one atom: where the third is drawn hangs on which of the others it is put down against, and every way is asked, P-25.3.2.3.3)
    ["c1ccc2c(c1)OC1OCCCOc3cccc(c31)C2", ["6,7,8a,14-tetrahydro-5H-[1]benzoxepino[2,3,4-fg][1,5]benzodioxocine"]],
  ])("%s", (smiles, names) => inEveryOrder(smiles, said, names), 60_000);

  // (a parent of a class that can be laid in several ways: the lowest numbers, of the principal group, of the double bonds, of all groups, of the one cited first: P-31.1.4.2, P-31.1.4.3, P-14.4)
  const ofClass = (m: IdentityInput) => { const w = writeClassName(m); return "none" in w ? [] : [w.name]; };
  it.each([
    // (carane's 10 on the one or the other group at 3: "3-methyl-10-methylidene" is one number more)
    ["C=CC1(C)CCC2C(C1)C2(C)C", "3-ethenylcarane"],
    ["C=CC1(C)CCC2C(C1)C2(C)CO", "3-ethenylcaran-8-ol"],
    ["ClCC1(C)C2(C)CC(Cl)C1CC2", "3,8-dichlorobornane"],
    // (pregnane's 21 on the group that has the acid)
    ["[H][C@@]12CC[C@]([H])([C@H](C)CC(=O)O)[C@@]1(C)CC[C@]1([H])[C@@]3(C)CCCC[C@@]3([H])CC[C@@]21[H]", "(20R)-20-methyl-5β-pregnane-21-carboxylic acid"],
    // (corynan's 17 on either end of the group at 16: the ester at 16 is lower than one at 17)
    ["CC[C@H]1CN2CCc3c([nH]c4ccccc34)[C@@H]2C[C@@H]1/C(=C\\OCC)C(=O)OC", "methyl (16E)-17-ethoxy-16,17-didehydrocorynan-16-carboxylate"],
    // (tropane from either side: low numbers before hands as the parent has them, and the mirror image only where it is one)
    ["COC(=O)[C@H]1[C@@H](O)C[C@@H]2CC[C@H]1N2C", "methyl 3β-hydroxytropane-2β-carboxylate"],
    ["COC(=O)[C@@H]1[C@H](O)C[C@H]2CC[C@@H]1N2C", "ent-methyl 3β-hydroxytropane-2β-carboxylate"],
    // (the sides of a double bond in an ester's acid are carried with its atoms)
    ["CN1[C@@H]2CC[C@H]1C[C@@H](C2)OC(=O)C/C=C/C", "tropan-3β-yl (3E)-pent-3-enoate"],
  ])("%s on a class's parent", (smiles, name) => inEveryOrder(smiles, ofClass, [name]), 60_000);
});

describe("like rings with a charge each, held at unlike places", () => {
  // (the group on the charged nitrogen counts as every other, and no order of the atoms settles which ring is the parent: P-73.7 (d), P-45.2)
  it.each([
    // (more groups, P-45.2.1)
    ["C[n+]1ccc(CCc2cccc[nH+]2)cc1", "1-methyl-4-[2-(pyridin-1-ium-2-yl)ethyl]pyridin-1-ium"],
    ["C[n+]1ccccc1CCCC[n+]1ccccc1", "1-methyl-2-[4-(pyridin-1-ium-1-yl)butyl]pyridin-1-ium"],
    ["C[n+]1ccc(CCc2cc[n+](C)cc2C)cc1", "1,3-dimethyl-4-[2-(1-methylpyridin-1-ium-4-yl)ethyl]pyridin-1-ium"],
    // (the lower places, P-45.2.2)
    ["C[n+]1ccc(CCc2cccc[n+]2C)cc1", "1-methyl-2-[2-(1-methylpyridin-1-ium-4-yl)ethyl]pyridin-1-ium"],
    ["C[n+]1ccc(Cc2ccc[n+](C)c2)cc1", "1-methyl-3-[(1-methylpyridin-1-ium-4-yl)methyl]pyridin-1-ium"],
    ["C[n+]1ccc(/C=C/c2cccc[n+]2C)cc1", "1-methyl-2-[(1E)-2-(1-methylpyridin-1-ium-4-yl)ethen-1-yl]pyridin-1-ium"],
    // (the lower place to the group cited first, P-45.2.3)
    ["CC[n+]1ccc(CCc2cc[n+](C)cc2)cc1", "1-ethyl-4-[2-(1-methylpyridin-1-ium-4-yl)ethyl]pyridin-1-ium"],
    // (a ring without a charge is no parent beside them, P-73.7 (a))
    ["C[n+]1ccc(CCc2cc(CCc3cccc[n+]3C)ccn2)cc1", "1-methyl-2-(2-{2-[2-(1-methylpyridin-1-ium-4-yl)ethyl]pyridin-4-yl}ethyl)pyridin-1-ium"],
    ["C[n+]1ccc(Cc2cnc3ccccc3c2Cc2cccc[n+]2C)cc1", "1-methyl-2-({3-[(1-methylpyridin-1-ium-4-yl)methyl]quinolin-4-yl}methyl)pyridin-1-ium"],
    // (and their salt)
    ["C[n+]1ccc(CCc2cccc[n+]2C)cc1.[Br-].[Br-]", "1-methyl-2-[2-(1-methylpyridin-1-ium-4-yl)ethyl]pyridin-1-ium dibromide"],
  ])("%s", (smiles, name) => inEveryOrder(smiles, said, [name]));
});
