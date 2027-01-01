/**
 * SMARTS in structures, each answer worked out by hand from the manual's definitions (Daylight Theory Manual, chapter 4) and from the
 * structure: how many places a pattern has, each set of atoms once. What the manual leaves open - which rings are counted, what is
 * aromatic, when a hydrogen is an atom - is Meno's own decision, and tested as one ("Meno's own").
 */
import { describe, expect, it } from "vitest";
import type { IdentityInput } from "./identity";
import { readSmiles } from "./smiles";
import { readSmarts, smartsFound, smartsSearch, smartsTarget } from "./smarts";
import { aromaticIn } from "./aromaticity";
import { smallestRings } from "./perception/rings";

/** A structure from a SMILES, its aromatic bonds given single and double ones and every hydrogen counted, as the page holds it. */
function structure(smiles: string): IdentityInput {
  const s = readSmiles(smiles, { overBonded: "read" });
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), hs: s.hydrogens[i], ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: s.orders[k], ...(b.quadruple ? { quadruple: true as const } : {}), ...(b.cisTrans ? { stereo: b.cisTrans } : {}) })),
    ...(s.axes ? { axes: s.axes } : {}),
    ...(s.cumulated ? { cumulated: s.cumulated } : {}),
    ...(s.arrangements ? { arrangements: s.arrangements } : {}),
    ...(s.shaped ? { shaped: s.shaped } : {}),
  };
}

const places = (smarts: string, smiles: string, want: "unique" | "all" = "unique") => {
  const { found, finished } = smartsFound(readSmarts(smarts), structure(smiles), want);
  expect(finished).toBe(true);
  return found.length;
};

/** Pattern, structure, places. */
type Known = [smarts: string, smiles: string, places: number];
const known = (name: string, rows: Known[]) =>
  describe(name, () => {
    it.each(rows)("%s in %s: %i", (smarts, smiles, n) => expect(places(smarts, smiles)).toBe(n));
  });

const BENZENE = "c1ccccc1";
const TOLUENE = "Cc1ccccc1";
const NAPHTHALENE = "c1ccc2ccccc2c1";
const PYRROLE = "c1cc[nH]c1";
const INDOLE = "c1ccc2[nH]ccc2c1";
const CUBANE = "C12C3C4C1C5C2C3C45";
const ADAMANTANE = "C1C2CC3CC1CC(C2)C3";
const BICYCLOOCTANE = "C1CC2CCC1CC2";
const NORBORNANE = "C1CC2CCC1C2";
const SPIRO = "C1CCC2(CC1)CCCC2";
const ACENAPHTHYLENE = "C1=Cc2cccc3cccc1c23";
const CORONENE = "c1cc2ccc3ccc4ccc5ccc6ccc1c7c2c3c4c5c67";
const PINENE = "CC1=CCC2CC1C2(C)C";
const TYROSINE_IN_RING = "O=C1CNC(=O)C(N)Cc2ccc(cc2)OCCCCN1";
const PORPHINE = "C1=CC2=CC3=CC=C(N3)C=C4C=CC(=N4)C=C5C=CC(=CC1=N2)N5";
const C60 = "c12c3c4c5c1c1c6c7c2c2c8c3c3c9c4c4c%10c5c5c1c1c6c6c%11c7c2c2c7c8c3c3c8c9c4c4c9c%10c5c5c1c1c6c6c%11c2c2c7c3c3c8c4c4c9c5c1c1c6c2c3c41";
const ALANINE = "C[C@H](N)C(=O)O";

known("the elements, and whether an atom is aromatic", [
  ["C", "CCO", 2], ["O", "CCO", 1], ["N", "CCO", 0], ["Cl", "ClCCl", 2], ["Br", "BrCCl", 1], ["C", "ClCCl", 1],
  ["c", TOLUENE, 6], ["C", TOLUENE, 1], ["n", "c1ccncc1", 1], ["N", "c1ccncc1", 0], ["o", "c1ccoc1", 1], ["O", "c1ccoc1", 0], ["s", "c1ccsc1", 1],
  ["*", "CCO", 3], ["a", TOLUENE, 6], ["A", TOLUENE, 1], ["[a]", PYRROLE, 5], ["[A]", "CCO", 3], ["[C]", "CCO", 2], ["[c]", TOLUENE, 6],
  ["[#6]", TOLUENE, 7], ["[#7]", "Nc1ccncc1", 2], ["[#8]", "CC(=O)O", 2], ["[Na]", "[Na+].[Cl-]", 1], ["[Cl]", "[Na+].[Cl-]", 1], ["[Fe]", "[Fe+2]", 1],
  ["[se]", "c1cc[se]c1", 1], ["[Se]", "C[Se]C", 1], ["[Si]", "C[Si](C)(C)C", 1], ["[as]", "c1cc[as]cc1", 1], ["[Rh]", "[Rh+3]", 1], ["[Xe]", "[Xe]", 1], ["[#54]", "[Xe]", 1],
  ["[#0]", "*C", 1], ["*", "*C", 2], ["A", "*C", 1], ["[Sc]", "[Sc+3]", 1], ["[Nh]", "[Nh]", 1],
]);

