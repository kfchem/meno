/**
 * An ion whose charge N, O, S or C can have along a chain of double bonds or across rings joined to one another has one name from each of its drawings (docs/NAMES.md, "salts"). The names
 * were worked out by hand before the program was asked; none is said to be the preferred one, for no rule was found that says which drawing of one ion has it.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { hydrogensFolded, identity, type IdentityInput } from "../identity";
import { smallestRings } from "../perception/rings";
import { drawingsOf, sameButForCharge, sameOnLikeAtoms } from "./amidinium";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const said = (m: IdentityInput) => { const w = writeName(m); return "none" in w ? w.none : w.name + (w.preferred ? " (preferred)" : ""); };
/** The same with its atoms and bonds in another order. */
function reordered(m: IdentityInput, step: number, from: number): IdentityInput {
  const order = (n: number) => { const left = [...Array(n).keys()]; return left.slice().map((_, k) => left.splice((from + k * step) % left.length, 1)[0]); };
  const atoms = order(m.atoms.length);
  return { ...m, atoms: atoms.map((i) => m.atoms[i]), bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: atoms.indexOf(b.a), b: atoms.indexOf(b.b) })) };
}
/** The same with the double bonds of each benzene ring the other way. */
const turned = (m: IdentityInput): IdentityInput => smallestRings(m.atoms.length, m.bonds.map((b): [number, number] => [b.a, b.b])).filter((r) => r.length === 6).reduce((w, r) => {
  const own = w.bonds.map((b) => r.includes(b.a) && r.includes(b.b));
  return w.bonds.filter((b, i) => own[i] && b.order === 2).length === 3 ? { ...w, bonds: w.bonds.map((b, i) => (own[i] ? { ...b, order: 3 - b.order } : b)) } : w;
}, m);
const ORDERS = [[1, 3], [3, 1], [5, 2], [7, 4], [11, 0], [2, 5], [13, 1], [4, 3], [6, 7], [9, 2]];

