import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
/** The first reading; `later`: one that comes after it; `only`: there is no other. */
type Row = [name: string, first: string, more?: { later?: string[]; only?: true }];
const check = (rows: Row[]) =>
  it.each(rows)("%s", (name, first, more = {}) => {
    const all = read(name);
    expect(all[0]).toBe(of(first));
    for (const s of more.later ?? []) expect(all.slice(1)).toContain(of(s));
    if (more.only) expect(all).toHaveLength(1);
  });
const only = { only: true } as const;

// P-15.3.1.2.1, P-68.4.1.3: like parents held by a row of two sulfur atoms, the older word for disulfanediyl
describe("dithio between like parents", () => {
  check([
    ["2,2'-dithiodiethanol", "OCCSSCCO", only], ["dithiodiethanol", "OCCSSCCO", only], ["dithiodiacetic acid", "OC(=O)CSSCC(=O)O", only],
    ["3,3'-dithiodipropanoic acid", "OC(=O)CCSSCCC(=O)O", only], ["2,2'-dithiodibenzoic acid", "OC(=O)c1ccccc1SSc1ccccc1C(=O)O", only], ["4,4'-dithiobis(butanoic acid)", "OC(=O)CCCSSCCCC(=O)O", only],
  ]);
});

// P-15.3.2.1, P-31.1.4.2.4: with no places the centre holds each chain by the end away from its group
describe("like chains about a centre without their places are held by their ends", () => {
  check([
    ["thiodipropanol", "OCCCSCCCO"], ["iminodipropanol", "OCCCNCCCO"], ["dithiodipropanol", "OCCCSSCCCO"], ["thiodipropionic acid", "OC(=O)CCSCCC(=O)O", only], ["iminodipropanenitrile", "N#CCCNCCC#N", only],
    ["thiodibutyric acid", "OC(=O)CCCSCCCC(=O)O", only], ["3,3'-thiodipropan-1-ol", "OCCCSCCCO", only],
    // (a place that is said stays)
    ["2,2'-iminodipropanoic acid", "OC(=O)C(C)NC(C)C(=O)O", only], ["thiodiethanol", "OCCSCCO", only], ["iminodiacetic acid", "OC(=O)CNCC(=O)O", only],
  ]);
});

// P-65.2.1.5, P-65.6.3.3.7.2.1: carbamic acid with sulfur, its own word; the group beside it is on nitrogen first, and an ester's after that
describe("thiocarbamate is one word", () => {
  check([
    ["methylthiocarbamate", "[O-]C(=S)NC", { later: ["COC(N)=S", "CSC(N)=O"] }], ["phenylthiocarbamate", "[O-]C(=S)Nc1ccccc1", { later: ["NC(=S)Oc1ccccc1"] }],
    ["methyl thiocarbamate", "COC(N)=S", { later: ["CSC(N)=O"] }], ["S-ethyl dipropylthiocarbamate", "CCSC(=O)N(CCC)CCC", only], ["O-methyl thiocarbamate", "COC(N)=S", only], ["S-methyl carbamothioate", "CSC(N)=O", only],
    ["dimethyldithiocarbamate", "CN(C)C([S-])=S", only], ["N,N-diethyldithiocarbamate", "CCN(CC)C([S-])=S", only], ["sodium methyldithiocarbamate", "[Na+].CNC([S-])=S", only], ["methyl dithiocarbamate", "CSC(N)=S", only],
  ]);
  it("no methylthio group on carbamate's nitrogen", () => expect(read("methylthiocarbamate")).not.toContain(of("[O-]C(=O)NSC")));
  it("which brackets still give", () => expect(read("(methylthio)carbamate")).toContain(of("[O-]C(=O)NSC")));
});