known("the bonds of an atom: D its neighbours, X with its hydrogens, v their orders", [
  ["[D]", "CCO", 2], ["[D1]", "CCO", 2], ["[D2]", "CCO", 1], ["[D3]", "CC(C)C", 1], ["[D4]", "CC(C)(C)C", 1], ["[D0]", "C", 1], ["[D0]", "CC", 0],
  ["[X4]", "CCO", 2], ["[X2]", "CCO", 1], ["[X3]", "C=C", 2], ["[X]", "Cl", 1], ["[X1]", "C#N", 1], ["[CX2]", "C#N", 1], ["[X3]", BENZENE, 6], ["[NX3]", "CN", 1], ["[NX4]", "C[NH3+]", 1],
  ["[v4]", "CCO", 2], ["[v2]", "CCO", 1], ["[v3]", "C#N", 1], ["[v]", "Cl", 1], ["[v4]", BENZENE, 6], ["[v3]", "c1ccncc1", 1], ["[v5]", "CP(=O)(O)O", 1], ["[v6]", "CS(=O)(=O)C", 1], ["[v4]", "C[N+](C)(C)C", 5],
]);

known("hydrogens: H all of them, h those that are no atoms", [
  ["[H]", "[H][H]", 2], ["[CH3]", "CCO", 1], ["[CH2]", "CCO", 1], ["[H3]", "CCO", 1], ["[OH]", "CCO", 1], ["[OH]", "COC", 0], ["[OH1]", "CC(=O)O", 1], ["[CH0]", "CC(C)(C)C", 1], ["[H0]", "CC(=O)O", 2],
  ["[*H]", "CCO", 1], ["[*H2]", "CCO", 1], ["[h]", "CC(C)(C)O", 4], ["[h3]", "CCO", 1], ["[h0]", "CC(C)(C)C", 1], ["[nH]", INDOLE, 1], ["[nH]", "Cn1cccc1", 0], ["[nH1]", PYRROLE, 1], ["n", PYRROLE, 1],
  ["[H4]", "C", 1], ["[!H]", "CCO", 2], ["[!H0]", "CC(=O)O", 2], ["[NH2]", "CN", 1], ["[NH2,NH1]", "CNCCN", 2], ["[H,Cl]", "CCl", 1], ["[H,Cl]", "OCl", 2],
]);

known("Meno's own: a plain hydrogen is its atom's, drawn or not, and an atom only to a pattern that names it", [
  // (methanol with no hydrogen drawn, with its OH drawn, with all four)
  ["*", "CO", 2], ["*", "C[O][H]", 2], ["*", "[H]C([H])([H])O[H]", 2],
  ["[D1]", "C[O][H]", 2], ["[OX2]", "C[O][H]", 1], ["[OH]", "C[O][H]", 1], ["[Oh1]", "C[O][H]", 1], ["[v2]", "C[O][H]", 1],
  ["[H]O", "CO", 1], ["[H]O", "C[O][H]", 1], ["[H]", "CO", 4], ["[#1]", "[H]C([H])([H])O[H]", 4], ["[#1]O", "COC", 0], ["[H]C[H]", "C", 6], ["[#1]C", "C", 4], ["[H]N[H]", "CN", 1], ["[H][H]", "[H][H]", 1],
  ["[!#6]", "CO", 1], ["[!#1]", "C[O][H]", 2], ["[O,#1]", "O", 3], ["[$([H]O)]", "CO", 1], ["[#1;$([#1]O)]", "CO", 1], ["[$([#1]C)]", "CO", 3], ["[C;$(C[H])]", "CC(C)(C)C", 4], ["[#1;$(*O)]", "CO", 1],
  // (a hydrogen with a mass number, a charge, or two bonds is an atom)
  ["*", "[2H]C", 2], ["[2H]", "[2H]C", 1], ["[2H]", "C", 0], ["[D1]", "[2H]C", 2], ["[H4]", "[2H]C", 1], ["[h3]", "[2H]C", 1], ["[H+]", "[H+].[Cl-]", 1], ["[H]", "[2H]C", 4], ["[1H]", "C", 0], ["*", "[H+].[Cl-]", 2],
  ["[H]~[H]", "[H][H]", 1], ["[#1D2]", "B1[H]B[H]1", 2], ["[B;D2]", "B1[H]B[H]1", 2],
  // (a hydride on a metal of the d block, counted or drawn)
  ["[Pd]*", "[PdH]Cl", 2], ["[Pd]*", "[H][Pd]Cl", 2], ["[PdH]", "[H][Pd]Cl", 1], ["[Pd]-[H]", "[PdH]Cl", 1], ["[AlH3]", "[AlH3]", 1], ["*", "[AlH3]", 1],
]);

known("charges and mass numbers", [
  ["[+]", "C[N+](C)(C)C", 1], ["[-]", "CC(=O)[O-]", 1], ["[+1]", "[Na+].[Cl-]", 1], ["[+2]", "[Ca+2].[Cl-].[Cl-]", 1], ["[++]", "[Ca+2].[Cl-].[Cl-]", 1], ["[+]", "[Ca+2]", 0], ["[+0]", "[Na+].O", 1], ["[-0]", "[Na+].O", 1], ["[--]", "[O-2]", 1], ["[+3]", "[Al+3]", 1], ["[+++]", "[Al+3]", 1],
  ["[O-]", "CC(=O)[O-]", 1], ["O", "CC(=O)[O-]", 2], ["[N+]", "CN", 0], ["[!+0]", "[Na+].[Cl-]", 2], ["[N+](=O)[O-]", "C[N+](=O)[O-]", 1], ["[+,-]", "C[N+](=O)[O-]", 2],
  ["[13C]", "[13CH3]O", 1], ["[13C]", "CO", 0], ["C", "[13CH3]O", 1], ["[13]", "[13CH3]O", 1], ["[13*]", "[13CH3]O", 1], ["[0C]", "[13CH3]C", 1], ["[12C]", "C", 0], ["[!13C]", "[13CH3]C", 1], ["[13c]", "[13cH]1ccccc1", 1],
]);