/** Each with the charge at every atom that can have it. */
const DYES: [name: string, ...drawings: string[]][] = [
  // (the most rings of six with three double bonds of their own: on the O or S between the rings, P-73.3.1, P-73.3.2)
  ["3,7-bis(dimethylamino)-5λ4-phenothiazin-5-ylium", "CN(C)c1ccc2nc3ccc(=[N+](C)C)cc3sc2c1", "CN(C)c1ccc2nc3ccc(N(C)C)cc3[s+]c2c1"],
  ["3-amino-7-(dimethylamino)-2-methyl-5λ4-phenothiazin-5-ylium", "Cc1cc2nc3ccc(cc3[s+]c2cc1N)N(C)C", "Cc1cc2nc3ccc(=[N+](C)C)cc3sc2cc1N", "CC1=CC2=Nc3ccc(N(C)C)cc3SC2=CC1=[NH2+]"],
  ["5-amino-9-(diethylamino)-7λ4-benzo[a]phenoxazin-7-ylium", "CCN(CC)c1ccc2nc3c4ccccc4c(=[NH2+])cc3oc2c1", "CCN(CC)c1ccc2nc3c4ccccc4c(N)cc3[o+]c2c1", "CC[N+](CC)=c1ccc2nc3c4ccccc4c(N)cc3oc2c1"],
  ["9-(2-carboxyphenyl)-3,6-bis(diethylamino)xanthylium", "CCN(CC)c1ccc2c(-c3ccccc3C(=O)O)c3ccc(=[N+](CC)CC)cc3oc2c1", "CCN(CC)c1ccc2c(-c3ccccc3C(O)=O)c3ccc(N(CC)CC)cc3[o+]c2c1"],
  ["9-[2-(ethoxycarbonyl)phenyl]-3,6-bis(ethylamino)-2,7-dimethylxanthylium", "CCNc1cc2oc3cc(=[NH+]CC)c(C)cc3c(-c3ccccc3C(=O)OCC)c2cc1C", "CCNc1cc2[o+]c3cc(NCC)c(C)cc3c(-c3ccccc3C(=O)OCC)c2cc1C"],
  ["3,6-bis(dimethylamino)xanthylium", "CN(C)c1ccc2cc3ccc(=[N+](C)C)cc3oc2c1", "CN(C)c1ccc2cc3ccc(N(C)C)cc3[o+]c2c1", "CN(C)c1ccc2[CH+]c3ccc(cc3Oc2c1)N(C)C"],
  ["4-[4-(dimethylamino)phenyl]-2,6-diphenylpyrylium", "CN(C)c1ccc(cc1)-c1cc(-c2ccccc2)[o+]c(-c2ccccc2)c1", "C[N+](C)=C1C=CC(C=C1)=C1C=C(OC(=C1)c1ccccc1)c1ccccc1"],
  // (a sulfo group beside them changes nothing)
  ["7-(diethylamino)-3-(sulfomethyl)chromenylium", "CCN(CC)c1ccc2cc(CS(=O)(=O)O)c[o+]c2c1", "CC[N+](CC)=c1ccc2cc(CS(=O)(=O)O)coc2c1"],
  // (on the N of the rings)
  ["3,6-bis(dimethylamino)acridin-10-ium", "CN(C)c1ccc2cc3ccc(cc3[nH+]c2c1)N(C)C", "CN(C)c1ccc2cc3ccc(=[N+](C)C)cc3[nH]c2c1"],
  ["3,7-diamino-2,8-dimethyl-5-phenylphenazin-5-ium", "Cc1cc2nc3cc(C)c(N)cc3[n+](-c3ccccc3)c2cc1N", "Cc1cc2nc3cc(C)c(=[NH2+])cc3n(-c3ccccc3)c2cc1N"],
  ["4-{2-[4-(dimethylamino)phenyl]ethen-1-yl}-1-methylpyridin-1-ium", "C[n+]1ccc(C=Cc2ccc(N(C)C)cc2)cc1", "CN1C=CC(=CC=C2C=CC(C=C2)=[N+](C)C)C=C1"],
  ["4-[2-(dimethylamino)ethen-1-yl]-1-methylpyridin-1-ium", "C[n+]1ccc(C=CN(C)C)cc1", "CN1C=CC(=CC=[N+](C)C)C=C1"],
  ["2-amino-3-methyl-1,3-thiazol-3-ium", "Nc1scc[n+]1C", "CN1C=CSC1=[NH2+]"],
  // (an N at a joint of rings keeps the charge where only an O or S of a ring could have it instead, P-73.4)
  ["5,6-dihydro-2H-7λ5-[1,3]dioxolo[4,5-g]isoquinolino[3,2-a]isoquinolin-7-ylium", "c1ccc2c[n+]3CCc4cc5OCOc5cc4-c3cc2c1"],
  ["2H-5λ5-[1,3]dioxolo[4,5-b]quinolizin-5-ylium", "c1cc[n+]2cc3OCOc3cc2c1", "C1=CC=CN2C1=CC3=[O+]COC3=C2"],
  // (N before S, P-73.7 (c))
  ["2-[4-(dimethylamino)phenyl]-3,6-dimethyl-1,3-benzothiazol-3-ium", "CN(C)c1ccc(cc1)-c1sc2cc(C)ccc2[n+]1C", "CN1C(Sc2cc(C)ccc12)=C1C=CC(C=C1)=[N+](C)C", "CN(C)c1ccc(cc1)C1=[S+]c2cc(C)ccc2N1C"],
  // (the senior of two rings, P-73.7 (d): with O before S, P-44.2.1 (g); with more atoms, P-44.2.1 (e))
  ["3-ethyl-2-[3-(3-methyl-1,3-benzothiazol-2(3H)-ylidene)prop-1-en-1-yl]-1,3-benzoxazol-3-ium", "CN1C(=CC=Cc2[n+](CC)c3ccccc3o2)Sc2ccccc12", "C[n+]1c(C=CC=C2N(CC)c3ccccc3O2)sc2ccccc12"],
  ["1-methyl-4-[(3-methyl-1,3-benzothiazol-2(3H)-ylidene)methyl]quinolin-1-ium", "CN1C(=Cc2cc[n+](C)c3ccccc23)Sc2ccccc12", "CN1C=CC(=Cc2sc3ccccc3[n+]2C)c2ccccc12"],
  ["1-ethyl-2-[(1-ethylquinolin-4(1H)-ylidene)methyl]quinolin-1-ium", "CCN1C=CC(=Cc2ccc3ccccc3[n+]2CC)c2ccccc12", "CCN1C(=Cc2cc[n+](CC)c3ccccc23)C=Cc2ccccc12"],
  ["3-ethyl-2-[3-(3-ethyl-1,3-benzothiazol-2(3H)-ylidene)prop-1-en-1-yl]-1,3-benzothiazol-3-ium", "CCN1C(=CC=Cc2[n+](CC)c3ccccc3s2)Sc2ccccc12"],
  // (on N, not on a carbon with six electrons, P-73.7 (c))
  ["4-{[4-(dimethylamino)phenyl](phenyl)methylidene}-N,N-dimethylcyclohexa-2,5-dien-1-iminium", "CN(C)c1ccc(cc1)C(c1ccccc1)=C1C=CC(C=C1)=[N+](C)C", "CN(C)c1ccc(cc1)[C+](c1ccccc1)c1ccc(cc1)N(C)C"],
  ["4-{bis[4-(dimethylamino)phenyl]methylidene}-N,N-dimethylcyclohexa-2,5-dien-1-iminium", "CN(C)c1ccc(cc1)C(c1ccc(cc1)N(C)C)=C1C=CC(C=C1)=[N+](C)C", "CN(C)c1ccc(cc1)[C+](c1ccc(cc1)N(C)C)c1ccc(cc1)N(C)C"],
  ["1,1-bis[4-(dimethylamino)phenyl]methaniminium", "CN(C)c1ccc(cc1)C(=[NH2+])c1ccc(cc1)N(C)C", "CN(C)c1ccc(cc1)C(N)=C1C=CC(C=C1)=[N+](C)C", "CN(C)c1ccc(cc1)[C+](N)c1ccc(cc1)N(C)C"],
  ["3-(diethylamino)-N,N-dimethylprop-2-en-1-iminium", "CCN(CC)C=CC=[N+](C)C", "CC[N+](CC)=CC=CN(C)C"],
  ["2,3-bis(dimethylamino)-N,N-dimethylcycloprop-2-en-1-iminium", "CN(C)C1=C(N(C)C)C1=[N+](C)C", "CN(C)C1=C(N(C)C)[C+]1N(C)C"],
];

