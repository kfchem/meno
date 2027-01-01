/** The block between bars after a SMILES (./smilesBlock), against its published form: each feature read, each not held named, each fault placed. */
import { describe, expect, it } from "vitest";
import { readSmiles, SmilesError } from "./smiles";
import { blockWritten, unheldSaid, withBlock } from "./smilesBlock";

const read = (text: string) => {
  const { groups, radicals, labels, relative, unheld } = readSmiles(text, { block: true }).block!;
  return { groups: [...groups].map(([i, g]) => `${i}:${g.kind}${g.n ?? ""}`), radicals: [...radicals], labels: [...labels], relative, unheld };
};
const NONE = { groups: [], radicals: [], labels: [], relative: false, unheld: [] };
const fault = (text: string, after: "refuse" | "ignore" = "refuse") => {
  try {
    readSmiles(text, { block: true, after });
    return null;
  } catch (e) {
    if (e instanceof SmilesError) return { code: e.code, at: e.at, length: e.length };
    throw e;
  }
};

describe("the block between bars after a SMILES", () => {
  it.each([
    ["C[C@H](F)Cl |&1:1|", { groups: ["1:and1"] }],
    ["C[C@H](F)Cl |o1:1|", { groups: ["1:or1"] }],
    ["C[C@H](F)Cl |a:1|", { groups: ["1:abs"] }],
    ["C[C@H](F)Cl |r|", { relative: true }],
    ["C[C@H](F)Cl |r,&1:1|", { relative: true, groups: ["1:and1"] }],
    ["C[C@H](F)[C@@H](Cl)[C@H](Br)I |&1:1,3,o2:5|", { groups: ["1:and1", "3:and1", "5:or2"] }],
    ["C[C@H](F)[C@@H](Cl)Br |a:1,&12:3|", { groups: ["1:abs", "3:and12"] }],
    ["[CH3] |^1:0|", { radicals: [[0, 1]] }],
    ["[CH2].[CH2] |^3:0,^4:1|", { radicals: [[0, 3], [1, 4]] }],
    ["*CC* |$_R1;;;_R2$|", { labels: [[0, "R1"], [3, "R2"]] }],
    ["*C |$_R12$|", { labels: [[0, "R12"]] }],
    // (a semicolon and a comma in a label are written as their numbers)
    ["*C |$a&#59;b&#44;c;$|", { labels: [[0, "a;b,c"]] }],
    ["*C |$star_e;$|", {}],
    ["*C* |$_R1;;_R2$,&1:1|", { labels: [[0, "R1"], [2, "R2"]], groups: ["1:and1"] }],
  ] as const)("%s", (text, said) => {
    expect(read(text)).toEqual({ ...NONE, ...said });
  });

  it.each([
    ["CCO |(0,0,;1,0,;2,0,)|", ["layout"]],
    ["C[C@H](F)Cl |(0,0,;1,0,;2,0,;1,1,),wU:1.0,&1:1|", ["layout"]],
    ["CC(F)Cl |w:1.0|", ["wavy bonds"]],
    ["CCO |Sg:n:0,1,2:3-6:eu|", ["repeat units' brackets"]],
    ["CCO |SgD:3,2,1,0:name:data:like:unit:t:(-1)|", ["data"]],
    ["[Fe]N |C:1.0|", ["bonds lent to a metal"]],
    ["O.O |H:0.1|", ["hydrogen bonds"]],
    ["[Na+].[Cl-].O |f:0.1|", ["grouping of parts"]],
    ["*C |$_R1;$,RG:_R1={CCC},{N},LOG={_R1:;;>0.}|", ["R groups' own structures"]],
    ["CO |$Me;$|", ["labels of some atoms"]],
    ["*C |$_AP1;$|", ["labels of some atoms"]],
    ["*C |$Pol_p;$|", ["labels of some atoms"]],
    ["CO |$_AV:1;2$|", ["data"]],
    ["CO |atomProp:0.key.value:1.key.value|", ["data"]],
    ["CO |lp:1:2|", ["lone pairs"]],
    ["CO |s:0:2,rb:1:0|", ["search conditions"]],
    ["CO |zz:0:2|", ['part "zz"']],
  ])("%s: what is not held is named", (text, unheld) => {
    expect(read(text).unheld).toEqual(unheld);
  });

  it("names a group beside what it does not hold, and once what is said twice", () => {
    expect(read("C[C@H](F)Cl |Sg:n:0,1:3:ht,Sg:n:2,3:4:ht,&1:1|")).toEqual({ ...NONE, groups: ["1:and1"], unheld: ["repeat units' brackets"] });
    expect(unheldSaid([])).toBeNull();
    expect(unheldSaid(["layout", "data", "wavy bonds"])).toBe("Not drawn, of what the text says between its bars: the layout, the data and the wavy bonds.");
  });

  it("says nothing of a ring's cis double bond that can be no other, and names one that can", () => {
    expect(read("C1=CC=CC=C1 |c:0,2,4|").unheld).toEqual([]);
    expect(read("C1CCCC=CCC1 |c:4|").unheld).toEqual(["ring double bonds' cis or trans"]);
    expect(read("C1CCCC=CCC1 |t:4|").unheld).toEqual(["ring double bonds' cis or trans"]);
  });

  it.each([
    ["CCO |&1:1", 4, 1],
    ["CCO |&1:3|", 8, 1],
    ["CCO |&1:x|", 8, 1],
    ["C[C@H](F)Cl |&1:1,o1:1|", 18, 4],
    ["CC |$;;_R1$|", 4, 7],
    ["CC |$;|", 4, 1],
  ])("%s is refused, typed and pasted alike, with its place", (text, at, length) => {
    expect(fault(text)).toEqual({ code: "block", at, length });
    expect(fault(text, "ignore")).toEqual({ code: "block", at, length });
  });

  it("is a block only with a feature straight after its bar: a table's columns are none", () => {
    expect(withBlock("CCO | ethanol |")).toEqual({ smiles: "CCO", rest: " | ethanol |" });
    expect(withBlock("CCO |ethanol|")).toEqual({ smiles: "CCO", rest: " |ethanol|" });
    expect(withBlock(" CCO  |&1:1| a name")).toEqual({ smiles: "CCO", block: "|&1:1|", rest: " a name" });
    expect(readSmiles("CCO | ethanol |", { block: true, after: "ignore" }).block).toBeUndefined();
  });

  it("what follows it is refused where text after a space is, and ignored where that is", () => {
    expect(fault("C[C@H](F)Cl |&1:1| a name")).toEqual({ code: "space", at: 18, length: 1 });
    expect(readSmiles("C[C@H](F)Cl |&1:1| a name", { block: true, after: "ignore" }).block!.groups.size).toBe(1);
  });

  it("is text after a space to a caller that does not keep what it says", () => {
    expect(() => readSmiles("C[C@H](F)Cl |&1:1|")).toThrow(SmilesError);
    expect(readSmiles("C[C@H](F)Cl |&1:1|", { after: "ignore" }).block).toBeUndefined();
  });

  it("is written for groups and numbered R atoms alone, groups numbered by their first atoms", () => {
    expect(blockWritten(5, {})).toBe("");
    expect(blockWritten(5, { groups: [{ kind: "and", atoms: [] }] })).toBe("");
    expect(blockWritten(6, { groups: [{ kind: "or", atoms: [4] }, { kind: "and", atoms: [5, 2] }, { kind: "and", atoms: [1, 3] }] })).toBe("|&1:1,3,&2:2,5,o1:4|");
    expect(blockWritten(4, { rs: new Map([[3, 2], [0, 1]]), groups: [{ kind: "and", atoms: [1] }] })).toBe("|$_R1;;;_R2$,&1:1|");
  });
});