known("the bonds", [
  ["C-C", "CC=CC", 2], ["C=C", "CC=CC", 1], ["CC", "CC=CC", 2], ["C#N", "CC#N", 1], ["C~C", "CC=CC", 3], ["C~*", "CC#N", 2], ["c:c", TOLUENE, 6], ["cc", TOLUENE, 6], ["c-c", TOLUENE, 0], ["Cc", TOLUENE, 1], ["C-c", TOLUENE, 1], ["C:c", TOLUENE, 0],
  ["c-c", "c1ccccc1-c1ccccc1", 1], ["cc", "c1ccccc1-c1ccccc1", 13], ["c:c", "c1ccccc1-c1ccccc1", 12], ["c!:c", "c1ccccc1-c1ccccc1", 1], ["c=c", BENZENE, 0], ["C=C", BENZENE, 0],
  ["*@*", TOLUENE, 6], ["*!@*", TOLUENE, 1], ["C@C", "C1CC1C", 3], ["C-;!@C", "C1CC1C", 1], ["C-!@C", "C1CC1C", 1], ["C=,#C", "C=CC#C", 2], ["C-,=C", "C=CC#C", 2], ["C!-C", "C=CC#C", 2], ["C!-;!=C", "C=CC#C", 1], ["*@;!:*", "C1CCc2ccccc21", 4],
  ["C$C", "C$C", 1], ["C#C", "C$C", 0], ["C~C", "C$C", 1], ["*~&@*", "C1CC1C", 3], ["O=C-O", "CC(=O)O", 1], ["[#6]=[#8]", "O=c1cc[nH]cc1", 1],
]);

known("chains, branches and rings", [
  ["CCO", "CCO", 1], ["OCC", "CCO", 1], ["CO", "OCCO", 2], ["OCO", "CCO", 0], ["CC(C)C", "CC(C)(C)C", 4], ["C(C)(C)C", "CC(C)(C)C", 4], ["C(=O)O", "CC(=O)OC", 1], ["C(=O)[OH]", "CC(=O)OC", 0], ["CCC", "C1CC1", 1], ["C1CC1", "CCC", 0], ["C1CC1", "C1CC1", 1],
  ["C1CCCCC1", "C1CCCCC1", 1], ["c1ccccc1", NAPHTHALENE, 2], ["c1ccccc1", BENZENE, 1], ["C%12CC%12", "C1CC1", 1], ["C1CC-1", "C1CC1", 1], ["C=1CC=1", "C1=CC1", 1], ["C1CC=1", "C1=CC1", 1], ["C=1CC1", "C1=CC1", 1], ["C=1CC1", "C1CC1", 0],
  ["C1=CC=CC=C1", BENZENE, 0], ["c1ccc2ccccc2c1", NAPHTHALENE, 1], ["c1ccccc1c1ccccc1", "c1ccccc1-c1ccccc1", 1], ["CCCCC", "CCCC", 0], ["C.C", "CC", 1], ["C.C", "C.C", 1], ["C.O", "CO", 1], ["C.C.C", "CC", 0],
]);

known("ring atoms: R any ring's, r its smallest ring, x its ring bonds", [
  ["[R]", TOLUENE, 6], ["[R0]", TOLUENE, 1], ["[!R]", TOLUENE, 1], ["[r]", TOLUENE, 6], ["[r6]", TOLUENE, 6], ["[r5]", TOLUENE, 0], ["[r0]", TOLUENE, 1], ["[x]", TOLUENE, 6], ["[x0]", TOLUENE, 1], ["[x2]", TOLUENE, 6],
  ["[r5]", INDOLE, 5], ["[r6]", INDOLE, 4], ["[x3]", INDOLE, 2], ["[R1]", INDOLE, 7], ["[R2]", INDOLE, 2], ["[R2]", SPIRO, 1], ["[x4]", SPIRO, 1], ["[R1]", SPIRO, 9], ["[x3]", SPIRO, 0], ["[r5]", SPIRO, 5], ["[r6]", SPIRO, 5],
  ["[R]!@[R]", "c1ccccc1-c1ccccc1", 1], ["[R]@[R]", "c1ccccc1-c1ccccc1", 12], ["[r3]", "C1CC1CC", 3], ["[R3]", INDOLE, 0], ["[r12]", "C1CCCCCCCCCCC1", 12], ["[x3;R2]", ACENAPHTHYLENE, 3], ["[R3]", ACENAPHTHYLENE, 1],
]);