describe("a charge shared along a chain or across rings: one name from each drawing of the ion", () => {
  it.each(DYES)("%s", (name, ...drawings) => {
    for (const s of drawings) expect([s, said(input(s))]).toEqual([s, name]);
    const r = readName(name);
    expect("readings" in r && r.readings.length === 1 && drawings.every((s) => sameButForCharge(r.readings[0].input, input(s)))).toBe(true);
  }, 30_000);
  it.each(DYES)("%s: the same drawing in ten orders of the atoms, and with the double bonds of the rings the other way", (_, ...drawings) => {
    const of = (m: IdentityInput) => drawingsOf(hydrogensFolded(m)).named.map((w) => identity(w).text);
    const first = of(input(drawings[0]));
    for (const s of drawings) for (const [step, from] of ORDERS) for (const m of [input(s), turned(input(s))]) expect(of(reordered(m, step, from))).toEqual(first);
  }, 30_000);
  it.each(["CN(C)c1ccc2nc3ccc(N(C)C)cc3[s+]c2c1", "CN1C=CC(=CC=[N+](C)C)C=C1", "CC[N+](CC)=CC=CN(C)C"])("%s has its name in every order of its atoms", (smiles) => {
    const m = input(smiles), name = said(m);
    for (const [step, from] of ORDERS) for (const w of [m, turned(m)]) expect(said(reordered(w, step, from))).toBe(name);
  }, 30_000);
});

describe("an ion with very many drawings", () => {
  it("has the same one in every order of its atoms, each charge placed by itself", () => {
    // (seven imidazolium rings: more than a hundred drawings)
    const drawn = ["Cn1cc[n+](CC(C[n+]2ccn(CC)c2)(C[n+]2ccn(CC)c2)C(C[n+]2ccn(CC)c2)(C[n+]2ccn(CC)c2)CC(C[n+]2ccn(C)c2)CC[n+]2ccn(CC)c2)c1", "C[n+]1ccn(CC(Cn2cc[n+](CC)c2)(C[n+]2ccn(CC)c2)C(C[n+]2ccn(CC)c2)(Cn2cc[n+](CC)c2)CC(C[n+]2ccn(C)c2)CCn2cc[n+](CC)c2)c1"];
    const of = (m: IdentityInput) => drawingsOf(hydrogensFolded(m)).named.map((w) => identity(w).text);
    const first = of(input(drawn[0]));
    expect(first).toHaveLength(1);
    for (const s of drawn) for (const [step, from] of ORDERS) expect(of(reordered(input(s), step, from))).toEqual(first);
  }, 30_000);
});

describe("an N beside an O with the charge that answers its own", () => {
  // (a nitro group, an N-oxide, a nitrone: no charge to be shared, so the one drawing there is)
  it.each(["CN(C)c1cc[n+]([O-])cc1", "CN(C)C=CC=[N+](C)[O-]", "CN(C)C=[N+](C)[O-]", "Cn1cc[n+]([O-])c1", "CN(C)c1ccc([N+](=O)[O-])cc1"])("%s stays as it is drawn", (s) => {
    const m = hydrogensFolded(input(s)), { named, others } = drawingsOf(m);
    expect([...named, ...others].map((w) => identity(w).text)).toEqual([identity(m).text]);
  });
});

