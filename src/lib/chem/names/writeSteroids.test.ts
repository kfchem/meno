/** Names of steroids written (P-101, and the steroid recommendations of 1989): each structure flat, its R and S by atom as its systematic name has them, and the name worked out by hand before. */
import { describe, expect, it } from "vitest";
import { cipLabels } from "../cip";
import { cipInput } from "../cip/testdata/cipFrom";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeClassName, writeName } from "./write";

/** The structure with the hands that give its centres these descriptors. */
function standing(smiles: string, hands: string): IdentityInput {
  const m = cipInput(smiles);
  const said = new Map(hands.split(" ").filter(Boolean).map((h) => [parseInt(h), h.slice(-1)]));
  const near = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const made = (v: ReadonlyMap<number, 1 | -1>): IdentityInput => ({ ...m, atoms: m.atoms.map((a, i) => (v.has(i) ? { ...a, tetra: { neighbours: [...near(i), ...(a.hs ? [-1] : [])], volume: v.get(i)! } } : a)) });
  const labels = (x: IdentityInput) => cipLabels(x, { centres: [...said.keys()], bonds: [] }).centres;
  let v = new Map([...said.keys()].map((i) => [i, 1 as 1 | -1]));
  const label = (l: ReturnType<typeof labels>, i: number) => { const x = l.get(i); return x && "label" in x ? x.label : null; };
  for (let k = 0; k < 3; k++) { const l = labels(made(v)); v = new Map([...v].map(([i, x]) => [i, label(l, i) === said.get(i) ? x : (-x as 1 | -1)])); }
  const l = labels(made(v));
  for (const [i, x] of said) if (label(l, i) !== x) throw new Error(`no hand gives ${i}${x}`);
  return said.size ? made(v) : m;
}
const written = (m: IdentityInput) => { const w = writeClassName(m); return "name" in w ? w.name : `none: ${w.none}`; };