/** A macrocycle of `n` para-phenylenes, a CH2 between one and the next, and a chain of six more. */
const paras = (n: number) => `C1CCCC${"Cc2ccc(cc2)".repeat(n)}C1`;
known("Meno's own: a macrocycle is one ring, whichever way it takes round the smaller rings in it", [
  // (each para ring's six atoms are in it and in the macrocycle; the n + 6 others in the macrocycle alone)
  ...Array.from({ length: 12 }, (_, i) => i + 1).flatMap((n): Known[] => [["[R2]", paras(n), 6 * n], ["[R1]", paras(n), n + 6], ["[!R1;!R2]", paras(n), 0], ["[r6]", paras(n), 6 * n]]),
  // (a peptide closed through the ring of its tyrosine)
  ["[R2]", TYROSINE_IN_RING, 6], ["[R1]", TYROSINE_IN_RING, 12], ["[R0]", TYROSINE_IN_RING, 3], ["[N;R1]", TYROSINE_IN_RING, 2],
  // (naphthalene held at 2 and 6: three shortest ways through it, which between them take all ten of its atoms)
  ["[R3]", "C1CCCCCc2ccc3cc1ccc3c2", 2], ["[R2]", "C1CCCCCc2ccc3cc1ccc3c2", 8], ["[R1]", "C1CCCCCc2ccc3cc1ccc3c2", 6],
  // (porphine: the ring of sixteen goes by the four nitrogens, the one shortest way)
  ["[R2]", PORPHINE, 12], ["[R1]", PORPHINE, 12], ["[#7;R2]", PORPHINE, 4], ["[r5]", PORPHINE, 20],
]);
known("Meno's own: where more than one smallest set of rings can be, every ring that could be of one is counted", [
  // (cubane: a smallest set holds five of its six faces; bicyclo[2.2.2]octane's, two of its three six-rings; adamantane's, three of its four)
  ["[R3]", CUBANE, 8], ["[R2]", CUBANE, 0], ["[r4]", CUBANE, 8], ["[x3]", CUBANE, 8], ["[R3]", BICYCLOOCTANE, 2], ["[R2]", BICYCLOOCTANE, 6], ["[R3]", ADAMANTANE, 4], ["[R2]", ADAMANTANE, 6],
  // (norbornane: its two five-rings, one set; the six-ring round them is their sum)
  ["[R2]", NORBORNANE, 3], ["[R1]", NORBORNANE, 4], ["[r5]", NORBORNANE, 7],
  // (alpha-pinene's four-ring and its two six-rings; bicyclo[3.2.2]nonane's six-ring and its two seven-rings: none is a macrocycle)
  ["[R3]", PINENE, 2], ["[R2]", PINENE, 5], ["[R3]", "C1CC2CCC(C1)CC2", 2], ["[R2]", "C1CC2CCC(C1)CC2", 7],
  ["[R3]", C60, 60], ["[r5]", C60, 60], ["[x3]", C60, 60],
]);

known("Meno's own: what is aromatic", [
  // (4n + 2 round a ring: a furan's 6, a tropylium's 6, a cyclopentadienide's 6, a 2-pyridone's 6; not a quinone's, a cyclooctatetraene's, a fulvene's)
  ["a", "c1ccoc1", 5], ["a", "[CH+]1C=CC=CC=C1", 7], ["a", "[CH-]1C=CC=C1", 5], ["a", "O=C1C=CC=CN1", 6], ["n", "O=C1C=CC=CN1", 1], ["a", "O=C1C=CC(=O)C=C1", 0], ["a", "C1=CC=CC=CC=C1", 0], ["a", "C=C1C=CC=C1", 0], ["a", "O=C1C=CC=CC=C1", 7], ["a", "C1C=CC=C1", 0],
  ["C=C", "O=C1C=CC(=O)C=C1", 2], ["C1=CC=CC1", "C1C=CC=C1", 1], ["a", "C1=CC=CC=C1", 6], ["c1ccccc1", "C1=CC=CC=C1", 1], ["c1ccccc1", "C=1C=CC=CC=1", 1], ["a", "Cn1cnc2c1c(=O)n(C)c(=O)n2C", 9],
  // (azulene's ten run round its two rings: the bond the two share is single)
  ["c", "c1ccc2cccc-2cc1", 10], ["c:c", "c1ccc2cccc-2cc1", 10], ["c-c", "c1ccc2cccc-2cc1", 1], ["c:c", NAPHTHALENE, 11], ["c-c", NAPHTHALENE, 0],
  // (fluoranthene: its five-ring is not aromatic, and the two bonds that make it are single)
  ["c", "c1ccc2-c3cccc4cccc(-c2c1)c34", 16], ["c-c", "c1ccc2-c3cccc4cccc(-c2c1)c34", 2], ["c-@c", "c1ccc2-c3cccc4cccc(-c2c1)c34", 2], ["c-c", "c1cc2ccc3cccc4ccc(c1)c2c34", 0], ["c-c", "c1ccc2c(c1)-c1ccccc1-2", 2],
  ["[a;R2]", "c1ccc2c(c1)-c1ccccc1-2", 4], ["O=c", "O=C1C=CC=CN1", 1], ["O:c", "O=C1C=CC=CN1", 0],
]);

known("not, and, or, and", [
  ["[!C]", "CCO", 1], ["[!C;!O]", "CCO", 0], ["[C,O]", "CCO", 3], ["[C,N,O]", "NCCO", 4], ["[!C&!O]", "NCCO", 1], ["[!C!O]", "NCCO", 1], ["[!!C]", "CCO", 2],
  // (& before , before ;)
  ["[c,n&H1]", INDOLE, 9], ["[c,n;H1]", INDOLE, 7], ["[c,nH1]", INDOLE, 9], ["[C;H3,H2]", "CCO", 2], ["[CH3,OH]", "CCO", 2], ["[C,O;H1,H3]", "CCO", 2], ["[N,O;!H0]", "CNCCOC", 1], ["[!C,H3]", "CCO", 2], ["[C;D1;H3]", "CCO", 1], ["[F,Cl,Br,I]", "FC(Cl)(Br)I", 4],
  ["[C&D2&H2]", "CCCC", 2], ["[#6;!c]", TOLUENE, 1], ["[!#6;!#1]", "CCO", 1], ["[!#6]", INDOLE, 1], ["[r5,r6;!R2]", INDOLE, 7],
]);

