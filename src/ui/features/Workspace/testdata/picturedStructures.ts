// Structures of many kinds, each as text and what its picture is (`printOf`): what the app draws of one put on the page, and what
// is drawn of it anywhere else, held to be one drawing (../appPictures.test.ts, src/web/workspace).
import { sha256Hex } from "../../../../lib/binary/sha256";

/** An SVG by its content: its numbers to four decimals, so that a last bit an engine rounds its own way tells no two apart. */
export function printOf(svg: string): string {
  const near = svg.replace(/-?\d+\.\d+(?:e[-+]?\d+)?/g, (n) => {
    const r = Number(n).toFixed(4);
    return r === "-0.0000" ? "0.0000" : r;
  });
  return sha256Hex(new TextEncoder().encode(near)).slice(0, 16);
}

export type Pictured = { name: string; smiles: string; print: string };

/** Each drawn in Meno's own style, on a page with nothing else on it. */
export const PICTURED: readonly Pictured[] = [
  { name: "naphthalene, a plain ring system", smiles: "c1ccc2ccccc2c1", print: "7ceb4a416a902543" },
  { name: "alanine, a wedge and labels", smiles: "C[C@H](N)C(=O)O", print: "cd5c428441b98bd7" },
  { name: "sodium acetate, a salt", smiles: "[Na+].CC(=O)[O-]", print: "53636e2e2d8140c5" },
  { name: "betaine, charges", smiles: "C[N+](C)(C)CC(=O)[O-]", print: "13f47212c78c22a6" },
  { name: "glucose, a sugar", smiles: "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O", print: "77e3c469b8601deb" },
  { name: "a tetrapeptide", smiles: "C[C@H](N)C(=O)N[C@@H](Cc1ccccc1)C(=O)NCC(=O)N[C@@H](CO)C(=O)O", print: "ebf0741ae7f7fbb1" },
  { name: "a macrocycle's lactone", smiles: "O=C1CCCCCCCCCCCCCCO1", print: "ea7419563036785a" },
  { name: "camphor, a cage", smiles: "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2", print: "c0a3d397d730e7cf" },
  { name: "cisplatin, a metal complex", smiles: "Cl[Pt@SP1](Cl)([NH3])[NH3]", print: "80ecae8fa8d50f17" },
  { name: "a palladium with two phosphines", smiles: "Cl[Pd](Cl)([P](c1ccccc1)(c1ccccc1)c1ccccc1)[P](c1ccccc1)(c1ccccc1)c1ccccc1", print: "07be26219e4ecc25" },
  { name: "methanol-d3, isotopes", smiles: "[2H]C([2H])([2H])O", print: "e746acfa3e180301" },
  { name: "stearic acid, a long chain", smiles: "CCCCCCCCCCCCCCCCCC(=O)O", print: "e972538859998d21" },
  { name: "TEMPO, a radical", smiles: "CC1(C)CCCC(C)(C)N1[O]", print: "7a51ef37233ff2d9" },
  { name: "methanol, its atoms numbered by its text", smiles: "[CH3:1][OH:2]", print: "685e720c76fefe99" },
  { name: "a cis alkene and an alkyne", smiles: "C/C=C\\CC#C", print: "765d8fdfc78f9bdf" },
];

/** Butan-2-ol as a molfile, drawn off any lattice and at twice the usual length: to be drawn as it lies. */
export const PLACED_MOL = `butan-2-ol
  written by hand

  5  4  0  0  1  0            999 V2000
    0.0000    0.0000    0.0000 C   0  0  0  0  0  0
    2.6000    1.7000    0.0000 C   0  0  1  0  0  0
    5.3000    0.1000    0.0000 C   0  0  0  0  0  0
    7.8000    1.9000    0.0000 C   0  0  0  0  0  0
    2.5000    4.8000    0.0000 O   0  0  0  0  0  0
  1  2  1  0
  2  3  1  0
  3  4  1  0
  2  5  1  1
M  END
`;
export const PLACED_MOL_PRINT = "bb7f4ee766620e2e";
/** The picture of the Diels-Alder reaction Meno ships as a sample (src/samples). */
export const SAMPLE_RXN_PRINT = "3487232f048720ad";
