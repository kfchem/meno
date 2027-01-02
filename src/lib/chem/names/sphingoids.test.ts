import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { readName } from "./read";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;

/** The systematic names are the rules' own (P-107.4.3, Lip-1.8 to Lip-1.11), or made as they are. */
const SAME: [string, string][] = [
  ["sphinganine", "(2S,3R)-2-aminooctadecane-1,3-diol"],
  ["icosasphinganine", "(2S,3R)-2-aminoicosane-1,3-diol"],
  ["sphingosine", "(2S,3R,4E)-2-aminooctadec-4-ene-1,3-diol"],
  ["(4E)-sphing-4-enine", "(2S,3R,4E)-2-aminooctadec-4-ene-1,3-diol"],
  ["cis-4-sphingenine", "(2S,3R,4Z)-2-aminooctadec-4-ene-1,3-diol"],
  ["4-hydroxysphinganine", "(2S,3S,4R)-2-aminooctadecane-1,3,4-triol"],
  ["phytosphingosine", "(2S,3S,4R)-2-aminooctadecane-1,3,4-triol"],
  ["(4E)-N-hexadecanoylsphing-4-enine", "N-[(2S,3R,4E)-1,3-dihydroxyoctadec-4-en-2-yl]hexadecanamide"],
  ["N-hexadecanoylceramide", "N-[(2S,3R,4E)-1,3-dihydroxyoctadec-4-en-2-yl]hexadecanamide"],
  ["(4E,14E)-1-O-(beta-D-galactopyranosyl)-N-hexadecanoylsphinga-4,14-dienine", "N-[(2S,3R,4E,14E)-1-(beta-D-galactopyranosyloxy)-3-hydroxyoctadeca-4,14-dien-2-yl]hexadecanamide"],
  ["N,N-dimethylsphingosine", "(2S,3R,4E)-2-(dimethylamino)octadec-4-ene-1,3-diol"],
  ["N-acetyl-(4R)-hydroxysphinganine", "N-acetylphytosphingosine"],
  ["3-oxosphinganine", "(2S)-2-amino-1-hydroxyoctadecan-3-one"],
  // (the short names' chains, GL-5.2 and GL-5.3)
  ["1-O-lactosyl-N-octanoylsphingosine", "1-O-(beta-D-galactopyranosyl-(1->4)-beta-D-glucopyranosyl)-N-octanoylsphingosine"],
  ["beta-D-glucopyranosyl-(1<->1)-N-octanoylsphingosine", "1-O-(beta-D-glucopyranosyl)-N-octanoylsphingosine"],
];

describe("a sphingoid or ceramide by its name (P-107.4.3)", () => {
  it.each(SAME)("%s is %s", (name, other) => {
    const one = every(name);
    expect(one).toEqual(every(other));
    expect(one).toHaveLength(1);
    expect("stopped" in readName(name)).toBe(false);
  });
  it("has on O-1 what is said after it", () => {
    expect(every("N-acetylsphinganine-1-phosphocholine")).toEqual([known("CC(=O)N[C@@H](COP(=O)([O-])OCC[N+](C)(C)C)[C@H](O)CCCCCCCCCCCCCCC")]);
    expect(every("sphinganine 1-phosphate")).toEqual([known("N[C@@H](COP(=O)(O)O)[C@H](O)CCCCCCCCCCCCCCC")]);
  });
  it("without a letter the E form is first", () => expect(every("sphing-4-enine")).toEqual([...every("(4E)-sphing-4-enine"), ...every("(4Z)-sphing-4-enine")]));
  it("a class is refused in words", () => {
    for (const name of ["ceramide", "lactosylceramide", "sphingomyelin", "globotriaosylceramide"]) expect(every(name)[0]).toContain("the acid on its nitrogen is not said");
  });
  it("is not read where the name says what it cannot be", () => {
    for (const name of ["(2R,3R)-sphinganine", "4-hydroxysphingosine", "(4E)-sphinganine", "19-methylsphinganine"]) expect("stopped" in readName(name)).toBe(true);
  });
});