known("a pattern inside another", [
  ["[$(CO)]", "CCO", 1], ["[$(OC)]", "CCO", 1], ["[$([CH3])]", "CCO", 1], ["[$(CC)]", "CCO", 2], ["[$(CCO)]", "CCO", 1], ["[C;!$(CO)]", "CCO", 1], ["[!$(CO)]", "CCO", 2], ["[$(CO),$(OC)]", "CCO", 2], ["[$(C.O)]", "CO", 1], ["[$(C.N)]", "CO", 0],
  // (an atom inside may be one the pattern outside has taken: it tests its atom, and takes none)
  ["[$(CO)]O", "CCO", 1], ["[$(OC)][$(CO)]", "CO", 1], ["C[$(OC)]", "CO", 1],
  // (an amine that is no amide: N,N-dimethylacetamide's and dimethylamine's; an acid's OH that is no alcohol's)
  ["[NX3;!$(NC=O)]", "CC(=O)N(C)C", 0], ["[NX3;!$(NC=O)]", "CNC", 1], ["[NX3;!$(NC=O)]", "NCC(=O)N", 1], ["[OH;$(O-C=O)]", "OCC(=O)O", 1], ["[OH;!$(O-C=O)]", "OCC(=O)O", 1],
  // (one inside another, and under not twice)
  ["[$([C;!$(C=O)]O)]", "CC(=O)OC", 1], ["[$(C[$(OC)])]", "COCO", 2], ["[C;!$([C;!$(CO)])]", "CCO", 1], ["[C;!$(C~[!C])]", "CCCO", 2], ["[c;$(c[Cl]),$(c[Br])]", "Clc1ccc(Br)cc1", 2], ["c(Cl)[c;!$(c[Cl])]", "Clc1c(Cl)cccc1", 2],
  ["[$(c1ccccc1)]", NAPHTHALENE, 10], ["[$(c1ccccc1)]", INDOLE, 6], ["[$(c1ccccc1);R2]", INDOLE, 2], ["[$([R2])]", INDOLE, 2], ["[C;$(C(C)(C)C)]", "CC(C)C", 1], ["[$(C1CC1)]", "C1CC1C", 3],
]);

known("in one molecule, in two, or anywhere", [
  ["C.C", "CC", 1], ["(C.C)", "CC", 1], ["(C.C)", "C.C", 0], ["(C).(C)", "CC", 0], ["(C).(C)", "C.C", 1], ["(C).(C)", "CC.C", 2], ["(C).(C).C", "CC.C", 1], ["(C.C).(C)", "CC.C", 1], ["(C.C).(C)", "C.C.C", 0], ["(C).(O)", "CO", 0], ["(C).(O)", "C.O", 1], ["(CO)", "CO.C", 1], ["(C.O)", "CO.O", 1], ["C.(O)", "CO", 1], ["(C.C.O)", "CCO.C", 1], ["([OH]).(CN)", "CO.CN", 1],
]);

known("hands", [
  // (L-alanine: from its methyl, H, N and the carboxyl's C anticlockwise)
  ["C[C@H](N)C(=O)O", ALANINE, 1], ["C[C@@H](N)C(=O)O", ALANINE, 0], ["C[C@@H](C(=O)O)N", ALANINE, 1], ["N[C@@H](C)C(=O)O", ALANINE, 1], ["[C@H](C)(N)C(=O)O", ALANINE, 0], ["[C@@H](C)(N)C(=O)O", ALANINE, 1], ["C[CH](N)C(=O)O", ALANINE, 1],
  // (the atom not written stands in the H's place: with H asked or not)
  ["C[C@](N)C(=O)O", ALANINE, 1], ["C[C@@](N)C(=O)O", ALANINE, 0], ["C[C@]([H])(N)C(=O)O", ALANINE, 1], ["[H][C@](C)(N)C(=O)O", ALANINE, 0], ["[H][C@@](C)(N)C(=O)O", ALANINE, 1], ["C[C@](N)(C(=O)O)[#1]", ALANINE, 1], ["C[C@@](N)(C(=O)O)[#1]", ALANINE, 0],
  ["C[C@](F)(Cl)Br", "C[C@](F)(Cl)Br", 1], ["C[C@](F)(Cl)Br", "C[C@@](F)(Cl)Br", 0], ["C[C@](F)(Cl)Br", "C[C@@](F)(Br)Cl", 1], ["F[C@](Cl)Br", "F[C@](C)(Cl)Br", 1], ["F[C@](Cl)Br", "F[C@@](C)(Cl)Br", 0], ["F[C@](Cl)Br", "C[C@@](F)(Cl)Br", 1],
  // (a centre not stated has neither hand; ? takes it, and not the other)
  ["C[C@H](N)C(=O)O", "CC(N)C(=O)O", 0], ["C[C@@H](N)C(=O)O", "CC(N)C(=O)O", 0], ["C[C@?H](N)C(=O)O", "CC(N)C(=O)O", 1], ["C[C@?H](N)C(=O)O", ALANINE, 1], ["C[C@@?H](N)C(=O)O", ALANINE, 0], ["C[C@TH1H](N)C(=O)O", ALANINE, 1], ["C[C@TH2?H](N)C(=O)O", "CC(N)C(=O)O", 1],
  ["C[C!@H](N)C(=O)O", ALANINE, 0], ["C[C!@@H](N)C(=O)O", ALANINE, 1], ["C[C!@H](N)C(=O)O", "CC(N)C(=O)O", 1], ["C[C@,@@](N)C(=O)O", ALANINE, 1], ["C[C@,@@](N)C(=O)O", "CC(N)C(=O)O", 0],
  // (two groups the pattern does not tell apart: either hand is found, by laying them the other way)
  ["C[C@](F)(*)*", "C[C@](F)(Cl)Br", 1], ["C[C@@](F)(*)*", "C[C@](F)(Cl)Br", 1], ["[$(C[C@H](N)C(=O)O)]", ALANINE, 1], ["[!$(C[C@H](N)C(=O)O)]", ALANINE, 5],
  // (ring closures are read as their digits come: trans-1,2-dimethylcyclopropane is no cis)
  ["C[C@H]1C[C@@H]1C", "C[C@H]1C[C@@H]1C", 1], ["C[C@H]1C[C@@H]1C", "C[C@@H]1C[C@H]1C", 0], ["C[C@H]1C[C@H]1C", "C[C@H]1C[C@H]1C", 1], ["C[C@H]1C[C@H]1C", "C[C@H]1C[C@@H]1C", 0],
  // (a sulfoxide's S, its lone pair where a H would be)
  ["C[S@](=O)CC", "C[S@](=O)CC", 1], ["C[S@](=O)CC", "C[S@@](=O)CC", 0],
  // (an allene's)
  ["FC=[C@]=CCl", "FC=[C@]=CCl", 1], ["FC=[C@]=CCl", "FC=[C@@]=CCl", 0], ["ClC=[C@]=CF", "FC=[C@]=CCl", 1], ["FC=[C@AL1]=CCl", "FC=[C@]=CCl", 1], ["FC=[C@?]=CCl", "FC=C=CCl", 1], ["FC=[C@]=CCl", "FC=C=CCl", 0], ["FC(C)=[C@]=CCl", "FC(C)=[C@]=CCl", 1], ["FC=[C@]=CCl", "FC(C)=[C@]=CCl", 1], ["FC=[C@@]=CCl", "FC(C)=[C@]=CCl", 0],
  // (cisplatin and transplatin; an octahedron's hand)
  ["N[Pt@SP1](N)(Cl)Cl", "N[Pt@SP1](N)(Cl)Cl", 1], ["N[Pt@SP2](N)(Cl)Cl", "N[Pt@SP1](N)(Cl)Cl", 0], ["N[Pt@SP2](N)(Cl)Cl", "N[Pt@SP2](N)(Cl)Cl", 1], ["F[Co@OH1](Cl)(Br)(I)(N)C", "F[Co@OH1](Cl)(Br)(I)(N)C", 1], ["F[Co@OH2](Cl)(Br)(I)(N)C", "F[Co@OH1](Cl)(Br)(I)(N)C", 0],
]);