const KNOWN: readonly (readonly [what: string, smiles: string, hands: string, name: string])[] = [
  ["testosterone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)", "8R 9S 10R 14S 16S 19S", "17\u03b2-hydroxyandrost-4-en-3-one"],
  ["epitestosterone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)", "8R 9S 10R 14S 16S 19R", "17\u03b1-hydroxyandrost-4-en-3-one"],
  ["14beta-testosterone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)", "8R 9S 10R 14S 16R 19S", "17\u03b2-hydroxy-14\u03b2-androst-4-en-3-one"],
  ["ent-testosterone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)", "8S 9R 10S 14R 16R 19R", "none: This is the mirror image of a steroid, whose name (ent-) Meno does not write."],
  ["testosterone, 9 open", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)", "8R 10R 14S 16S 19S", "none: A steroid's name states the configuration at 9, and the structure does not."],
  ["testosterone, 17 open", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)", "8R 9S 10R 14S 16S", "17-hydroxyandrost-4-en-3-one"],
  ["estradiol", "C1=CC(O)=CC2CCC3C(C1=2)CCC4(C)C3CCC4(O)", "8R 9S 13S 15S 18S", "estra-1,3,5(10)-triene-3,17\u03b2-diol"],
  ["8alpha-estradiol", "C1=CC(O)=CC2CCC3C(C1=2)CCC4(C)C3CCC4(O)", "8S 9S 13S 15S 18S", "8\u03b1-estra-1,3,5(10)-triene-3,17\u03b2-diol"],
  ["estrone", "C1=CC(O)=CC2CCC3C(C1=2)CCC4(C)C3CCC4(=O)", "8R 9S 13S 15S", "3-hydroxyestra-1,3,5(10)-trien-17-one"],
  ["equilenin", "C1=CC(O)=CC2C=CC3=C(C1=2)CCC4(C)C3CCC4(=O)", "13S 15S", "3-hydroxyestra-1,3,5,7,9-pentaen-17-one"],
  ["progesterone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4C(=O)C", "8S 9S 10R 14S 16S 19S", "pregn-4-ene-3,20-dione"],
  ["17-hydroxyprogesterone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)C(=O)C", "8R 9S 10R 14S 16S 19R", "17-hydroxypregn-4-ene-3,20-dione"],
  ["cortexone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4C(=O)CO", "8S 9S 10R 14S 16S 19S", "21-hydroxypregn-4-ene-3,20-dione"],
  ["dydrogesterone", "C1CC(=O)C=C2C=CC3C(C12(C))CCC4(C)C3CCC4C(=O)C", "8S 9R 10S 14S 16S 19S", "9\u03b2,10\u03b1-pregna-4,6-diene-3,20-dione"],
  ["cortisol", "C1CC(=O)C=C2CCC3C(C12(C))C(O)CC4(C)C3CCC4(O)C(=O)CO", "8S 9S 10R 12S 15S 17S 20R", "11\u03b2,17,21-trihydroxypregn-4-ene-3,20-dione"],
  ["dexamethasone", "C1=CC(=O)C=C2CCC3C(F)(C12(C))C(O)CC4(C)C3CC(C)C4(O)C(=O)CO", "8S 9R 11S 13S 16S 18S 20R 22R", "9-fluoro-11\u03b2,17,21-trihydroxy-16\u03b1-methylpregna-1,4-diene-3,20-dione"],
  ["betamethasone", "C1=CC(=O)C=C2CCC3C(F)(C12(C))C(O)CC4(C)C3CC(C)C4(O)C(=O)CO", "8S 9R 11S 13S 16S 18S 20S 22R", "9-fluoro-11\u03b2,17,21-trihydroxy-16\u03b2-methylpregna-1,4-diene-3,20-dione"],
  ["prednisone", "C1=CC(=O)C=C2CCC3C(C12(C))C(=O)CC4(C)C3CCC4(O)C(=O)CO", "8S 9S 10R 15S 17S 20R", "17,21-dihydroxypregna-1,4-diene-3,11,20-trione"],
  ["prednisolone", "C1=CC(=O)C=C2CCC3C(C12(C))C(O)CC4(C)C3CCC4(O)C(=O)CO", "8S 9S 10R 12S 15S 17S 20R", "11\u03b2,17,21-trihydroxypregna-1,4-diene-3,20-dione"],
  ["ethynylestradiol", "C1=CC(O)=CC2CCC3C(C1=2)CCC4(C)C3CCC4(O)C#C", "8R 9S 13S 15S 18R", "19-nor-17\u03b1-pregna-1,3,5(10)-trien-20-yne-3,17-diol"],
  ["mestranol", "C1=CC(OC)=CC2CCC3C(C1=2)CCC4(C)C3CCC4(O)C#C", "9R 10S 14S 16S 19R", "3-methoxy-19-nor-17\u03b1-pregna-1,3,5(10)-trien-20-yn-17-ol"],
  ["norethisterone", "C1CC(=O)C=C2CCC3C(C12)CCC4(C)C3CCC4(O)C#C", "8R 9S 10R 13S 15S 18R", "17-hydroxy-19-nor-17\u03b1-pregn-4-en-20-yn-3-one"],
  ["nandrolone", "C1CC(=O)C=C2CCC3C(C12)CCC4(C)C3CCC4(O)", "8R 9S 10R 13S 15S 18S", "17\u03b2-hydroxyestr-4-en-3-one"],
  ["methyltestosterone", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(O)(C)", "8R 9S 10R 14S 16S 19S", "17\u03b2-hydroxy-17\u03b1-methylandrost-4-en-3-one"],
  ["androstenedione", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(=O)", "8R 9S 10R 14S 16S", "androst-4-ene-3,17-dione"],
  ["prasterone", "C1CC(O)CC2=CCC3C(C12(C))CCC4(C)C3CCC4(=O)", "2S 8R 9S 10R 14S 16S", "3\u03b2-hydroxyandrost-5-en-17-one"],
  ["5alpha-androstanone", "C1CC(=O)CC2CCC3C(C12(C))CCC4(C)C3CCC4", "5S 8S 9S 10S 14S 16S", "5\u03b1-androstan-3-one"],
  ["5beta-androstanone", "C1CC(=O)CC2CCC3C(C12(C))CCC4(C)C3CCC4", "5R 8S 9S 10S 14S 16S", "5\u03b2-androstan-3-one"],
  ["stanolone", "C1CC(=O)CC2CCC3C(C12(C))CCC4(C)C3CCC4(O)", "5S 8R 9S 10S 14S 16S 19S", "17\u03b2-hydroxy-5\u03b1-androstan-3-one"],
  ["androsterone", "C1CC(O)CC2CCC3C(C12(C))CCC4(C)C3CCC4(=O)", "2R 5S 8R 9S 10S 14S 16S", "3\u03b1-hydroxy-5\u03b1-androstan-17-one"],
  ["androstenoic acid", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(C(=O)O)", "8S 9S 10R 14S 16S 19S", "3-oxoandrost-4-ene-17\u03b2-carboxylic acid"],
  ["cholesterol", "C1CC(O)CC2=CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCCC(C)C", "2S 8S 9S 10R 14R 16S 19R 20R", "cholest-5-en-3\u03b2-ol"],
  ["20-epicholesterol", "C1CC(O)CC2=CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCCC(C)C", "2S 8S 9S 10R 14R 16S 19R 20S", "(20S)-cholest-5-en-3\u03b2-ol"],
  ["campesterol", "C1CC(O)CC2=CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCC(C)C(C)C", "2S 8S 9S 10R 14R 16S 19R 20R 24R", "campest-5-en-3\u03b2-ol"],
  ["sitosterol", "C1CC(O)CC2=CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCC(CC)C(C)C", "2S 8S 9S 10R 14R 16S 19R 20R 24R", "stigmast-5-en-3\u03b2-ol"],
  ["stigmasterol", "C1CC(O)CC2=CCC3C(C12(C))CCC4(C)C3CCC4C(C)/C=C/C(CC)C(C)C", "2S 8S 9S 10R 14R 16S 19R 20R 24S", "(22E)-stigmasta-5,22-dien-3\u03b2-ol"],
  ["ergosterol", "C1CC(O)CC2=CC=C3C(C12(C))CCC4(C)C3CCC4C(C)/C=C/C(C)C(C)C", "2S 9S 10R 14R 16R 19R 20R 24R", "(22E)-ergosta-5,7,22-trien-3\u03b2-ol"],
  ["cholic acid", "C1CC(O)CC2CC(O)C3C(C12(C))CC(O)C4(C)C3CCC4C(C)CCC(=O)O", "2R 5S 7R 9R 10S 11S 14S 16R 18S 21R 22R", "3\u03b1,7\u03b1,12\u03b1-trihydroxy-5\u03b2-cholan-24-oic acid"],
  ["sodium cholate", "C1CC(O)CC2CC(O)C3C(C12(C))CC(O)C4(C)C3CCC4C(C)CCC(=O)[O-].[Na+]", "2R 5S 7R 9R 10S 11S 14S 16R 18S 21R 22R", "sodium 3\u03b1,7\u03b1,12\u03b1-trihydroxy-5\u03b2-cholan-24-oate"],
  ["methyl cholate", "C1CC(O)CC2CC(O)C3C(C12(C))CC(O)C4(C)C3CCC4C(C)CCC(=O)OC", "2R 5S 7R 9R 10S 11S 14S 16R 18S 21R 22R", "methyl 3\u03b1,7\u03b1,12\u03b1-trihydroxy-5\u03b2-cholan-24-oate"],
  ["lithocholic acid", "C1CC(O)CC2CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCC(=O)O", "2R 5R 8R 9S 10S 14R 16S 19R 20R", "3\u03b1-hydroxy-5\u03b2-cholan-24-oic acid"],
  ["lithocholamide", "C1CC(O)CC2CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCC(=O)N", "2R 5R 8R 9S 10S 14R 16S 19R 20R", "3\u03b1-hydroxy-5\u03b2-cholan-24-amide"],
  ["lithocholonitrile", "C1CC(O)CC2CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCC#N", "2R 5R 8R 9S 10S 14R 16S 19R 20R", "3\u03b1-hydroxy-5\u03b2-cholane-24-nitrile"],
  ["testosterone propionate", "C1CC(=O)C=C2CCC3C(C12(C))CCC4(C)C3CCC4(OC(=O)CC)", "8R 9S 10R 14S 16S 19S", "3-oxoandrost-4-en-17\u03b2-yl propanoate"],
  ["estradiol diacetate", "C1=CC(OC(=O)C)=CC2CCC3C(C1=2)CCC4(C)C3CCC4(OC(=O)C)", "11R 12S 16S 18S 21S", "estra-1,3,5(10)-triene-3,17\u03b2-diyl diacetate"],
  ["cholesteryl benzoate", "C1CC(OC(=O)C5=CC=CC=C5)CC2=CCC3C(C12(C))CCC4(C)C3CCC4C(C)CCCC(C)C", "2S 16S 17S 18R 22R 24S 27R 28R", "cholest-5-en-3\u03b2-yl benzoate"],
  ["hydrocortisone acetate", "C1CC(=O)C=C2CCC3C(C12(C))C(O)CC4(C)C3CCC4(O)C(=O)COC(=O)C", "8S 9S 10R 12S 15S 17S 20R", "11\u03b2,17-dihydroxy-3,20-dioxopregn-4-en-21-yl acetate"],
  ["digitoxigenin", "C1CC(O)CC2CCC3C(C12(C))CCC4(C)C3(O)CCC4C5=CC(=O)OC5", "2S 5R 8R 9S 10S 14R 16S 20R", "3\u03b2,14-dihydroxy-5\u03b2-card-20(22)-enolide"],
  // (14 is always said of bufanolide: 3S-3.2 of 1989 and the figure of Appendix 3 have its hydrogen on opposite sides)
  ["the same with a six-membered lactone", "C1CC(O)CC2CCC3C(C12(C))CCC4(C)C3(O)CCC4C5=COC(=O)C=C5", "2S 5R 8R 9S 10S 14R 16S 20R", "3\u03b2,14-dihydroxy-5\u03b2,14\u03b2-bufa-20,22-dienolide"],
  ["diosgenin", "C[C@@H]1CC[C@@]2([C@H]([C@H]3[C@@H](O2)C[C@@H]4[C@@]3(CC[C@H]5[C@H]4CC=C6[C@@]5(CC[C@@H](C6)O)C)C)C)OC1", "", "(25R)-spirost-5-en-3\u03b2-ol"],
];
describe("a steroid's name written", () => {
  it.each(KNOWN)("%s", (_, smiles, hands, name) => {
    const m = standing(smiles, hands);
    expect(written(m)).toBe(name);
    if (name.startsWith("none")) return;
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(m).text]);
  });
  it("is beside the systematic name, which stays", () => expect(writeName(cipInput("CC(=O)O"))).toMatchObject({ name: "acetic acid" }));
  it("is none for what is no steroid", () => expect(written(cipInput("C1CCCCC1"))).toMatch(/^none: Meno finds neither a steroid/));
});