describe("what has a name of its own by each drawing still", () => {
  it.each([
    // (a charge that no double bonds lead to another atom)
    ["CN(C)c1cccc(c1)C=Cc1cc[n+](C)cc1", "4-{2-[3-(dimethylamino)phenyl]ethen-1-yl}-1-methylpyridin-1-ium (preferred)"],
    // (two sides of a double bond that are stated are lost in the other drawing, which is another structure)
    ["CCN(CC)/C=C/C=[N+](C)C", "(2E)-3-(diethylamino)-N,N-dimethylprop-2-en-1-iminium"],
    ["CC[N+](CC)=C/C=C/N(C)C", "(2E)-3-(dimethylamino)-N,N-diethylprop-2-en-1-iminium"],
    // (nor has a carbon without an N beside it its charge elsewhere)
    ["COc1cc[n+](C)cc1", "4-methoxy-1-methylpyridin-1-ium (preferred)"],
  ])("%s", (smiles, name) => expect(said(input(smiles))).toBe(name));
  it("and a double bond with stated sides stays where it is", () => {
    const { named, others } = drawingsOf(input("CC[N+](CC)=C/C=C/N(C)C"));
    expect([named.length, others.length]).toEqual([1, 0]);
  });
  it("and a drawing with the charge on S is the same ion, but another name", () => {
    const [n, s] = ["C[n+]1csc2ccccc12", "CN1C=[S+]c2ccccc12"].map(input);
    expect([sameButForCharge(n, s), sameOnLikeAtoms(n, s), said(s)]).toEqual([true, false, "3-methyl-1,3-benzothiazol-3-ium (preferred)"]);
  });
});

describe("no name is said to be the preferred one where a rule of Meno's own picks the drawing", () => {
  it.each([
    // (the charge on a carbon would leave one benzene ring more)
    ["COc1ccc(cc1)C(c1ccc(OC)cc1)=C1C=CC(C=C1)=[N+](C)C", "4-[bis(4-methoxyphenyl)methylidene]-N,N-dimethylcyclohexa-2,5-dien-1-iminium"],
    ["C[N+](C)=C1C=CC=CC1=C", "N,N-dimethyl-6-methylidenecyclohexa-2,4-dien-1-iminium"],
    ["C[N+](C)=C1C=CC(=Cc2ccccc2)C=C1.[I-]", "4-benzylidene-N,N-dimethylcyclohexa-2,5-dien-1-iminium iodide"],
    // (or it could be on an S or O of a ring that the N is not in)
    ["CN(C)c1scc[s+]1", "N,N-dimethyl-2H-1,3-dithiol-2-iminium"], ["CC[N+](C)=C1OCCO1", "N-ethyl-N-methyl-1,3-dioxolan-2-iminium"],
    // (but in one ring it is on N, P-73.7 (c), as in the rules' own "3-methyl-1,3-thiazol-3-ium", and a chain or a ring without such a carbon leaves no choice)
    ["C[n+]1ccoc1", "3-methyl-1,3-oxazol-3-ium (preferred)"], ["CN1C=C[S+]=C1", "3-methyl-1,3-thiazol-3-ium (preferred)"], ["C[N+](C)=CC=Cc1ccccc1", "N,N-dimethyl-3-phenylprop-2-en-1-iminium (preferred)"],
    ["C[N+](C)=C1c2ccccc2-c2ccccc12", "N,N-dimethyl-9H-fluoren-9-iminium (preferred)"],
  ])("%s", (smiles, name) => expect(said(input(smiles))).toBe(name));
});

describe("the O or S of a ring with three bonds there, by its bonding number (P-73.3.1) where the ring has no word of its own (P-73.3.2)", () => {
  it.each([
    ["c1ccc2[s+]c3ccccc3nc2c1", "5λ4-phenothiazin-5-ylium"], ["c1ccc2[o+]c3ccccc3nc2c1", "5λ4-phenoxazin-5-ylium"], ["C1=CSC=[S+]1", "1λ4,3-dithiol-1-ylium"],
    ["Clc1ccc2nc3ccccc3[s+]c2c1", "3-chloro-5λ4-phenothiazin-5-ylium"], ["C1=C[S+]=CC=C1", "thiopyrylium (preferred)"],
    // (with an anion the anion is the parent, P-74.1.3)
    ["CCN(CC)c1ccc2cc(CC(=O)[O-])c[o+]c2c1", "[7-(diethylamino)chromenylium-3-yl]acetate"],
    ["CN(C)c1ccc2nc3ccc(=[N+](C)C)cc3sc2c1.[Cl-]", "3,7-bis(dimethylamino)-5λ4-phenothiazin-5-ylium chloride"],
  ])("%s", (smiles, name) => expect(said(input(smiles))).toBe(name));
});