known("the sides of a double bond", [
  ["F/C=C/F", "F/C=C/F", 1], ["F/C=C/F", "F/C=C\\F", 0], ["F/C=C\\F", "F/C=C\\F", 1], ["F\\C=C\\F", "F/C=C/F", 1], ["F\\C=C/F", "F/C=C\\F", 1], ["C(\\F)=C/F", "F/C=C/F", 1], ["C(/F)=C/F", "F/C=C/F", 0], ["FC=CF", "F/C=C/F", 1],
  ["F/C=C/F", "FC=CF", 0], ["F/?C=C/F", "FC=CF", 1], ["F/?C=C/?F", "FC=CF", 1], ["F/?C=C/F", "F/C=C/F", 1], ["F/?C=C/F", "F/C=C\\F", 0], ["F/C=C/?F", "FC=CF", 1],
  // (a mark at one end says nothing: a single bond)
  ["F/C=CF", "F/C=C\\F", 1], ["F/C", "FC", 1], ["F/C", "FC=C", 1], ["C/C", "C=C", 0],
  // (by the other group on an end: across from the methyl is beside the F)
  ["F/C=C/F", "F/C(C)=C(C)/F", 1], ["F/C=C/C", "F/C(C)=C(C)/F", 0], ["F/C=C\\C", "F/C(C)=C(C)/F", 2], ["[H]/C=C/F", "F/C=C/F", 0], ["[H]/C=C\\F", "F/C=C/F", 2], ["F/C(/[H])=C/F", "F/C=C/F", 2], ["F/C(\\[H])=C/F", "F/C=C/F", 0],
  // (along a diene, each bond between two double bonds read by both)
  ["C/C=C/C=C/C", "C/C=C/C=C/C", 1], ["C/C=C/C=C/C", "C/C=C/C=C\\C", 0], ["C/C=C/C=C\\C", "C/C=C/C=C\\C", 1], ["C/C=C/C=C\\C", "C\\C=C/C=C/C", 1], ["C/C=C/C=C/C", "C/C=C/C=CC", 0], ["C/C=C/C=CC", "C/C=C/C=CC", 1],
  // (not down, stated: up; either stated)
  ["F!\\C=C/F", "F/C=C/F", 1], ["F!\\C=C/F", "F/C=C\\F", 0], ["F/,\\C=C/F", "F/C=C\\F", 1], ["F/,\\C=C/F", "FC=CF", 0],
  // (in a ring of six, cis in the ring; in one of ten, as stated)
  ["C/C=C\\C", "C1CCC=CC1", 1], ["C/C=C/C", "C1CCC=CC1", 0], ["CC/C=C/CC", "C1CCCC/C=C/CCC1", 1], ["CC/C=C\\CC", "C1CCCC/C=C/CCC1", 0],
  // (a butatriene's two ends)
  ["C/C=C=C=C/C", "C/C=C=C=C/C", 1], ["C/C=C=C=C/C", "C/C=C=C=C\\C", 0], ["C/C=C=C=C/C", "CC=C=C=CC", 0],
]);

known("metals and what is bound to them", [
  ["[Pt]", "N[Pt](N)(Cl)Cl", 1], ["[Pt]~N", "[NH3]->[Pt](<-[NH3])(Cl)Cl", 2], ["[Pt]-N", "[NH3]->[Pt](<-[NH3])(Cl)Cl", 2], ["[PtD4]", "[NH3]->[Pt](<-[NH3])(Cl)Cl", 1], ["[#6]~[#50]", "C[Sn](C)(C)C", 4], ["[Li]C", "[Li]CCCC", 1], ["[Mg][Cl,Br]", "C[Mg]Br", 1],
  ["C#O", "[C-]#[O+]", 1], ["[#6]~[Ni]", "[Ni](<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O", 4],
]);

known("maps are no condition on a structure", [["[C:1][O:2]", "CCO", 1], ["[C:?1]O", "CCO", 1], ["[CH3:7]", "CCO", 1], ["C", "[CH3:1][OH:2]", 1], ["[H][O:1]", "C[O:2][H:3]", 1]]);

describe("every way, and each set of atoms once", () => {
  it.each([
    // (a benzene on itself in twelve ways; a tetrahedron's methyls in twenty-four; an ethane in two; a cubane in its forty-eight)
    ["c1ccccc1", BENZENE, 12, 1], ["C(C)(C)(C)C", "CC(C)(C)C", 24, 1], ["CC", "CC", 2, 1], ["CCC", "CCC", 2, 1], [CUBANE, CUBANE, 48, 1], ["C.C", "CC", 2, 1], ["c1ccccc1", NAPHTHALENE, 24, 2], ["*", "CCO", 3, 3], ["C1CC1", "C1CC1", 6, 1], ["[H]C([H])([H])[H]", "C", 24, 1],
  ])("%s in %s: %i ways, %i places", (smarts, smiles, all, unique) => {
    expect(places(smarts, smiles, "all")).toBe(all);
    expect(places(smarts, smiles)).toBe(unique);
  });

  it("says where: each atom of the pattern, in its order, on the structure's; a hydrogen not drawn is -1", () => {
    expect(smartsFound(readSmarts("[OH]C"), structure("CCO")).found).toEqual([[2, 1]]);
    expect(smartsFound(readSmarts("[H]O"), structure("CO")).found).toEqual([[-1, 1]]);
    expect(smartsFound(readSmarts("[H]O"), structure("CO[H]")).found).toEqual([[2, 1]]);
    expect(smartsFound(readSmarts("C"), structure("CCC"), "first").found).toEqual([[0]]);
  });
});

describe("the centres of an AND or OR group", () => {
  const two = (smiles: string, kind: "and" | "or", atoms: number[][]): IdentityInput => ({ ...structure(smiles), groups: atoms.map((of) => ({ kind, atoms: of })) });
  const n = (smarts: string, input: IdentityInput) => smartsFound(readSmarts(smarts), input).found.length;
  // (threo and erythro: C[C@H](F)[C@H](Cl)C and its mirror image C[C@@H](F)[C@@H](Cl)C are one pair)
  const [ONE, MIRROR, OTHER] = ["C[C@H](F)[C@H](Cl)C", "C[C@@H](F)[C@@H](Cl)C", "C[C@H](F)[C@@H](Cl)C"];
  it("one group: found as drawn and all turned over, never one of them alone", () => {
    for (const kind of ["and", "or"] as const) {
      const input = two(ONE, kind, [[1, 3]]);
      expect([n(ONE, input), n(MIRROR, input), n(OTHER, input)]).toEqual([1, 1, 0]);
    }
    const drawn = structure(ONE);
    expect([n(ONE, drawn), n(MIRROR, drawn), n(OTHER, drawn)]).toEqual([1, 0, 0]);
  });
  it("two groups: each turned over by itself", () => {
    const input = two(ONE, "and", [[1], [3]]);
    expect([n(ONE, input), n(MIRROR, input), n(OTHER, input)]).toEqual([1, 1, 1]);
  });
});

describe("a ligand bound face-on", () => {
  const ring = (first: number) => [0, 1, 2, 3, 4].map((k) => first + k);
  /** Ferrocene drawn with a line from the iron to each carbon, and with one to the middle of each ring. */
  const lines: IdentityInput = {
    atoms: [...Array.from({ length: 10 }, () => ({ el: "C", hs: 1 })), { el: "Fe", hs: 0 }],
    bonds: [0, 5].flatMap((f) => [...ring(f).map((a, k) => ({ a, b: f + ((k + 1) % 5), order: k === 0 || k === 2 ? 2 : 1 })), ...ring(f).map((a) => ({ a, b: 10, order: 1 }))]),
  };
  const stars: IdentityInput = {
    atoms: [...Array.from({ length: 10 }, () => ({ el: "C", hs: 1 })), { el: "Fe", hs: 0 }, { el: "*", hs: 0, pi: ring(0) }, { el: "*", hs: 0, pi: ring(5) }],
    bonds: [...[0, 5].flatMap((f) => ring(f).map((a, k) => ({ a, b: f + ((k + 1) % 5), order: k === 0 || k === 2 ? 2 : 1 }))), { a: 10, b: 11, order: 1 }, { a: 10, b: 12, order: 1 }],
  };
  it.each([
    ["*", 11], ["c", 10], ["c1cccc1", 2], ["[Fe]", 1], ["[Fe]~c", 10], ["[Fe]-c", 0], ["[Fe]c", 0], ["[cD2]", 10], ["[cH1]", 10], ["[R1]", 10], ["[r5]", 10], ["[r3]", 0], ["[Fe;R0]", 1], ["[FeD0]", 1], ["(c.[Fe])", 10], ["[+,-]", 0],
  ])("%s: %i, drawn either way", (smarts, n) => {
    expect(smartsFound(readSmarts(smarts), lines).found.length).toBe(n);
    expect(smartsFound(readSmarts(smarts), stars).found.length).toBe(n);
  });
});

describe("one compound, one answer", () => {
  it("the aromatic atoms are the core's own", () => {
    for (const smiles of [BENZENE, NAPHTHALENE, INDOLE, CUBANE, "c1ccc2-c3cccc4cccc(-c2c1)c34", "c1ccc2cccc-2cc1", "O=C1C=CC=CN1", "C1=CC=CC=CC=C1", "c1cc2ccc3cccc4ccc(c1)c2c34", "Cn1cnc2c1c(=O)n(C)c(=O)n2C", "O=C1C=CC(=O)c2ccccc12"]) {
      const s = structure(smiles);
      const core = aromaticIn(s.atoms, s.bonds, smallestRings(s.atoms.length, s.bonds.map((b) => [b.a, b.b] as const)));
      const mine = smartsTarget(s).atoms.flatMap((a) => (a.aromatic ? [a.at] : []));
      expect(mine).toEqual([...core].sort((a, b) => a - b));
    }
  });
  it("cubane's rings are the same whatever the order its atoms come in", () => {
    for (const smiles of [CUBANE, "C12C3C4C1C1C4C3C21", "C1(C2C3C14)C1C2C3C41"]) {
      expect(places("[C;R3;r4]", smiles)).toBe(8);
      expect(places("[C;R2]", smiles)).toBe(0);
    }
  });
});

describe("a search has a limit, and says when it stops there", () => {
  it("a pattern of many ways stops at its steps; what it found is found", () => {
    // (twenty atoms anywhere among thirty: more ways than can be tried)
    const many = readSmarts(Array(20).fill("*").join("."));
    const { found, finished } = smartsFound(many, structure("C".repeat(30)), "all", 20_000);
    expect(finished).toBe(false);
    expect(found.length).toBeGreaterThan(0);
  });
  // (a ring of twenty-three among coronene's twenty-four atoms: every ring of a net of six-rings is even, so there is none, and many ways to try)
  const odd = `c1${"c".repeat(21)}c1`;
  it("a pattern that is not there, and not shown not to be in the steps it has, is not said to be missing", () => {
    expect(smartsFound(readSmarts(odd), structure(CORONENE), "first", 5_000)).toEqual({ found: [], finished: false });
    expect(smartsFound(readSmarts("c1cccc1"), structure(CORONENE), "first", 5_000)).toEqual({ found: [], finished: true });
  });
  it("counts the steps of a pattern inside a pattern with its own, and says nothing of an atom it could not tell of", () => {
    expect(smartsFound(readSmarts(`[!$(${odd})]`), structure(CORONENE), "unique", 5_000)).toEqual({ found: [], finished: false });
    expect(smartsFound(readSmarts("[!$(c1cccc1)]"), structure(CORONENE), "unique", 5_000)).toMatchObject({ finished: true, found: { length: 24 } });
  });
  it("a long pattern has no depth to run out of", () => {
    const { found, finished } = smartsFound(readSmarts("C".repeat(5000)), structure("C".repeat(5000)), "first");
    expect([found.length, finished]).toEqual([1, true]);
  });
});

describe("a pattern of several parts", () => {
  const target = (smiles: string) => smartsTarget(structure(smiles));
  it("each part is begun from an atom of its own, whichever atom elsewhere is asked the same", () => {
    expect(smartsFound(readSmarts("C.NC"), target("CNNNC"), "all").found).toHaveLength(2);
    expect(smartsFound(readSmarts("[$(C.NC)]"), target("CNNNC")).found).toHaveLength(2);
  });
  it("inside `$(...)` counts its steps against the same limit, and is gone through once for the structure", () => {
    const long = target(`${"NC(C)C(=O)".repeat(180)}O`);
    const asked = (text: string, most: number) => smartsFound(readSmarts(text), long, "first", most);
    // (no uranium: told by going through the structure once for each kind of atom asked)
    expect(asked(`[$(${"C.".repeat(200)}[U])]`, 10_000)).toEqual({ found: [], finished: true });
    expect(asked(`[$(${"C.".repeat(3000)}C)]`, 10_000).finished).toBe(false);
  });
  it("stops for a breath, and finds the same", () => {
    const t = target(`${"NC(C)C(=O)".repeat(60)}O`);
    const search = smartsSearch(readSmarts("[NX3][CX4][CX3](=O)"), t, "unique", 1_000_000);
    let breaths = 0;
    for (;;) {
      const at = search.next();
      if (at.done) {
        expect(at.value.found).toHaveLength(60);
        break;
      }
      breaths++;
    }
    expect(breaths).toBeGreaterThan(0);
  });
  it("one atom asked of a pattern inside is stopped past what a stretch may take", () => {
    const t = target("C12C3C4C1C5C2C3C45");
    const last = (hold?: number) => {
      const search = smartsSearch(readSmarts(`[$(${"*~".repeat(7)}[#92])]`), t, "first", 1_000_000, hold);
      for (;;) {
        const at = search.next();
        if (at.done) return at.value;
      }
    };
    expect(last()).toEqual({ found: [], finished: true });
    expect(last(100)).toEqual({ found: [], finished: false });
  });
});
